// Autolote Royal · conexión a la base de datos PostgreSQL (Vercel / Neon)
// La misma base la usan la página en Vercel y tu PC.
//   Vercel: toma la cadena de la variable DATABASE_URL (la pone Vercel al conectar la base)
//   Tu PC:  la toma de config.json → "postgres" (opcional: la página ya vive en Vercel)
const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, 'config.json');

let pg = null;
function cargarPg() {
  if (pg) return pg;
  try { pg = require('pg'); }
  catch { const e = new Error('Falta instalar la librería pg: en la carpeta del proyecto ejecuta npm install.'); e.number = 50091; throw e; }
  const { types } = pg;
  // Que los números lleguen como números y las fechas igual que antes (YYYY-MM-DDT00:00:00.000Z)
  types.setTypeParser(1700, v => (v === null ? null : parseFloat(v)));   // numeric
  types.setTypeParser(20, v => (v === null ? null : parseInt(v, 10)));    // bigint (COUNT)
  types.setTypeParser(1082, v => (v === null ? null : v + 'T00:00:00.000Z')); // date
  return pg;
}

// Vercel crea la variable con el nombre que elegiste al conectar la base (DATABASE_URL, STORAGE_URL,
// POSTGRES_URL, NEON_DATABASE_URL…). Se busca cualquier variable que tenga una dirección postgres://
function variableBase() {
  const candidatos = Object.entries(process.env)
    .filter(([, v]) => /^postgres(ql)?:\/\//i.test(v || ''))
    .map(([k]) => k);
  const puntos = k => (k === 'DATABASE_URL' ? 0 : /DATABASE_URL$/.test(k) && !/UNPOOLED|NON_POOLING|DIRECT/.test(k) ? 1
    : k === 'POSTGRES_URL' ? 2 : /POSTGRES_URL$/.test(k) && !/NON_POOLING|PRISMA/.test(k) ? 3
    : /_URL$/.test(k) && !/UNPOOLED|NON_POOLING|DIRECT/.test(k) ? 4 : 9);
  return candidatos.sort((a, b) => puntos(a) - puntos(b))[0] || null;
}

function cadena() {
  const nombre = variableBase();
  if (nombre) return process.env[nombre];
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    if (cfg.postgres) return cfg.postgres;
  } catch {}
  const e = new Error('Falta la conexión a la base de datos. En Vercel conecta la base en Storage y vuelve a publicar; en tu PC pon la cadena de la base en config.json → "postgres". La página ya funciona sola en https://alexander-psi-eight.vercel.app');
  e.number = 50090;
  throw e;
}

let pool = null;
function getPool() {
  if (!pool) {
    const { Pool } = cargarPg();
    pool = new Pool({ connectionString: cadena(), max: process.env.VERCEL ? 3 : 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 15000 });
    pool.on('error', () => { pool = null; });
  }
  return pool;
}

// Antes de la primera consulta: si la base está vacía (recién creada en Vercel) crea tablas, vistas y funciones
// y carga los datos del ejercicio; después aplica database/migraciones.sql (tablas nuevas, nunca borra datos).
let esquemaListo = null;
function prepararBase() {
  if (!esquemaListo) esquemaListo = (async () => {
    const c = await getPool().connect();
    // Todo dentro de una transacción con candado de transacción: funciona con el "pooler" de Neon
    // (un candado de sesión puede quedarse pegado ahí) y se suelta solo al terminar.
    try {
      await c.query('BEGIN');
      await c.query("SET LOCAL lock_timeout = '25s'");
      await c.query('SELECT pg_advisory_xact_lock(20262028)');     // una sola vez aunque lleguen varias visitas juntas
      const r = await c.query(`SELECT to_regclass('public."Vehiculos"') AS t`);
      if (!r.rows[0].t) {
        await c.query(fs.readFileSync(path.join(__dirname, 'database', 'postgres.sql'), 'utf8'));
        await c.query(fs.readFileSync(path.join(__dirname, 'database', 'postgres-datos.sql'), 'utf8'));
        console.log('[BD] Base nueva: se crearon las tablas y se cargaron los datos del ejercicio.');
      }
      await c.query(fs.readFileSync(path.join(__dirname, 'database', 'migraciones.sql'), 'utf8'));
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  })().catch(e => { esquemaListo = null; throw e; });
  return esquemaListo;
}

// Devuelve el resultado completo (filas + columnas con su tipo); q() devuelve solo las filas
async function consulta(text, params = []) {
  await prepararBase().catch(e => console.error('[BD] No se aplicaron los cambios a la base:', e.message));
  try {
    return await getPool().query(text, params);
  } catch (e) {
    if (e.code === 'P0001') e.number = 50000;   // RAISE EXCEPTION de las funciones = error del usuario (400)
    throw e;
  }
}
async function q(text, params = []) {
  return (await consulta(text, params)).rows;
}

// Varias consultas que se guardan todas o ninguna
async function transaccion(fn) {
  await prepararBase().catch(e => console.error('[BD] No se aplicaron los cambios a la base:', e.message));
  const c = await getPool().connect();
  try {
    await c.query('BEGIN');
    const r = await fn((text, params = []) => c.query(text, params).then(x => x.rows));
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    if (e.code === 'P0001') e.number = 50000;
    throw e;
  } finally { c.release(); }
}

async function resetPool() {
  const p = pool; pool = null;
  if (p) try { await p.end(); } catch {}
}

module.exports = { q, consulta, transaccion, getPool, resetPool, variableBase, CONFIG_FILE };
