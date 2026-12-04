/**
 * Logger estructurado en JSON (observabilidad - Cómputo III).
 *
 * Emite una línea JSON por evento con un formato estandarizado, apto para ser
 * ingerido por agregadores de logs (Datadog, Loki, CloudWatch, etc.):
 *   { "ts": ISO8601, "level": "info", "msg": "...", "correlationId": "...", ...meta }
 *
 * Niveles soportados (de menor a mayor severidad): debug < info < warn < error.
 * El nivel mínimo se controla con la variable de entorno LOG_LEVEL (default: info).
 */
const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };

const configuredLevel = LEVELS[(process.env.LOG_LEVEL || 'info').toLowerCase()] || LEVELS.info;

const write = (level, msg, meta = {}) => {
  if (LEVELS[level] < configuredLevel) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg,
    ...meta,
  };
  const line = JSON.stringify(entry);
  // Los errores van a stderr; el resto a stdout.
  if (level === 'error') process.stderr.write(`${line}\n`);
  else process.stdout.write(`${line}\n`);
};

module.exports = {
  debug: (msg, meta) => write('debug', msg, meta),
  info: (msg, meta) => write('info', msg, meta),
  warn: (msg, meta) => write('warn', msg, meta),
  error: (msg, meta) => write('error', msg, meta),
};
