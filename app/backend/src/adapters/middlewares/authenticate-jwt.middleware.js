const jwtService = require('../../infrastructure/security/jwt.service');
const AppError = require('../../domain/errors/AppError');

const unauthorized = (message) => new AppError(message, { status: 401, code: 'UNAUTHORIZED', type: 'auth' });

const authenticateJwt = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(unauthorized('No autorizado: token no proporcionado'));
  }

  const token = authHeader.split(' ')[1];

  try {
    const payload = jwtService.verify(token);
    req.user = { id: payload.id, role: payload.role, email: payload.email };
    next();
  } catch {
    return next(unauthorized('No autorizado: token inválido o expirado'));
  }
};

module.exports = authenticateJwt;
