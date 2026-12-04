const { Server } = require('socket.io');
const crypto = require('crypto');
const jwtService = require('../security/jwt.service');
const logger = require('../logging/logger');
const events = require('./event-bus');

/**
 * Servidor de tiempo real (WebSocket) - Cómputo III.
 *
 * Adapta los eventos de dominio publicados en el event-bus hacia los clientes
 * conectados, manteniendo la sincronización en vivo entre los 3 roles:
 *   - Sala 'staff'     -> administradores y repartidores (ven todos los pedidos).
 *   - Sala 'user:<id>' -> cada cliente recibe solo los eventos de sus pedidos (RF-07).
 *
 * La conexión se autentica con el mismo JWT del backend y propaga el
 * correlationId para trazabilidad de extremo a extremo (observabilidad).
 */
const STAFF_ROOM = 'staff';
const userRoom = (id) => `user:${id}`;

let io = null;

const init = (httpServer, { corsOrigin = '*' } = {}) => {
  io = new Server(httpServer, {
    cors: { origin: corsOrigin, methods: ['GET', 'POST'], credentials: true },
  });

  // Autenticación del handshake: token JWT en auth.token o cabecera Authorization.
  io.use((socket, next) => {
    const auth = socket.handshake.auth || {};
    const header = socket.handshake.headers.authorization;
    const token = auth.token || (header && header.startsWith('Bearer ') ? header.slice(7) : null);
    try {
      const payload = jwtService.verify(token);
      socket.user = { id: payload.id, role: payload.role };
      socket.correlationId = auth.correlationId || socket.handshake.headers['x-correlation-id'] || crypto.randomUUID();
      return next();
    } catch {
      return next(new Error('No autorizado: token inválido o ausente.'));
    }
  });

  io.on('connection', (socket) => {
    const { id, role } = socket.user;
    if (role === 'admin' || role === 'delivery') socket.join(STAFF_ROOM);
    socket.join(userRoom(id));
    logger.info('ws_connected', { correlationId: socket.correlationId, userId: id, role });
    socket.on('disconnect', (reason) =>
      logger.info('ws_disconnected', { userId: id, role, reason })
    );
  });

  // Puente: cada evento de dominio se reenvía a la sala del personal y, si aplica,
  // a la sala del cliente dueño del pedido.
  const forward = (clientEvent) => (payload) => {
    io.to(STAFF_ROOM).emit(clientEvent, payload);
    if (payload.ownerId) io.to(userRoom(payload.ownerId)).emit(clientEvent, payload);
    logger.info('ws_broadcast', { correlationId: payload.correlationId, event: clientEvent });
  };

  events.subscribe(events.EVENTS.ORDER_CREATED, forward('order.created'));
  events.subscribe(events.EVENTS.ORDER_STATUS_CHANGED, forward('order.status-changed'));
  events.subscribe(events.EVENTS.ORDER_ASSIGNED, forward('order.assigned'));

  return io;
};

const getIO = () => io;

module.exports = { init, getIO };
