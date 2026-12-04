require('dotenv').config();
const http = require('http');
const app = require('./app');
const { init: initRealtime } = require('./infrastructure/realtime/socket-server');
const logger = require('./infrastructure/logging/logger');

const PORT = process.env.PORT || 4000;

// Servidor HTTP compartido por Express y el servidor de sockets (tiempo real).
const server = http.createServer(app);
initRealtime(server, { corsOrigin: process.env.CLIENT_ORIGIN || '*' });

server.listen(PORT, () => logger.info('server_started', { port: Number(PORT) }));
