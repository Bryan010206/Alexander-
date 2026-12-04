// Guía de exposición · Autolote Royal
// Pestañas, índice, búsqueda y datos en vivo (Excel contable + base de datos SQL Server).

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const pestanas = $$('.pestana');
const paneles = { guia: $('#panel-guia'), detalle: $('#panel-detalle'), vivo: $('#panel-vivo') };
const navs = $$('.nav-tab');
const buscador = $('#buscar');
const sinResultados = $('#sin-resultados');
let pestanaActual = 'guia';

// ======================= Formato =======================
const dinero = (n, d = 2) => (n == null || isNaN(n)) ? '—'
  : (n < 0 ? '−$' : '$') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const entero = n => (n == null ? '—' : Number(n).toLocaleString('en-US'));
const pct = n => (n == null ? '—' : (n * 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' %');
const fecha = s => { if (!s) return '—'; const d = new Date(s); return isNaN(d) ? String(s) : d.toLocaleDateString('es-SV', { timeZone: 'UTC' }); };
const hora = s => new Date(s).toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'short' });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function tabla(columnas, filas, opciones = {}) {
  const th = columnas.map(c => `<th class="${c.num ? 'num' : ''}">${esc(c.t)}</th>`).join('');
  const tr = filas.map(f => {
    const clase = opciones.clase ? opciones.clase(f) : '';
    return `<tr class="${clase}">` + columnas.map(c => {
      const v = c.v(f);
      return `<td class="${c.num ? 'num' : ''} ${c.cls ? c.cls(f) : ''}">${v}</td>`;
    }).join('') + '</tr>';
  }).join('');
  return `<div class="tabla"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
}

// ======================= Pestañas =======================
function abrirPestana(nombre, mantenerScroll) {
  pestanaActual = nombre;
  pestanas.forEach(b => b.classList.toggle('activa', b.dataset.tab === nombre));
  Object.entries(paneles).forEach(([k, p]) => p.classList.toggle('oculto', k !== nombre));
  navs.forEach(n => n.classList.toggle('oculto', n.dataset.for !== nombre));
  if (!mantenerScroll) window.scrollTo({ top: 0 });
  if (buscador.value) filtrar(buscador.value);
  observarSecciones();
}
pestanas.forEach(b => b.addEventListener('click', () => {
  abrirPestana(b.dataset.tab);
  history.replaceState(null, '', '#' + b.dataset.tab);
}));
function pestanaDeHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id) return;
  if (paneles[id]) return abrirPestana(id);
  const el = document.getElementById(id);
  if (el) { abrirPestana(el.closest('.panel').id.replace('panel-', ''), true); el.scrollIntoView(); }
}
window.addEventListener('hashchange', pestanaDeHash);

// ======================= Índice que sigue la lectura =======================
let observador;
function observarSecciones() {
  if (observador) observador.disconnect();
  const links = document.querySelectorAll(`.nav-tab[data-for="${pestanaActual}"] a`);
  const mapa = {};
  links.forEach(a => (mapa[a.getAttribute('href').slice(1)] = a));
  observador = new IntersectionObserver(entradas => {
    entradas.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(a => a.classList.remove('actual'));
      if (mapa[e.target.id]) mapa[e.target.id].classList.add('actual');
    });
  }, { rootMargin: '-140px 0px -65% 0px' });
  paneles[pestanaActual].querySelectorAll('h2[id]').forEach(h => observador.observe(h));
}

// ======================= Búsqueda =======================
function secciones(panel) {
  const grupos = []; let actual = null;
  [...panel.children].forEach(el => {
    if (el.tagName === 'H2') { actual = { els: [el] }; grupos.push(actual); }
    else if (actual) actual.els.push(el);
  });
  return grupos;
}
function quitarMarcas(panel) {
  panel.querySelectorAll('mark').forEach(m => m.replaceWith(document.createTextNode(m.textContent)));
  panel.normalize();
}
function marcar(nodo, texto) {
  const walker = document.createTreeWalker(nodo, NodeFilter.SHOW_TEXT);
  const lista = []; while (walker.nextNode()) lista.push(walker.currentNode);
  const re = new RegExp(texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  lista.forEach(t => {
    if (!re.test(t.nodeValue)) return; re.lastIndex = 0;
    const span = document.createElement('span');
    span.innerHTML = esc(t.nodeValue).replace(re, m => `<mark>${m}</mark>`);
    t.replaceWith(...span.childNodes);
  });
}
function filtrar(texto) {
  const panel = paneles[pestanaActual];
  quitarMarcas(panel);
  const q = texto.trim().toLowerCase();
  let hay = 0;
  secciones(panel).forEach(s => {
    const coincide = !q || s.els.some(el => el.textContent.toLowerCase().includes(q));
    s.els.forEach(el => el.classList.toggle('filtrado', !coincide));
    if (coincide && q) {
      hay++;
      s.els.forEach(el => { marcar(el, q); if (el.tagName === 'DETAILS' && el.textContent.toLowerCase().includes(q)) el.open = true; });
    }
  });
  sinResultados.classList.toggle('oculto', !q || hay > 0);
  document.querySelectorAll(`.nav-tab[data-for="${pestanaActual}"] a`).forEach(a => {
    const h = document.getElementById(a.getAttribute('href').slice(1));
    a.classList.toggle('filtrado', !!(h && h.classList.contains('filtrado')));
  });
  if (q) window.scrollTo({ top: 0 });
}
let espera;
buscador.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(() => filtrar(buscador.value), 150); });
// El navegador a veces llena el buscador solo (por ejemplo con el usuario "admin") y esconde secciones: se limpia al abrir
function limpiarBuscador() { if (buscador.value && document.activeElement !== buscador) { buscador.value = ''; filtrar(''); } }
limpiarBuscador();
window.addEventListener('pageshow', limpiarBuscador);
setTimeout(limpiarBuscador, 600);

// ======================= Imprimir / arriba =======================
$('#imprimir').addEventListener('click', () => { $$('details').forEach(d => (d.open = true)); window.print(); });
const arriba = $('#arriba');
window.addEventListener('scroll', () => arriba.classList.toggle('visible', window.scrollY > 600));
arriba.addEventListener('click', () => window.scrollTo({ top: 0 }));

// ======================= Datos en vivo =======================
const chip = (id, estado, texto) => { const c = $(id); c.className = 'chip ' + estado; c.querySelector('span').textContent = texto; };
let ultimoExcel = null;

// Pone en cada <span class="dato" data-k="..."> el valor actual del Excel
function aplicarValores(valores) {
  let cambiadas = 0;
  $$('.dato[data-k]').forEach(el => {
    const v = valores[el.dataset.k];
    if (v == null) { el.classList.add('sin-dato'); return; }
    el.classList.remove('sin-dato');
    const dec = Number(el.dataset.d || 0) || (Math.round(v * 100) % 100 ? 2 : 0);
    const nuevo = dinero(Math.abs(v), dec);
    if (el.textContent !== nuevo) {
      if (ultimoExcel) { el.classList.add('cambio'); setTimeout(() => el.classList.remove('cambio'), 4000); }
      el.textContent = nuevo; cambiadas++;
    }
  });
  return cambiadas;
}

function pintarExcel(x) {
  const cambiadas = aplicarValores(x.valores);
  const aviso = $('#aviso-cambio');
  if (ultimoExcel && cambiadas) {
    aviso.textContent = `El Excel cambió (${hora(x.modificado)}): se actualizaron ${cambiadas} cifras, marcadas en amarillo. Los textos explicativos no cambian solos; revisen que sigan teniendo sentido.`;
    aviso.classList.remove('oculto');
  }
  ultimoExcel = x;

  // Verificación
  const okTodo = x.verificacion.resultado === 'TODO CUADRA';
  $('#resultado-verificacion').textContent = x.verificacion.resultado || '—';
  $('#kpi-verificacion').className = okTodo ? 'ok' : 'mal';
  $('#t-verificacion').className = '';
  $('#t-verificacion').innerHTML = tabla([
    { t: 'Comprobación', v: f => esc(f.prueba) },
    { t: 'Valor', num: true, v: f => dinero(f.valor) },
    { t: 'Resultado', v: f => esc(f.resultado), cls: f => (f.resultado === 'OK' ? 'estado-ok' : 'estado-mal') },
  ], x.verificacion.filas) + `<p>Resultado general: <span class="${okTodo ? 'estado-ok' : 'estado-mal'}">${esc(x.verificacion.resultado)}</span></p>`;

  // Estados financieros (filas de reporte)
  const reporte = filas => tabla([
    { t: 'Concepto', v: f => esc(f.concepto), cls: f => (f.sangria >= 8 ? 'sangria2' : f.sangria >= 4 ? 'sangria' : '') },
    { t: 'Monto', num: true, v: f => (f.monto == null ? '' : dinero(f.monto)) },
  ], filas, { clase: f => (f.monto == null ? 'titulo' : (f.sangria === 0 ? 'total' : '')) });
  $('#t-resultados').className = ''; $('#t-resultados').innerHTML = reporte(x.estadoResultados);
  $('#t-balance').className = ''; $('#t-balance').innerHTML = reporte(x.balanceGeneral);

  // Ventas por mes
  $('#t-ventas').className = '';
  const tv = x.ventasMes.reduce((a, m) => ({ u: a.u + m.unidades, c: a.c + m.costo, v: a.v + m.ventas, g: a.g + m.utilidad }), { u: 0, c: 0, v: 0, g: 0 });
  $('#t-ventas').innerHTML = tabla([
    { t: 'Mes', v: f => esc(f.mes) },
    { t: 'Unidades', num: true, v: f => entero(f.unidades) },
    { t: 'Costo de ventas', num: true, v: f => dinero(f.costo, 0) },
    { t: 'Ventas (sin IVA)', num: true, v: f => dinero(f.ventas, 0) },
    { t: 'Utilidad bruta', num: true, v: f => dinero(f.utilidad, 0) },
  ], [...x.ventasMes, { mes: 'TOTAL', unidades: tv.u, costo: tv.c, ventas: tv.v, utilidad: tv.g, total: true }],
  { clase: f => (f.total ? 'total' : '') });
  grafica(x.ventasMes);

  // Ajustes y cierres
  const partidas = (titulo, lista) => tabla([
    { t: titulo, v: f => `<b>${esc(f.titulo.replace(/\s*\(partida \d+\)/, ''))}</b><br><small>${esc(f.operacion)}</small>` },
    { t: 'Monto', num: true, v: f => dinero(f.monto) },
  ], lista);
  $('#t-ajustes').className = ''; $('#t-ajustes').innerHTML = partidas('Ajuste', x.ajustes);
  $('#t-cierres').className = ''; $('#t-cierres').innerHTML = partidas('Cierre', x.cierres);

  // Planilla (columnas principales)
  const P = x.planilla;
  const col = (...nombres) => P.columnas.find(c => nombres.some(n => c.startsWith(n)));
  const campos = [['Empleado', col('Nombre')], ['Cargo', col('Cargo')], ['Bruto', col('Salario bruto')], ['ISSS 3 %', col('ISSS laboral')],
    ['AFP 7.25 %', col('AFP laboral')], ['ISR', col('ISR retenido')], ['Líquido', col('Salario líquido')], ['Costo empresa', col('Costo total')]];
  $('#t-planilla').className = '';
  $('#t-planilla').innerHTML = tabla(campos.map(([t, c], i) => ({
    t, num: i >= 2, v: f => (i >= 2 ? dinero(f[c]) : esc(f[c])),
  })), [...P.empleados, { ...P.mensual, [col('Nombre')]: 'Total mensual', [col('Cargo')]: '', _t: 1 }],
  { clase: f => (f._t ? 'total' : '') });

  chip('#chip-excel', x.aviso ? 'error' : 'ok',
    `Excel: ${x.archivo} · guardado ${hora(x.modificado)}` + (x.aviso ? ' · ' + x.aviso : ''));
}

function grafica(meses) {
  const W = 760, H = 230, pad = { l: 56, r: 10, t: 12, b: 28 };
  const max = Math.max(...meses.map(m => m.ventas), 1);
  const paso = (W - pad.l - pad.r) / meses.length;
  const y = v => pad.t + (H - pad.t - pad.b) * (1 - v / max);
  const ancho = paso * 0.34;
  let svg = '';
  [0, 0.25, 0.5, 0.75, 1].forEach(f => {
    const v = max * f;
    svg += `<line x1="${pad.l}" x2="${W - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="#DCE1E9"/>`;
    svg += `<text x="${pad.l - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#586379">$${Math.round(v / 1000)}k</text>`;
  });
  meses.forEach((m, i) => {
    const x0 = pad.l + i * paso + paso * 0.14;
    svg += `<rect x="${x0}" y="${y(m.ventas)}" width="${ancho}" height="${y(0) - y(m.ventas)}" fill="#1F3F9A" rx="2"><title>${m.mes}: ventas ${dinero(m.ventas, 0)}</title></rect>`;
    svg += `<rect x="${x0 + ancho + 2}" y="${y(m.utilidad)}" width="${ancho}" height="${y(0) - y(m.utilidad)}" fill="#8E98A8" rx="2"><title>${m.mes}: utilidad bruta ${dinero(m.utilidad, 0)}</title></rect>`;
    svg += `<text x="${pad.l + i * paso + paso / 2}" y="${H - 10}" text-anchor="middle" font-size="10" fill="#586379">${m.mes.slice(0, 2)}/${m.mes.slice(5)}</text>`;
  });
  $('#g-ventas').innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Ventas y utilidad bruta por mes">${svg}</svg>
    <div class="leyenda"><span><i style="background:#1F3F9A"></i>Ventas (sin IVA)</span><span><i style="background:#8E98A8"></i>Utilidad bruta</span></div>`;
}

function pintarBD(b) {
  const i = b.indicadores || {};
  $('#k-bd').className = 'cifras-bd';
  $('#k-bd').innerHTML = [
    ['Vehículos disponibles', entero(i['Vehículos disponibles'])],
    ['Valor del inventario', dinero(i['Valor del inventario'])],
    ['Vehículos vendidos', entero(i['Vehículos vendidos'])],
    ['Ventas acumuladas', dinero(i['Ventas acumuladas'])],
    ['Utilidad bruta acumulada', dinero(i['Utilidad bruta acumulada'])],
    ['Vehículos comprados', entero(i['Vehículos comprados'])],
    ['Compras acumuladas', dinero(i['Compras acumuladas'])],
    ['Asientos contables', `${entero(b.asientos.Documentos)} documentos`],
  ].map(([t, v]) => `<div><span>${t}</span><strong>${v}</strong></div>`).join('');
  const cuadra = Math.abs((b.asientos.Debe || 0) - (b.asientos.Haber || 0)) < 0.005;
  $('#t-asientos').innerHTML = `<p>Asientos automáticos de la base de datos: Debe ${dinero(b.asientos.Debe)} · Haber ${dinero(b.asientos.Haber)} · <span class="${cuadra ? 'estado-ok' : 'estado-mal'}">${cuadra ? 'cuadran' : 'NO cuadran'}</span></p>`;

  $('#t-resumen').className = '';
  $('#t-resumen').innerHTML = b.resumenMensual.length ? tabla([
    { t: 'Mes', v: f => esc(f.Mes) },
    { t: 'Unid. compradas', num: true, v: f => entero(f['Unidades compradas']) },
    { t: 'Compras (costo)', num: true, v: f => dinero(f['Compras (costo)']) },
    { t: 'Unid. vendidas', num: true, v: f => entero(f['Unidades vendidas']) },
    { t: 'Ventas (sin IVA)', num: true, v: f => dinero(f['Ventas (sin IVA)']) },
    { t: 'Utilidad bruta', num: true, v: f => dinero(f['Utilidad bruta']) },
  ], b.resumenMensual) : '<p class="cargando">Todavía no hay movimientos.</p>';

  $('#t-inventario').className = '';
  $('#t-inventario').innerHTML = b.inventario.length ? tabla([
    { t: 'Código', v: f => esc(f.Codigo) },
    { t: 'Vehículo', v: f => esc(f['Vehículo']) },
    { t: 'Año', v: f => esc(f['Año']) },
    { t: 'Costo', num: true, v: f => dinero(f.Costo) },
    { t: 'Precio de venta', num: true, v: f => dinero(f['Precio de venta']) },
    { t: 'Utilidad esperada', num: true, v: f => dinero(f['Utilidad esperada']) },
    { t: 'Días', num: true, v: f => entero(f['Días en inventario']) },
  ], b.inventario) : '<p class="cargando">No hay vehículos disponibles.</p>';

  $('#t-ventas-bd').className = '';
  $('#t-ventas-bd').innerHTML = b.ultimasVentas.length ? tabla([
    { t: 'N° venta', v: f => esc(f['N° venta']) },
    { t: 'Fecha', v: f => fecha(f.Fecha) },
    { t: 'Vehículo', v: f => `${esc(f.Codigo)} · ${esc(f['Vehículo'])}` },
    { t: 'Precio (sin IVA)', num: true, v: f => dinero(f['Precio (sin IVA)']) },
    { t: 'Costo', num: true, v: f => dinero(f['Costo de venta']) },
    { t: 'Utilidad', num: true, v: f => dinero(f['Utilidad bruta']) },
  ], b.ultimasVentas) : '<p class="cargando">Todavía no hay ventas.</p>';

  chip('#chip-bd', 'ok', `Base de datos: conectada · ${entero(i['Vehículos disponibles'])} disponibles, ${entero(i['Vehículos vendidos'])} vendidos`);
}

async function traer(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (r.status === 401) { location.reload(); throw new Error('Tu sesión terminó.'); }   // vuelve a pedir la contraseña
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Error ${r.status}`);
  return j;
}

async function actualizar() {
  if (location.protocol === 'file:') {
    chip('#chip-excel', 'error', 'Sin conexión: revisa tu internet y recarga la página');
    chip('#chip-bd', 'error', 'Base de datos: sin conexión');
    return;
  }
  const [ex, bd] = await Promise.allSettled([traer('/api/guia/excel'), traer('/api/guia/bd')]);
  if (ex.status === 'fulfilled') pintarExcel(ex.value);
  else chip('#chip-excel', 'error', 'Excel: ' + ex.reason.message);
  if (bd.status === 'fulfilled') pintarBD(bd.value);
  else {
    chip('#chip-bd', 'error', 'Base de datos: ' + bd.reason.message);
    ['#k-bd', '#t-resumen', '#t-inventario', '#t-ventas-bd'].forEach(s => { $(s).className = 'cargando'; $(s).textContent = 'No se pudo consultar SQL Server.'; });
  }
  $('#chip-hora').querySelector('span').textContent = 'Actualizado ' + new Date().toLocaleTimeString('es-SV') + ' · cada 30 s';
}
$('#actualizar').addEventListener('click', actualizar);

// Inicio
pestanaDeHash();
observarSecciones();
actualizar();
setInterval(() => { if (!document.hidden) actualizar(); }, 30000);
