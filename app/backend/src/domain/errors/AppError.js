/**
 * Error base de la aplicación. Permite declarar errores con un código HTTP,
 * un código simbólico y una categoría (type) para el Envelope Pattern:
 *   - validation   -> 400
 *   - domain       -> 400 / 404 / 409
 *   - auth         -> 401 / 403
 *   - infrastructure -> 500
 *
 * `isOperational` distingue errores esperados (de negocio) de fallos no
 * controlados, que deben registrarse con nivel error.
 */
class AppError extends Error {
  constructor(message, { status = 500, code = 'INTERNAL_ERROR', type = 'infrastructure', details = undefined } = {}) {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.type = type;
    this.details = details;
    this.isOperational = true;
  }
}

module.exports = AppError;
