const stockRepo  = require('../../infrastructure/repositories/stock.repository');
const { validate } = require('../validators/stock.validator');
const asyncHandler = require('../middlewares/async-handler');
const ValidationError = require('../../domain/errors/ValidationError');
const NotFoundError = require('../../domain/errors/NotFoundError');

const getByProduct = async (req, res) => {
  const lots = await stockRepo.findByProduct(req.params.product_id);
  res.json(lots);
};

const getTotal = async (req, res) => {
  const total = await stockRepo.getTotalByProduct(req.params.product_id);
  res.json({ product_id: Number(req.params.product_id), total_stock: total });
};

const addLot = async (req, res) => {
  const errors = validate(req.body);
  if (errors.length) throw new ValidationError(errors);

  try {
    const lot = await stockRepo.create({ ...req.body, product_id: req.params.product_id }, req.user.id);
    res.status(201).json(lot);
  } catch (err) {
    if (err.code === '23503') throw new NotFoundError('Producto no encontrado');
    throw err;
  }
};

const removeLot = async (req, res) => {
  const lot = await stockRepo.remove(req.params.lot_id, req.user.id);
  if (!lot) throw new NotFoundError('Lote no encontrado');
  res.json({ message: 'Lote eliminado', lot });
};

module.exports = {
  getByProduct: asyncHandler(getByProduct),
  getTotal: asyncHandler(getTotal),
  addLot: asyncHandler(addLot),
  removeLot: asyncHandler(removeLot),
};
