// Panel administrativo: compras, ventas e inventario contra SQL Server
const IVA = 0.13, MARGEN = 0.25;
let PIN = sessionStorage.getItem('pin') || '';
let vehiculos = [], ultimoNuevo = null;
const $ = s => document.querySelector(s);
const fecha = d => d ? new Date(d).toLocaleDateString('es-SV', { timeZone: 'UTC' }) : '';
const hoy = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

async function api(url, opciones = {}) {
  const r = await fetch(url, { ...opciones, headers: { 'Content-Type': 'application/json', 'x-admin-pin': PIN, ...(opciones.headers || {}) } });
  const data = await r.json().catch(() => ({}));
  if (r.status === 401) { salir(); throw new Error('PIN incorrecto'); }
  if (!r.ok) throw new Error(data.error || 'Error del servidor');
  return data;
}
function aviso(titulo, texto, mal = false) {
  const a = $('#aviso');
  a.innerHTML = `<b>${titulo}</b>${texto}`;
  a.className = 'aviso ver' + (mal ? ' mal' : '');
  clearTimeout(a._t); a._t = setTimeout(() => a.className = 'aviso', 5000);
}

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
  catch (err) { aviso('No se subió la foto', err.message, true); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-foto]');
  if (!b) return;
  fotoPara = { id: b.dataset.foto, codigo: b.dataset.codigo };
  $('#foto-input').click();
});

// ---------- ingreso ----------
$('#form-login').addEventListener('submit', async e => {
  e.preventDefault();
  const pin = $('#pin').value;
  const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin }) });
  if (!r.ok) { $('#login-error').textContent = 'PIN incorrecto.'; return; }
  PIN = pin; sessionStorage.setItem('pin', pin); entrar();
});
function salir() { sessionStorage.removeItem('pin'); $('#app').hidden = true; $('#login').hidden = false; }
function entrar() { $('#login').hidden = true; $('#app').hidden = false; iniciar(); }

// ---------- navegación ----------
document.querySelectorAll('.lateral button').forEach(b => b.addEventListener('click', () => mostrar(b.dataset.vista)));
function mostrar(v) {
  document.querySelectorAll('.lateral button').forEach(b => b.setAttribute('aria-current', b.dataset.vista === v));
  document.querySelectorAll('.vista').forEach(s => s.classList.toggle('activa', s.id === 'v-' + v));
  Promise.resolve(({ resumen: cargarResumen, inventario: cargarInventario, compras: cargarCompras, ventas: cargarVentas, venta: prepararVenta }[v] || (() => {}))())
    .catch(err => aviso('No se pudieron cargar los datos', err.message + ' Intenta de nuevo.', true));
}

// ---------- resumen ----------
async function cargarResumen() {
  const { indicadores: k, meses } = await api('/api/admin/resumen');
  $('#r-disp').textContent = k['Vehículos disponibles'];
  $('#r-valor').textContent = 'Inventario al costo: ' + dineroCorto(k['Valor del inventario']);
  $('#r-vend').textContent = k['Vehículos vendidos'];
  $('#r-ventas').textContent = dineroCorto(k['Ventas acumuladas']);
  $('#r-util').textContent = dineroCorto(k['Utilidad bruta acumulada']);
  $('#r-margen').textContent = k['Ventas acumuladas'] ? `Margen ${(k['Utilidad bruta acumulada'] / k['Ventas acumuladas'] * 100).toFixed(1)}% sobre ventas` : '';
  $('#actualizado').textContent = 'Actualizado: ' + new Date().toLocaleTimeString('es-SV');
  const ult = meses.slice(-12);
  const max = Math.max(1, ...ult.map(m => m['Ventas (sin IVA)']));
  $('#grafica').innerHTML = ult.map(m => {
    const [y, mo] = m.Mes.split('-');
    return `<div class="mes" title="${m.Mes}: ventas ${dinero(m['Ventas (sin IVA)'])}, costo ${dinero(m['Costo de ventas'])}">
      <div class="barras"><i class="v" style="height:${m['Ventas (sin IVA)'] / max * 100}%"></i><i class="c" style="height:${m['Costo de ventas'] / max * 100}%"></i></div>
      <span>${MESES[+mo - 1]} ${y.slice(2)}</span></div>`;
  }).join('');
}

// ---------- tablas ----------
function tabla(sel, filas, columnas) {
  $(sel).innerHTML = `<thead><tr>${columnas.map(c => `<th class="${c.num ? 'num' : ''}">${c.t}</th>`).join('')}</tr></thead>
  <tbody>${filas.map(f => `<tr class="${ultimoNuevo && Object.values(f).includes(ultimoNuevo) ? 'nuevo' : ''}">${columnas.map(c => `<td class="${c.num ? 'num' : ''}">${c.f ? c.f(f) : (f[c.k] ?? '')}</td>`).join('')}</tr>`).join('')}</tbody>`;
}
async function cargarInventario() {
  const todos = await api('/api/admin/vehiculos');
  const est = $('#f-estado').value;
  tabla('#t-inventario', todos.filter(v => est === 'todos' || v.Estado === est), [
    { t: 'Foto', f: v => `<div style="display:flex;gap:10px;align-items:center"><div class="miniatura">${v.Foto ? `<img src="${v.Foto}" alt="">` : autoSVG(v.Tipo, v.Color)}</div><button class="btn-mini" type="button" data-foto="${v.VehiculoId}" data-codigo="${v.Codigo}">${v.Foto ? 'Cambiar' : 'Subir foto'}</button></div>` },
    { t: 'Código', k: 'Codigo' }, { t: 'Vehículo', f: v => `${v.Marca} ${v.Modelo}` }, { t: 'Año', k: 'Anio' }, { t: 'Tipo', k: 'Tipo' },
    { t: 'Color', k: 'Color' }, { t: 'Km', num: 1, f: v => Number(v.Kilometraje).toLocaleString('en-US') },
    { t: 'Costo', num: 1, f: v => dinero(v.Costo) }, { t: 'Precio venta', num: 1, f: v => dinero(v.PrecioVenta) },
    { t: 'Estado', f: v => `<span class="estado ${v.Estado}">${v.Estado}</span>` }]);
}
$('#f-estado').addEventListener('change', cargarInventario);
async function cargarCompras() {
  tabla('#t-compras', await api('/api/admin/compras'), [
    { t: 'N° compra', k: 'N° compra' }, { t: 'Fecha', f: r => fecha(r.Fecha) }, { t: 'Proveedor', k: 'Proveedor' }, { t: 'Código', k: 'Codigo' },
    { t: 'Vehículo', k: 'Vehículo' }, { t: 'Costo', num: 1, f: r => dinero(r.Costo) }, { t: 'IVA', num: 1, f: r => dinero(r['IVA crédito fiscal']) },
    { t: 'Total', num: 1, f: r => dinero(r['Total pagado']) }]);
}
async function cargarVentas() {
  tabla('#t-ventas', await api('/api/admin/ventas'), [
    { t: 'N° venta', k: 'N° venta' }, { t: 'Fecha', f: r => fecha(r.Fecha) }, { t: 'Cliente', k: 'Cliente' }, { t: 'Código', k: 'Codigo' },
    { t: 'Vehículo', k: 'Vehículo' }, { t: 'Precio', num: 1, f: r => dinero(r['Precio (sin IVA)']) }, { t: 'IVA', num: 1, f: r => dinero(r['IVA débito fiscal']) },
    { t: 'Costo', num: 1, f: r => dinero(r['Costo de venta']) }, { t: 'Utilidad', num: 1, f: r => dinero(r['Utilidad bruta']) }, { t: 'Pago', k: 'Forma de pago' }]);
}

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
    if (archivo) { try { await subirFoto(v.VehiculoId, archivo); } catch (err) { aviso('Compra guardada, pero la foto no', err.message, true); } }
    aviso(`Compra ${v.NumeroCompra} guardada`, `${v.Codigo} · ${v.Marca} ${v.Modelo} entró al inventario. Excel lo mostrará en su próxima actualización.`);
    fc.reset(); fc.fecha.value = hoy(); calcCompra(); $('#previa-compra').hidden = true;
    mostrar('inventario');
  } catch (err) { aviso('No se guardó la compra', err.message, true); }
});

// ---------- venta ----------
const fv = $('#form-venta');
async function prepararVenta() {
  vehiculos = (await api('/api/admin/vehiculos')).filter(v => v.Estado === 'Disponible');
  $('#sel-vehiculo').innerHTML = vehiculos.map(v => `<option value="${v.VehiculoId}">${v.Codigo} · ${v.Marca} ${v.Modelo} ${v.Anio} · ${dinero(v.PrecioVenta)}</option>`).join('')
    || '<option value="">No hay vehículos disponibles</option>';
  const clientes = await api('/api/admin/clientes');
  $('#sel-cliente').innerHTML = clientes.map(c => `<option value="${c.ClienteId}">${c.Nombre}${c.DUI ? ' · ' + c.DUI : ''}</option>`).join('');
  elegirVehiculo();
}
function elegirVehiculo() {
  const v = vehiculos.find(x => x.VehiculoId == fv.vehiculoId.value);
  if (!v) { $('#previa').innerHTML = ''; return; }
  $('#previa').innerHTML = `${v.Foto ? `<img src="${v.Foto}" alt="" style="width:100%;border-radius:10px;aspect-ratio:16/9;object-fit:cover">` : autoSVG(v.Tipo, v.Color)}<div><b style="font-family:var(--titulos);font-size:28px;text-transform:uppercase">${v.Marca} ${v.Modelo} ${v.Anio}</b>
    <p class="sub">${v.Codigo} · ${v.Color} · ${km(v.Kilometraje)} · Costo ${dinero(v.Costo)}</p></div>`;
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
    aviso(`Venta ${v['N° venta']} guardada`, `${v.Codigo} · ${v['Vehículo']} vendido a ${v.Cliente}. Utilidad bruta ${dinero(v['Utilidad bruta'])}.`);
    fv.reset(); fv.fecha.value = hoy();
    mostrar('ventas');
  } catch (err) { aviso('No se guardó la venta', err.message, true); }
});

// ---------- inicio ----------
async function iniciar() {
  fc.fecha.value = hoy(); fv.fecha.value = hoy();
  const prov = await api('/api/admin/proveedores');
  $('#sel-proveedor').innerHTML = prov.map(p => `<option value="${p.ProveedorId}">${p.Nombre}</option>`).join('');
  cargarResumen();
}
if (PIN) entrar();

// ---------- descargar Excel ----------
document.querySelectorAll('[data-excel]').forEach(b => b.addEventListener('click', async () => {
  const tipo = b.dataset.excel, texto = b.textContent;
  b.disabled = true; b.textContent = 'Preparando…';
  try {
    const r = await fetch(`/api/admin/excel?tipo=${tipo}`, { headers: { 'x-admin-pin': PIN } });
    if (r.status === 401) { salir(); throw new Error('PIN incorrecto'); }
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error del servidor');
    const nombre = (/filename="?([^";]+)"?/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'AutoloteRoyal.xlsx';
    const url = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: nombre });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    aviso('Excel descargado', `${nombre} está en tu carpeta de Descargas.`);
  } catch (err) { aviso('No se pudo descargar', err.message, true); }
  finally { b.disabled = false; b.textContent = texto; }
}));
