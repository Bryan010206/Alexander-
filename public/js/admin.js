// Panel administrativo: compras, ventas, inventario, interesados y usuarios (base en línea)
const IVA = 0.13, MARGEN = 0.25;
let sesion = JSON.parse(sessionStorage.getItem('sesion') || 'null');
let vehiculos = [], ultimoNuevo = null;
const $ = s => document.querySelector(s);
const fecha = d => d ? new Date(d).toLocaleDateString('es-SV', { timeZone: 'UTC' }) : '';
const fechaHora = d => d ? new Date(d).toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'short' }) : '';
const hoy = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const esAdmin = () => sesion && sesion.rol === 'admin';

async function api(url, opciones = {}) {
  const r = await fetch(url, { ...opciones, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (sesion ? sesion.token : ''), ...(opciones.headers || {}) } });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { salir(); throw new Error(data.error || 'Tu sesión terminó. Vuelve a entrar.'); }
  if (!r.ok) throw new Error(data.error || 'Error del servidor');
  return data;
}
function aviso(titulo, texto, mal = false) {
  const a = $('#aviso');
  a.innerHTML = `<b>${esc(titulo)}</b>${texto}`;
  a.className = 'aviso ver' + (mal ? ' mal' : '');
  clearTimeout(a._t); a._t = setTimeout(() => a.className = 'aviso', mal ? 7000 : 6000);
}
const avisoError = (titulo, err) => aviso(titulo, esc(err.message), true);

// ---------- fotos ----------
function leerFoto(file, max = 1600) {   // reduce la foto para que no pese tanto
  return new Promise((ok, mal) => {
    if (!file) return ok(null);
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => mal(new Error('No se pudo leer la imagen.'));
    img.src = url;
  });
}
async function subirFoto(id, file) {
  const imagen = await leerFoto(file);
  return api(`/api/admin/vehiculos/${id}/foto`, { method: 'POST', body: JSON.stringify({ imagen }) });
}
let fotoPara = null;
$('#foto-input').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f || !fotoPara) return;
  try { await subirFoto(fotoPara.id, f); ultimoNuevo = fotoPara.codigo; aviso('Foto guardada', `${fotoPara.codigo} ya muestra su foto en el catálogo.`); cargarInventario(); }
  catch (err) { avisoError('No se subió la foto', err); }
});

// ---------- ingreso y sesión ----------
$('#form-login').addEventListener('submit', async e => {
  e.preventDefault();
  const boton = e.target.querySelector('button');
  boton.disabled = true; $('#login-error').textContent = '';
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: $('#usuario').value, clave: $('#clave').value }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'No se pudo entrar.');
    sesion = j; sessionStorage.setItem('sesion', JSON.stringify(j)); $('#clave').value = '';
    entrar();
  } catch (err) { $('#login-error').textContent = err.message; }
  finally { boton.disabled = false; }
});
function salir() {
  sessionStorage.removeItem('sesion'); sessionStorage.removeItem('pin'); sesion = null;
  fetch('/api/salir', { method: 'POST' }).catch(() => {});          // cierra también la guía
  clearInterval(vigilante); $('#app').hidden = true; $('#login').hidden = false;
}
$('#btn-salir').addEventListener('click', salir);
function entrar() {
  $('#login').hidden = true; $('#app').hidden = false;
  $('#quien').innerHTML = `${esc(sesion.nombre)}<small>Usuario ${esc(sesion.usuario)} · ${esAdmin() ? 'administrador' : 'vendedor'}</small>`;
  document.querySelectorAll('[data-rol="admin"]').forEach(el => { el.hidden = !esAdmin(); });
  iniciar();
  vigilarInteresados();
}

// ---------- aviso cuando llega un interesado (revisa cada 45 segundos mientras el panel está abierto) ----------
let vigilante = null, ultimoInteresado = null;
const TITULO = document.title;
function sonar() {
  try {
    const c = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1175].forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f; o.connect(g); g.connect(c.destination);
      g.gain.setValueAtTime(0.0001, c.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, c.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + i * 0.18 + 0.16);
      o.start(c.currentTime + i * 0.18); o.stop(c.currentTime + i * 0.18 + 0.17);
    });
  } catch {}
}
async function revisarInteresados() {
  if (!sesion) return;
  try {
    const { n, ultimo } = await api('/api/admin/interesados/nuevos');
    globo(n);
    document.title = n ? `(${n}) ${TITULO}` : TITULO;
    if (ultimoInteresado !== null && ultimo > ultimoInteresado) {
      sonar();
      aviso('Nuevo interesado', `Alguien pidió una prueba de manejo. <a href="#" data-ir="interesados" style="color:#fff;font-weight:700;text-decoration:underline">Ver interesados →</a>`);
      if ('Notification' in window && Notification.permission === 'granted') {
        const noti = new Notification('Autolote Royal · nuevo interesado', { body: 'Alguien pidió una prueba de manejo desde la página.', icon: '/img/favicon.png' });
        noti.onclick = () => { window.focus(); mostrar('interesados'); noti.close(); };
      }
      if (document.querySelector('#v-interesados.activa')) cargarInteresados();
    }
    ultimoInteresado = ultimo;
  } catch {}
}
function vigilarInteresados() {
  clearInterval(vigilante); ultimoInteresado = null;
  revisarInteresados(); vigilante = setInterval(revisarInteresados, 45000);
  pintarBotonAvisos();
}
function pintarBotonAvisos() {
  const b = $('#btn-avisos');
  if (!('Notification' in window)) { b.hidden = true; return; }
  b.textContent = Notification.permission === 'granted' ? 'Avisos activados ✓' : Notification.permission === 'denied' ? 'Avisos bloqueados en el navegador' : 'Activar avisos en esta computadora';
  b.disabled = Notification.permission !== 'default';
}
$('#btn-avisos').addEventListener('click', async () => {
  await Notification.requestPermission(); pintarBotonAvisos();
  if (Notification.permission === 'granted') aviso('Avisos activados', 'Cuando alguien pida una prueba de manejo te sale un aviso y suena, mientras el panel esté abierto.');
});
document.addEventListener('click', e => { const a = e.target.closest('[data-ir]'); if (a) { e.preventDefault(); mostrar(a.dataset.ir); } });

// ---------- navegación ----------
document.querySelectorAll('.lateral button[data-vista]').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.vista)));
function mostrar(v) {
  document.querySelectorAll('.lateral button[data-vista]').forEach(b => b.setAttribute('aria-current', b.dataset.vista === v));
  document.querySelectorAll('.vista').forEach(s => s.classList.toggle('activa', s.id === 'v-' + v));
  Promise.resolve(({ resumen: cargarResumen, inventario: cargarInventario, compras: cargarCompras, ventas: cargarVentas, venta: prepararVenta,
    interesados: cargarInteresados, usuarios: cargarUsuarios, carwash: cargarCarwash }[v] || (() => {}))())
    .catch(err => aviso('No se pudieron cargar los datos', esc(err.message) + ' Intenta de nuevo.', true));
}

// ---------- resumen ----------
function barrasMes(sel, meses, series, max) {
  $(sel).innerHTML = meses.map(m => {
    const [y, mo] = m.Mes.split('-');
    return `<div class="mes" title="${series.map(s => `${s.t}: ${dinero(s.v(m))}`).join(' · ')}">
      <div class="barras">${series.map(s => `<i class="${s.c}${s.v(m) < 0 ? ' neg' : ''}" style="height:${Math.abs(s.v(m)) / max * 100}%"></i>`).join('')}</div>
      <span>${MESES[+mo - 1]} ${y.slice(2)}</span></div>`;
  }).join('');
}
function barrasH(sel, filas, etiqueta, valor, texto) {
  const max = Math.max(1, ...filas.map(valor));
  $(sel).innerHTML = filas.length ? filas.map(f => `<div class="hbarra"><b title="${esc(etiqueta(f))}">${esc(etiqueta(f))}</b>
    <div class="pista"><i style="width:${valor(f) / max * 100}%"></i></div><span>${texto(f)}</span></div>`).join('')
    : '<p class="sub">Todavía no hay ventas.</p>';
}
async function cargarResumen() {
  const { indicadores: k, meses, porTipo, topModelos, interesadosNuevos } = await api('/api/admin/resumen');
  $('#r-disp').textContent = k['Vehículos disponibles'];
  $('#r-valor').textContent = 'Inventario al costo: ' + dineroCorto(k['Valor del inventario']);
  $('#r-vend').textContent = k['Vehículos vendidos'];
  $('#r-ventas').textContent = dineroCorto(k['Ventas acumuladas']);
  $('#r-util').textContent = dineroCorto(k['Utilidad bruta acumulada']);
  $('#r-margen').textContent = k['Ventas acumuladas'] ? `Margen ${(k['Utilidad bruta acumulada'] / k['Ventas acumuladas'] * 100).toFixed(1)}% sobre ventas` : '';
  $('#actualizado').textContent = 'Actualizado: ' + new Date().toLocaleTimeString('es-SV');
  globo(interesadosNuevos);
  const ult = meses.slice(-12);
  barrasMes('#grafica', ult, [{ t: 'Ventas', c: 'v', v: m => m['Ventas (sin IVA)'] }, { t: 'Costo', c: 'c', v: m => m['Costo de ventas'] }],
    Math.max(1, ...ult.map(m => m['Ventas (sin IVA)'])));
  barrasMes('#grafica-util', ult, [{ t: 'Utilidad', c: 'u', v: m => m['Utilidad bruta'] }],
    Math.max(1, ...ult.map(m => Math.abs(m['Utilidad bruta']))));
  barrasH('#por-tipo', porTipo, f => f.Tipo, f => f.Unidades, f => `${f.Unidades} · ${dineroCorto(f.Utilidad)} de utilidad`);
  barrasH('#top-modelos', topModelos, f => f.Modelo, f => f.Unidades, f => `${f.Unidades} vendido${f.Unidades === 1 ? '' : 's'}`);
}
function globo(n) { const g = $('#globo-interesados'); g.textContent = n; g.hidden = !n; }

// ---------- tablas ----------
function tabla(sel, filas, columnas, vacio = 'No hay registros.') {
  $(sel).innerHTML = `<thead><tr>${columnas.map(c => `<th class="${c.num ? 'num' : ''}">${c.t}</th>`).join('')}</tr></thead>
  <tbody>${filas.length ? filas.map(f => `<tr class="${ultimoNuevo && Object.values(f).includes(ultimoNuevo) ? 'nuevo' : ''}">${columnas.map(c =>
    `<td class="${c.num ? 'num' : ''} ${c.cl || ''}">${c.f ? c.f(f) : esc(f[c.k] ?? '')}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${columnas.length}" style="text-align:center;color:var(--texto-suave);padding:28px">${vacio}</td></tr>`}</tbody>`;
}
let inventario = [];
async function cargarInventario() {
  inventario = await api('/api/admin/vehiculos');
  const est = $('#f-estado').value;
  tabla('#t-inventario', inventario.filter(v => est === 'todos' || v.Estado === est), [
    { t: 'Foto', f: v => `<div class="miniatura">${v.Foto ? `<img src="${v.Foto}" alt="">` : autoSVG(v.Tipo, v.Color)}</div>` },
    { t: 'Código', k: 'Codigo' }, { t: 'Vehículo', f: v => `<b style="font-weight:600">${esc(v.Marca)} ${esc(v.Modelo)} ${v.Anio}</b><br><small>${esc(v.Tipo)} · ${esc(v.Color)}</small>` },
    { t: 'Km', num: 1, f: v => Number(v.Kilometraje).toLocaleString('en-US') },
    { t: 'Costo', num: 1, f: v => dinero(v.Costo) }, { t: 'Precio venta', num: 1, f: v => dinero(v.PrecioVenta) },
    { t: 'Estado', f: v => `<span class="estado ${v.Estado}">${v.Estado}</span>` },
    { t: 'Acciones', f: v => `<div class="acciones-fila">
        <a class="btn-mini" href="/auto/${v.Codigo}" target="_blank" rel="noopener">Ficha</a>
        ${esAdmin() ? `<button class="btn-mini" type="button" data-foto="${v.VehiculoId}" data-codigo="${v.Codigo}">${v.Foto ? 'Foto' : 'Subir foto'}</button>
        <button class="btn-mini" type="button" data-galeria="${v.VehiculoId}">Más fotos</button>
        ${v.Estado === 'Disponible' ? `<button class="btn-mini" type="button" data-editar="${v.VehiculoId}">Editar</button>` : ''}` : ''}</div>` }]);
}
$('#f-estado').addEventListener('change', cargarInventario);
async function cargarCompras() {
  tabla('#t-compras', await api('/api/admin/compras'), [
    { t: 'N° compra', k: 'N° compra' }, { t: 'Fecha', f: r => fecha(r.Fecha) }, { t: 'Proveedor', k: 'Proveedor' }, { t: 'Código', k: 'Codigo' },
    { t: 'Vehículo', k: 'Vehículo' }, { t: 'Costo', num: 1, f: r => dinero(r.Costo) }, { t: 'IVA', num: 1, f: r => dinero(r['IVA crédito fiscal']) },
    { t: 'Total', num: 1, f: r => dinero(r['Total pagado']) }, { t: 'Registró', f: r => esc(r.RegistradoPor || '—') }]);
}
async function cargarVentas() {
  const [ventas, anuladas] = await Promise.all([api('/api/admin/ventas'), api('/api/admin/ventas-anuladas')]);
  tabla('#t-ventas', ventas, [
    { t: 'N° venta', k: 'N° venta' }, { t: 'Fecha', f: r => fecha(r.Fecha) }, { t: 'Cliente', k: 'Cliente' }, { t: 'Código', k: 'Codigo' },
    { t: 'Vehículo', k: 'Vehículo' }, { t: 'Precio', num: 1, f: r => dinero(r['Precio (sin IVA)']) }, { t: 'IVA', num: 1, f: r => dinero(r['IVA débito fiscal']) },
    { t: 'Utilidad', num: 1, f: r => dinero(r['Utilidad bruta']) }, { t: 'Pago', k: 'Forma de pago' }, { t: 'Registró', f: r => esc(r.RegistradoPor || '—') },
    { t: 'Acciones', f: r => `<div class="acciones-fila">
        <a class="btn-mini" href="/admin/comprobante.html?n=${encodeURIComponent(r['N° venta'])}" target="_blank" rel="noopener">Comprobante</a>
        ${esAdmin() ? `<button class="btn-mini rojo" type="button" data-anular="${esc(r['N° venta'])}" data-desc="${esc(`${r['N° venta']} · ${r['Vehículo']} · ${r.Cliente}`)}">Anular</button>` : ''}</div>` }]);
  $('#caja-anuladas').hidden = !anuladas.length;
  tabla('#t-anuladas', anuladas, [
    { t: 'N° venta', k: 'Numero' }, { t: 'Fecha', f: r => fecha(r.Fecha) }, { t: 'Cliente', k: 'Cliente' }, { t: 'Vehículo', f: r => `${esc(r.Codigo)} · ${esc(r.Vehiculo)}` },
    { t: 'Precio', num: 1, f: r => dinero(r.Precio) }, { t: 'Motivo', k: 'Motivo', cl: 'mensaje' }, { t: 'Anuló', f: r => `${esc(r.AnuladaPor || '')}<br><small>${fechaHora(r.Anulada)}</small>` }]);
}

// ---------- editar vehículo ----------
const dlgEditar = $('#dlg-editar'), fe = $('#form-editar');
let editando = null;
function abrirEditar(id) {
  const v = inventario.find(x => x.VehiculoId == id);
  if (!v) return;
  editando = v;
  $('#dlg-editar-t').textContent = `Editar ${v.Codigo} · ${v.Marca} ${v.Modelo}`;
  Object.entries({ marca: v.Marca, modelo: v.Modelo, anio: v.Anio, tipo: v.Tipo, color: v.Color, kilometraje: v.Kilometraje, transmision: v.Transmision,
    combustible: v.Combustible, costo: v.Costo, precioVenta: v.PrecioVenta, descripcion: v.Descripcion || '' }).forEach(([k, val]) => { fe[k].value = val; });
  dlgEditar.showModal();
}
fe.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const r = await api(`/api/admin/vehiculos/${editando.VehiculoId}`, { method: 'PUT', body: JSON.stringify(Object.fromEntries(new FormData(fe))) });
    dlgEditar.close(); ultimoNuevo = r.Codigo;
    aviso('Cambios guardados', `${esc(r.Codigo)} ya se ve así en el catálogo y en Excel.`);
    cargarInventario();
  } catch (err) { avisoError('No se guardaron los cambios', err); }
});

// ---------- fotos extra ----------
const dlgGaleria = $('#dlg-galeria');
let galeriaDe = null;
async function abrirGaleria(id) {
  galeriaDe = inventario.find(x => x.VehiculoId == id);
  $('#dlg-galeria-t').textContent = `Fotos extra · ${galeriaDe.Codigo} ${galeriaDe.Marca} ${galeriaDe.Modelo}`;
  dlgGaleria.showModal();
  await pintarGaleria();
}
async function pintarGaleria() {
  const fotos = await api(`/api/admin/vehiculos/${galeriaDe.VehiculoId}/galeria`);
  $('#galeria-admin').innerHTML = fotos.length
    ? fotos.map(f => `<figure><img src="/api/galeria/${f.FotoId}" alt=""><button type="button" data-quitar="${f.FotoId}">Quitar</button></figure>`).join('')
    : '<p class="vacio-g">Todavía no tiene fotos extra.</p>';
}
$('#galeria-input').addEventListener('change', async e => {
  const archivos = [...e.target.files]; e.target.value = '';
  for (const f of archivos) {
    try { await api(`/api/admin/vehiculos/${galeriaDe.VehiculoId}/galeria`, { method: 'POST', body: JSON.stringify({ imagen: await leerFoto(f) }) }); }
    catch (err) { avisoError('Una foto no se subió', err); break; }
  }
  pintarGaleria();
});

// ---------- anular venta ----------
const dlgAnular = $('#dlg-anular'), fa = $('#form-anular');
let anulando = null;
fa.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    const r = await api(`/api/admin/ventas/${encodeURIComponent(anulando)}/anular`, { method: 'POST', body: JSON.stringify({ motivo: fa.motivo.value }) });
    dlgAnular.close();
    aviso(`Venta ${r.Numero} anulada`, `${esc(r.Codigo)} · ${esc(r.Vehiculo)} vuelve a estar disponible en el catálogo.`);
    cargarVentas();
  } catch (err) { avisoError('No se anuló la venta', err); }
});

// ---------- interesados ----------
let interesados = [];
async function cargarInteresados() {
  interesados = await api('/api/admin/interesados');
  globo(interesados.filter(i => i.Estado === 'Nuevo').length);
  const f = $('#f-interesados').value;
  const lista = interesados.filter(i => f === 'todos' || (f === 'activos' ? i.Estado !== 'Cerrado' : i.Estado === f));
  tabla('#t-interesados', lista, [
    { t: 'Recibido', f: i => fechaHora(i.Creado) },
    { t: 'Nombre', k: 'Nombre' },
    { t: 'Teléfono', f: i => { const n = i.Telefono.replace(/\D/g, ''); const wa = n.length === 8 ? '503' + n : n;
        return `<a class="btn-mini" href="https://wa.me/${wa}?text=${encodeURIComponent(`Hola ${i.Nombre}, le escribimos de Autolote Royal por su solicitud${i.Vehiculo ? ' del ' + i.Vehiculo : ''}.`)}" target="_blank" rel="noopener">${esc(i.Telefono)}</a>`; } },
    { t: 'Vehículo', f: i => i.Codigo ? `<a href="/auto/${esc(i.Codigo)}" target="_blank" rel="noopener" style="color:var(--azul);font-weight:600">${esc(i.Codigo)}</a> ${esc(i.Vehiculo || '')}` : '—' },
    { t: 'Quiere', f: i => `${esc(i.Tipo)}${i.Fecha ? `<br><small>${fecha(i.Fecha)}${i.Hora ? ' · ' + esc(i.Hora) : ''}</small>` : ''}` },
    { t: 'Comentario', cl: 'mensaje', f: i => esc(i.Mensaje || '') },
    { t: 'Estado', f: i => `<select class="sel-mini" data-interesado="${i.InteresadoId}" aria-label="Estado">${['Nuevo', 'Contactado', 'Cerrado'].map(e => `<option ${e === i.Estado ? 'selected' : ''}>${e}</option>`).join('')}</select>${i.Atendio ? `<br><small>${esc(i.Atendio)}</small>` : ''}` }],
    'No hay solicitudes por ahora. Llegan desde el formulario de la página y de cada ficha.');
}
$('#f-interesados').addEventListener('change', cargarInteresados);
document.addEventListener('change', async e => {
  const s = e.target.closest('[data-interesado]');
  if (!s) return;
  try { await api(`/api/admin/interesados/${s.dataset.interesado}`, { method: 'PUT', body: JSON.stringify({ estado: s.value }) }); cargarInteresados(); }
  catch (err) { avisoError('No se cambió el estado', err); }
});

// ---------- usuarios ----------
let usuarios = [];
async function cargarUsuarios() {
  usuarios = await api('/api/admin/usuarios');
  tabla('#t-usuarios', usuarios, [
    { t: 'Usuario', k: 'Usuario' }, { t: 'Nombre', k: 'Nombre' },
    { t: 'Rol', f: u => `<span class="estado ${u.Rol}">${u.Rol === 'admin' ? 'Administrador' : 'Vendedor'}</span>` },
    { t: 'Estado', f: u => `<span class="estado ${u.Activo ? 'Disponible' : 'Inactivo'}">${u.Activo ? 'Activo' : 'Desactivado'}</span>` },
    { t: 'Creado', f: u => fecha(u.Creado) },
    { t: 'Acciones', f: u => `<div class="acciones-fila"><button class="btn-mini" type="button" data-clave="${u.UsuarioId}">Cambiar contraseña</button>
        <button class="btn-mini ${u.Activo ? 'rojo' : ''}" type="button" data-activo="${u.UsuarioId}" data-valor="${u.Activo ? 0 : 1}">${u.Activo ? 'Desactivar' : 'Activar'}</button></div>` }],
    'Todavía no hay vendedores. Créalos con el formulario de arriba.');
}
const fu = $('#form-usuario');
fu.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await api('/api/admin/usuarios', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(fu))) });
    aviso('Usuario creado', `${esc(fu.nombre.value)} ya puede entrar con el usuario <b>${esc(fu.usuario.value.toLowerCase())}</b>.`);
    fu.reset(); cargarUsuarios();
  } catch (err) { avisoError('No se creó el usuario', err); }
});
const dlgClave = $('#dlg-clave'), fcl = $('#form-clave');
let claveDe = null;
fcl.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await api(`/api/admin/usuarios/${claveDe.UsuarioId}`, { method: 'PUT', body: JSON.stringify({ clave: fcl.clave.value }) });
    dlgClave.close(); fcl.reset(); aviso('Contraseña cambiada', `${esc(claveDe.Nombre)} ya entra con la nueva.`);
  } catch (err) { avisoError('No se cambió la contraseña', err); }
});

// ---------- car wash ----------
const PRECIOS_CW = { 'Lavado sencillo': 5, 'Lavado completo': 10, 'Lavado y encerado': 15, 'Limpieza de interiores': 12, 'Pulido': 25 };
const ESTADOS_CW = ['En espera', 'Lavando', 'Listo', 'Entregado'];
const claseCW = { 'En espera': 'espera', 'Lavando': 'lavando', 'Listo': 'limpio', 'Entregado': 'Vendido' };
let carwash = null, lavando = null, pestanaCW = 'inventario';
async function cargarCarwash() {
  carwash = await api('/api/admin/carwash');
  const r = carwash.resumen, d = carwash.diasLavado;
  $('#cw-dias').textContent = d;
  $('#cw-porlavar').textContent = r.PorLavar;
  $('#cw-hoy').textContent = r.Hoy;
  $('#cw-pend').textContent = r.Pendientes ? `${r.Pendientes} de clientes sin entregar` : 'ningún cliente esperando';
  $('#cw-cobrado').textContent = dinero(r.CobradoHoy);
  $('#cw-mes').textContent = dinero(r.CobradoMes);
  $('#cw-sinpagar').textContent = r.SinPagar ? `${r.SinPagar} lavado(s) sin pagar` : 'todo cobrado';
  const g = $('#globo-carwash'); g.textContent = r.PorLavar + r.Pendientes; g.hidden = !(r.PorLavar + r.Pendientes);
  const opciones = (lista, conPrecio) => lista.map(s => `<option value="${esc(s)}">${esc(s)}${conPrecio && PRECIOS_CW[s] ? ' · $' + PRECIOS_CW[s] : ''}</option>`).join('');
  if (!$('#cw-servicio').options.length) {
    $('#cw-servicio').innerHTML = opciones(carwash.servicios, true);
    $('#lav-servicio').innerHTML = opciones(carwash.servicios);
    document.querySelectorAll('.cw-lavador').forEach(s => s.innerHTML = '<option value="">Sin asignar</option>' + opciones(carwash.lavadores));
    $('#form-cw').precio.value = PRECIOS_CW[carwash.servicios[0]] || '';
  }
  const toca = v => !v.UltimoLavado || v.Dias > d;
  tabla('#t-cw-inv', carwash.inventario, [
    { t: 'Código', k: 'Codigo' },
    { t: 'Vehículo', f: v => `<b style="font-weight:600">${esc(v.Marca)} ${esc(v.Modelo)} ${v.Anio}</b><br><small>${esc(v.Color)}</small>` },
    { t: 'Último lavado', f: v => v.UltimoLavado ? `${fecha(v.UltimoLavado)}<br><small>${esc(v.UltimoServicio)}${v.UltimoLavador ? ' · ' + esc(v.UltimoLavador.split(' ')[0]) : ''}</small>` : '<small>Nunca</small>' },
    { t: 'Días', num: 1, f: v => v.UltimoLavado ? v.Dias : '—' },
    { t: 'Estado', f: v => toca(v) ? '<span class="estado toca">Toca lavar</span>' : '<span class="estado limpio">Limpio</span>' },
    { t: '', f: v => `<button class="btn-mini" type="button" data-lavar="${esc(v.Codigo)}">Registrar lavado</button>` }],
    'No hay carros disponibles en el inventario.');
  tabla('#t-cw-hist', carwash.historial, [
    { t: 'Fecha', f: l => fecha(l.Fecha) }, { t: 'Vehículo', f: l => `${esc(l.Codigo)} ${esc(l.Vehiculo || '')}` },
    { t: 'Servicio', k: 'Servicio' }, { t: 'Lavador', f: l => esc(l.Lavador || '—') },
    { t: 'Observación', cl: 'mensaje', f: l => esc(l.Observacion || '') }, { t: 'Registró', f: l => esc(l.RegistradoPor || '—') },
    ...(esAdmin() ? [{ t: '', f: l => `<button class="btn-mini rojo" type="button" data-borrar-lavado="${l.LavadoId}">Borrar</button>` }] : [])],
    'Todavía no se ha registrado ningún lavado del inventario.');
  tabla('#t-cw-cli', carwash.clientes, [
    { t: 'Fecha', f: l => fecha(l.Fecha) },
    { t: 'Vehículo', f: l => `<b style="font-weight:600">${esc(l.Placa || '')}</b> ${esc(l.Vehiculo || '')}${l.Observacion ? `<br><small>${esc(l.Observacion)}</small>` : ''}` },
    { t: 'Cliente', f: l => { if (!l.Telefono) return esc(l.Cliente || '—');
        const n = l.Telefono.replace(/\D/g, ''), wa = n.length === 8 ? '503' + n : n;
        const txt = `Hola${l.Cliente ? ' ' + l.Cliente : ''}, le escribimos de Autolote Royal: su vehículo${l.Placa ? ' placa ' + l.Placa : ''} ya está listo. Puede pasar a recogerlo.`;
        return `${esc(l.Cliente || '')}<br><a class="btn-mini" href="https://wa.me/${wa}?text=${encodeURIComponent(txt)}" target="_blank" rel="noopener">Avisar · ${esc(l.Telefono)}</a>`; } },
    { t: 'Servicio', f: l => `${esc(l.Servicio)}${l.Lavador ? `<br><small>${esc(l.Lavador.split(' ')[0])}</small>` : ''}` },
    { t: 'Precio', num: 1, f: l => dinero(l.Precio) },
    { t: 'Pago', f: l => l.Pagado ? `<span class="estado pagado">${esc(l.FormaPago || 'Pagado')}</span>`
        : `<button class="btn-mini" type="button" data-cobrar="${l.LavadoId}">Marcar pagado</button>` },
    { t: 'Estado', f: l => `<select class="sel-mini" data-lavado="${l.LavadoId}" aria-label="Estado">${ESTADOS_CW.map(e => `<option ${e === l.Estado ? 'selected' : ''}>${e}</option>`).join('')}</select>` },
    ...(esAdmin() ? [{ t: '', f: l => `<button class="btn-mini rojo" type="button" data-borrar-lavado="${l.LavadoId}">Borrar</button>` }] : [])],
    'Todavía no hay lavados de clientes. Regístralos con el formulario de arriba.');
}
function pestanaCarwash(p) {
  pestanaCW = p;
  document.querySelectorAll('[data-cw]').forEach(b => b.setAttribute('aria-selected', b.dataset.cw === p));
  $('#cw-inventario').hidden = p !== 'inventario'; $('#cw-clientes').hidden = p !== 'clientes';
}
document.querySelectorAll('[data-cw]').forEach(b => b.addEventListener('click', () => pestanaCarwash(b.dataset.cw)));
const fcw = $('#form-cw');
$('#cw-servicio').addEventListener('change', e => { if (PRECIOS_CW[e.target.value]) fcw.precio.value = PRECIOS_CW[e.target.value]; });
fcw.addEventListener('submit', async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(fcw));
  try {
    await api('/api/admin/carwash', { method: 'POST', body: JSON.stringify({ ...d, tipo: 'Cliente', fecha: hoy(), pagado: !!d.cobro, formaPago: d.cobro || null }) });
    aviso('Lavado registrado', `${esc(d.placa || d.vehiculo)} · ${esc(d.servicio)} · ${dinero(d.precio)}.`);
    const servicio = fcw.servicio.value; fcw.reset(); fcw.servicio.value = servicio; fcw.precio.value = PRECIOS_CW[servicio] || '';
    cargarCarwash();
  } catch (err) { avisoError('No se registró el lavado', err); }
});
const dlgLavado = $('#dlg-lavado'), flav = $('#form-lavado');
flav.addEventListener('submit', async e => {
  e.preventDefault();
  try {
    await api('/api/admin/carwash', { method: 'POST', body: JSON.stringify({ ...Object.fromEntries(new FormData(flav)), tipo: 'Inventario', codigo: lavando.Codigo }) });
    dlgLavado.close(); aviso('Lavado guardado', `${esc(lavando.Codigo)} · ${esc(lavando.Marca)} ${esc(lavando.Modelo)} quedó limpio.`); cargarCarwash();
  } catch (err) { avisoError('No se guardó el lavado', err); }
});
document.addEventListener('change', async e => {
  const s = e.target.closest('[data-lavado]');
  if (!s) return;
  try { await api(`/api/admin/carwash/${s.dataset.lavado}`, { method: 'PUT', body: JSON.stringify({ estado: s.value }) }); cargarCarwash(); }
  catch (err) { avisoError('No se cambió el estado', err); }
});
async function accionCarwash(b) {
  if (b.dataset.lavar) {
    lavando = carwash.inventario.find(v => v.Codigo === b.dataset.lavar); flav.reset(); flav.fecha.value = hoy();
    $('#lavado-texto').textContent = `${lavando.Codigo} · ${lavando.Marca} ${lavando.Modelo} ${lavando.Anio} · ${lavando.Color}`;
    return dlgLavado.showModal();
  }
  try {
    if (b.dataset.cobrar) await api(`/api/admin/carwash/${b.dataset.cobrar}`, { method: 'PUT', body: JSON.stringify({ pagado: true, formaPago: 'Efectivo' }) });
    if (b.dataset.borrarLavado) {
      if (!confirm('¿Borrar este lavado? No se puede deshacer.')) return;
      await api(`/api/admin/carwash/${b.dataset.borrarLavado}`, { method: 'DELETE' });
    }
    cargarCarwash();
  } catch (err) { avisoError('No se pudo', err); }
}

// ---------- botones de las tablas ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.matches('[data-cerrar]')) return b.closest('dialog').close();
  if (b.dataset.lavar || b.dataset.cobrar || b.dataset.borrarLavado) return accionCarwash(b);
  if (b.dataset.foto) { fotoPara = { id: b.dataset.foto, codigo: b.dataset.codigo }; return $('#foto-input').click(); }
  if (b.dataset.editar) return abrirEditar(b.dataset.editar);
  if (b.dataset.galeria) return abrirGaleria(b.dataset.galeria).catch(err => avisoError('No se cargaron las fotos', err));
  if (b.dataset.quitar) {
    try { await api(`/api/admin/galeria/${b.dataset.quitar}`, { method: 'DELETE' }); pintarGaleria(); } catch (err) { avisoError('No se quitó la foto', err); }
    return;
  }
  if (b.dataset.anular) {
    anulando = b.dataset.anular; fa.reset();
    $('#anular-texto').textContent = `${b.dataset.desc}. La venta sale de los reportes y de Excel, y el vehículo vuelve al catálogo. No se puede deshacer.`;
    return dlgAnular.showModal();
  }
  if (b.dataset.clave) {
    claveDe = usuarios.find(u => u.UsuarioId == b.dataset.clave); fcl.reset();
    $('#clave-texto').textContent = `Para ${claveDe.Nombre} (${claveDe.Usuario}).`;
    return dlgClave.showModal();
  }
  if (b.dataset.activo) {
    try { await api(`/api/admin/usuarios/${b.dataset.activo}`, { method: 'PUT', body: JSON.stringify({ activo: b.dataset.valor === '1' }) }); cargarUsuarios(); }
    catch (err) { avisoError('No se cambió el usuario', err); }
  }
});

// ---------- compra ----------
const fc = $('#form-compra');
function calcCompra() {
  const c = +fc.costo.value || 0;
  $('#c-costo').textContent = dinero(c); $('#c-iva').textContent = dinero(c * IVA);
  $('#c-total').textContent = dinero(c * (1 + IVA)); $('#c-sug').textContent = dinero(Math.ceil(c * (1 + MARGEN) / 100) * 100);
}
fc.costo.addEventListener('input', calcCompra);
fc.foto.addEventListener('change', () => {
  const f = fc.foto.files[0], p = $('#previa-compra');
  if (f) { p.src = URL.createObjectURL(f); p.hidden = false; } else p.hidden = true;
});
fc.addEventListener('submit', async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(fc));
  const archivo = fc.foto.files[0]; delete d.foto;
  try {
    const v = await api('/api/admin/compras', { method: 'POST', body: JSON.stringify(d) });
    ultimoNuevo = v.Codigo;
    if (archivo) { try { await subirFoto(v.VehiculoId, archivo); } catch (err) { avisoError('Compra guardada, pero la foto no', err); } }
    aviso(`Compra ${v.NumeroCompra} guardada`, `${esc(v.Codigo)} · ${esc(v.Marca)} ${esc(v.Modelo)} entró al inventario. Excel lo mostrará en su próxima actualización.`);
    fc.reset(); fc.fecha.value = hoy(); calcCompra(); $('#previa-compra').hidden = true;
    mostrar('inventario');
  } catch (err) { avisoError('No se guardó la compra', err); }
});

// ---------- venta ----------
const fv = $('#form-venta');
async function prepararVenta() {
  vehiculos = (await api('/api/admin/vehiculos')).filter(v => v.Estado === 'Disponible');
  $('#sel-vehiculo').innerHTML = vehiculos.map(v => `<option value="${v.VehiculoId}">${v.Codigo} · ${esc(v.Marca)} ${esc(v.Modelo)} ${v.Anio} · ${dinero(v.PrecioVenta)}</option>`).join('')
    || '<option value="">No hay vehículos disponibles</option>';
  const vend = await api('/api/admin/vendedores');
  $('#sel-vendedor').innerHTML = vend.lista.map(n => `<option ${n === vend.yo ? 'selected' : ''}>${esc(n)}</option>`).join('');
  const clientes = await api('/api/admin/clientes');
  $('#sel-cliente').innerHTML = clientes.map(c => `<option value="${c.ClienteId}">${esc(c.Nombre)}${c.DUI ? ' · ' + esc(c.DUI) : ''}</option>`).join('');
  elegirVehiculo();
}
function elegirVehiculo() {
  const v = vehiculos.find(x => x.VehiculoId == fv.vehiculoId.value);
  if (!v) { $('#previa').innerHTML = ''; return; }
  $('#previa').innerHTML = `${v.Foto ? `<img src="${v.Foto}" alt="" style="width:100%;border-radius:10px;aspect-ratio:16/9;object-fit:cover">` : autoSVG(v.Tipo, v.Color)}<div><b style="font-family:var(--titulos);font-size:28px;text-transform:uppercase">${esc(v.Marca)} ${esc(v.Modelo)} ${v.Anio}</b>
    <p class="sub">${v.Codigo} · ${esc(v.Color)} · ${km(v.Kilometraje)} · Costo ${dinero(v.Costo)}</p></div>`;
  fv.precio.value = v.PrecioVenta; calcVenta();
}
function calcVenta() {
  const v = vehiculos.find(x => x.VehiculoId == fv.vehiculoId.value);
  const p = +fv.precio.value || 0;
  $('#v-precio').textContent = dinero(p); $('#v-iva').textContent = dinero(p * IVA);
  $('#v-total').textContent = dinero(p * (1 + IVA)); $('#v-util').textContent = dinero(p - (v ? v.Costo : 0));
}
fv.vehiculoId.addEventListener('change', elegirVehiculo);
fv.precio.addEventListener('input', calcVenta);
fv.querySelectorAll('[name=tipoCliente]').forEach(r => r.addEventListener('change', () => {
  const nuevo = fv.tipoCliente.value === 'nuevo';
  $('#cliente-nuevo').hidden = !nuevo; $('#cliente-existente').hidden = nuevo;
}));
fv.addEventListener('submit', async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(fv));
  if (d.tipoCliente === 'nuevo') { delete d.clienteId; if (!d.clienteNombre) return aviso('Falta el cliente', 'Escribe el nombre del cliente.', true); }
  else { delete d.clienteNombre; }
  try {
    const v = await api('/api/admin/ventas', { method: 'POST', body: JSON.stringify(d) });
    ultimoNuevo = v['N° venta'];
    aviso(`Venta ${v['N° venta']} guardada`, `${esc(v.Codigo)} · ${esc(v['Vehículo'])} vendido a ${esc(v.Cliente)}. Utilidad bruta ${dinero(v['Utilidad bruta'])}.
      <a href="/admin/comprobante.html?n=${encodeURIComponent(v['N° venta'])}" target="_blank" rel="noopener" style="display:block;margin-top:8px;color:#fff;font-weight:700;text-decoration:underline">Abrir comprobante →</a>`);
    fv.reset(); fv.fecha.value = hoy(); prepararVenta().catch(() => {});
    mostrar('ventas');
  } catch (err) { avisoError('No se guardó la venta', err); }
});

// ---------- inicio ----------
async function iniciar() {
  fc.fecha.value = hoy(); fv.fecha.value = hoy();
  mostrar('resumen');
  if (esAdmin()) {
    const prov = await api('/api/admin/proveedores');
    $('#sel-proveedor').innerHTML = prov.map(p => `<option value="${p.ProveedorId}">${esc(p.Nombre)}</option>`).join('');
  }
}
if (sesion && sesion.token) entrar();

// ---------- descargar Excel ----------
document.querySelectorAll('[data-excel]').forEach(b => b.addEventListener('click', async () => {
  const tipo = b.dataset.excel, texto = b.textContent;
  b.disabled = true; b.textContent = 'Preparando…';
  try {
    const r = await fetch(`/api/admin/excel?tipo=${tipo}`, { headers: { Authorization: 'Bearer ' + sesion.token } });
    if (r.status === 401) { salir(); throw new Error('Tu sesión terminó. Vuelve a entrar.'); }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error del servidor');
    const nombre = (/filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'AutoloteRoyal.xlsx';
    const url = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    aviso('Excel descargado', `${esc(nombre)} está en tu carpeta de Descargas.`);
  } catch (err) { avisoError('No se pudo descargar', err); }
  finally { b.disabled = false; b.textContent = texto; }
}));
