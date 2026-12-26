# 🗺️ Weighted K-Means Geoespacial — Área de Estudio Interactiva

Aplicación web **Full-Stack GIS** que permite delimitar un área de estudio mediante un polígono interactivo sobre un mapa, generar puntos georreferenciados con pesos asociados (ej. demanda, ventas o densidad) y ejecutar un algoritmo de agrupamiento **Weighted K-Means** (K-Means ponderado por distancia y peso) para identificar clústeres y centroides óptimos.

🔗 **Demo en vivo:** [Ver aplicación desplegada en Render](https://kmeans-nodejs-app.onrender.com/)

---

## ✨ Características Principales

1. **Delimitación de Área de Estudio (Polígono):** Dibujo interactivo sobre mapa base de OpenStreetMap con transformación automática de proyecciones.
2. **Generación Espacial de Datos:** Creación de hasta 500 puntos aleatorios estrictamente contenidos dentro del polígono utilizando funciones nativas de PostGIS (`ST_GeneratePoints`), asignando un peso aleatorio (`1–100`) a cada punto.
3. **Clustering Weighted K-Means:**
   - Filtrado espacial mediante `ST_Within` e índices espaciales GIST.
   - Proyección a coordenadas métricas para cálculo exacto de distancias euclidianas.
   - Recálculo de centroides ponderados por el peso de cada punto
4. **Visualización Cartográfica Dinámica:** Escalado proporcional del radio de cada punto según su peso, diferenciación por colores por clúster y visualización destacada de los centroides ponderados.

---

## 🛠️ Stack Tecnológico

| Capa | Tecnologías |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, OpenLayers, OpenStreetMap, GeoJSON |
| **Backend** | Node.js, NestJS, TypeORM, TypeScript |
| **Base de Datos** | PostgreSQL + **PostGIS** |
| **Testing** | Jest, `@nestjs/testing` |
| **Cloud & Deploy** | Neon (Serverless Postgres + PostGIS), Render (Web Service & Static Site) |

---

## 🏗️ Arquitectura del Proyecto
```text
├── backend/                  # API REST en NestJS + TypeORM
│   └── src/
│       └── spatial/
│           ├── entities/     # Entidades espaciales (StudyArea, DataPoint)
│           ├── spatial.controller.ts
│           ├── spatial.service.ts        # Consultas PostGIS + Algoritmo Weighted K-Means
│           ├── spatial.service.spec.ts   # Pruebas unitarias con mocks de TypeORM
│           └── spatial.module.ts
└── frontend/                 # Página única en React + OpenLayers
    └── src/
        └── App.tsx           # Mapa interactivo y flujo en 3 pasos
```
---

## 🚀 Instalación y Ejecución Local

### Requisitos previos
* Node.js (v18 o superior)
* PostgreSQL con la extensión **PostGIS** habilitada (`CREATE EXTENSION IF NOT EXISTS postgis;`)

### 1. Configurar el Backend

a. Accede al directorio del servidor e instala las dependencias:
   ```bash
   cd backend
   npm install
   ```

b. Crea un archivo `.env` dentro de `backend/` con tus credenciales de base de datos:
   ```env
   DB_HOST=localhost
   DB_PORT=5432
   DB_USER=poner_user
   DB_PASS=poner_password
   DB_NAME=kmeans_db
   FRONTEND_URL=http://localhost:5173
   ```

c. Inicia el servidor en modo desarrollo:
   ```bash
   npm run start:dev
   ```

### 2. Configurar el Frontend

a. En otra terminal, accede al directorio del cliente e instala las dependencias:
   ```bash
   cd frontend
   npm install
   ```

b. Crea un archivo `.env` dentro de `frontend/` apuntando a la URL de tu API:
   ```env
   VITE_API_URL=http://localhost:3000
   ```

c. Inicia la interfaz web en modo desarrollo:
   ```bash
   npm run dev
  ```

---

## 🧪 Pruebas Unitarias (Testing)

El backend cuenta con solo algunas **pruebas unitarias** automatizadas implementadas con **Jest** y `@nestjs/testing`, son para mostrar que los test son rápidos, deterministas y no dependen de una instancia activa de **PostgreSQL / PostGIS**. Se utiliza un enfoque de *mocking* sobre los servicios y repositorios de TypeORM (`StudyArea` y `DataPoint`).

---

### ¿Qué se valida?

#### `1) SpatialController` (`spatial.controller.spec.ts`)
- **a. Nombre por defecto en `createArea`:** Verifica que, si no se envía un nombre en el cuerpo de la petición, se asigne automáticamente `"Zona 1"`.
- **b. Cantidad por defecto en `seedPoints`:** Comprueba que, al omitir el parámetro de cantidad, se generen `150` puntos por defecto y se parsee correctamente el `id` del área a número.
- **c. Clústeres por defecto en `getKMeans`:** Valida que, si no se especifica el valor de `k`, el algoritmo se ejecute con `k = 4` por defecto.

#### `2) SpatialService` (`spatial.service.spec.ts`)
- **a. Instanciación del servicio:** Verifica que `SpatialService` se compile e inyecte correctamente dentro del módulo de pruebas de NestJS.
- **b. Persistencia y limpieza en `createStudyArea`:** Comprueba la ejecución previa de `TRUNCATE TABLE` y el guardado correcto del polígono GeoJSON en el repositorio.
- **c. Validación de formato y límite en `seedRandomPointsInArea`:** Asegura que la salida cumpla con el estándar GeoJSON `FeatureCollection` y que el máximo de puntos solicitados se acote estrictamente a **500** por seguridad y rendimiento.
- **d. Manejo de áreas vacías en `runKMeans`:** Verifica que se retorne un `FeatureCollection` vacío (`features: []`) cuando no existen puntos registrados dentro del área de estudio.
- **e. Agrupación y cálculo de centroides en `runKMeans`:** Valida la agrupación de puntos en coordenadas métricas proyectadas (UTM), el cálculo de centroides ponderados y su reconversión a coordenadas geográficas.
- **f. Validación de SRID en `runKMeans`:** Verifica que se lance una excepción si el SRID proyectado devuelto por PostGIS no es un entero positivo válido.

---

Primero, ingresa al directorio del backend:

```bash
cd backend
```

Luego, ejecuta el comando según lo que necesites:

```bash
# Ejecutar toda la suite de pruebas unitarias
npm run test

# Ejecutar las pruebas en modo observación (watch)
npm run test:watch

# Generar el reporte de cobertura (coverage)
npm run test:cov
```

---

## 👨‍💻 

**Cristian González P.**  
*Desarrollador Full-Stack | Sistemas de Información Geográfica (GIS)*
