// Ficha de un vehículo: fotos, datos, calculadora de cuota y prueba de manejo
const IVA = 0.13;
const CODIGO = document.body.dataset.codigo;
const $ = s => document.querySelector(s);
let auto = null;

async function cargar() {
  try {
    const r = await fetch('/api/vehiculos/' + encodeURIComponent(CODIGO));
    if (r.status === 404) return noExiste();
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Error del servidor');
    auto = await r.json();
    pintar();
  } catch (e) {
    $('#titulo').textContent = 'No se pudo cargar';
    $('#foto-grande').innerHTML = `<span class="vacio" style="border:0;background:none">${esc(e.message)}. Recarga la página.</span>`;
  }
}

function noExiste() {
  $('#titulo').textContent = 'No encontramos ese vehículo';
  $('#datos').insertAdjacentHTML('beforeend', '<p class="sub">Puede que el código esté mal escrito.</p><div class="acciones" style="margin-top:18px"><a class="btn btn-azul" href="/#inventario">Ver vehículos disponibles</a></div>');
  $('#foto-grande').innerHTML = autoSVG('Sedán', 'Gris');
}

function pintar() {
  const a = auto, nombre = `${a.Marca} ${a.Modelo} ${a.Anio}`, total = a.PrecioVenta * (1 + IVA);
  const vendido = a.Estado !== 'Disponible';
  const enlace = `${location.origin}/auto/${a.Codigo}`;
  const wa = waLink(`Hola, me interesa el ${nombre} (${a.Codigo}) que vi en la página: ${enlace}`);
  $('#miga').textContent = `${a.Marca} ${a.Modelo} · ${a.Codigo}`;
  $('#wa-encabezado').href = wa;
  $('#wa-cita').href = wa;

  // fotos
  const fotos = [a.Foto, ...(a.Galeria || [])].filter(Boolean);
  const grande = $('#foto-grande');
  const ver = i => {
    grande.innerHTML = fotos.length
      ? `<img src="${fotos[i]}" alt="${esc(nombre)}, color ${esc(a.Color)}, foto ${i + 1} de ${fotos.length}"><span class="ref">Foto de referencia</span>`
      : autoSVG(a.Tipo, a.Color);
    document.querySelectorAll('#miniaturas button').forEach((b, k) => b.setAttribute('aria-current', k === i));
  };
  $('#miniaturas').innerHTML = fotos.length > 1
    ? fotos.map((f, i) => `<button type="button" aria-label="Ver foto ${i + 1}"><img src="${f}" alt="" loading="lazy"></button>`).join('') : '';
  document.querySelectorAll('#miniaturas button').forEach((b, i) => b.addEventListener('click', () => ver(i)));
  ver(0);

  // datos
  $('#datos').innerHTML = `
    <span class="codigo">${a.Codigo} · ${esc(a.Tipo)}</span>
    <h1>${esc(a.Marca)} ${esc(a.Modelo)}</h1>
    <p class="sub">${a.Anio} · ${esc(a.Color)}</p>
    <div class="precio"><b>${dinero(total)}</b><span>IVA incluido · ${dinero(a.PrecioVenta)} + IVA</span></div>
    ${vendido ? '<p class="vendido">Este vehículo ya fue vendido. Escríbenos y te avisamos cuando entre uno parecido.</p>' : ''}
    <div class="acciones" style="margin-top:14px">
      <a class="btn btn-azul" href="${wa}" target="_blank" rel="noopener">${vendido ? 'Preguntar por uno parecido' : 'Me interesa · WhatsApp'}</a>
      ${vendido ? '<a class="btn btn-borde" href="/#inventario">Ver vehículos disponibles</a>' : '<a class="btn btn-borde" href="#b-cita" id="ir-cita">Agendar prueba de manejo</a>'}
      <a class="btn btn-plata" href="tel:+${WHATSAPP}">Llamar al ${TELEFONO}</a>
    </div>
    <div class="tabla-specs">
      <div><small>Kilometraje</small><b>${km(a.Kilometraje)}</b></div>
      <div><small>Transmisión</small><b>${esc(a.Transmision)}</b></div>
      <div><small>Combustible</small><b>${esc(a.Combustible)}</b></div>
      <div><small>Tipo</small><b>${esc(a.Tipo)}</b></div>
      <div><small>Año</small><b>${a.Anio}</b></div>
      <div><small>Revisión</small><b>Taller propio</b></div>
    </div>`;

  const ir = $('#ir-cita');
  if (ir) ir.addEventListener('click', e => { e.preventDefault(); $('#b-cita').scrollIntoView({ behavior: 'smooth', block: 'start' }); setTimeout(() => form.nombre.focus({ preventScroll: true }), 350); });
  if (a.Descripcion) { $('#descripcion').textContent = a.Descripcion; $('#b-descripcion').hidden = false; }
  $('#b-cuota').hidden = vendido;
  if (vendido) {
    $('#t-cita').textContent = 'Este vehículo ya se vendió';
    $('#intro-cita').textContent = 'Escríbenos y te avisamos cuando entre uno parecido, o mira los que tenemos disponibles.';
    $('#form-ficha').hidden = true;
    $('#intro-cita').insertAdjacentHTML('afterend', `<div class="acciones" style="display:grid;gap:10px;margin-top:16px"><a class="btn btn-azul" href="${wa}" target="_blank" rel="noopener">Preguntar por WhatsApp</a><a class="btn btn-borde" href="/#inventario">Ver vehículos disponibles</a></div>`);
  }
  calcular();
}

// ---------- calculadora (sistema francés: cuota fija) ----------
function calcular() {
  if (!auto) return;
  const precio = auto.PrecioVenta * (1 + IVA);
  const pPrima = +$('#c-prima').value, meses = +$('#c-plazo').value, tasa = Math.max(0, +$('#c-tasa').value || 0);
  const prima = precio * pPrima / 100, monto = precio - prima, i = tasa / 100 / 12;
  const cuota = i ? monto * i / (1 - Math.pow(1 + i, -meses)) : monto / meses;
  $('#o-prima').textContent = `${pPrima}% · ${dinero(prima)}`;
  $('#q-precio').textContent = dineroCorto(precio);
  $('#q-prima').textContent = dineroCorto(prima);
  $('#q-monto').textContent = dineroCorto(monto);
  $('#q-cuota').textContent = dinero(cuota);
  $('#q-nota').textContent = `${meses} cuotas de ${dinero(cuota)} = ${dinero(cuota * meses)} en total (${dinero(cuota * meses - monto)} de intereses). No incluye seguros ni comisiones del banco.`;
}
['#c-prima', '#c-plazo', '#c-tasa'].forEach(s => $(s).addEventListener('input', calcular));

// ---------- prueba de manejo ----------
const form = $('#form-ficha');
form.fecha.min = new Date().toISOString().slice(0, 10);
form.addEventListener('submit', async e => {
  e.preventDefault();
  const estado = form.querySelector('.cita-estado'), boton = form.querySelector('button');
  const datos = { ...Object.fromEntries(new FormData(form)), codigo: CODIGO };
  if (!datos.nombre.trim() || datos.telefono.replace(/\D/g, '').length < 8) {
    estado.className = 'cita-estado todo mal'; estado.textContent = 'Escribe tu nombre y un teléfono de 8 dígitos.'; return;
  }
  boton.disabled = true; estado.className = 'cita-estado todo'; estado.textContent = 'Enviando…';
  try {
    const r = await fetch('/api/interesados', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'No se pudo enviar.');
    form.reset();
    estado.className = 'cita-estado todo bien'; estado.textContent = '¡Listo! Te llamamos pronto para confirmar.';
  } catch (err) { estado.className = 'cita-estado todo mal'; estado.textContent = err.message; }
  finally { boton.disabled = false; }
});

cargar();
