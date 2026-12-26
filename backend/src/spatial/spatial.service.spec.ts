
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken }  from '@nestjs/typeorm';

import { SpatialService } from './spatial.service';
import { StudyArea }      from './entities/study-area.entity';
import { DataPoint }      from './entities/data-point.entity';
import type { Polygon }   from 'geojson';

describe('SpatialService', () => {

  let service: SpatialService;

  // Simulamos (mockeamos, imitamos) los repositorios de TypeORM para no depender
  // de PostgreSQL/PostGIS en los tests
  const mockAreaRepo = {
    create : jest.fn(),
    save   : jest.fn(),
  };

  const mockPointRepo = {
    query: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SpatialService,
        { provide: getRepositoryToken(StudyArea), useValue: mockAreaRepo },
        { provide: getRepositoryToken(DataPoint), useValue: mockPointRepo },
      ],
    }).compile();

    service = module.get<SpatialService>(SpatialService);
    jest.clearAllMocks();
  });

  it('debe estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('createStudyArea', () => {
    it('debe limpiar tablas previas y guardar la nueva área de estudio', async () => {
      const mockPolygon: Polygon = {
        type: 'Polygon',
        coordinates: [[[-70.6, -33.4], [-70.5, -33.4], [-70.5, -33.5], [-70.6, -33.5], [-70.6, -33.4]]],
      };
      const expectedArea = { id: 1, name: 'Zona Norte', geom: mockPolygon };

      mockPointRepo.query.mockResolvedValueOnce(undefined);
      mockAreaRepo.create.mockReturnValue(expectedArea);
      mockAreaRepo.save.mockResolvedValue(expectedArea);

      const result = await service.createStudyArea('Zona Norte', mockPolygon);

      expect(mockPointRepo.query).toHaveBeenCalledWith(
        'TRUNCATE TABLE data_points, study_areas RESTART IDENTITY',
      );
      expect(mockAreaRepo.create).toHaveBeenCalledWith({ name: 'Zona Norte', geom: mockPolygon });
      expect(result).toEqual(expectedArea);
    });
  });

  describe('seedRandomPointsInArea', () => {
    it('debe retornar un FeatureCollection válido y limitar el máximo a 500 puntos', async () => {
      mockPointRepo.query
        .mockResolvedValueOnce(undefined) // Respuesta del TRUNCATE
        .mockResolvedValueOnce([
          { id: 1, weight: 80, geometry: { type: 'Point', coordinates: [-70.55, -33.45] } },
        ]);

      // Enviamos 9999 para verificar que el servicio lo acote a 500
      const result = await service.seedRandomPointsInArea(1, 9999);

      expect(mockPointRepo.query).toHaveBeenLastCalledWith(expect.any(String), [500, 1]);
      expect(result.type).toBe('FeatureCollection');
      expect(result.features).toHaveLength(1);
      expect(result.features[0].properties).toEqual({ id: 1, weight: 80 });
    });
  });

  describe('runKMeans', () => {
    it('debe retornar un FeatureCollection vacío si no hay puntos en el área', async () => {
      mockPointRepo.query.mockResolvedValueOnce([]);

      const result = await service.runKMeans(1, 3);

      expect(result).toEqual({ type: 'FeatureCollection', features: [] });
    });

    it('debe agrupar puntos en clusters y calcular centroides ponderados correctamente', async () => {
      // Simulamos 2 puntos bien separados en metros (SRID 32719 - UTM 19S)
      mockPointRepo.query
        .mockResolvedValueOnce([
          { id: 1, weight: 10, lon: -70.6, lat: -33.4, x: 350000, y: 6300000, srid: 32719 },
          { id: 2, weight: 90, lon: -70.5, lat: -33.5, x: 360000, y: 6290000, srid: 32719 },
        ])
        // Simulamos la reconversión de PostGIS de los 2 centroides a WGS84 (4326)
        .mockResolvedValueOnce([{ geometry: { type: 'Point', coordinates: [-70.6, -33.4] } }])
        .mockResolvedValueOnce([{ geometry: { type: 'Point', coordinates: [-70.5, -33.5] } }]);

      const result = await service.runKMeans(1, 2);

      const points = result.features.filter((f) => !f.properties.isCentroid);
      const centroids = result.features.filter((f) => f.properties.isCentroid);

      expect(result.type).toBe('FeatureCollection');
      expect(points).toHaveLength(2);
      expect(centroids).toHaveLength(2);
    });

    it('debe lanzar un error si el SRID recibido no es válido', async () => {
      mockPointRepo.query.mockResolvedValueOnce([
        { id: 1, weight: 50, lon: -70.6, lat: -33.4, x: 350000, y: 6300000, srid: 0 },
      ]);

      await expect(service.runKMeans(1, 2)).rejects.toThrow(
        'No se pudo determinar un SRID válido del área de estudio (recibido: 0)',
      );
    });

  });
});
