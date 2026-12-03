const logger = require('../../infrastructure/logging/logger');
const AppError = require('../../domain/errors/AppError');

/**
 * Manejo Global de Excepciones + Envelope Pattern (RNF-08).
 *
 * Convierte cualquier error que llegue por next(err) en una respuesta JSON
 * estandarizada, diferenciando la categoría del fallo:
 *   - validation      -> 400
 *   - domain           -> 400 / 404 / 409
 *   - auth             -> 401 / 403
 *   - infrastructure   -> 500
 *
 * El cuerpo conserva los campos `error` (string) y `errors` (array) que ya
 * consume el frontend, y agrega los campos del envelope (success, code, type,
 * correlationId) sin romper a los clientes existentes.
 */

// Errores de dominio existentes mapeados por su `name`.
const BY_NAME = {
  ValidationError: { status: 400, code: 'VALIDATION_ERROR', type: 'validation' },
  NotFoundError: { status: 404, code: 'NOT_FOUND', type: 'domain' },
  ConflictError: { status: 409, code: 'CONFLICT', type: 'domain' },
  ForbiddenError: { status: 403, code: 'FORBIDDEN', type: 'auth' },
  UnauthorizedError: { status: 401, code: 'UNAUTHORIZED', type: 'auth' },
};

// Códigos de error de PostgreSQL que representan conflictos de dominio claros.
// Otras violaciones (check, not-null) se tratan como fallos no esperados (500),
// porque la validación de negocio ocurre antes en la capa de aplicación.
const BY_PG_CODE = {
  23505: { status: 409, code: 'DUPLICATE', type: 'domain' },
  23503: { status: 409, code: 'FK_CONSTRAINT', type: 'domain' },
};

const typeForStatus = (status) => {
  if (status === 400) return 'validation';
  if (status === 401 || status === 403) return 'auth';
  if (status >= 500) return 'infrastructure';
  return 'domain';
};

const classify = (err) => {
  if (err instanceof AppError) {
    return { status: err.status, code: err.code, type: err.type, details: err.details };
  }
  if (BY_NAME[err.name]) {
    return { ...BY_NAME[err.name], details: err.details };
  }
  if (err.code && BY_PG_CODE[err.code]) {
    return BY_PG_CODE[err.code];
  }
  if (Number.isInteger(err.status) && err.status >= 400 && err.status < 600) {
    return { status: err.status, code: err.code || 'ERROR', type: typeForStatus(err.status) };
  }
  return { status: 500, code: 'INTERNAL_ERROR', type: 'infrastructure' };
};

// eslint-disable-next-line no-unused-vars -- Express identifica el handler de errores por su aridad (4 args).
const errorHandler = (err, req, res, next) => {
  const { status, code, type, details } = classify(err);
  const correlationId = req.correlationId;

  // 5xx: fallo no esperado -> se registra con stack. 4xx: se registra como advertencia.
  const logMeta = { correlationId, code, type, status, method: req.method, path: req.originalUrl };
  if (status >= 500) {
    logger.error('unhandled_error', { ...logMeta, message: err.message, stack: err.stack });
  } else {
    logger.warn('handled_error', { ...logMeta, message: err.message });
  }

  // No se filtran detalles internos al cliente en errores 5xx.
  const publicMessage = status >= 500 ? 'Ocurrió un error interno. Intenta de nuevo más tarde.' : err.message;

  const body = {
    success: false,
    status: 'error',
    error: publicMessage, // compat: orders/products/catalog leen response.data.error
    message: publicMessage, // compat: addresses leen response.data.message
    code,
    type,
    correlationId,
  };
  if (Array.isArray(details) && details.length) body.errors = details; // compat: catalog lee response.data.errors

  res.status(status).json(body);
};

module.exports = errorHandler;
