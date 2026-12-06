const bcrypt = require('bcrypt');
const userRepo = require('../../infrastructure/repositories/user.repository');
const { validate } = require('../validators/register.validator');
const asyncHandler = require('../middlewares/async-handler');
const ValidationError = require('../../domain/errors/ValidationError');
const NotFoundError = require('../../domain/errors/NotFoundError');
const ConflictError = require('../../domain/errors/ConflictError');

const SALT_ROUNDS = 10;

const getAll = async (req, res) => {
  const users = await userRepo.findAll();
  return res.json(users);
};

const getById = async (req, res) => {
  const user = await userRepo.findById(req.params.id);
  if (!user) throw new NotFoundError('Usuario no encontrado');
  return res.json(user);
};

const create = async (req, res) => {
  const errors = validate(req.body);
  if (errors.length) throw new ValidationError(errors);

  const { name, email, phone, password, role } = req.body;
  const existing = await userRepo.findByEmail(email);
  if (existing) throw new ConflictError('El correo electrónico ya está registrado.');

  const hashed = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await userRepo.create({ name, email, phone, password: hashed, role }, req.user.id);
  return res.status(201).json(user);
};

const update = async (req, res) => {
  const { id } = req.params;
  const { name, email, phone, role, password } = req.body;

  if (!name || !email) {
    throw new ValidationError('Nombre y correo electrónico son requeridos');
  }

  const existing = await userRepo.findById(id);
  if (!existing) throw new NotFoundError('Usuario no encontrado');

  let hashedPassword = null;
  if (password && password.trim().length >= 8) {
    hashedPassword = await bcrypt.hash(password, SALT_ROUNDS);
  }

  const updatedUser = await userRepo.update(id, {
    name,
    email,
    phone,
    role: role || existing.role,
    password: hashedPassword,
  }, req.user.id);

  return res.json(updatedUser);
};

const remove = async (req, res) => {
  const removed = await userRepo.remove(req.params.id, req.user.id);
  if (!removed) throw new NotFoundError('Usuario no encontrado');
  return res.json({ message: 'Usuario eliminado correctamente', id: req.params.id });
};

module.exports = {
  getAll: asyncHandler(getAll),
  getById: asyncHandler(getById),
  create: asyncHandler(create),
  update: asyncHandler(update),
  remove: asyncHandler(remove),
};
