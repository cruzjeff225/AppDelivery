const router = require('express').Router();
const authenticateJwt = require('../middlewares/authenticate-jwt.middleware');
const authorizeRole = require('../middlewares/authorize-role.middleware');
const asyncHandler = require('../middlewares/async-handler');
const validateOrder = require('../validators/order.validator');
const { validateOrderId, validateStatusChange, validateStatusFilter, validateAssignment } = require('../validators/order-status.validator');
const createOrder = require('../../application/use-cases/create-order.use-case');
const listOrders = require('../../application/use-cases/list-orders.use-case');
const listMyOrders = require('../../application/use-cases/list-my-orders.use-case');
const getOrder = require('../../application/use-cases/get-order.use-case');
const updateOrderStatus = require('../../application/use-cases/update-order-status.use-case');
const assignDelivery = require('../../application/use-cases/assign-delivery.use-case');
const listCouriers = require('../../application/use-cases/list-couriers.use-case');
const orderStats = require('../../application/use-cases/order-stats.use-case');

// Solo el cliente compra: evita que quien aprueba pedidos (admin/repartidor) también los genere.
router.post('/', authenticateJwt, authorizeRole('customer'), validateOrder, asyncHandler(async (req, res) => {
  const result = await createOrder.execute(req.user.id, req.orderKey, req.orderInput);
  return res.status(result.replayed ? 200 : 201).json(result);
}));

// Mis pedidos: el cliente ve los suyos.
router.get('/mine', authenticateJwt, authorizeRole('customer'), asyncHandler(async (req, res) => {
  return res.json(await listMyOrders.execute(req.user));
}));

// Repartidores activos para asignación (RF-12). Debe ir antes de '/:id' para no colisionar.
router.get('/couriers', authenticateJwt, authorizeRole('admin'), asyncHandler(async (req, res) => {
  return res.json(await listCouriers.execute());
}));

// Dashboard estadístico (RF-13): solo administrador. Antes de '/:id' para no colisionar.
router.get('/stats', authenticateJwt, authorizeRole('admin'), asyncHandler(async (req, res) => {
  return res.json(await orderStats.execute());
}));

// La entidad decide la visibilidad: dueño, administrador o repartidor correspondiente.
router.get('/:id', authenticateJwt, validateOrderId, asyncHandler(async (req, res) => {
  return res.json(await getOrder.execute(req.orderId, req.user));
}));

// Panel de monitoreo (RF-10): solo administrador y repartidor.
router.use(authenticateJwt, authorizeRole('admin', 'delivery'));

router.get('/', validateStatusFilter, asyncHandler(async (req, res) => {
  const options = req.statusFilter === undefined ? {} : { statuses: req.statusFilter };
  return res.json(await listOrders.execute(req.user, options));
}));

router.patch('/:id/status', validateOrderId, validateStatusChange, asyncHandler(async (req, res) => {
  return res.json(await updateOrderStatus.execute(req.orderId, req.body.status, req.user));
}));

// Asignación de repartidor (RF-12): solo administrador.
router.patch('/:id/assign', authorizeRole('admin'), validateOrderId, validateAssignment, asyncHandler(async (req, res) => {
  return res.json(await assignDelivery.execute(req.orderId, req.deliveryUserId, req.user));
}));

module.exports = router;
