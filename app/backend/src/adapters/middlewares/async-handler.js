/**
 * Envuelve un manejador de ruta asíncrono para que cualquier excepción (o promesa
 * rechazada) se delegue automáticamente al middleware global de errores vía next(err).
 * Evita repetir try/catch en cada controlador.
 */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = asyncHandler;
