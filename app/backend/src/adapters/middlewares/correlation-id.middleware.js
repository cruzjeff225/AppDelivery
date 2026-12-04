const crypto = require('crypto');

/**
 * Propagación de Correlation ID (observabilidad - Cómputo III).
 *
 * Toma el identificador de correlación entrante de la cabecera `x-correlation-id`
 * (si el cliente o un gateway ya lo envió) o genera uno nuevo. Lo deja disponible
 * en `req.correlationId` y lo devuelve en la respuesta para que el cliente pueda
 * encadenar la traza de extremo a extremo.
 */
const HEADER = 'x-correlation-id';
const VALID = /^[a-zA-Z0-9._-]{8,128}$/;

const correlationId = (req, res, next) => {
  const incoming = req.get(HEADER);
  const id = incoming && VALID.test(incoming) ? incoming : crypto.randomUUID();
  req.correlationId = id;
  res.setHeader(HEADER, id);
  next();
};

module.exports = correlationId;
