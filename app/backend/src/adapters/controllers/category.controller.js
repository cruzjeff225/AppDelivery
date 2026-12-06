const categoryRepo = require('../../infrastructure/repositories/category.repository');
const { validate }  = require('../validators/category.validator');
const asyncHandler = require('../middlewares/async-handler');
const ValidationError = require('../../domain/errors/ValidationError');
const NotFoundError = require('../../domain/errors/NotFoundError');
const ConflictError = require('../../domain/errors/ConflictError');

const getAll = async (_req, res) => {
  const categories = await categoryRepo.findAll();
  res.json(categories);
};

const getById = async (req, res) => {
  const category = await categoryRepo.findById(req.params.id);
  if (!category) throw new NotFoundError('Categoría no encontrada');
  res.json(category);
};

const create = async (req, res) => {
  const errors = validate(req.body);
  if (errors.length) throw new ValidationError(errors);

  try {
    const category = await categoryRepo.create(req.body, req.user.id);
    res.status(201).json(category);
  } catch (err) {
    if (err.code === '23505') throw new ConflictError('Ya existe una categoría con ese nombre');
    throw err;
  }
};

const update = async (req, res) => {
  const errors = validate(req.body, { partial: true });
  if (errors.length) throw new ValidationError(errors);

  try {
    const category = await categoryRepo.update(req.params.id, req.body, req.user.id);
    if (!category) throw new NotFoundError('Categoría no encontrada');
    res.json(category);
  } catch (err) {
    if (err.code === '23505') throw new ConflictError('Ya existe una categoría con ese nombre');
    throw err;
  }
};

const remove = async (req, res) => {
  try {
    const category = await categoryRepo.remove(req.params.id, req.user.id);
    if (!category) throw new NotFoundError('Categoría no encontrada');
    res.json({ message: 'Categoría eliminada', category });
  } catch (err) {
    if (err.code === '23503') throw new ConflictError('No se puede eliminar: la categoría tiene productos asociados');
    throw err;
  }
};

module.exports = {
  getAll: asyncHandler(getAll),
  getById: asyncHandler(getById),
  create: asyncHandler(create),
  update: asyncHandler(update),
  remove: asyncHandler(remove),
};
