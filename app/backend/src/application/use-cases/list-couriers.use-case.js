const userRepository = require('../../infrastructure/repositories/user.repository');

/**
 * Caso de Uso: Listar repartidores activos (apoya RF-12).
 * Devuelve los usuarios con rol 'delivery' para que el administrador elija a quién
 * asignar un pedido listo para despacho.
 */
class ListCouriersUseCase {
  async execute() {
    const couriers = await userRepository.findByRole('delivery');
    return couriers.map(({ id, name, phone }) => ({ id, name, phone }));
  }
}

module.exports = new ListCouriersUseCase();
