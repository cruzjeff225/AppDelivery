const express = require('express');
const cors = require('cors');
const path = require('path');

const correlationId = require('./adapters/middlewares/correlation-id.middleware');
const requestLogger = require('./adapters/middlewares/request-logger.middleware');
const notFound = require('./adapters/middlewares/not-found.middleware');
const errorHandler = require('./adapters/middlewares/error-handler.middleware');
const database = require('./infrastructure/config/database.config');

const authRoutes = require('./adapters/routes/auth.routes');
const userRoutes = require('./adapters/routes/user.routes');
const addressRoutes = require('./adapters/routes/address.routes');
const categoryRoutes = require('./adapters/routes/category.routes');
const productRoutes = require('./adapters/routes/product.routes');
const stockRoutes = require('./adapters/routes/stock.routes');
const locationRoutes = require('./adapters/routes/location.routes');

const app = express();

// Middlewares globales
app.use(cors({ exposedHeaders: ['x-correlation-id'] }));
app.use(express.json());
app.use(correlationId); // Propaga x-correlation-id (observabilidad)
app.use(requestLogger); // Log de acceso estructurado en JSON

// Servir archivos estáticos subidos (imágenes de productos)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// --- Sondas de salud (observabilidad - Cómputo III) ---
// Liveness: el proceso está vivo (no comprueba dependencias).
app.get(['/health', '/health/live'], (req, res) =>
  res.json({ status: 'ok', service: 'AppDelivery Backend', check: 'liveness' })
);
// Readiness: listo para recibir tráfico (comprueba la base de datos).
app.get('/health/ready', async (req, res) => {
  try {
    await database.query('SELECT 1');
    res.json({ status: 'ok', service: 'AppDelivery Backend', check: 'readiness', database: 'up' });
  } catch {
    res.status(503).json({ status: 'error', check: 'readiness', database: 'down' });
  }
});

// Registro de módulos API
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/addresses', addressRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/stock', stockRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/orders', require('./adapters/routes/order.routes'));

// Ruta inexistente -> 404 con envelope estandarizado.
app.use(notFound);
// Manejo global de excepciones + Envelope Pattern (RNF-08). Debe ir al final.
app.use(errorHandler);

module.exports = app;
