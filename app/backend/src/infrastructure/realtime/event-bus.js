const { EventEmitter } = require('events');
const crypto = require('crypto');

/**
 * Bus de eventos de dominio en proceso. La capa de aplicación publica aquí sin
 * conocer el transporte (WebSocket, colas, etc.); los adaptadores de salida
 * (p. ej. el servidor de sockets) se suscriben. Mantiene desacoplada la lógica
 * de negocio de la infraestructura de tiempo real (Arquitectura Limpia).
 *
 * A cada evento se le adjunta un correlationId para trazabilidad de extremo a
 * extremo (observabilidad - Cómputo III).
 */
const emitter = new EventEmitter();
emitter.setMaxListeners(50);

const publish = (type, payload = {}, correlationId = crypto.randomUUID()) => {
  emitter.emit(type, { type, correlationId, at: new Date().toISOString(), ...payload });
};

const subscribe = (type, handler) => {
  emitter.on(type, handler);
  return () => emitter.off(type, handler);
};

// Tipos de evento publicados por el dominio.
const EVENTS = Object.freeze({
  ORDER_CREATED: 'order.created',
  ORDER_STATUS_CHANGED: 'order.status-changed',
  ORDER_ASSIGNED: 'order.assigned',
});

module.exports = { publish, subscribe, EVENTS };
