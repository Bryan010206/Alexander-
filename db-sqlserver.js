// Conexión a la base ANTERIOR de SQL Server (LocalDB) con autenticación de Windows.
// Ya no la usa la página: solo la usan scripts/subir-a-vercel.js (para copiar tus datos) e instalar-bd.js.
// Ya no usa msnodesqlv8 (Windows bloqueaba su archivo .node). Ahora las consultas pasan por
// sql-puente.ps1, que usa el SqlClient que trae Windows. Misma forma de uso que mssql:
//   (await getPool()).request().input('id', sql.Int, 5).query('SELECT ...')
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const CONFIG_FILE = path.join(__dirname, 'config.json');
const PUENTE = path.join(__dirname, 'sql-puente.ps1');

// ---------- tipos (sql.Int, sql.NVarChar(40), sql.Decimal(12, 2), ...) ----------
function tipo(nombre) {
  const f = (...args) => ({ nombre, args });
  f.nombre = nombre;
  f.args = [];
  return f;
}
const sql = { MAX: -1 };
for (const t of ['Int', 'BigInt', 'SmallInt', 'TinyInt', 'Bit', 'Decimal', 'Numeric', 'Money', 'SmallMoney', 'Float', 'Real',
  'NVarChar', 'VarChar', 'NChar', 'Char', 'NText', 'Text', 'Date', 'DateTime', 'DateTime2', 'SmallDateTime', 'Time',
  'UniqueIdentifier', 'VarBinary']) sql[t] = tipo(t);

// El driver ya no importa; se conserva el parámetro para no cambiar config.json
function cadena(servidor, driver, base) {
  return `Data Source=${servidor};Initial Catalog=${base};Integrated Security=True;TrustServerCertificate=True;Connect Timeout=30`;
}

// ---------- proceso de PowerShell que ejecuta las consultas ----------
let puente = null;

function iniciarPuente() {
  const proc = spawn('powershell.exe',
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', PUENTE],
    { windowsHide: true });
  const st = { proc, cola: new Map(), sig: 1, buf: '', stderr: '', muerto: null };
  st.listo = new Promise((res, rej) => { st._ok = res; st._fail = rej; });
  st.listo.catch(() => {});

  proc.stdout.setEncoding('utf8');
  proc.stderr.setEncoding('utf8');
  proc.stdout.on('data', d => {
    st.buf += d;
    let i;
    while ((i = st.buf.indexOf('\n')) >= 0) {
      const linea = st.buf.slice(0, i).trim();
      st.buf = st.buf.slice(i + 1);
      if (linea) manejar(st, linea);
    }
  });
  proc.stderr.on('data', d => { st.stderr += d; });
  proc.on('error', e => terminar(st, new Error('No se pudo iniciar PowerShell: ' + e.message)));
  proc.on('exit', code => terminar(st, new Error(`El puente de SQL se cerró (código ${code}). ${st.stderr.trim()}`.trim())));
  return st;
}

function manejar(st, linea) {
  let m;
  try { m = JSON.parse(linea); } catch { st.stderr += linea + '\n'; return; }
  if (m.ready) return st._ok();
  if (m.fatal) return terminar(st, new Error(m.fatal));
  const p = st.cola.get(m.id);
  if (!p) return;
  st.cola.delete(m.id);
  clearTimeout(p.timer);
  if (m.ok) {
    const recordsets = m.recordsets || [];
    p.res({ recordsets, recordset: recordsets[0], rowsAffected: [m.rowsAffected], output: {}, returnValue: 0 });
  } else {
    const e = new Error(m.error);
    e.number = m.number;
    e.originalError = { info: { message: m.error, number: m.number } };
    p.rej(e);
  }
}

function terminar(st, err) {
  if (st.muerto) return;
  st.muerto = err;
  st._fail(err);
  for (const p of st.cola.values()) { clearTimeout(p.timer); p.rej(err); }
  st.cola.clear();
  if (puente === st) puente = null;
  try { st.proc.kill(); } catch {}
}

async function enviar(msg) {
  if (!puente) puente = iniciarPuente();
  const st = puente;
  await st.listo;
  if (st.muerto) throw st.muerto;
  return new Promise((res, rej) => {
    const id = st.sig++;
    const timer = setTimeout(() => {
      if (!st.cola.has(id)) return;
      st.cola.delete(id);
      rej(new Error('Se ha superado el tiempo de espera de la consulta'));
      terminar(st, new Error('Se reinició el puente de SQL por tiempo de espera'));
    }, (msg.timeout + 15) * 1000);
    st.cola.set(id, { res, rej, timer });
    st.proc.stdin.write(JSON.stringify({ ...msg, id }) + '\n');
  });
}

process.on('exit', () => { if (puente) try { puente.proc.kill(); } catch {} });

// ---------- API compatible con mssql ----------
class Request {
  constructor(cs, timeout) { this.cs = cs; this.timeout = timeout; this.params = []; }
  input(name, type, value) {
    if (value === undefined && type !== undefined && !(type && type.nombre)) { value = type; type = null; }
    if (value instanceof Date) value = value.toISOString();
    this.params.push({ name, type: type ? type.nombre : null, args: type ? (type.args || []) : [], value: value === undefined ? null : value });
    return this;
  }
  _run(kind, text) { return enviar({ conn: this.cs, kind, text, params: this.params, timeout: this.timeout }); }
  query(text) { return this._run('query', text); }
  batch(text) { return this._run('batch', text); }
  execute(proc) { return this._run('proc', proc); }
}

class ConnectionPool {
  constructor(cfg) {
    this.cs = cfg.connectionString;
    this.timeout = Math.round((cfg.requestTimeout || 30000) / 1000);
  }
  async connect() { await this.request().query('SELECT 1 AS ok'); return this; }
  request() { return new Request(this.cs, this.timeout); }
  async close() {}
}
sql.ConnectionPool = ConnectionPool;

let pool = null;
async function getPool() {
  if (pool) return pool;
  if (!fs.existsSync(CONFIG_FILE)) throw new Error('Falta config.json. Ejecuta instalar.bat primero.');
  const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  // "conexion" = base en la nube (Azure SQL). Si no está, se usa la base local (LocalDB).
  const cs = cfg.conexion || cadena(cfg.servidor, cfg.driver, 'AutoloteRoyal');
  pool = await new ConnectionPool({ connectionString: cs, requestTimeout: 30000 }).connect();
  return pool;
}

async function resetPool() {
  pool = null;
  if (puente) terminar(puente, new Error('Conexión reiniciada'));
}

module.exports = { sql, getPool, resetPool, cadena, CONFIG_FILE };
