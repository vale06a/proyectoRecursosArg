require('dotenv').config({ quiet: true });
const path = require('path');
const express = require('express');
const cors = require('cors');
const compression = require('compression');
const deforestacionRouter = require('./routes/deforestacion');
const hidrocarburosRouter = require('./routes/hidrocarburos');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(compression());
app.use(express.json());

app.get('/api', (req, res) => {
  res.json({ status: 'ok', mensaje: 'API Mapa Deforestacion Argentina' });
});

app.use('/api', deforestacionRouter);
app.use('/api', hidrocarburosRouter);

// Sirve el build de React (frontend/dist, generado con \`npm run build\` en
// frontend/ -> ver package.json de la raiz, que corre ese build antes de
// arrancar el server) -> backend y frontend quedan en el MISMO origen/URL en
// produccion (pedido de Valentina: un solo link, sin servidor separado para
// el frontend). Rutas /api/* ya quedaron resueltas arriba por los routers;
// cualquier otra ruta GET devuelve index.html para que las rutas de React
// (si las hubiera) y el refresh de la pagina sigan funcionando.
const FRONTEND_DIST = path.join(__dirname, '..', '..', 'frontend', 'dist');
app.use(express.static(FRONTEND_DIST));
app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});
