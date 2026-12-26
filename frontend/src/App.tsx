
import { useEffect, useRef, useState } from 'react';
import Map            from 'ol/Map';
import View           from 'ol/View';
import TileLayer      from 'ol/layer/Tile';
import VectorLayer    from 'ol/layer/Vector';
import OSM            from 'ol/source/OSM';
import VectorSource   from 'ol/source/Vector';
import Draw           from 'ol/interaction/Draw';
import GeoJSON        from 'ol/format/GeoJSON';
import { fromLonLat } from 'ol/proj';
import { Style, Circle as CircleStyle, Fill, Stroke } from 'ol/style';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const API_URL = `${BASE_URL}/spatial`;

const CLUSTER_COLORS = [
  '#e6194b', '#3cb44b', '#ffe119', '#4363d8', '#f58231',
  '#911eb4', '#46f0f0', '#f032e6', '#bcf60c', '#fabebe',
];

export default function App() {
  const mapContainerRef             = useRef<HTMLDivElement>(null);
  const mapInstanceRef              = useRef<Map | null>(null);
  const drawInteractionRef          = useRef<Draw | null>(null);

  const [polygonSource]             = useState(() => new VectorSource());
  const [pointsSource]              = useState(() => new VectorSource());

  const [areaId, setAreaId]         = useState<number | null>(null);
  const [hasPoints, setHasPoints]   = useState<boolean>(false);
  const [kClusters, setKClusters]   = useState<number>(4);
  const [pointCount, setPointCount] = useState<number>(150);
  const [status, setStatus]         = useState<string>('Paso 1: Haz clic en "1. Crear Área" y dibuja un polígono');
  const [isDrawing, setIsDrawing]   = useState<boolean>(false);
  const [isLoading, setIsLoading]   = useState<boolean>(false);

  // Inicializar el mapa
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Objeto literal
		const opcionesDelMapa = {
      target: mapContainerRef.current,
      layers: [
        new TileLayer({ source: new OSM() }),
        new VectorLayer({
          source: polygonSource,
          style: new Style({
            fill: new Fill({ color: 'rgba(67, 99, 216, 0.15)' }),
            stroke: new Stroke({ color: '#4363d8', width: 2.5 }),
          }),
        }),
        new VectorLayer({
          source: pointsSource,
          style: (feature) => {
            const clusterId = feature.get('cluster');
            const weight = feature.get('weight') ?? 20;
            const isCentroid = feature.get('isCentroid');

            const color =
              clusterId !== undefined && clusterId !== null
                ? CLUSTER_COLORS[clusterId % CLUSTER_COLORS.length]
                : '#475569';

            // Si es el centroide ponderado del clúster, dibujarlo destacado
            if (isCentroid) {
              return new Style({
                image: new CircleStyle({
                  radius: 11,
                  fill: new Fill({ color }),
                  stroke: new Stroke({ color: '#000000', width: 3 }),
                }),
              });
            }

            // Escalar el radio del punto según su peso (entre 4px y 12px)
            const radius = Math.max(4, Math.min(12, 3 + (weight / 100) * 9));

            return new Style({
              image: new CircleStyle({
                radius,
                fill: new Fill({ color }),
                stroke: new Stroke({ color: '#ffffff', width: 1.5 }),
              }),
            });
          },
        }),
      ],
      view: new View({
        center: fromLonLat([-70.6693, -33.4489]), // Santiago de Chile
        zoom: 12,
      }),
    };

    const map = new Map(opcionesDelMapa);

    mapInstanceRef.current = map;
    return () => map.setTarget(undefined);
  }, [polygonSource, pointsSource]);

  // PASO 1: Dibujar y guardar únicamente el polígono
  const handleStep1CreateArea = () => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Reiniciar estado anterior
    polygonSource.clear();
    pointsSource.clear();
    setAreaId(null);
    setHasPoints(false);

    if (drawInteractionRef.current) {
      map.removeInteraction(drawInteractionRef.current);
    }

    const draw = new Draw({
      source: polygonSource,
      type: 'Polygon',
    });

    draw.on('drawend', async (event) => {
      map.removeInteraction(draw);
      setIsDrawing(false);
      setIsLoading(true);

      const format = new GeoJSON();
      const geojsonObj = format.writeFeatureObject(event.feature, {
        featureProjection: 'EPSG:3857',
        dataProjection: 'EPSG:4326',
      });

      try {
        setStatus('Guardando polígono en PostgreSQL ... (Espere unos segundos)');
        const areaRes = await fetch(`${API_URL}/areas`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: `Área ${new Date().toLocaleTimeString()}`,
            geometry: geojsonObj.geometry,
          }),
        });
        const savedArea = await areaRes.json();
        setAreaId(savedArea.id);
        setStatus(`Área #${savedArea.id} creada. Ahora ejecuta el Paso 2 para generar los puntos.`);
      } catch (error) {
        console.error(error);
        setStatus('Error guardando el área. Verifica que NestJS esté corriendo.');
      } finally {
        setIsLoading(false);
      }
    });

    map.addInteraction(draw);
    drawInteractionRef.current = draw;
    setIsDrawing(true);
    setStatus('Un clic para trazar linea. Doble clic cierra polígono.');
  };

  // PASO 2: Generar puntos dentro del polígono guardado y mostrarlos en gris
  const handleStep2CreatePoints = async () => {
    if (!areaId) return;

    setIsLoading(true);
    setStatus(`Generando ${pointCount} puntos dentro del área #${areaId}...`);

    try {
      const res = await fetch(`${API_URL}/areas/${areaId}/seed`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: pointCount }),
      });
      const geojson = await res.json();

      const format = new GeoJSON();
      const features = format.readFeatures(geojson, {
        dataProjection: 'EPSG:4326',
        featureProjection: 'EPSG:3857',
      });

      pointsSource.clear();
      pointsSource.addFeatures(features);
      setHasPoints(true);
      setStatus(`${features.length} puntos creados. Ahora ejecuta el Paso 3 para agrupar con K-Means.`);
    } catch (error) {
      console.error(error);
      setStatus('Error al generar puntos.');
    } finally {
      setIsLoading(false);
    }
  };

  // PASO 3: Ejecutar K-Means sobre los puntos creados y colorearlos
  const handleStep3RunKMeans = async () => {
    if (!areaId || !hasPoints) return;

    setIsLoading(true);
    setStatus(`Ejecutando K-Means (K=${kClusters}) en PostGIS...`);

    try {
      const res = await fetch(`${API_URL}/areas/${areaId}/kmeans?k=${kClusters}`);
      const geojson = await res.json();

      const format = new GeoJSON();
      const features = format.readFeatures(geojson, {
        dataProjection: 'EPSG:4326',
        featureProjection: 'EPSG:3857',
      });

      pointsSource.clear();
      pointsSource.addFeatures(features);
      setStatus(`Listo: ${features.length} puntos agrupados en ${kClusters} clústeres.`);
    } catch (error) {
      console.error(error);
      setStatus('Error al ejecutar K-Means.');
    } finally {
      setIsLoading(false);
    }
  };

  return (

    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', fontFamily: 'sans-serif' }}>
      
      {/* 1. Barra superior: Controles a la izquierda y tu nombre a la derecha */}
      <div style={{ 
        padding: '12px 20px', 
        background: '#1e293b', 
        color: '#fff', 
        display: 'flex', 
        gap: '14px', 
        alignItems: 'center', 
        flexWrap: 'wrap' 
      }}>
        {/* PASO 1 */}
        <button
          onClick={handleStep1CreateArea}
          disabled={isDrawing || isLoading}
          style={{ padding: '8px 14px', background: isDrawing ? '#64748b' : '#3b82f6', color: '#fff', border: 'none', borderRadius: '6px', cursor: isDrawing || isLoading ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
        >
          {isDrawing ? 'Dibujando...' : '1. Crear Área'}
        </button>

        <div style={{ width: '1px', height: '24px', background: '#475569' }} />

        {/* PASO 2 */}
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
          Cant. Puntos (máx 500):
          <input
            type="number"
            min={10}
            max={500}
            value={pointCount}
            disabled={!areaId || isDrawing || isLoading}
            onChange={(e) => {
              const val = Math.min(500, Math.max(1, Number(e.target.value)));
              setPointCount(val);
            }}
            style={{ width: '60px', padding: '4px', borderRadius: '4px', border: 'none' }}
          />
        </label>

        <button
          onClick={handleStep2CreatePoints}
          disabled={!areaId || isDrawing || isLoading}
          style={{ padding: '8px 14px', background: !areaId || isDrawing || isLoading ? '#475569' : '#f59e0b', color: '#fff', border: 'none', borderRadius: '6px', cursor: !areaId || isDrawing || isLoading ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
        >
          2. Crear Puntos
        </button>

        <div style={{ width: '1px', height: '24px', background: '#475569' }} />

        {/* PASO 3 */}
        <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '14px' }}>
          Clústeres (K):
          <input
            type="number"
            min={2}
            max={10}
            value={kClusters}
            disabled={!hasPoints || isDrawing || isLoading}
            onChange={(e) => setKClusters(Number(e.target.value))}
            style={{ width: '50px', padding: '4px', borderRadius: '4px', border: 'none' }}
          />
        </label>

        <button
          onClick={handleStep3RunKMeans}
          disabled={!hasPoints || isDrawing || isLoading}
          style={{ padding: '8px 14px', background: !hasPoints || isDrawing || isLoading ? '#475569' : '#10b981', color: '#fff', border: 'none', borderRadius: '6px', cursor: !hasPoints || isDrawing || isLoading ? 'not-allowed' : 'pointer', fontWeight: 'bold' }}
        >
          3. Ejecutar K-Means
        </button>

        {/* Tu nombre alineado a la derecha */}
        <span style={{ marginLeft: 'auto', fontSize: '14px', fontWeight: 'bold', color: '#f8fafc' }}>
          Cristian González P.
        </span>
      </div>

      {/* 2. Sub-barra de estados alineada a la izquierda */}
      <div style={{ 
        padding: '8px 20px', 
        background: '#0f172a', 
        color: '#38bdf8', 
        fontSize: '13px', 
        fontWeight: '500',
        borderBottom: '1px solid #334155',
        display: 'flex',
        alignItems: 'center',
        gap: '8px'
      }}>
        <span>ℹ️</span>
        <span>{status}</span>
      </div>

      {/* 3. Contenedor del mapa */}
      <div ref={mapContainerRef} style={{ flex: 1, width: '100%' }} />

    </div>

		
  );
}
