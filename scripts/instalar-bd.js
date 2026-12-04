// Busca tu instancia de SQL Server, guarda config.json y crea la base de datos AutoloteRoyal
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { sql, cadena, CONFIG_FILE } = require('../db-sqlserver');

function servicios() {
  try {
    const out = execSync('sc query state= all', { encoding: 'utf8' });
    return [...out.matchAll(/SERVICE_NAME:\s*(MSSQL\$[^\s]+|MSSQLSERVER)/g)].map(m => m[1]);
  } catch { return []; }
}
function drivers() {
  try {
    const out = execSync('powershell -NoProfile -Command "Get-OdbcDriver -Platform 64-bit | Select-Object -ExpandProperty Name"', { encoding: 'utf8' });
    return out.split(/\r?\n/).map(s => s.trim()).filter(s => /SQL Server/i.test(s));
  } catch { return []; }
}

(async () => {
  const svc = servicios();
  const servidores = [];
  for (const s of svc) servidores.push(s === 'MSSQLSERVER' ? 'localhost' : '.\\' + s.split('$')[1]);
  servidores.push('localhost', '.\\SQLEXPRESS', '(localdb)\\MSSQLLocalDB');
  const drv = drivers();
  const preferidos = ['ODBC Driver 18 for SQL Server', 'ODBC Driver 17 for SQL Server', 'SQL Server Native Client 11.0', 'SQL Server'];
  const listaDrivers = [...preferidos.filter(d => drv.includes(d)), ...drv.filter(d => !preferidos.includes(d))];
  if (!listaDrivers.length) listaDrivers.push(...preferidos);
  listaDrivers.splice(1); // el driver ODBC ya no se usa para conectar (solo se guarda en config.json)
  console.log('Servicios de SQL Server encontrados:', svc.join(', ') || '(ninguno)');
  console.log('Drivers ODBC encontrados:', drv.join(', ') || '(ninguno)');

  let ok = null;
  for (const s of [...new Set(servidores)]) {
    for (const d of listaDrivers) {
      try {
        const p = await new sql.ConnectionPool({ connectionString: cadena(s, d, 'master') }).connect();
        ok = { servidor: s, driver: d, pool: p };
        break;
      } catch (e) { /* probar el siguiente */ }
    }
    if (ok) break;
  }
  if (!ok) {
    console.error('\nNo pude conectarme a SQL Server. Revisa que el servicio de SQL Server esté iniciado.');
    process.exit(1);
  }
  console.log(`\nConectado a: ${ok.servidor}  (driver: ${ok.driver})`);
  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ servidor: ok.servidor, driver: ok.driver }, null, 2));

  const script = fs.readFileSync(path.join(__dirname, '..', 'database', 'AutoloteRoyal.sql'), 'utf8');
  const lotes = script.split(/^\s*GO\s*$/im).map(s => s.trim()).filter(Boolean);
  let pool = ok.pool;
  for (const lote of lotes) {
    if (/^USE\s+AutoloteRoyal/i.test(lote)) {
      await pool.close();
      pool = await new sql.ConnectionPool({ connectionString: cadena(ok.servidor, ok.driver, 'AutoloteRoyal') }).connect();
      continue;
    }
    await pool.request().batch(lote);
  }
  const r = await pool.request().query('SELECT * FROM dbo.vw_Indicadores');
  console.log('\nBase de datos AutoloteRoyal creada:');
  console.table(r.recordset);
  await pool.close();
  console.log(`\nServidor para Excel: ${ok.servidor}   Base de datos: AutoloteRoyal`);
})().catch(e => { console.error('\nERROR:', e.message); process.exit(1); });
