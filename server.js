// Autolote Royal · servidor web + API conectada a PostgreSQL (Vercel / Neon)
const express = require('express');
const path = require('path');
const fs = require('fs');
const { q, consulta, resetPool, variableBase, CONFIG_FILE } = require('./db');
const contabilidad = require('./contabilidad');
const { generarExcel } = require('./excel-export');

// Guarda también lo que pasa en server.log
const LOG = path.join(__dirname, 'server.log');
const _log = console.log, _err = console.error;
const toFile = (...a) => { try { fs.appendFileSync(LOG, `[${new Date().toLocaleString('es-SV')}] ` + a.join(' ') + '\n'); } catch {} };
console.log = (...a) => { _log(...a); toFile(...a); };
console.error = (...a) => { _err(...a); toFile(...a); };

const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ---------- fotos de vehículos ----------
// Las fotos nuevas se guardan dentro de la base de datos (tabla FotosVehiculos), así funcionan igual
// en tu PC y en Vercel, donde no se pueden guardar archivos. Las fotos viejas de /fotos siguen sirviendo.
async function guardarFoto(codigo, dataUrl) {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(dataUrl || '');
  if (!m) { const e = new Error('La foto debe ser JPG, PNG o WEBP.'); e.number = 50020; throw e; }
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) { const e = new Error('La foto pesa más de 4 MB.'); e.number = 50021; throw e; }
  const tipo = 'image/' + (m[1].toLowerCase() === 'jpg' ? 'jpeg' : m[1].toLowerCase());
  await q(`INSERT INTO "FotosVehiculos" ("Codigo", "Tipo", "Datos") VALUES ($1, $2, $3)
           ON CONFLICT ("Codigo") DO UPDATE SET "Tipo" = EXCLUDED."Tipo", "Datos" = EXCLUDED."Datos", "Fecha" = LOCALTIMESTAMP`,
    [codigo, tipo, buf]);
  return `/api/fotos/${encodeURIComponent(codigo)}?v=${Date.now()}`;
}
function borrarFotoVieja(foto) {
  if (foto && foto.startsWith('/fotos/')) { try { fs.unlinkSync(path.join(__dirname, 'public', foto)); } catch {} }
}

const PIN = () => {
  if (process.env.ADMIN_PIN) return process.env.ADMIN_PIN;
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')).pin || 'royal2026'; } catch { return 'royal2026'; }
};
function soloAdmin(req, res, next) {
  if (req.get('x-admin-pin') !== PIN()) return res.status(401).json({ error: 'PIN de administrador incorrecto.' });
  next();
}
const esTimeout = e => /tiempo de espera|timeout|timed out|ECONN|cerr/i.test(String(e && e.message));
const ok = fn => async (req, res) => {
  try { await fn(req, res); }
  catch (e0) {
    let e = e0;
    if (esTimeout(e0) && req.method === 'GET') {          // reintenta una vez con una conexión nueva
      console.log('[API] reintentando', req.path);
      await resetPool();
      try { return await fn(req, res); } catch (e1) { e = e1; }
    }
    const msg = (e.originalError && e.originalError.info && e.originalError.info.message) || e.message;
    console.error('[API]', msg);
    res.status(e.number >= 50000 ? 400 : 500).json({ error: msg });
  }
};

// ---------- Estado de la conexión (para revisar que todo esté bien; no muestra contraseñas) ----------
app.get('/api/estado', async (req, res) => {
  const estado = {
    entorno: process.env.VERCEL ? 'Vercel' : 'PC',
    variable: variableBase() || (process.env.VERCEL ? null : 'config.json'),
    variablesPostgres: Object.keys(process.env).filter(k => /^postgres(ql)?:\/\//i.test(process.env[k] || '')),
  };
  try {
    const t = await q(`SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('Vehiculos','Ventas','Compras')`);
    estado.baseConectada = true;
    estado.tablasCreadas = t[0].n === 3;
    if (estado.tablasCreadas) estado.vehiculos = (await q('SELECT COUNT(*)::int AS n FROM "Vehiculos"'))[0].n;
  } catch (e) { estado.baseConectada = false; estado.error = e.message; }
  res.json(estado);
});

// ---------- Catálogo público ----------
app.get('/api/vehiculos', ok(async (req, res) => {
  const estado = req.query.estado || 'Disponible';
  res.json(await q(`SELECT "VehiculoId", "Codigo", "Marca", "Modelo", "Anio", "Tipo", "Color", "Kilometraje", "Transmision",
                           "Combustible", "PrecioVenta", "Estado", "FechaIngreso", "Descripcion", "Foto"
                    FROM "Vehiculos" WHERE ($1 = 'todos' OR "Estado" = $1)
                    ORDER BY "FechaIngreso" DESC, "Codigo" DESC`, [estado]));
}));

// Foto guardada en la base de datos
app.get('/api/fotos/:codigo', ok(async (req, res) => {
  const f = (await q('SELECT "Tipo", "Datos" FROM "FotosVehiculos" WHERE "Codigo" = $1', [req.params.codigo]))[0];
  if (!f) return res.status(404).end();
  res.set('Content-Type', f.Tipo).set('Cache-Control', 'public, max-age=86400').send(f.Datos);
}));

// ---------- Panel administrativo ----------
app.post('/api/login', (req, res) => {
  if ((req.body || {}).pin === PIN()) return res.json({ ok: true });
  res.status(401).json({ error: 'PIN incorrecto.' });
});
app.get('/api/admin/vehiculos', soloAdmin, ok(async (req, res) => {
  res.json(await q('SELECT * FROM "Vehiculos" ORDER BY "Estado", "Codigo" DESC'));
}));
app.get('/api/admin/resumen', soloAdmin, ok(async (req, res) => {
  const [k, m] = await Promise.all([q('SELECT * FROM "vw_Indicadores"'), q('SELECT * FROM "vw_ResumenMensual" ORDER BY "Mes"')]);
  res.json({ indicadores: k[0], meses: m });
}));
app.get('/api/admin/compras', soloAdmin, ok(async (req, res) => {
  res.json(await q('SELECT * FROM "vw_Compras" ORDER BY "Fecha" DESC, "N° compra" DESC'));
}));
app.get('/api/admin/ventas', soloAdmin, ok(async (req, res) => {
  res.json(await q('SELECT * FROM "vw_Ventas" ORDER BY "Fecha" DESC, "N° venta" DESC'));
}));
app.get('/api/admin/proveedores', soloAdmin, ok(async (req, res) => {
  res.json(await q('SELECT * FROM "Proveedores" ORDER BY "Nombre"'));
}));
app.get('/api/admin/clientes', soloAdmin, ok(async (req, res) => {
  res.json(await q('SELECT * FROM "Clientes" ORDER BY "Nombre"'));
}));

const vacio = v => (v === '' || v === undefined ? null : v);
app.post('/api/admin/compras', soloAdmin, ok(async (req, res) => {
  const b = req.body || {};
  const r = (await q(`SELECT sp_registrar_compra($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) AS v`, [
    b.fecha, b.proveedorId, b.marca, b.modelo, b.anio, b.tipo, b.color, b.kilometraje, b.transmision, b.combustible,
    b.costo, vacio(b.precioVenta), b.formaPago || 'Transferencia', vacio(b.descripcion)]))[0].v;
  console.log(`[COMPRA] ${r.NumeroCompra} · ${r.Codigo} ${b.marca} ${b.modelo} · $${b.costo}`);
  res.json(r);
}));

app.post('/api/admin/ventas', soloAdmin, ok(async (req, res) => {
  const b = req.body || {};
  const v = (await q(`SELECT sp_registrar_venta($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS v`, [
    b.vehiculoId, b.fecha, vacio(b.clienteId), vacio(b.clienteNombre), vacio(b.clienteDUI), vacio(b.clienteTelefono),
    vacio(b.clienteCorreo), vacio(b.precio), b.formaPago || 'Contado', vacio(b.vendedor)]))[0].v;
  console.log(`[VENTA] ${v['N° venta']} · ${v.Codigo} ${v['Vehículo']} · $${v['Precio (sin IVA)']}`);
  res.json(v);
}));

async function ponerFoto(id, dataUrl) {
  const v = (await q('SELECT "Codigo", "Foto" FROM "Vehiculos" WHERE "VehiculoId" = $1', [id]))[0];
  if (!v) { const e = new Error('Ese vehículo no existe.'); e.number = 50010; throw e; }
  const url = await guardarFoto(v.Codigo, dataUrl);
  await q('UPDATE "Vehiculos" SET "Foto" = $1 WHERE "VehiculoId" = $2', [url, id]);
  borrarFotoVieja(v.Foto);
  return { codigo: v.Codigo, url };
}
app.post('/api/admin/vehiculos/:id/foto', soloAdmin, ok(async (req, res) => {
  const { codigo, url } = await ponerFoto(req.params.id, (req.body || {}).imagen);
  console.log(`[FOTO] ${codigo} → ${url}`);
  res.json({ ok: true, foto: url });
}));

// Descarga una imagen desde una URL (por ejemplo, una exportación de Canva) y la guarda como foto
app.post('/api/admin/vehiculos/:id/foto-url', soloAdmin, ok(async (req, res) => {
  const url = String((req.body || {}).url || '');
  if (!/^https:\/\//.test(url)) return res.status(400).json({ error: 'URL no válida.' });
  const r = await fetch(url);
  if (!r.ok) return res.status(400).json({ error: 'No se pudo descargar la imagen (' + r.status + ').' });
  const tipo = (r.headers.get('content-type') || 'image/png').split(';')[0];
  const buf = Buffer.from(await r.arrayBuffer());
  const { codigo, url: foto } = await ponerFoto(req.params.id, `data:${tipo};base64,${buf.toString('base64')}`);
  console.log(`[FOTO] ${codigo} → ${foto} (desde URL)`);
  res.json({ ok: true, foto });
}));

// ---------- Descargas de Excel desde el panel ----------
app.get('/api/admin/excel', soloAdmin, ok(async (req, res) => {
  const fecha = new Date().toISOString().slice(0, 10);
  if (req.query.tipo === 'conectado') {
    const archivo = path.join(__dirname, 'AutoloteRoyal_Conectado.xlsx');
    if (!fs.existsSync(archivo)) { const e = new Error('No encuentro AutoloteRoyal_Conectado.xlsx en la carpeta del proyecto.'); e.number = 50040; throw e; }
    return res.download(archivo, 'AutoloteRoyal_Conectado.xlsx');
  }
  if (req.query.tipo === 'contable') {
    return res.download(contabilidad.rutaExcel(), 'AutoloteRoyal_Ciclo_Contable_2026-2027.xlsx');
  }
  const buf = await generarExcel(q);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="AutoloteRoyal_Datos_${fecha}.xlsx"`);
  res.send(buf);
}));

// ---------- Excel conectado (Power Query) ----------
// El Excel conectado pide aquí cada vista cada minuto, desde cualquier computadora con internet.
// La llave es el PIN del panel: Excel la guarda en esa PC (tipo «API web») y la manda como ?llave=
const VISTAS_EXCEL = {
  vw_Indicadores: '',
  vw_Inventario: 'ORDER BY "Codigo"',
  vw_Compras: 'ORDER BY "Fecha", "N° compra", "Codigo"',
  vw_Ventas: 'ORDER BY "Fecha", "N° venta"',
  vw_ResumenMensual: 'ORDER BY "Mes"',
  vw_Kardex: 'ORDER BY "Fecha", "Documento", "Codigo"',
  vw_AsientosContables: 'ORDER BY "Fecha", "Documento", ("Debe" = 0), "Código"',   // primero el debe, luego el haber
};
const TIPO_PG = { 20: 'entero', 21: 'entero', 23: 'entero', 700: 'numero', 701: 'numero', 1700: 'numero', 1082: 'fecha', 1114: 'fechahora', 1184: 'fechahora' };
const horaSV = d => new Date(d.getTime() - 6 * 3600 * 1000).toISOString().slice(0, 19);   // El Salvador: UTC−6 todo el año
app.get('/api/excel/:vista', ok(async (req, res) => {
  if ((req.query.llave || req.get('x-admin-pin')) !== PIN()) {
    return res.status(401).json({ error: 'Llave incorrecta. En Excel elige «API web» y escribe el PIN del panel.' });
  }
  const vista = req.params.vista;
  if (!Object.prototype.hasOwnProperty.call(VISTAS_EXCEL, vista)) return res.status(404).json({ error: 'Esa vista no existe.' });
  const r = await consulta(`SELECT * FROM "${vista}" ${VISTAS_EXCEL[vista]}`);
  const tipos = r.fields.map(f => [f.name, TIPO_PG[f.dataTypeID] || 'texto']);
  const filas = r.rows.map(fila => r.fields.map((f, i) => {
    const v = fila[f.name];
    if (v === null || v === undefined) return null;
    if (tipos[i][1] === 'fecha') return String(v).slice(0, 10);
    if (f.dataTypeID === 1114 && v instanceof Date) {       // timestamp sin zona: la base lo guarda en UTC
      return horaSV(new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate(), v.getHours(), v.getMinutes(), v.getSeconds())));
    }
    if (tipos[i][1] === 'fechahora') return horaSV(v instanceof Date ? v : new Date(v));
    return v;
  }));
  res.set('Cache-Control', 'no-store');
  res.json({ vista, columnas: r.fields.map(f => f.name), tipos, filas, leido: horaSV(new Date()) });
}));

// ---------- Guía de exposición: Excel contable + base de datos ----------
app.get('/api/guia/excel', (req, res) => {
  try { res.json(contabilidad.leer()); }
  catch (e) { console.error('[Excel contable]', e.message); res.status(e.number === 50030 ? 404 : 500).json({ error: e.message }); }
});

app.get('/api/guia/bd', ok(async (req, res) => {
  const [ind, resumen, inventario, ventas, asientos] = await Promise.all([
    q('SELECT * FROM "vw_Indicadores"'),
    q('SELECT * FROM "vw_ResumenMensual" ORDER BY "Mes"'),
    q(`SELECT "Codigo", "Marca" || ' ' || "Modelo" AS "Vehículo", "Año", "Costo", "Precio de venta", "Utilidad esperada", "Días en inventario"
       FROM "vw_Inventario" ORDER BY "Codigo"`),
    q(`SELECT "N° venta", "Fecha", "Codigo", "Vehículo", "Precio (sin IVA)", "Costo de venta", "Utilidad bruta"
       FROM "vw_Ventas" ORDER BY "Fecha" DESC, "N° venta" DESC LIMIT 10`),
    q(`SELECT COUNT(DISTINCT "Documento")::int AS "Documentos", COUNT(*)::int AS "Lineas",
              COALESCE(SUM("Debe"), 0) AS "Debe", COALESCE(SUM("Haber"), 0) AS "Haber" FROM "vw_AsientosContables"`),
  ]);
  res.json({ indicadores: ind[0], resumenMensual: resumen, inventario, ultimasVentas: ventas, asientos: asientos[0], leido: new Date().toISOString() });
}));

app.get('/guia', (req, res) => res.sendFile(path.join(__dirname, 'public', 'guia', 'index.html')));

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin', 'index.html')));

function arrancar() {
const servidor = app.listen(PORT, async () => {
  if (!process.env.NO_BROWSER) require('child_process').exec(`start "" http://localhost:${PORT}`);
  console.log('==============================================');
  console.log('  AUTOLOTE ROYAL · página web encendida');
  console.log(`  Catálogo:  http://localhost:${PORT}`);
  console.log(`  Panel:     http://localhost:${PORT}/admin   (PIN: ${PIN()})`);
  console.log(`  Guía:      http://localhost:${PORT}/guia   (Excel contable + base de datos)`);
  console.log('  No cierres esta ventana mientras uses la página.');
  console.log('==============================================');
  try { await q('SELECT 1'); console.log('  Base de datos: conectada ✔'); }
  catch (e) { console.log('  Base de datos: ERROR →', e.message); }
  try { contabilidad.leer(); } catch (e) { console.log('  Excel contable: ERROR →', e.message); }
});

// Si el puerto ya está ocupado por un servidor viejo de Node (otra ventana abierta), se cierra y se vuelve a intentar
let reintentoPuerto = false;
function liberarPuerto(puerto) {
  const { execSync } = require('child_process');
  const salida = execSync('netstat -ano -p tcp', { encoding: 'utf8' });
  const pids = new Set();
  for (const linea of salida.split(/\r?\n/)) {
    // TCP  0.0.0.0:3000  0.0.0.0:0  ESCUCHANDO (o LISTENING)  12345
    const m = linea.match(/^\s*TCP\s+\S+:(\d+)\s+\S+:0\s+\S+\s+(\d+)\s*$/i);
    if (m && Number(m[1]) === Number(puerto) && Number(m[2]) !== process.pid && Number(m[2]) !== 0) pids.add(m[2]);
  }
  const cerrados = [];
  for (const pid of pids) {
    const info = execSync(`tasklist /FI "PID eq ${pid}" /FO CSV /NH`, { encoding: 'utf8' });
    if (!/^"node\.exe"/i.test(info.trim())) { console.log(`  El puerto ${puerto} lo usa otro programa (PID ${pid}): ${info.trim()}`); continue; }
    execSync(`taskkill /F /PID ${pid}`, { stdio: 'ignore' });
    cerrados.push(pid);
  }
  return cerrados;
}

servidor.on('error', e => {
  if (e.code !== 'EADDRINUSE') throw e;
  if (!reintentoPuerto && process.platform === 'win32') {
    reintentoPuerto = true;
    try {
      const cerrados = liberarPuerto(PORT);
      if (cerrados.length) {
        console.log(`  Había un servidor viejo abierto (PID ${cerrados.join(', ')}). Lo cerré y vuelvo a arrancar...`);
        return setTimeout(() => servidor.listen(PORT), 1500);
      }
    } catch (err) { console.log('  No pude revisar el puerto:', err.message); }
  }
  console.log('==============================================');
  console.log(`  El puerto ${PORT} sigue ocupado y no lo pude liberar.`);
  console.log('  Cierra las otras ventanas negras del servidor y vuelve a abrir iniciar.bat.');
  console.log('==============================================');
  process.exitCode = 1;
});
}

// En tu PC (node server.js) se enciende el servidor; en Vercel solo se exporta la app
if (require.main === module && !process.env.VERCEL) arrancar();
module.exports = app;
