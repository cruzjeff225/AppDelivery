import { io } from 'socket.io-client';

/**
 * Cliente de tiempo real (WebSocket) - Cómputo III.
 * Mantiene una única conexión socket.io autenticada con el JWT del usuario.
 * La URL del WebSocket se deriva de la del API (mismo origen, sin el sufijo /api).
 */
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const SOCKET_URL = API_URL.replace(/\/api\/?$/, '');

let socket = null;

export function connectSocket() {
  const token = localStorage.getItem('token');
  if (!token) return null;
  if (socket && socket.connected) return socket;

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
  });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
