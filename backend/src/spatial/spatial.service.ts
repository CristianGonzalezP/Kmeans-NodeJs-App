
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import type { Polygon } from 'geojson';
import { StudyArea } from './entities/study-area.entity';
import { DataPoint } from './entities/data-point.entity';

interface WeightedPoint {
  id      : number;
  weight  : number;
  lon     : number;
  lat     : number;
  x       : number; // Coordenada X en metros (EPSG:32718 o EPSG:32719)
  y       : number; // Coordenada Y en metros (EPSG:32718 o EPSG:32719)
  cluster : number;
}

@Injectable()
export class SpatialService {

  constructor(
    @InjectRepository(StudyArea)
    private areaRepo: Repository<StudyArea>,

    @InjectRepository(DataPoint)
    private pointRepo: Repository<DataPoint>,
  ) { }

  /* Equivalencia
    private areaRepo: Repository<StudyArea>;
    private pointRepo: Repository<DataPoint>;

    constructor(areaRepo: Repository<StudyArea>, pointRepo: Repository<DataPoint>) {
      this.areaRepo = areaRepo;
      this.pointRepo = pointRepo;
  */

  // Crear area de estudio
  async createStudyArea(name: string, geometry: Polygon) {
    await this.pointRepo.query('TRUNCATE TABLE data_points, study_areas RESTART IDENTITY');
    const area = this.areaRepo.create({ name, geom: geometry });
    return this.areaRepo.save(area);
  }

  // Generar puntos, con un peso aleatorio entre 1 y 100, con un límite de 500 puntos
  async seedRandomPointsInArea(areaId: number, count: number = 100) {

    const safeCount = Math.min(500, Math.max(10, Number(count) || 100));

    // Limpiar puntos previos 
    await this.pointRepo.query('TRUNCATE TABLE data_points RESTART IDENTITY');

    const rows = await this.pointRepo.query(
      `
      WITH inserted AS (
        INSERT INTO data_points (location, weight)
        SELECT
          (ST_Dump(ST_GeneratePoints(geom, $1))).geom, floor(random() * 100 + 1)::int
        FROM study_areas
        WHERE id = $2
        RETURNING id, location, weight
      )
      SELECT id, weight, ST_AsGeoJSON(location)::json AS geometry
      FROM inserted
      `,
      [safeCount, areaId],
    );

    return {
      type    : 'FeatureCollection',
      features: rows.map(
        (r: any) => ({type: 'Feature', geometry: r.geometry, properties: {id: r.id, weight: r.weight,},
      })),
    };
  }

  // Ejecuta Weighted K-Means (Distancia en metros + Peso del punto)
  async runKMeans(areaId: number, k: number) {

    // 1. Obtener puntos dentro del polígono (_ST_BestSRID(ST_Centroid(area.geom)) determna automatica% la proyeccion)
    const rawPoints = await this.pointRepo.query(
      `
      SELECT
        pt.id,
        pt.weight,
        ST_X(pt.location) AS lon,
        ST_Y(pt.location) AS lat,
        ST_X(ST_Transform(pt.location, _ST_BestSRID(ST_Centroid(area.geom)))) AS x,
        ST_Y(ST_Transform(pt.location, _ST_BestSRID(ST_Centroid(area.geom)))) AS y,
        _ST_BestSRID(ST_Centroid(area.geom)) AS srid
      FROM data_points pt
      INNER JOIN study_areas area ON ST_Within(pt.location, area.geom)
      WHERE area.id = $1
      `,
      [areaId],
    );
    
    // Valido que existan puntos
    if (rawPoints.length === 0) {
      return { type: 'FeatureCollection', features: [] };
    }

    // Guardo el SRID dinámico
    const rawSrid = rawPoints?.[0]?.srid;
    const usedSrid = Number(rawSrid);

    if (!Number.isInteger(usedSrid) || usedSrid <= 0) {
      throw new Error(`No se pudo determinar un SRID válido del área de estudio (recibido: ${rawSrid})`);
    }

    // 
    const points: WeightedPoint[] = rawPoints.map((p: any) => ({
      id     : p.id,
      weight : Number(p.weight),
      lon    : Number(p.lon),
      lat    : Number(p.lat),
      x      : Number(p.x),
      y      : Number(p.y),
      cluster: 0,
    }));

    const actualK = Math.min(k, points.length);

    // 2. Inicializo centroides eligiendo K puntos aleatorios distintos
    const shuffled = [...points].sort(() => 0.5 - Math.random());
    let centroids = shuffled.slice(0, actualK).map((p) => ({ x: p.x, y: p.y }));

    // Ini
    const maxIterations = 50;

    // 3. Iteraciones del algoritmo Weighted K-Means
    for (let iter = 0; iter < maxIterations; iter++) {
      
      // Ini
      let changed = false;

      // Paso A: Asignar cada punto al centroide más cercano (distancia euclidiana en metros)
      // Asigno un cluster a todos los puntos (por distancia)
      for (const pt of points) {
        let minDist     = Infinity;
        let bestCluster = 0;
        
        // determino a que cluster pertenece el punto (por distancia)
        for (let c = 0; c < actualK; c++) {
          const dx     = pt.x - centroids[c].x;
          const dy     = pt.y - centroids[c].y;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist) {
            minDist     = distSq;
            bestCluster = c;
          }
        }

        if (pt.cluster !== bestCluster) {
          pt.cluster = bestCluster; // linea importante
          changed    = true;
        }
      }

      if (!changed) break;
      
      // Paso B: Recalcular cada centroide usando el promedio PONDERADO por peso
      //         Recorro clusters, filtro puntos, recorro esos puntos y recalculo posicion del centroide (o cluster)
      for (let c = 0; c < actualK; c++) {

        const clusterPoints = points.filter((p) => p.cluster === c);

        if (clusterPoints.length === 0) continue;

        let sumWeightedX = 0;
        let sumWeightedY = 0;
        let sumWeights   = 0;
        
        // Suma ponderada
        for (const pt of clusterPoints) {
          sumWeightedX += pt.x * pt.weight;
          sumWeightedY += pt.y * pt.weight;
          sumWeights   += pt.weight;
        }
        
        // Nueva posicion del centroide
        centroids[c] = {
          x: sumWeightedX / sumWeights,
          y: sumWeightedY / sumWeights,
        };

      }

    }

    // 4. Convertir los centroides finales de metros a GPS usando PostGIS
    const centroidFeatures = await Promise.all(
      centroids.map(async (c, index) => {
        const totalWeight = points
          .filter((p) => p.cluster === index)
          .reduce((acc, p) => acc + p.weight, 0);

        const [res] = await this.pointRepo.query(
          `SELECT ST_AsGeoJSON(ST_Transform(ST_SetSRID(ST_MakePoint($1, $2), $3::int), 4326))::json AS geometry`,
          [c.x, c.y, usedSrid],
        );

        return {
          type: 'Feature',
          geometry: res.geometry,
          properties: {
            isCentroid: true,
            cluster: index,
            totalWeight,
          },
        };
      }),
    );

    // 5. Combinar puntos y centroides en un solo FeatureCollection
    const pointFeatures = points.map((pt) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [pt.lon, pt.lat],
      },
      properties: {
        id: pt.id,
        weight: pt.weight,
        cluster: pt.cluster,
        isCentroid: false,
      },
    }));

    return {
      type: 'FeatureCollection',
      features: [...pointFeatures, ...centroidFeatures],
    };
  }

}
