const NotFoundError = require('../../domain/errors/NotFoundError');
const orderRepository = require('../../infrastructure/repositories/order.repository');
const userRepository = require('../../infrastructure/repositories/user.repository');
const logger = require('../../infrastructure/logging/logger');
const events = require('../../infrastructure/realtime/event-bus');
const { toEntity } = require('./order-view');
const getOrderUseCase = require('./get-order.use-case');

/**
 * Caso de Uso: Asignar un repartidor a un pedido (RF-12).
 * El administrador vincula una orden lista para despacho a un repartidor activo.
 * La entidad Order valida el estado y el rol del actor; aquí se verifica que el
 * usuario destino sea realmente un repartidor y el repositorio persiste el vínculo.
 */
class AssignDeliveryUseCase {
  async execute(orderId, deliveryUserId, actor) {
    const courier = await userRepository.findById(deliveryUserId);
    if (!courier || courier.role !== 'delivery') {
      throw new NotFoundError('El repartidor indicado no existe o no tiene rol de repartidor.');
    }

    await orderRepository.assign(orderId, actor.id, (row) => {
      const order = row && toEntity(row);
      if (!order) throw new NotFoundError('El pedido no existe.');
      order.assignTo(deliveryUserId, actor); // valida estado y rol (dominio)
      return { deliveryUserId: order.deliveryUserId };
    });

    logger.info('order_assigned', { orderId, deliveryUserId, assignedBy: actor.id });
    const updated = await getOrderUseCase.execute(orderId, actor);
    events.publish('order.assigned', {
      order: updated,
      ownerId: updated.user_id,
      deliveryUserId,
      assignedBy: actor.id,
    });
    return updated;
  }
}

module.exports = new AssignDeliveryUseCase();
