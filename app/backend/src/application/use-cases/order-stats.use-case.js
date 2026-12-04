const orderRepository = require('../../infrastructure/repositories/order.repository');

/**
 * Caso de Uso: Métricas del dashboard administrativo (RF-13).
 * Devuelve ventas diarias, productos populares y métricas clave calculadas en la
 * base de datos a partir de los pedidos reales.
 */
class OrderStatsUseCase {
  execute() {
    return orderRepository.stats();
  }
}

module.exports = new OrderStatsUseCase();
