const logger = require('../../infrastructure/logging/logger');

/**
 * Log de acceso estructurado (observabilidad - Cómputo III).
 * Registra una línea JSON por petición cuando la respuesta finaliza, con el
 * método, ruta, código de estado, duración y el correlationId para trazabilidad.
 */
const requestLogger = (req, res, next) => {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const meta = {
      correlationId: req.correlationId,
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      userId: req.user ? req.user.id : undefined,
    };
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    logger[level]('http_request', meta);
  });
  next();
};

module.exports = requestLogger;
