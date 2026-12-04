const AppError = require('../../domain/errors/AppError');

/**
 * Captura cualquier ruta inexistente y la convierte en un error 404 de dominio
 * para que el manejador global responda con el envelope estandarizado.
 */
const notFound = (req, _res, next) => {
  next(new AppError(`Ruta no encontrada: ${req.method} ${req.originalUrl}`, {
    status: 404,
    code: 'ROUTE_NOT_FOUND',
    type: 'domain',
  }));
};

module.exports = notFound;
