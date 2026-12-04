const AppError = require('./AppError');

/**
 * Error de validación de entrada (HTTP 400). `details` es el arreglo de mensajes
 * de validación (compatibilidad con el campo `errors` que consume el frontend).
 */
class ValidationError extends AppError {
  constructor(details, message = 'Datos de entrada inválidos.') {
    const list = Array.isArray(details) ? details : [details];
    super(list[0] || message, { status: 400, code: 'VALIDATION_ERROR', type: 'validation', details: list });
  }
}

module.exports = ValidationError;
