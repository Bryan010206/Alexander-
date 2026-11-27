// Conexión a SQL Server con autenticación de Windows (msnodesqlv8)
const fs = require('fs');
const path = require('path');
const sql = require('mssql/msnodesqlv8');

const CONFIG_FILE = path.join(__dirname, 'config.json');

function cadena(servidor, driver, base) {
  const extra = driver.includes('18') ? 'Encrypt=yes;TrustServerCertificate=yes;' : '';
  return `Driver={${driver}};Server=${servidor};Database=${base};Trusted_Connection=yes;${extra}`;
}

let pool = null;
async function getPool() {
  if (pool) return pool;
  if (!fs.existsSync(CONFIG_FILE)) throw new Error('Falta config.json. Ejecuta instalar.bat primero.');
  const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  pool = await new sql.ConnectionPool({ connectionString: cadena(cfg.servidor, cfg.driver, 'AutoloteRoyal'), requestTimeout: 30000, pool: { max: 10, min: 0, idleTimeoutMillis: 20000 } }).connect();
  return pool;
}

async function resetPool() { try { if (pool) await pool.close(); } catch {} pool = null; }

module.exports = { sql, getPool, resetPool, cadena, CONFIG_FILE };
