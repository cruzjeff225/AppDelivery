const AppError = require('../../domain/errors/AppError');

const authorizeRole = (...allowedRoles) => (req, res, next) => {
  if (!req.user || !allowedRoles.includes(req.user.role)) {
    return next(new AppError('No tienes permisos para realizar esta acción', {
      status: 403,
      code: 'FORBIDDEN',
      type: 'auth',
    }));
  }
  next();
};

module.exports = authorizeRole;
