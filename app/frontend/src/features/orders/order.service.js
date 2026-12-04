import api from '../../services/api';

export async function createOrder(addressId, items, key) {
  const { data } = await api.post('/orders', {
    address_id: Number(addressId),
    items: items.map((item) => ({ product_id: Number(item.id), quantity: item.quantity })),
  }, { headers: { 'Idempotency-Key': key } });
  return data.order;
}

// status: undefined = pedidos en curso, 'ALL' = todos, o una lista de estados separada por comas.
export async function getOrders(status) {
  const { data } = await api.get('/orders', { params: status ? { status } : {} });
  return data;
}

export async function getMyOrders() {
  const { data } = await api.get('/orders/mine');
  return data;
}

export async function getOrder(id) {
  const { data } = await api.get(`/orders/${id}`);
  return data;
}

export async function updateOrderStatus(id, status) {
  const { data } = await api.patch(`/orders/${id}/status`, { status });
  return data;
}

// RF-12: repartidores activos disponibles para asignación (solo administrador).
export async function getCouriers() {
  const { data } = await api.get('/orders/couriers');
  return data;
}

// RF-12: el administrador vincula una orden lista para despacho a un repartidor.
export async function assignCourier(id, deliveryUserId) {
  const { data } = await api.patch(`/orders/${id}/assign`, { deliveryUserId: Number(deliveryUserId) });
  return data;
}

// RF-13: métricas del dashboard administrativo (ventas diarias, productos populares, totales).
export async function getOrderStats() {
  const { data } = await api.get('/orders/stats');
  return data;
}
