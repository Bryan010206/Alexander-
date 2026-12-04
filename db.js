// Autolote Royal · conexión a la base de datos PostgreSQL (Vercel / Neon)
// La misma base la usan la página en Vercel y tu PC.
//   Vercel: toma la cadena de la variable DATABASE_URL (la pone Vercel al conectar la base)
//   Tu PC:  la toma de config.json → "postgres" (la guarda subir-a-vercel.bat)
const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, 'config.json');

let pg = null;
function cargarPg() {
  if (pg) return pg;
  try { pg = require('pg'); }
  catch { const e = new Error('Falta instalar la librería pg. Ejecuta subir-a-vercel.bat (o npm install).'); e.number = 50091; throw e; }
  const { types } = pg;
  // Que los números lleguen como números y las fechas igual que antes (YYYY-MM-DDT00:00:00.000Z)
  types.setTypeParser(1700, v => (v === null ? null : parseFloat(v)));   // numeric
  types.setTypeParser(20, v => (v === null ? null : parseInt(v, 10)));    // bigint (COUNT)
  types.setTypeParser(1082, v => (v === null ? null : v + 'T00:00:00.000Z')); // date
  return pg;
}

function cadena() {
  const env = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (env) return env;
  try {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    if (cfg.postgres) return cfg.postgres;
  } catch {}
  const e = new Error('Falta la conexión a la base de datos. Ejecuta subir-a-vercel.bat (o pon DATABASE_URL).');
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

// Consulta con parámetros $1, $2… → devuelve las filas
async function q(text, params = []) {
  try {
    return (await getPool().query(text, params)).rows;
  } catch (e) {
    if (e.code === 'P0001') e.number = 50000;   // RAISE EXCEPTION de las funciones = error del usuario (400)
    throw e;
  }
}

async function resetPool() {
  const p = pool; pool = null;
  if (p) try { await p.end(); } catch {}
}

module.exports = { q, getPool, resetPool, CONFIG_FILE };
