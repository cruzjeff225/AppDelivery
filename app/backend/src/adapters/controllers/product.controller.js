const productRepo = require('../../infrastructure/repositories/product.repository');
const { validate }  = require('../validators/product.validator');
const asyncHandler = require('../middlewares/async-handler');
const ValidationError = require('../../domain/errors/ValidationError');
const NotFoundError = require('../../domain/errors/NotFoundError');

const getAll = async (req, res) => {
  const { category_id } = req.query;
  const products = await productRepo.findAll(category_id || null);
  res.json(products);
};

const getById = async (req, res) => {
  const product = await productRepo.findById(req.params.id);
  if (!product) throw new NotFoundError('Producto no encontrado');
  res.json(product);
};

const create = async (req, res) => {
  const errors = validate(req.body);
  if (errors.length) throw new ValidationError(errors);

  const image_path = req.file ? req.file.filename : null;
  const product = await productRepo.create({ ...req.body, image_path }, req.user.id);
  res.status(201).json(product);
};

const update = async (req, res) => {
  const errors = validate(req.body, { partial: true });
  if (errors.length) throw new ValidationError(errors);

  const image_path = req.file ? req.file.filename : undefined;
  const data = image_path ? { ...req.body, image_path } : req.body;
  const product = await productRepo.update(req.params.id, data, req.user.id);
  if (!product) throw new NotFoundError('Producto no encontrado');
  res.json(product);
};

const remove = async (req, res) => {
  const product = await productRepo.remove(req.params.id, req.user.id);
  if (!product) throw new NotFoundError('Producto no encontrado');
  res.json({ message: 'Producto eliminado', product });
};

module.exports = {
  getAll: asyncHandler(getAll),
  getById: asyncHandler(getById),
  create: asyncHandler(create),
  update: asyncHandler(update),
  remove: asyncHandler(remove),
};
