const orderRepository = require('../../infrastructure/repositories/order.repository');
const events = require('../../infrastructure/realtime/event-bus');

/**
 * Caso de Uso: Crear un pedido (RF-04 / RF-06).
 * Orquesta la creación transaccional del pedido (cabecera, detalle, IVA y descuento
 * de inventario) delegando la persistencia atómica al repositorio, y publica el
 * evento de dominio para notificar a los paneles en tiempo real.
 */
class CreateOrderUseCase {
  async execute(userId, idempotencyKey, input) {
    const result = await orderRepository.create(userId, idempotencyKey, input);
    // Solo se notifica cuando el pedido es nuevo (no en un reintento idempotente).
    if (!result.replayed) {
      events.publish('order.created', { order: result.order, ownerId: userId });
    }
    return result;
  }
}

module.exports = new CreateOrderUseCase();
