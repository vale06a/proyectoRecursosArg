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

  // Precalienta el cache del universo de departamentos (completarConCeros)
  // una sola vez al arrancar, en vez de dejar que lo pague el primer pedido
  // real de un usuario -> lee y parsea los 24 anios de forma sincronica, asi
  // que conviene que ese bache pase una sola vez de forma controlada aca
  // (ver 2.1 de la revision general). Si por algun motivo falla, se loguea
  // pero no se cae el server: el primer pedido que lo necesite simplemente
  // lo calcula en el momento, como pasaba antes de este cambio.
  try {
    deforestacionRouter.precalentarUniversoDepartamentos();
  } catch (err) {
    console.error('No se pudo precalentar el universo de departamentos:', err.message);
  }
});
