// Simulacro DRP: respalda Supabase (solo lectura) y lo restaura en un PostgreSQL local desechable.
// Uso:   node scripts/dr/simulacro.js        (requiere app/backend/.env y PostgreSQL cliente 17+; PG_BIN si no está en el PATH)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const backend = path.join(__dirname, '..', '..', 'app', 'backend');
const req = require('module').createRequire(path.join(backend, 'package.json'));
req('dotenv').config({ path: path.join(backend, '.env'), quiet: true });
const { Client } = req('pg');

const BIN = process.env.PG_BIN || '';
const DEST = process.env.BACKUP_DIR || path.join(os.homedir(), 'backups_appdelivery');
const WORK = fs.mkdtempSync(path.join(os.tmpdir(), 'drp-'));
const DATA = path.join(WORK, 'data');
const PORT = '55439';
const TABLES = ['users', 'departments', 'municipalities', 'categories', 'products', 'stock', 'addresses', 'orders', 'order_items', 'order_status_history'];

const url = new URL(process.env.DATABASE_URL);
const remote = {
  ...process.env,
  PGHOST: url.hostname, PGPORT: url.port, PGUSER: url.username,
  PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: url.pathname.slice(1), PGSSLMODE: 'require',
};
const local = { ...process.env, PGHOST: '127.0.0.1', PGPORT: PORT, PGUSER: 'postgres' };
const run = (exe, args, env = process.env, stdio = 'pipe') => execFileSync(BIN ? path.join(BIN, exe) : exe, args, { env, stdio, encoding: 'utf8' });
const seconds = (from) => ((Date.now() - from) / 1000).toFixed(1) + ' s';

async function snapshot(config) {
  const client = new Client(config);
  await client.connect();
  const result = {};
  for (const table of TABLES) result[table] = (await client.query(`SELECT count(*)::int n FROM public.${table}`)).rows[0].n;
  result['total en pedidos'] = (await client.query('SELECT coalesce(sum(total), 0)::text s FROM public.orders')).rows[0].s;
  await client.end();
  return result;
}

(async () => {
  fs.mkdirSync(DEST, { recursive: true });
  const stamp = new Date().toLocaleString('sv-SE').replace(/[-: ]/g, '').slice(0, 14);
  const dump = path.join(DEST, `backup_appdelivery_${stamp}.dump`);
  const origin = await snapshot({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

  console.log('1) Respaldando Supabase...');
  let start = Date.now();
  run('pg_dump', ['-n', 'public', '-Fc', '--no-owner', '--no-privileges', '-f', dump], remote);
  console.log(`   ${dump} (${(fs.statSync(dump).size / 1024).toFixed(0)} KB, ${seconds(start)})`);

  console.log('2) Creando un PostgreSQL local vacío...');
  run('initdb', ['-D', DATA, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-locale']);
  run('pg_ctl', ['-D', DATA, '-o', `-p ${PORT} -c listen_addresses=127.0.0.1`, '-l', path.join(WORK, 'pg.log'), '-w', 'start'], process.env, 'ignore');
  try {
    run('createdb', ['restauracion'], local);

    console.log('3) Restaurando el respaldo...');
    start = Date.now();
    const sqlFile = path.join(WORK, 'restore.sql');
    run('pg_restore', ['--clean', '--if-exists', '--no-owner', '--no-privileges', '-f', sqlFile, dump]);
    // Supabase agrega el parámetro propio "pg_attver", que un PostgreSQL estándar rechaza.
    const sql = fs.readFileSync(sqlFile, 'utf8').replace(/^ALTER TABLE .*SET \(pg_attver=\d+\);\r?$/gm, '');
    fs.writeFileSync(sqlFile, sql);
    run('psql', ['-X', '-q', '-v', 'ON_ERROR_STOP=1', '-d', 'restauracion', '-f', sqlFile], local);
    console.log(`   restaurado en ${seconds(start)}`);

    console.log('4) Verificando (origen -> restaurado):');
    const restored = await snapshot({ host: '127.0.0.1', port: Number(PORT), user: 'postgres', database: 'restauracion' });
    let ok = true;
    for (const key of Object.keys(origin)) {
      const same = origin[key] === restored[key];
      ok = ok && same;
      console.log(`   ${same ? 'OK ' : 'MAL'} ${key.padEnd(22)} ${origin[key]} -> ${restored[key]}`);
    }
    console.log(ok ? '\nRESULTADO: respaldo restaurable; los conteos coinciden.' : '\nRESULTADO: hay diferencias, revisar.');
    if (!ok) process.exitCode = 1;
  } finally {
    run('pg_ctl', ['-D', DATA, '-w', 'stop'], process.env, 'ignore');
    fs.rmSync(WORK, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error('ERROR:', String(error.stderr || error.message).slice(0, 600));
  process.exit(1);
});
