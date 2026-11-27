// Autolote Royal · servidor web + API conectada a SQL Server
const express = require('express');
const path = require('path');
const fs = require('fs');
const { sql, getPool, resetPool, CONFIG_FILE } = require('./db');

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
const FOTOS = path.join(__dirname, 'public', 'fotos');
fs.mkdirSync(FOTOS, { recursive: true });
async function migrar() {
  const p = await getPool();
  await p.request().batch(`IF COL_LENGTH('dbo.Vehiculos', 'Foto') IS NULL ALTER TABLE dbo.Vehiculos ADD Foto NVARCHAR(200) NULL;`);
}
function guardarFoto(codigo, dataUrl) {
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec(dataUrl || '');
  if (!m) { const e = new Error('La foto debe ser JPG, PNG o WEBP.'); e.number = 50020; throw e; }
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 10 * 1024 * 1024) { const e = new Error('La foto pesa más de 10 MB.'); e.number = 50021; throw e; }
  const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
  const nombre = `${codigo}-${Date.now()}.${ext}`;
  fs.writeFileSync(path.join(FOTOS, nombre), buf);
  return '/fotos/' + nombre;
}

const PIN = () => {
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

// ---------- Catálogo público ----------
app.get('/api/vehiculos', ok(async (req, res) => {
  const p = await getPool();
  const estado = req.query.estado || 'Disponible';
  const r = await p.request()
    .input('estado', sql.NVarChar, estado)
    .query(`SELECT VehiculoId, Codigo, Marca, Modelo, Anio, Tipo, Color, Kilometraje, Transmision, Combustible,
                   PrecioVenta, Estado, FechaIngreso, Descripcion, Foto
            FROM dbo.Vehiculos WHERE (@estado = N'todos' OR Estado = @estado)
            ORDER BY FechaIngreso DESC, Codigo DESC`);
  res.json(r.recordset);
}));

// ---------- Panel administrativo ----------
app.post('/api/login', (req, res) => {
  if ((req.body || {}).pin === PIN()) return res.json({ ok: true });
  res.status(401).json({ error: 'PIN incorrecto.' });
});
app.get('/api/admin/vehiculos', soloAdmin, ok(async (req, res) => {
  const p = await getPool();
  const r = await p.request().query(`SELECT * FROM dbo.Vehiculos ORDER BY Estado, Codigo DESC`);
  res.json(r.recordset);
}));
app.get('/api/admin/resumen', soloAdmin, ok(async (req, res) => {
  const p = await getPool();
  const k = await p.request().query('SELECT * FROM dbo.vw_Indicadores');
  const m = await p.request().query('SELECT * FROM dbo.vw_ResumenMensual ORDER BY Mes');
  res.json({ indicadores: k.recordset[0], meses: m.recordset });
}));
app.get('/api/admin/compras', soloAdmin, ok(async (req, res) => {
  const p = await getPool();
  const r = await p.request().query('SELECT * FROM dbo.vw_Compras ORDER BY Fecha DESC, [N° compra] DESC');
  res.json(r.recordset);
}));
app.get('/api/admin/ventas', soloAdmin, ok(async (req, res) => {
  const p = await getPool();
  const r = await p.request().query('SELECT * FROM dbo.vw_Ventas ORDER BY Fecha DESC, [N° venta] DESC');
  res.json(r.recordset);
}));
app.get('/api/admin/proveedores', soloAdmin, ok(async (req, res) => {
  const p = await getPool();
  res.json((await p.request().query('SELECT * FROM dbo.Proveedores ORDER BY Nombre')).recordset);
}));
app.get('/api/admin/clientes', soloAdmin, ok(async (req, res) => {
  const p = await getPool();
  res.json((await p.request().query('SELECT * FROM dbo.Clientes ORDER BY Nombre')).recordset);
}));

app.post('/api/admin/compras', soloAdmin, ok(async (req, res) => {
  const b = req.body || {};
  const req_ = (await getPool()).request()
    .input('Fecha', sql.Date, b.fecha)
    .input('ProveedorId', sql.Int, b.proveedorId)
    .input('Marca', sql.NVarChar(40), b.marca)
    .input('Modelo', sql.NVarChar(60), b.modelo)
    .input('Anio', sql.Int, b.anio)
    .input('Tipo', sql.NVarChar(20), b.tipo)
    .input('Color', sql.NVarChar(30), b.color)
    .input('Kilometraje', sql.Int, b.kilometraje)
    .input('Transmision', sql.NVarChar(20), b.transmision)
    .input('Combustible', sql.NVarChar(20), b.combustible)
    .input('Costo', sql.Decimal(12, 2), b.costo)
    .input('PrecioVenta', sql.Decimal(12, 2), b.precioVenta || null)
    .input('FormaPago', sql.NVarChar(30), b.formaPago || 'Transferencia')
    .input('Descripcion', sql.NVarChar(400), b.descripcion || null);
  const r = await req_.execute('dbo.sp_RegistrarCompra');
  console.log(`[COMPRA] ${r.recordset[0].NumeroCompra} · ${r.recordset[0].Codigo} ${b.marca} ${b.modelo} · $${b.costo}`);
  res.json(r.recordset[0]);
}));

app.post('/api/admin/ventas', soloAdmin, ok(async (req, res) => {
  const b = req.body || {};
  const r = await (await getPool()).request()
    .input('VehiculoId', sql.Int, b.vehiculoId)
    .input('Fecha', sql.Date, b.fecha)
    .input('ClienteId', sql.Int, b.clienteId || null)
    .input('ClienteNombre', sql.NVarChar(120), b.clienteNombre || null)
    .input('ClienteDUI', sql.VarChar(12), b.clienteDUI || null)
    .input('ClienteTelefono', sql.VarChar(20), b.clienteTelefono || null)
    .input('ClienteCorreo', sql.NVarChar(120), b.clienteCorreo || null)
    .input('Precio', sql.Decimal(12, 2), b.precio || null)
    .input('FormaPago', sql.NVarChar(30), b.formaPago || 'Contado')
    .input('Vendedor', sql.NVarChar(80), b.vendedor || null)
    .execute('dbo.sp_RegistrarVenta');
  const v = r.recordset[0];
  console.log(`[VENTA] ${v['N° venta']} · ${v.Codigo} ${v['Vehículo']} · $${v['Precio (sin IVA)']}`);
  res.json(v);
}));

app.post('/api/admin/vehiculos/:id/foto', soloAdmin, ok(async (req, res) => {
  const p = await getPool();
  const v = (await p.request().input('id', sql.Int, req.params.id).query('SELECT Codigo, Foto FROM dbo.Vehiculos WHERE VehiculoId = @id')).recordset[0];
  if (!v) return res.status(404).json({ error: 'Ese vehículo no existe.' });
  const url = guardarFoto(v.Codigo, (req.body || {}).imagen);
  await p.request().input('id', sql.Int, req.params.id).input('foto', sql.NVarChar(200), url).query('UPDATE dbo.Vehiculos SET Foto = @foto WHERE VehiculoId = @id');
  if (v.Foto) { try { fs.unlinkSync(path.join(__dirname, 'public', v.Foto)); } catch {} }
  console.log(`[FOTO] ${v.Codigo} → ${url}`);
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
  const p = await getPool();
  const v = (await p.request().input('id', sql.Int, req.params.id).query('SELECT Codigo, Foto FROM dbo.Vehiculos WHERE VehiculoId = @id')).recordset[0];
  if (!v) return res.status(404).json({ error: 'Ese vehículo no existe.' });
  const foto = guardarFoto(v.Codigo, `data:${tipo};base64,${buf.toString('base64')}`);
  await p.request().input('id', sql.Int, req.params.id).input('foto', sql.NVarChar(200), foto).query('UPDATE dbo.Vehiculos SET Foto = @foto WHERE VehiculoId = @id');
  if (v.Foto) { try { fs.unlinkSync(path.join(__dirname, 'public', v.Foto)); } catch {} }
  console.log(`[FOTO] ${v.Codigo} → ${foto} (desde URL)`);
  res.json({ ok: true, foto });
}));

app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin', 'index.html')));

app.listen(PORT, async () => {
  if (!process.env.NO_BROWSER) require('child_process').exec(`start "" http://localhost:${PORT}`);
  console.log('==============================================');
  console.log('  AUTOLOTE ROYAL · página web encendida');
  console.log(`  Catálogo:  http://localhost:${PORT}`);
  console.log(`  Panel:     http://localhost:${PORT}/admin   (PIN: ${PIN()})`);
  console.log('  No cierres esta ventana mientras uses la página.');
  console.log('==============================================');
  try { await getPool(); await migrar(); console.log('  Base de datos: conectada ✔'); }
  catch (e) { console.log('  Base de datos: ERROR →', e.message); }
});
