const database = require('../config/database.config');

/**
 * Fija el usuario que actúa para la transacción en curso. Los triggers de auditoría
 * (migración 010) lo leen para registrar quién hizo cada cambio.
 */
const setActor = (client, actorId) => (
  Number.isInteger(Number(actorId))
    ? client.query("SELECT set_config('app.user_id', $1, true)", [String(actorId)])
    : Promise.resolve()
);

/** Ejecuta `work(client)` en una transacción atribuida a `actorId`. */
const withActor = async (actorId, work) => {
  const client = await database.getClient();
  try {
    await client.query('BEGIN');
    await setActor(client, actorId);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/** Una consulta de escritura atribuida a `actorId`; sin actor, se ejecuta directamente. */
const queryAs = (actorId, text, params) => (
  actorId == null
    ? database.query(text, params)
    : withActor(actorId, (client) => client.query(text, params))
);

module.exports = { setActor, withActor, queryAs };
