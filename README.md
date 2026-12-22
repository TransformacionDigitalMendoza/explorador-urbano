# Explorador Urbano (React + MapLibre GL JS)

    npm install
    npm run dev

Requiere Node 20+. Estado: Pasos 1-3 (base, mapa 3D y capa de datos ArcGIS).

> Si npm da error de "native binding", borrá node_modules y package-lock.json y corré npm install de nuevo.

Nota: Vite fijado en v6 para funcionar con Node 20.x / 22.x (incluido 22.11).

## Publicación en GitHub Pages

En Settings → Pages, elegir GitHub Actions como fuente de publicación.
El workflow .github/workflows/deploy.yml compila y publica al actualizar main, al ejecutarlo manualmente y una vez al día. La planilla de Apps Script conserva su frecuencia de sincronización propia (48 h).

Agregar los secretos de repositorio ALQUILERES_FEED_URL y ALQUILERES_FEED_TOKEN en Settings → Secrets and variables → Actions. Usar los mismos valores de .env.local del entorno de desarrollo, sin copiarlos al repositorio.
Sin secretos, se publica el sitio sin la instantánea de alquileres. Con secretos, se publica exclusivamente el JSON filtrado de propiedades de Capital; el feed de origen y su token nunca pasan al frontend.
Si la generación falla, el despliegue se detiene para no sustituir datos por una respuesta incorrecta.
La consulta local sigue funcionando mediante el proxy de Vite. La versión publicada usa public/api/alquileres.json generado durante el workflow.
Los datos de ofertas publicados en Pages son públicos.

Para desarrollo: npm ci, npm run dev.
