// Catálogo público: lee los vehículos disponibles desde la API
const IVA = 0.13;
let autos = [];
let tipoActivo = 'todos';

async function cargar() {
  try {
    const r = await fetch('/api/vehiculos');
    if (!r.ok) throw new Error((await r.json()).error || 'Error');
    autos = await r.json();
    indicadores();
    llenarAnios();
    pintar();
    llenarCita();
  } catch (e) {
    document.getElementById('grilla').innerHTML = `<div class="vacio">No se pudo cargar el inventario: ${e.message}</div>`;
  }
}

function indicadores() {
  const precios = autos.map(a => a.PrecioVenta * (1 + IVA));
  document.getElementById('k-disp').textContent = autos.length;
  document.getElementById('k-desde').textContent = precios.length ? dineroCorto(Math.min(...precios)) : '–';
  document.getElementById('k-suv').textContent = autos.filter(a => a.Tipo === 'SUV' || a.Tipo === 'Pick-up').length;
  document.getElementById('k-anio').textContent = autos.length ? Math.max(...autos.map(a => a.Anio)) : '–';
}

function pintar() {
  const q = document.getElementById('buscar').value.trim().toLowerCase();
  const orden = document.getElementById('orden').value;
  const maximo = +document.getElementById('f-precio').value || Infinity;
  const desde = +document.getElementById('f-anio').value || 0;
  let lista = autos.filter(a => (tipoActivo === 'todos' || a.Tipo === tipoActivo) &&
    (!q || `${a.Marca} ${a.Modelo} ${a.Codigo}`.toLowerCase().includes(q)) &&
    a.PrecioVenta * (1 + IVA) <= maximo && a.Anio >= desde);
  if (orden === 'menor') lista.sort((a, b) => a.PrecioVenta - b.PrecioVenta);
  if (orden === 'mayor') lista.sort((a, b) => b.PrecioVenta - a.PrecioVenta);
  const g = document.getElementById('grilla');
  if (!lista.length) { g.innerHTML = '<div class="vacio">No hay vehículos con ese filtro por ahora. <button class="chip" type="button" id="limpiar">Quitar filtros</button></div>';
    document.getElementById('limpiar').addEventListener('click', limpiarFiltros); return; }
  g.innerHTML = lista.map(a => `
    <article class="auto">
      <a class="auto-foto" href="/auto/${a.Codigo}" aria-label="Ver ${esc(a.Marca)} ${esc(a.Modelo)} ${a.Anio}">
        <span class="codigo">${a.Codigo}</span><span class="tipo">${a.Tipo}</span>
        ${a.Foto ? `<img src="${a.Foto}" alt="${esc(a.Marca)} ${esc(a.Modelo)} ${a.Anio}, color ${esc(a.Color)}" loading="lazy">` : autoSVG(a.Tipo, a.Color)}
      </a>
      <div class="auto-cuerpo">
        <h3><a href="/auto/${a.Codigo}">${esc(a.Marca)} ${esc(a.Modelo)}</a><small>${a.Anio} · ${esc(a.Color)}</small></h3>
        <div class="specs">
          <span>${km(a.Kilometraje)}</span><span>${a.Transmision}</span>
          <span>${a.Combustible}</span><span>Revisado en taller</span>
        </div>
        <div class="precio-fila">
          <div class="precio"><b>${dinero(a.PrecioVenta * (1 + IVA))}</b><span>IVA incluido</span></div>
          <a class="btn btn-azul" target="_blank" rel="noopener"
             href="${waLink(`Hola, me interesa el ${a.Marca} ${a.Modelo} ${a.Anio} (${a.Codigo}) que vi en la página: ${location.origin}/auto/${a.Codigo}`)}">Me interesa</a>
        </div>
        <a class="ver-mas" href="/auto/${a.Codigo}">Ver detalles, fotos y cuota mensual →</a>
      </div>
    </article>`).join('');
}

document.querySelectorAll('.chip[data-tipo]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.chip[data-tipo]').forEach(x => x.setAttribute('aria-pressed', 'false'));
  b.setAttribute('aria-pressed', 'true');
  tipoActivo = b.dataset.tipo;
  pintar();
}));
document.getElementById('buscar').addEventListener('input', pintar);
document.getElementById('orden').addEventListener('change', pintar);
document.getElementById('f-precio').addEventListener('change', pintar);
document.getElementById('f-anio').addEventListener('change', pintar);
function llenarAnios() {
  const sel = document.getElementById('f-anio'), actual = sel.value;
  const anios = [...new Set(autos.map(a => a.Anio))].sort((x, y) => y - x);
  sel.innerHTML = '<option value="">Cualquier año</option>' + anios.map(y => `<option value="${y}">Del ${y} en adelante</option>`).join('');
  if (anios.includes(+actual)) sel.value = actual;
}
function limpiarFiltros() {
  document.getElementById('buscar').value = ''; document.getElementById('f-precio').value = ''; document.getElementById('f-anio').value = '';
  document.querySelectorAll('.chip[data-tipo]').forEach(x => x.setAttribute('aria-pressed', x.dataset.tipo === 'todos'));
  tipoActivo = 'todos'; pintar();
}
// ---------- prueba de manejo ----------
function llenarCita() {
  const sel = document.getElementById('cita-vehiculo');
  if (!sel || sel.dataset.listo === String(autos.length)) return;
  const actual = sel.value;
  sel.innerHTML = '<option value="">Todavía no sé</option>' +
    autos.map(a => `<option value="${a.Codigo}">${esc(a.Marca)} ${esc(a.Modelo)} ${a.Anio} · ${a.Codigo}</option>`).join('');
  sel.value = actual; sel.dataset.listo = String(autos.length);
}
const formCita = document.getElementById('form-cita');
if (formCita) {
  formCita.fecha.min = new Date().toISOString().slice(0, 10);
  formCita.addEventListener('submit', async e => {
    e.preventDefault();
    const estado = formCita.querySelector('.cita-estado'), boton = formCita.querySelector('button');
    const datos = Object.fromEntries(new FormData(formCita));
    if (!datos.nombre.trim() || datos.telefono.replace(/\D/g, '').length < 8) {
      estado.className = 'cita-estado mal'; estado.textContent = 'Escribe tu nombre y un teléfono de 8 dígitos.'; return;
    }
    boton.disabled = true; estado.className = 'cita-estado'; estado.textContent = 'Enviando…';
    try {
      const r = await fetch('/api/interesados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'No se pudo enviar.');
      formCita.reset();
      estado.className = 'cita-estado bien'; estado.textContent = '¡Listo! Te llamamos pronto para confirmar.';
    } catch (err) { estado.className = 'cita-estado mal'; estado.textContent = err.message; }
    finally { boton.disabled = false; }
  });
}

cargar();
setInterval(cargar, 30000); // se actualiza solo cada 30 segundos
