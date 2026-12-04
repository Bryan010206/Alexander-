// Autolote Royal · servidor web + API conectada a PostgreSQL (Vercel / Neon)
const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { q, consulta, transaccion, resetPool, variableBase, CONFIG_FILE } = require('./db');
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
app.use(express.static(path.join(__dirname, 'public'), { redirect: false }));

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

// ---------- usuarios y sesiones ----------
// "admin" entra con la variable ADMIN_PIN de Vercel. Los demás usuarios (vendedores) se crean en el panel
// y su contraseña se guarda cifrada (scrypt) en la tabla "Usuarios".
const PIN = () => {
  if (process.env.ADMIN_PIN) return process.env.ADMIN_PIN;
  try { const p = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')).pin; if (p) return p; } catch {}
  return process.env.VERCEL ? null : 'royal2026';          // en internet no hay contraseña por defecto
};
const HORAS_SESION = 12;
const SECRETO = () => process.env.SESSION_SECRET
  || crypto.createHash('sha256').update('autolote-royal|' + (PIN() || '') + '|' + (process.env[variableBase()] || '')).digest();
const firmar = datos => {
  const cuerpo = Buffer.from(JSON.stringify({ ...datos, exp: Date.now() + HORAS_SESION * 3600e3 })).toString('base64url');
  return cuerpo + '.' + crypto.createHmac('sha256', SECRETO()).update(cuerpo).digest('base64url');
};
function leerToken(token) {
  const [cuerpo, firma] = String(token || '').split('.');
  if (!cuerpo || !firma) return null;
  const esperada = crypto.createHmac('sha256', SECRETO()).update(cuerpo).digest('base64url');
  if (firma.length !== esperada.length || !crypto.timingSafeEqual(Buffer.from(firma), Buffer.from(esperada))) return null;
  try { const d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString()); return d.exp > Date.now() ? d : null; } catch { return null; }
}
const cifrarClave = clave => {
  const sal = crypto.randomBytes(16).toString('hex');
  return `scrypt$${sal}$${crypto.scryptSync(String(clave), sal, 32).toString('hex')}`;
};
const claveCorrecta = (clave, guardada) => {
  const [, sal, hash] = String(guardada || '').split('$');
  if (!sal || !hash) return false;
  const h = crypto.scryptSync(String(clave), sal, 32);
  return h.length === Buffer.from(hash, 'hex').length && crypto.timingSafeEqual(h, Buffer.from(hash, 'hex'));
};
const ADMIN = { u: 'admin', n: 'Administrador', r: 'admin' };
const leerCookie = (req, nombre) => {
  const m = new RegExp('(?:^|;\\s*)' + nombre + '=([^;]+)').exec(req.get('cookie') || '');
  return m ? decodeURIComponent(m[1]) : null;
};
const cookieSesion = (req, valor, segundos) => {
  const segura = (req.get('x-forwarded-proto') || req.protocol) === 'https' ? '; Secure' : '';
  return `sesion=${valor}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${segundos}${segura}`;
};
async function sesion(req) {
  const pin = req.get('x-admin-pin');
  if (pin && PIN() && pin === PIN()) return ADMIN;                          // Excel y llamadas viejas
  const a = req.get('authorization') || '';
  const d = leerToken(a.startsWith('Bearer ') ? a.slice(7) : leerCookie(req, 'sesion'));   // panel (token) o guía (cookie)
  if (!d) return null;
  if (d.u === 'admin') return ADMIN;
  const f = (await q('SELECT "Usuario", "Nombre", "Rol" FROM "Usuarios" WHERE "Usuario" = $1 AND "Activo"', [d.u]))[0];
  return f ? { u: f.Usuario, n: f.Nombre, r: f.Rol } : null;                // si lo desactivaron, se cierra su sesión
}
const conSesion = (...roles) => async (req, res, next) => {
  try {
    const s = await sesion(req);
    if (!s) return res.status(401).json({ error: 'Tu sesión terminó. Vuelve a entrar.' });
    if (roles.length && !roles.includes(s.r)) return res.status(403).json({ error: 'Tu usuario no tiene permiso para esto. Pídeselo al administrador.' });
    req.usuario = s; next();
  } catch (e) { res.status(500).json({ error: e.message }); }
};
const soloAdmin = conSesion('admin');
const equipo = conSesion();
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
  const estado = { pagina: 'ok' };
  try {
    estado.baseConectada = true;
    estado.vehiculos = (await q('SELECT COUNT(*)::int AS n FROM "Vehiculos"'))[0].n;
  } catch (e) { estado.baseConectada = false; }
  res.set('Cache-Control', 'no-store').json(estado);
});

// ---------- Fotos de referencia (dominio público, Wikimedia Commons) ----------
// Si alguno de estos vehículos no tiene foto, el servidor la descarga una sola vez y la guarda en la base.
const FOTOS_REFERENCIA = {
  'VH-031': 'https://upload.wikimedia.org/wikipedia/commons/thumb/3/3b/19_Hyundai_Santa_Fe_XL_Limited_Ultimate.jpg/1280px-19_Hyundai_Santa_Fe_XL_Limited_Ultimate.jpg',
};
let fotosRevisadas = false;
async function fotosDeReferencia() {
  if (fotosRevisadas) return;
  fotosRevisadas = true;
  const faltan = await q('SELECT "VehiculoId", "Codigo" FROM "Vehiculos" WHERE "Foto" IS NULL AND "Codigo" = ANY($1)', [Object.keys(FOTOS_REFERENCIA)]);
  for (const v of faltan) {
    try {
      const r = await fetch(FOTOS_REFERENCIA[v.Codigo], { headers: { 'User-Agent': 'AutoloteRoyal/1.0 (proyecto academico UNIVO)' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      await ponerFoto(v.VehiculoId, `data:image/jpeg;base64,${buf.toString('base64')}`);
      console.log(`[FOTO] ${v.Codigo} ← foto de referencia`);
    } catch (e) { fotosRevisadas = false; console.error('[FOTO] referencia', v.Codigo, e.message); }
  }
}

// ---------- Catálogo público ----------
app.get('/api/vehiculos', ok(async (req, res) => {
  await fotosDeReferencia().catch(() => {});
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
const espera = ms => new Promise(r => setTimeout(r, ms));
app.post('/api/login', ok(async (req, res) => {
  const b = req.body || {};
  const usuario = String(b.usuario || 'admin').trim().toLowerCase();
  const clave = String(b.clave || b.pin || '');
  let s = null;
  if (usuario === 'admin') {
    if (!PIN()) return res.status(503).json({ error: 'Falta la contraseña del administrador: agrega ADMIN_PIN en Vercel (Settings → Environment Variables).' });
    if (clave === PIN()) s = ADMIN;
  } else {
    const f = (await q('SELECT * FROM "Usuarios" WHERE lower("Usuario") = $1 AND "Activo"', [usuario]))[0];
    if (f && claveCorrecta(clave, f.ClaveHash)) s = { u: f.Usuario, n: f.Nombre, r: f.Rol };
  }
  if (!s) { await espera(700); return res.status(401).json({ error: 'Usuario o contraseña incorrectos.' }); }
  console.log(`[LOGIN] ${s.u}`);
  const token = firmar(s);
  res.set('Set-Cookie', cookieSesion(req, token, HORAS_SESION * 3600));   // la guía usa la misma sesión
  res.json({ token, usuario: s.u, nombre: s.n, rol: s.r });
}));
app.post('/api/salir', (req, res) => { res.set('Set-Cookie', cookieSesion(req, '', 0)); res.json({ ok: true }); });
app.get('/api/admin/vendedores', equipo, ok(async (req, res) => {
  const usuarios = (await q('SELECT "Nombre" FROM "Usuarios" WHERE "Activo" ORDER BY "Nombre"')).map(u => u.Nombre);
  const planilla = ['Carlos Alberto Torres Hernández', 'José Miguel Quineta Martínez'];      // vendedores de la planilla
  res.json({ yo: req.usuario.n, lista: [...new Set([req.usuario.n, ...usuarios, ...planilla])] });
}));
app.get('/api/admin/interesados/nuevos', equipo, ok(async (req, res) => {
  const r = (await q(`SELECT COUNT(*)::int AS n, MAX("InteresadoId") AS ultimo FROM "Interesados" WHERE "Estado" = 'Nuevo'`))[0];
  res.json({ n: r.n, ultimo: r.ultimo || 0 });
}));
app.get('/api/sesion', equipo, (req, res) => res.json({ usuario: req.usuario.u, nombre: req.usuario.n, rol: req.usuario.r }));
app.get('/api/admin/vehiculos', equipo, ok(async (req, res) => {
  res.json(await q('SELECT * FROM "Vehiculos" ORDER BY "Estado", "Codigo" DESC'));
}));
app.get('/api/admin/resumen', equipo, ok(async (req, res) => {
  const [k, m, tipos, modelos, nuevos] = await Promise.all([
    q('SELECT * FROM "vw_Indicadores"'),
    q('SELECT * FROM "vw_ResumenMensual" ORDER BY "Mes"'),
    q(`SELECT v."Tipo", COUNT(*)::int AS "Unidades", SUM(s."Precio") AS "Ventas", SUM(s."Precio" - v."Costo") AS "Utilidad"
       FROM "Ventas" s JOIN "Vehiculos" v ON v."VehiculoId" = s."VehiculoId" GROUP BY 1 ORDER BY 2 DESC, 3 DESC`),
    q(`SELECT v."Marca" || ' ' || v."Modelo" AS "Modelo", COUNT(*)::int AS "Unidades", SUM(s."Precio" - v."Costo") AS "Utilidad"
       FROM "Ventas" s JOIN "Vehiculos" v ON v."VehiculoId" = s."VehiculoId" GROUP BY 1 ORDER BY 2 DESC, 3 DESC LIMIT 6`),
    q(`SELECT COUNT(*)::int AS n FROM "Interesados" WHERE "Estado" = 'Nuevo'`)]);
  res.json({ indicadores: k[0], meses: m, porTipo: tipos, topModelos: modelos, interesadosNuevos: nuevos[0].n });
}));
app.get('/api/admin/compras', soloAdmin, ok(async (req, res) => {
  res.json(await q(`SELECT v.*, c."RegistradoPor" FROM "vw_Compras" v JOIN "Compras" c ON c."Numero" = v."N° compra"
                    ORDER BY v."Fecha" DESC, v."N° compra" DESC`));
}));
app.get('/api/admin/ventas', equipo, ok(async (req, res) => {
  res.json(await q(`SELECT v.*, s."RegistradoPor" FROM "vw_Ventas" v JOIN "Ventas" s ON s."Numero" = v."N° venta"
                    ORDER BY v."Fecha" DESC, v."N° venta" DESC`));
}));
app.get('/api/admin/proveedores', soloAdmin, ok(async (req, res) => {
  res.json(await q('SELECT * FROM "Proveedores" ORDER BY "Nombre"'));
}));
app.get('/api/admin/clientes', equipo, ok(async (req, res) => {
  res.json(await q('SELECT * FROM "Clientes" ORDER BY "Nombre"'));
}));

const vacio = v => (v === '' || v === undefined ? null : v);
app.post('/api/admin/compras', soloAdmin, ok(async (req, res) => {
  const b = req.body || {};
  const r = (await q(`SELECT sp_registrar_compra($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) AS v`, [
    b.fecha, b.proveedorId, b.marca, b.modelo, b.anio, b.tipo, b.color, b.kilometraje, b.transmision, b.combustible,
    b.costo, vacio(b.precioVenta), b.formaPago || 'Transferencia', vacio(b.descripcion)]))[0].v;
  await q('UPDATE "Compras" SET "RegistradoPor" = $1 WHERE "Numero" = $2', [req.usuario.n, r.NumeroCompra]);
  console.log(`[COMPRA] ${r.NumeroCompra} · ${r.Codigo} ${b.marca} ${b.modelo} · $${b.costo}`);
  res.json(r);
}));

app.post('/api/admin/ventas', equipo, ok(async (req, res) => {
  const b = req.body || {};
  const v = (await q(`SELECT sp_registrar_venta($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) AS v`, [
    b.vehiculoId, b.fecha, vacio(b.clienteId), vacio(b.clienteNombre), vacio(b.clienteDUI), vacio(b.clienteTelefono),
    vacio(b.clienteCorreo), vacio(b.precio), b.formaPago || 'Contado', vacio(b.vendedor) || req.usuario.n]))[0].v;
  await q('UPDATE "Ventas" SET "RegistradoPor" = $1 WHERE "Numero" = $2', [req.usuario.n, v['N° venta']]);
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

// ---------- Ficha pública de cada vehículo ----------
const CAMPOS_PUBLICOS = `"VehiculoId", "Codigo", "Marca", "Modelo", "Anio", "Tipo", "Color", "Kilometraje", "Transmision",
                         "Combustible", "PrecioVenta", "Estado", "FechaIngreso", "Descripcion", "Foto"`;
async function vehiculoPublico(codigo) {
  const v = (await q(`SELECT ${CAMPOS_PUBLICOS} FROM "Vehiculos" WHERE "Codigo" = $1`, [String(codigo || '').toUpperCase()]))[0];
  if (!v) return null;
  v.Galeria = (await q('SELECT "FotoId" FROM "GaleriaVehiculos" WHERE "Codigo" = $1 ORDER BY "FotoId"', [v.Codigo]))
    .map(f => `/api/galeria/${f.FotoId}`);
  return v;
}
app.get('/api/vehiculos/:codigo', ok(async (req, res) => {
  const v = await vehiculoPublico(req.params.codigo);
  if (!v) return res.status(404).json({ error: 'Ese vehículo no existe.' });
  res.json(v);
}));
app.get('/api/galeria/:id', ok(async (req, res) => {
  const f = (await q('SELECT "Tipo", "Datos" FROM "GaleriaVehiculos" WHERE "FotoId" = $1', [parseInt(req.params.id, 10) || 0]))[0];
  if (!f) return res.status(404).end();
  res.set('Content-Type', f.Tipo).set('Cache-Control', 'public, max-age=86400').send(f.Datos);
}));

// /auto/VH-034 → la ficha, con título, descripción y foto para la vista previa de WhatsApp y Facebook
const escaparHTML = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PLANTILLA_FICHA = path.join(__dirname, 'plantillas', 'auto.html');
app.get('/auto/:codigo', ok(async (req, res) => {
  const base = `${req.get('x-forwarded-proto') || req.protocol}://${req.get('host')}`;
  let v = null;
  try { v = await vehiculoPublico(req.params.codigo); } catch {}
  const titulo = v ? `${v.Marca} ${v.Modelo} ${v.Anio} · Autolote Royal` : 'Vehículo · Autolote Royal';
  const precio = v ? '$' + (v.PrecioVenta * 1.13).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
  const desc = v ? `${v.Estado === 'Vendido' ? 'Vendido · ' : ''}${precio} IVA incluido · ${v.Color} · ${Number(v.Kilometraje).toLocaleString('en-US')} km · ${v.Transmision} · ${v.Combustible}. Revisado en nuestro taller en San Miguel.`
    : 'Vehículos seminuevos revisados en nuestro taller en San Miguel, El Salvador.';
  const foto = v && v.Foto ? (v.Foto.startsWith('http') ? v.Foto : base + v.Foto) : base + '/img/og.png';
  const html = fs.readFileSync(PLANTILLA_FICHA, 'utf8')
    .replaceAll('{{titulo}}', escaparHTML(titulo)).replaceAll('{{descripcion}}', escaparHTML(desc))
    .replaceAll('{{imagen}}', escaparHTML(foto)).replaceAll('{{url}}', escaparHTML(base + req.originalUrl.split('?')[0]))
    .replaceAll('{{codigo}}', escaparHTML(v ? v.Codigo : String(req.params.codigo).toUpperCase()));
  res.status(v ? 200 : 404).type('html').set('Cache-Control', 'public, max-age=60').send(html);
}));

// ---------- Interesados: prueba de manejo / consultas desde la página ----------
const visitas = new Map();          // límite sencillo: 5 solicitudes cada 10 minutos por conexión
app.post('/api/interesados', ok(async (req, res) => {
  const b = req.body || {};
  if (b.sitio) return res.json({ ok: true });                       // campo trampa: lo llenan solo los robots
  const ip = (req.get('x-forwarded-for') || req.ip || '').split(',')[0].trim();
  const ahora = Date.now(), lista = (visitas.get(ip) || []).filter(t => ahora - t < 600e3);
  if (lista.length >= 5) return res.status(429).json({ error: 'Ya recibimos tus solicitudes. Te contactaremos pronto.' });
  const nombre = String(b.nombre || '').trim().slice(0, 80);
  const telefono = String(b.telefono || '').replace(/[^\d+]/g, '').slice(0, 15);
  if (nombre.length < 2) return res.status(400).json({ error: 'Escribe tu nombre.' });
  if (telefono.replace(/\D/g, '').length < 8) return res.status(400).json({ error: 'Escribe un teléfono de 8 dígitos.' });
  const codigo = b.codigo ? String(b.codigo).toUpperCase().slice(0, 10) : null;
  if (codigo && !(await q('SELECT 1 FROM "Vehiculos" WHERE "Codigo" = $1', [codigo])).length) return res.status(400).json({ error: 'Ese vehículo no existe.' });
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : null;
  const hora = /^\d{2}:\d{2}$/.test(b.hora || '') ? b.hora : null;
  const tipo = b.tipo === 'Consulta' ? 'Consulta' : 'Prueba de manejo';
  const r = (await q(`INSERT INTO "Interesados" ("Nombre", "Telefono", "Codigo", "Tipo", "Fecha", "Hora", "Mensaje")
                      VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING "InteresadoId"`,
    [nombre, telefono, codigo, tipo, fecha, hora, String(b.mensaje || '').trim().slice(0, 400) || null]))[0];
  lista.push(ahora); visitas.set(ip, lista);
  console.log(`[INTERESADO] #${r.InteresadoId} ${tipo} · ${codigo || 'sin vehículo'}`);
  res.json({ ok: true });
}));
app.get('/api/admin/interesados', equipo, ok(async (req, res) => {
  res.json(await q(`SELECT i.*, v."Marca" || ' ' || v."Modelo" || ' ' || v."Anio" AS "Vehiculo"
                    FROM "Interesados" i LEFT JOIN "Vehiculos" v ON v."Codigo" = i."Codigo"
                    ORDER BY (i."Estado" = 'Nuevo') DESC, i."Creado" DESC LIMIT 300`));
}));
app.put('/api/admin/interesados/:id', equipo, ok(async (req, res) => {
  const estado = (req.body || {}).estado;
  if (!['Nuevo', 'Contactado', 'Cerrado'].includes(estado)) return res.status(400).json({ error: 'Estado no válido.' });
  await q('UPDATE "Interesados" SET "Estado" = $1, "Atendio" = $2 WHERE "InteresadoId" = $3', [estado, req.usuario.n, req.params.id]);
  res.json({ ok: true });
}));

// ---------- Editar un vehículo disponible ----------
app.put('/api/admin/vehiculos/:id', soloAdmin, ok(async (req, res) => {
  const b = req.body || {}, id = parseInt(req.params.id, 10);
  const err = m => { const e = new Error(m); e.number = 50030; return e; };
  const r = await transaccion(async t => {
    const v = (await t('SELECT * FROM "Vehiculos" WHERE "VehiculoId" = $1 FOR UPDATE', [id]))[0];
    if (!v) throw err('Ese vehículo no existe.');
    if (v.Estado !== 'Disponible') throw err('Ese vehículo ya se vendió. Para cambiarlo, primero anula la venta.');
    const n = (x, def) => (x === '' || x === undefined || x === null ? def : Number(x));
    const d = {
      Marca: String(b.marca ?? v.Marca).trim(), Modelo: String(b.modelo ?? v.Modelo).trim(), Anio: n(b.anio, v.Anio),
      Tipo: b.tipo ?? v.Tipo, Color: String(b.color ?? v.Color).trim(), Kilometraje: n(b.kilometraje, v.Kilometraje),
      Transmision: b.transmision ?? v.Transmision, Combustible: b.combustible ?? v.Combustible,
      Costo: n(b.costo, v.Costo), PrecioVenta: n(b.precioVenta, v.PrecioVenta),
      Descripcion: b.descripcion === undefined ? v.Descripcion : (String(b.descripcion).trim().slice(0, 400) || null),
    };
    if (!d.Marca || !d.Modelo) throw err('Falta la marca o el modelo.');
    if (!(d.Anio >= 1990 && d.Anio <= 2030)) throw err('El año no es válido.');
    if (!(d.Kilometraje >= 0)) throw err('El kilometraje no es válido.');
    if (!(d.Costo > 0) || !(d.PrecioVenta > 0)) throw err('El costo y el precio deben ser mayores que cero.');
    await t(`UPDATE "Vehiculos" SET "Marca"=$1, "Modelo"=$2, "Anio"=$3, "Tipo"=$4, "Color"=$5, "Kilometraje"=$6, "Transmision"=$7,
             "Combustible"=$8, "Costo"=$9, "PrecioVenta"=$10, "Descripcion"=$11 WHERE "VehiculoId"=$12`,
      [d.Marca, d.Modelo, d.Anio, d.Tipo, d.Color, d.Kilometraje, d.Transmision, d.Combustible, d.Costo, d.PrecioVenta, d.Descripcion, id]);
    if (d.Costo !== Number(v.Costo)) {        // el costo también está en la compra: se corrige con su IVA
      await t(`UPDATE "CompraDetalle" SET "Costo" = $1, "IVA" = ROUND($1 * (SELECT "Valor" FROM "Parametros" WHERE "Clave" = 'IVA'), 2)
               WHERE "VehiculoId" = $2`, [d.Costo, id]);
    }
    return { ...v, ...d };
  });
  console.log(`[EDITAR] ${r.Codigo} por ${req.usuario.u}`);
  res.json(r);
}));

// ---------- Fotos extra (galería) ----------
app.post('/api/admin/vehiculos/:id/galeria', soloAdmin, ok(async (req, res) => {
  const v = (await q('SELECT "Codigo" FROM "Vehiculos" WHERE "VehiculoId" = $1', [req.params.id]))[0];
  if (!v) return res.status(404).json({ error: 'Ese vehículo no existe.' });
  if ((await q('SELECT COUNT(*)::int AS n FROM "GaleriaVehiculos" WHERE "Codigo" = $1', [v.Codigo]))[0].n >= 8) {
    return res.status(400).json({ error: 'Cada vehículo puede tener hasta 8 fotos extra.' });
  }
  const m = /^data:image\/(jpeg|jpg|png|webp);base64,(.+)$/i.exec((req.body || {}).imagen || '');
  if (!m) return res.status(400).json({ error: 'La foto debe ser JPG, PNG o WEBP.' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 4 * 1024 * 1024) return res.status(400).json({ error: 'La foto pesa más de 4 MB.' });
  const r = (await q(`INSERT INTO "GaleriaVehiculos" ("Codigo", "Tipo", "Datos") VALUES ($1, $2, $3) RETURNING "FotoId"`,
    [v.Codigo, 'image/' + (m[1].toLowerCase() === 'jpg' ? 'jpeg' : m[1].toLowerCase()), buf]))[0];
  res.json({ ok: true, url: `/api/galeria/${r.FotoId}`, id: r.FotoId });
}));
app.get('/api/admin/vehiculos/:id/galeria', equipo, ok(async (req, res) => {
  res.json(await q(`SELECT g."FotoId" FROM "GaleriaVehiculos" g JOIN "Vehiculos" v ON v."Codigo" = g."Codigo"
                    WHERE v."VehiculoId" = $1 ORDER BY g."FotoId"`, [req.params.id]));
}));
app.delete('/api/admin/galeria/:id', soloAdmin, ok(async (req, res) => {
  await q('DELETE FROM "GaleriaVehiculos" WHERE "FotoId" = $1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- Anular ventas ----------
app.post('/api/admin/ventas/:numero/anular', soloAdmin, ok(async (req, res) => {
  const r = (await q('SELECT sp_anular_venta($1, $2, $3) AS v', [req.params.numero, (req.body || {}).motivo || '', req.usuario.n]))[0].v;
  console.log(`[ANULADA] ${r.Numero} · ${r.Codigo} · ${r.Motivo}`);
  res.json(r);
}));
app.get('/api/admin/ventas-anuladas', equipo, ok(async (req, res) => {
  res.json(await q(`SELECT a."Numero", a."Fecha", cl."Nombre" AS "Cliente", v."Codigo", v."Marca" || ' ' || v."Modelo" AS "Vehiculo",
                           a."Precio", a."IVA", a."Motivo", a."AnuladaPor", a."Anulada"
                    FROM "VentasAnuladas" a JOIN "Vehiculos" v ON v."VehiculoId" = a."VehiculoId"
                    JOIN "Clientes" cl ON cl."ClienteId" = a."ClienteId" ORDER BY a."Anulada" DESC`));
}));

// ---------- Comprobante de venta (se imprime o guarda en PDF desde el navegador) ----------
app.get('/api/admin/ventas/:numero/comprobante', equipo, ok(async (req, res) => {
  const r = (await q(`SELECT s."Numero", s."Fecha", s."Precio", s."IVA", s."FormaPago", s."Vendedor", s."RegistradoPor", s."Registrado",
                             cl."Nombre" AS "Cliente", cl."DUI", cl."Telefono", cl."Correo",
                             v."Codigo", v."Marca", v."Modelo", v."Anio", v."Tipo", v."Color", v."Kilometraje", v."Transmision", v."Combustible"
                      FROM "Ventas" s JOIN "Clientes" cl ON cl."ClienteId" = s."ClienteId" JOIN "Vehiculos" v ON v."VehiculoId" = s."VehiculoId"
                      WHERE s."Numero" = $1`, [req.params.numero]))[0];
  if (!r) return res.status(404).json({ error: 'Esa venta no existe (o fue anulada).' });
  res.json(r);
}));

// ---------- Usuarios del panel (solo el administrador) ----------
app.get('/api/admin/usuarios', soloAdmin, ok(async (req, res) => {
  res.json(await q('SELECT "UsuarioId", "Usuario", "Nombre", "Rol", "Activo", "Creado" FROM "Usuarios" ORDER BY "Activo" DESC, "Nombre"'));
}));
app.post('/api/admin/usuarios', soloAdmin, ok(async (req, res) => {
  const b = req.body || {};
  const usuario = String(b.usuario || '').trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return res.status(400).json({ error: 'El usuario debe tener de 3 a 30 letras o números, sin espacios.' });
  if (usuario === 'admin') return res.status(400).json({ error: '"admin" ya existe: entra con la contraseña de Vercel.' });
  const nombre = String(b.nombre || '').trim().slice(0, 80);
  if (nombre.length < 3) return res.status(400).json({ error: 'Escribe el nombre completo.' });
  if (String(b.clave || '').length < 6) return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
  const rol = b.rol === 'admin' ? 'admin' : 'vendedor';
  try {
    const r = (await q(`INSERT INTO "Usuarios" ("Usuario", "Nombre", "Rol", "ClaveHash") VALUES ($1, $2, $3, $4) RETURNING "UsuarioId"`,
      [usuario, nombre, rol, cifrarClave(b.clave)]))[0];
    console.log(`[USUARIO] ${usuario} (${rol}) creado por ${req.usuario.u}`);
    res.json({ ok: true, id: r.UsuarioId });
  } catch (e) {
    if (e.code === '23505') return res.status(400).json({ error: 'Ese usuario ya existe.' });
    throw e;
  }
}));
app.put('/api/admin/usuarios/:id', soloAdmin, ok(async (req, res) => {
  const b = req.body || {};
  if (b.activo !== undefined) await q('UPDATE "Usuarios" SET "Activo" = $1 WHERE "UsuarioId" = $2', [!!b.activo, req.params.id]);
  if (b.rol) await q('UPDATE "Usuarios" SET "Rol" = $1 WHERE "UsuarioId" = $2', [b.rol === 'admin' ? 'admin' : 'vendedor', req.params.id]);
  if (b.clave !== undefined) {
    if (String(b.clave).length < 6) return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres.' });
    await q('UPDATE "Usuarios" SET "ClaveHash" = $1 WHERE "UsuarioId" = $2', [cifrarClave(b.clave), req.params.id]);
  }
  res.json({ ok: true });
}));

// ---------- Car wash: lavados del inventario y de clientes ----------
const DIAS_LAVADO = 7;                         // un carro del inventario "toca lavar" si pasa más de esto sin lavarse
const SERVICIOS_CW = ['Lavado sencillo', 'Lavado completo', 'Lavado y encerado', 'Limpieza de interiores', 'Pulido'];
const LAVADORES = ['Luis Fernando García Pérez', 'Kevin Alexander Morales Díaz'];   // car wash en la planilla
app.get('/api/admin/carwash', equipo, ok(async (req, res) => {
  const [inv, clientes, historial, r] = await Promise.all([
    q(`SELECT v."VehiculoId", v."Codigo", v."Marca", v."Modelo", v."Anio", v."Color", v."Foto", v."FechaIngreso",
              u."Fecha" AS "UltimoLavado", u."Servicio" AS "UltimoServicio", u."Lavador" AS "UltimoLavador",
              ((now() AT TIME ZONE 'America/El_Salvador')::date - COALESCE(u."Fecha", v."FechaIngreso")) AS "Dias"
       FROM "Vehiculos" v
       LEFT JOIN LATERAL (SELECT "Fecha", "Servicio", "Lavador" FROM "LavadosCarwash" l
                          WHERE l."Tipo" = 'Inventario' AND l."Codigo" = v."Codigo" ORDER BY "Fecha" DESC, "LavadoId" DESC LIMIT 1) u ON TRUE
       WHERE v."Estado" = 'Disponible' ORDER BY (u."Fecha" IS NULL) DESC, u."Fecha", v."Codigo"`),
    q(`SELECT * FROM "LavadosCarwash" WHERE "Tipo" = 'Cliente' ORDER BY ("Estado" = 'Entregado'), "Fecha" DESC, "LavadoId" DESC LIMIT 150`),
    q(`SELECT l.*, v."Marca" || ' ' || v."Modelo" AS "Vehiculo" FROM "LavadosCarwash" l LEFT JOIN "Vehiculos" v ON v."Codigo" = l."Codigo"
       WHERE l."Tipo" = 'Inventario' ORDER BY l."Fecha" DESC, l."LavadoId" DESC LIMIT 60`),
    q(`SELECT COUNT(*) FILTER (WHERE "Fecha" = (now() AT TIME ZONE 'America/El_Salvador')::date)::int AS "Hoy",
              COALESCE(SUM("Precio") FILTER (WHERE "Fecha" = (now() AT TIME ZONE 'America/El_Salvador')::date AND "Tipo" = 'Cliente' AND "Pagado"), 0) AS "CobradoHoy",
              COALESCE(SUM("Precio") FILTER (WHERE "Tipo" = 'Cliente' AND "Pagado" AND date_trunc('month', "Fecha") = date_trunc('month', (now() AT TIME ZONE 'America/El_Salvador')::date)), 0) AS "CobradoMes",
              COUNT(*) FILTER (WHERE "Tipo" = 'Cliente' AND "Estado" <> 'Entregado')::int AS "Pendientes",
              COUNT(*) FILTER (WHERE "Tipo" = 'Cliente' AND NOT "Pagado")::int AS "SinPagar"
       FROM "LavadosCarwash"`)]);
  const porLavar = inv.filter(v => v.Dias === null || v.Dias > DIAS_LAVADO || !v.UltimoLavado).length;
  res.json({ inventario: inv, clientes, historial, resumen: { ...r[0], PorLavar: porLavar }, diasLavado: DIAS_LAVADO, servicios: SERVICIOS_CW, lavadores: LAVADORES });
}));
app.post('/api/admin/carwash', equipo, ok(async (req, res) => {
  const b = req.body || {};
  const tipo = b.tipo === 'Cliente' ? 'Cliente' : 'Inventario';
  const err = m => res.status(400).json({ error: m });
  const servicio = String(b.servicio || '').trim().slice(0, 40);
  if (!servicio) return err('Elige el servicio.');
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(b.fecha || '') ? b.fecha : new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10);
  const texto = (v, n) => (String(v ?? '').trim().slice(0, n) || null);
  let codigo = null, precio = null, pagado = false, estado = 'Listo';
  if (tipo === 'Inventario') {
    codigo = String(b.codigo || '').toUpperCase();
    if (!(await q('SELECT 1 FROM "Vehiculos" WHERE "Codigo" = $1', [codigo])).length) return err('Ese vehículo no existe.');
  } else {
    if (!texto(b.placa, 12) && !texto(b.vehiculo, 80)) return err('Escribe la placa o el vehículo del cliente.');
    precio = Number(b.precio);
    if (!(precio > 0)) return err('Escribe el precio del lavado.');
    pagado = !!b.pagado;
    estado = ['En espera', 'Lavando', 'Listo', 'Entregado'].includes(b.estado) ? b.estado : 'En espera';
  }
  const r = (await q(`INSERT INTO "LavadosCarwash" ("Tipo", "Fecha", "Codigo", "Placa", "Vehiculo", "Cliente", "Telefono", "Servicio", "Precio",
                        "Pagado", "FormaPago", "Estado", "Lavador", "Observacion", "RegistradoPor")
                      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15) RETURNING "LavadoId"`,
    [tipo, fecha, codigo, tipo === 'Cliente' ? texto(b.placa, 12)?.toUpperCase() ?? null : null, tipo === 'Cliente' ? texto(b.vehiculo, 80) : null,
     tipo === 'Cliente' ? texto(b.cliente, 80) : null, tipo === 'Cliente' ? texto(b.telefono, 20) : null, servicio, precio,
     pagado, pagado ? (texto(b.formaPago, 20) || 'Efectivo') : null, estado, texto(b.lavador, 80), texto(b.observacion, 300), req.usuario.n]))[0];
  console.log(`[CARWASH] #${r.LavadoId} ${tipo} ${codigo || b.placa || ''} · ${servicio}`);
  res.json({ ok: true, id: r.LavadoId });
}));
app.put('/api/admin/carwash/:id', equipo, ok(async (req, res) => {
  const b = req.body || {};
  if (b.estado !== undefined) {
    if (!['En espera', 'Lavando', 'Listo', 'Entregado'].includes(b.estado)) return res.status(400).json({ error: 'Estado no válido.' });
    await q('UPDATE "LavadosCarwash" SET "Estado" = $1 WHERE "LavadoId" = $2', [b.estado, req.params.id]);
  }
  if (b.pagado !== undefined) {
    await q('UPDATE "LavadosCarwash" SET "Pagado" = $1, "FormaPago" = CASE WHEN $1 THEN COALESCE($2, "FormaPago", \'Efectivo\') ELSE NULL END WHERE "LavadoId" = $3',
      [!!b.pagado, b.formaPago || null, req.params.id]);
  }
  res.json({ ok: true });
}));
app.delete('/api/admin/carwash/:id', soloAdmin, ok(async (req, res) => {
  await q('DELETE FROM "LavadosCarwash" WHERE "LavadoId" = $1', [req.params.id]);
  res.json({ ok: true });
}));

// ---------- Descargas de Excel desde el panel ----------
app.get('/api/admin/excel', equipo, ok(async (req, res) => {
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
  if (!PIN() || (req.query.llave || req.get('x-admin-pin')) !== PIN()) {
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
app.get('/api/guia/excel', equipo, (req, res) => {
  try { res.json(contabilidad.leer()); }
  catch (e) { console.error('[Excel contable]', e.message); res.status(e.number === 50030 ? 404 : 500).json({ error: e.message }); }
});

app.get('/api/guia/bd', equipo, ok(async (req, res) => {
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

// La guía muestra la contabilidad: se abre solo con la sesión del panel (misma contraseña)
app.get(['/guia', '/guia/', '/guia/index.html'], ok(async (req, res) => {
  const s = await sesion(req);
  res.set('Cache-Control', 'no-store');
  res.sendFile(path.join(__dirname, 'plantillas', s ? 'guia.html' : 'guia-login.html'));
}));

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
  console.log('  Cierra las otras ventanas del servidor y vuelve a ejecutar npm start.');
  console.log('==============================================');
  process.exitCode = 1;
});
}

// En tu PC (node server.js) se enciende el servidor; en Vercel solo se exporta la app
if (require.main === module && !process.env.VERCEL) arrancar();
module.exports = app;
