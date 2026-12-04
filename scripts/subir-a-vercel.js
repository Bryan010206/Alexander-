// Autolote Royal · copia la base de datos de tu PC (SQL Server / LocalDB) a la base de Vercel (PostgreSQL)
// 1) crea tablas, vistas y funciones   2) copia TODOS los datos actuales   3) sube las fotos
// 4) comprueba que todo cuadre        5) deja tu PC usando la base de Vercel (config.json → "postgres")
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { Client } = require('pg');

const RAIZ = path.join(__dirname, '..');
const CONFIG_FILE = path.join(RAIZ, 'config.json');
const TABLAS = ['Parametros', 'Proveedores', 'Clientes', 'Vehiculos', 'Compras', 'CompraDetalle', 'Ventas'];
const IDENTIDAD = { Proveedores: 'ProveedorId', Clientes: 'ClienteId', Vehiculos: 'VehiculoId', Compras: 'CompraId', CompraDetalle: 'CompraDetalleId', Ventas: 'VentaId' };

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let rlCerrado = false;
rl.on('close', () => { rlCerrado = true; });
const preguntar = t => (rlCerrado ? Promise.resolve('') : new Promise(r => rl.question(t, a => r(a.trim()))));
const sinZ = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(v) ? v.slice(0, -1) : v);

async function main() {
  console.log('==============================================');
  console.log('  AUTOLOTE ROYAL · pasar la base de datos a Vercel');
  console.log('==============================================\n');
  const cfg = fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : {};

  console.log('Pega la cadena de conexión de tu base de Vercel.');
  console.log('(Vercel → Storage → tu base → pestaña .env.local → valor de DATABASE_URL; empieza con postgresql://)\n');
  let url = await preguntar('DATABASE_URL: ');
  url = url.replace(/^DATABASE_URL\s*=\s*/i, '').replace(/^["']|["']$/g, '');
  if (!/^postgres(ql)?:\/\//i.test(url)) throw new Error('Esa cadena no empieza con postgresql:// — cópiala otra vez.');

  // ---------- leer la base de la PC ----------
  let local = null;
  if (cfg.servidor) {
    try {
      const { sql, cadena } = require('../db-sqlserver');
      local = await new sql.ConnectionPool({ connectionString: cadena(cfg.servidor, cfg.driver, 'AutoloteRoyal'), requestTimeout: 120000 }).connect();
    } catch (e) { console.log('No pude abrir la base de tu PC (' + e.message + ').'); }
  }
  const datos = {};
  let fotosBD = [];
  if (local) {
    console.log('\n[1/5] Leyendo los datos de tu PC…');
    for (const t of TABLAS) {
      datos[t] = (await local.request().query(`SELECT * FROM dbo.${t}`)).recordset;
      console.log(`      ${t}: ${datos[t].length} filas`);
    }
    try { fotosBD = (await local.request().query('SELECT Codigo, Tipo, Datos FROM dbo.FotosVehiculos')).recordset; } catch {}
  } else {
    console.log('\n[1/5] No hay base en tu PC: se cargan los datos del ejercicio (database/postgres-datos.sql).');
  }

  // ---------- crear la estructura ----------
  const pg = new Client({ connectionString: url, connectionTimeoutMillis: 20000 });
  await pg.connect();

  // ---------- candado: no borrar lo que ya se registró en la página ----------
  const yaHay = (await pg.query(`SELECT to_regclass('public."Vehiculos"') AS t`)).rows[0].t;
  if (yaHay) {
    const c = (await pg.query(`SELECT (SELECT COUNT(*) FROM "Vehiculos")::int AS v, (SELECT COUNT(*) FROM "Compras")::int AS c,
                                      (SELECT COUNT(*) FROM "Ventas")::int AS s`)).rows[0];
    console.log(`\n  ¡OJO! La base en línea YA tiene datos: ${c.v} vehículos, ${c.c} compras y ${c.s} ventas.`);
    console.log('  Si sigues, se BORRA todo lo que hay en línea (lo registrado en la página) y se reemplaza con lo de tu PC.');
    console.log('  La página ya se actualiza sola desde Vercel: normalmente NO necesitas esto.\n');
    const r = await preguntar('  Para seguir escribe BORRAR (o solo Enter para cancelar): ');
    if (r !== 'BORRAR') { console.log('\nCancelado. No se tocó nada en línea.'); await pg.end(); rl.close(); process.exit(0); }
  }
  rl.close();
  console.log('[2/5] Creando tablas, vistas y funciones en Vercel…');
  await pg.query(fs.readFileSync(path.join(RAIZ, 'database', 'postgres.sql'), 'utf8'));

  // ---------- copiar los datos ----------
  console.log('[3/5] Copiando los datos…');
  if (local) {
    await pg.query('BEGIN');
    for (const t of TABLAS) {
      const filas = datos[t].map(f => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, sinZ(v)])));
      if (!filas.length) continue;
      await pg.query(`INSERT INTO "${t}" SELECT * FROM json_populate_recordset(NULL::"${t}", $1::json)`, [JSON.stringify(filas)]);
      console.log(`      ${t}: ${filas.length} filas copiadas`);
    }
    await pg.query('COMMIT');
  } else {
    await pg.query(fs.readFileSync(path.join(RAIZ, 'database', 'postgres-datos.sql'), 'utf8'));
  }
  for (const [t, col] of Object.entries(IDENTIDAD)) {
    await pg.query(`SELECT setval(pg_get_serial_sequence('"${t}"', '${col}'), COALESCE((SELECT MAX("${col}") FROM "${t}"), 0) + 1, false)`);
  }

  // ---------- fotos ----------
  console.log('[4/5] Subiendo las fotos…');
  const subir = async (codigo, tipo, buf) => {
    await pg.query(`INSERT INTO "FotosVehiculos" ("Codigo", "Tipo", "Datos") VALUES ($1, $2, $3)
                    ON CONFLICT ("Codigo") DO UPDATE SET "Tipo" = EXCLUDED."Tipo", "Datos" = EXCLUDED."Datos"`, [codigo, tipo, buf]);
    await pg.query(`UPDATE "Vehiculos" SET "Foto" = '/api/fotos/' || $1 || '?v=1' WHERE "Codigo" = $1`, [codigo]);
  };
  let n = 0;
  for (const f of fotosBD) { await subir(f.Codigo, f.Tipo, Buffer.from(f.Datos, 'base64')); n++; }
  const vehiculos = (await pg.query(`SELECT "Codigo", "Foto" FROM "Vehiculos" WHERE "Foto" LIKE '/fotos/%'`)).rows;
  for (const v of vehiculos) {
    const archivo = path.join(RAIZ, 'public', v.Foto.split('?')[0]);
    if (!fs.existsSync(archivo)) continue;
    const ext = path.extname(archivo).slice(1).toLowerCase();
    await subir(v.Codigo, 'image/' + (ext === 'jpg' ? 'jpeg' : ext), fs.readFileSync(archivo));
    n++;
  }
  console.log(`      ${n} fotos subidas.`);

  // ---------- comprobar ----------
  console.log('[5/5] Comprobando…');
  const b = (await pg.query('SELECT * FROM "vw_Indicadores"')).rows[0];
  if (local) {
    const a = (await local.request().query('SELECT * FROM dbo.vw_Indicadores')).recordset[0];
    const filas = Object.keys(a).filter(k => k !== 'Actualizado').map(k => ({ Indicador: k, 'Tu PC': Number(a[k]), Vercel: Number(b[k]) }));
    console.table(filas);
    if (filas.some(f => Math.abs(f['Tu PC'] - f.Vercel) > 0.005)) throw new Error('Los indicadores no coinciden; no cambié config.json. Mándale esta pantalla a Claude.');
  } else {
    console.table(b);
  }
  await pg.end();

  fs.writeFileSync(CONFIG_FILE, JSON.stringify({ ...cfg, postgres: url }, null, 2));
  console.log('\n==============================================');
  console.log('  LISTO. Tus datos ya están en la base de Vercel.');
  console.log('  Tu PC (iniciar.bat) y la página de Vercel usan la misma base.');
  console.log('==============================================');
  process.exit(0);
}

main().catch(e => { rl.close(); console.error('\nERROR:', e.message); process.exit(1); });
