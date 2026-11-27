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
    pintar();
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
  let lista = autos.filter(a => (tipoActivo === 'todos' || a.Tipo === tipoActivo) &&
    (!q || `${a.Marca} ${a.Modelo} ${a.Codigo}`.toLowerCase().includes(q)));
  if (orden === 'menor') lista.sort((a, b) => a.PrecioVenta - b.PrecioVenta);
  if (orden === 'mayor') lista.sort((a, b) => b.PrecioVenta - a.PrecioVenta);
  const g = document.getElementById('grilla');
  if (!lista.length) { g.innerHTML = '<div class="vacio">No hay vehículos con ese filtro por ahora.</div>'; return; }
  g.innerHTML = lista.map(a => `
    <article class="auto">
      <div class="auto-foto">
        <span class="codigo">${a.Codigo}</span><span class="tipo">${a.Tipo}</span>
        ${a.Foto ? `<img src="${a.Foto}" alt="${a.Marca} ${a.Modelo} ${a.Anio}, color ${a.Color}" loading="lazy">` : autoSVG(a.Tipo, a.Color)}
      </div>
      <div class="auto-cuerpo">
        <h3>${a.Marca} ${a.Modelo}<small>${a.Anio} · ${a.Color}</small></h3>
        <div class="specs">
          <span>${km(a.Kilometraje)}</span><span>${a.Transmision}</span>
          <span>${a.Combustible}</span><span>Revisado en taller</span>
        </div>
        <div class="precio-fila">
          <div class="precio"><b>${dinero(a.PrecioVenta * (1 + IVA))}</b><span>IVA incluido</span></div>
          <a class="btn btn-azul" target="_blank" rel="noopener"
             href="https://wa.me/50370000000?text=${encodeURIComponent(`Hola, me interesa el ${a.Marca} ${a.Modelo} ${a.Anio} (${a.Codigo}).`)}">Me interesa</a>
        </div>
      </div>
    </article>`).join('');
}

document.querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.chip').forEach(x => x.setAttribute('aria-pressed', 'false'));
  b.setAttribute('aria-pressed', 'true');
  tipoActivo = b.dataset.tipo;
  pintar();
}));
document.getElementById('buscar').addEventListener('input', pintar);
document.getElementById('orden').addEventListener('change', pintar);
cargar();
setInterval(cargar, 30000); // se actualiza solo cada 30 segundos
