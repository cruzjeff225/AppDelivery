const registerUserUseCase = require('../../application/use-cases/register-user.use-case');
const loginUserUseCase = require('../../application/use-cases/login-user.use-case');
const asyncHandler = require('../middlewares/async-handler');
const ValidationError = require('../../domain/errors/ValidationError');
const { validate } = require('../validators/register.validator');
const { validate: validateLogin } = require('../validators/login.validator');

/**
 * Controlador de Presentación para Autenticación.
 * Traduce peticiones HTTP (req, res) a invocaciones de Casos de Uso.
 * Los errores se delegan al manejador global de excepciones (Envelope Pattern).
 */
const register = async (req, res) => {
  const errors = validate(req.body);
  if (errors.length) throw new ValidationError(errors);

  const { name, email, phone, password } = req.body;
  const user = await registerUserUseCase.execute({ name, email, phone, password });
  return res.status(201).json({ message: 'Usuario registrado exitosamente', user });
};

const login = async (req, res) => {
  const errors = validateLogin(req.body);
  if (errors.length) throw new ValidationError(errors);

  const { email, password } = req.body;
  const result = await loginUserUseCase.execute({ email, password });
  return res.json(result);
};

module.exports = {
  register: asyncHandler(register),
  login: asyncHandler(login),
};
