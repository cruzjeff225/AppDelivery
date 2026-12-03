import { useEffect, useRef } from 'react';
import { connectSocket } from '../../../services/socket';

const ORDER_EVENTS = ['order.created', 'order.status-changed', 'order.assigned'];

/**
 * Suscribe la vista a los eventos de pedidos en tiempo real (Cómputo III) y ejecuta
 * `onEvent` cuando llega uno (normalmente, recargar la lista). Mantiene una única
 * conexión WebSocket compartida; si no hay sesión, no hace nada.
 */
export function useOrderEvents(onEvent) {
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    const socket = connectSocket();
    if (!socket) return undefined;
    const listener = (payload) => handlerRef.current && handlerRef.current(payload);
    ORDER_EVENTS.forEach((event) => socket.on(event, listener));
    return () => ORDER_EVENTS.forEach((event) => socket.off(event, listener));
  }, []);
}
