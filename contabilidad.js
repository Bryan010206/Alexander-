// Autolote Royal · lectura del Excel del ciclo contable (para la guía de exposición)
// Lee el archivo maestro, lo convierte en datos y lo vuelve a leer solo cuando el Excel cambia.
const fs = require('fs');
const path = require('path');
const XLSX = require('./lib/xlsx.full.min.js');

const CARPETA = path.join(__dirname, 'contabilidad');
const ARCHIVO_DEFECTO = path.join(__dirname, 'contabilidad', 'AutoloteRoyal_Ciclo_Contable_2026-2027.xlsx');

// Permite cambiar la ruta en config.json: { "excelContable": "C:\\ruta\\archivo.xlsx" }
function rutaExcel() {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
    if (cfg.excelContable) return path.resolve(__dirname, cfg.excelContable);
  } catch {}
  return ARCHIVO_DEFECTO;
}

const r2 = v => (typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const num = v => (typeof v === 'number' && isFinite(v) ? r2(v) : null);
const txt = v => (v == null ? '' : String(v).trim());
const slug = s => txt(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/\(−\)|\(-\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const fechaExcel = n => (typeof n === 'number' ? new Date(Math.round((n - 25569) * 864e5)).toISOString().slice(0, 10) : txt(n));

function filas(wb, hoja) {
  const ws = wb.Sheets[hoja];
  if (!ws) throw new Error(`El Excel no tiene la hoja "${hoja}".`);
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });
}
const buscarFila = (rows, fn, desde = 0) => { for (let i = desde; i < rows.length; i++) if (fn(rows[i] || [])) return i; return -1; };

function interpretar(wb) {
  const v = {};                    // valores sueltos: clave -> número
  const put = (k, x) => { const n = num(x); if (n != null && !(k in v)) v[k] = n; };

  // ---------- Verificación ----------
  const vr = filas(wb, 'Verificación');
  const verificacion = { filas: [], resultado: '' };
  vr.forEach(r => {
    if (!r[0] || r[0] === 'Comprobación' || /^AUTOLOTE|^Si todas/.test(r[0])) return;
    if (r[0] === 'Resultado general') { verificacion.resultado = txt(r[2]); return; }
    verificacion.filas.push({ prueba: txt(r[0]), valor: num(r[1]), resultado: txt(r[2]) });
    put('vf:' + slug(r[0]), r[1]);
  });

  // ---------- Estado de Resultados y Balance General (reportes de líneas) ----------
  function reporte(hoja, pref) {
    const out = [];
    filas(wb, hoja).forEach((r, i) => {
      if (i < 3 || !r[0] || /^Notas|^El ISR/.test(r[0])) return;
      const montos = r.slice(1).map(num);
      const col = montos.findIndex(x => x != null);
      const concepto = txt(r[0]);
      const sangria = (String(r[0]).match(/^ */) || [''])[0].length;
      out.push({ concepto, monto: col >= 0 ? montos[col] : null, columna: col, sangria });
      if (col >= 0) put(pref + slug(concepto), montos[col]);
    });
    return out;
  }
  const estadoResultados = reporte('Estado de Resultados', 'er:');
  const balanceGeneral = reporte('Balance General', 'bg:');

  // ---------- Control de vehículos ----------
  const cv = filas(wb, 'Control Vehículos');
  const vehiculos = [];
  for (let i = 4; i < cv.length && cv[i] && /^VH-/.test(txt(cv[i][0])); i++) {
    const r = cv[i];
    vehiculos.push({ codigo: r[0], vehiculo: txt(r[1]), anio: r[2], compra: fechaExcel(r[3]), costo: num(r[4]),
      ivaCredito: num(r[5]), mesVenta: txt(r[6]), precio: num(r[7]), ivaDebito: num(r[8]), utilidad: num(r[9]), estado: txt(r[10]) });
    put(`cv:${r[0]}:costo`, r[4]); put(`cv:${r[0]}:precio`, r[7]); put(`cv:${r[0]}:utilidad`, r[9]);
  }
  const iTot = buscarFila(cv, r => r[1] === 'TOTALES');
  if (iTot >= 0) {
    const r = cv[iTot];
    put('cv:total-costo', r[4]); put('cv:total-iva-credito', r[5]); put('cv:total-ventas', r[7]);
    put('cv:total-iva-debito', r[8]); put('cv:total-utilidad', r[9]);
    const f = cv[iTot + 1] || [];
    put('cv:inventario-final', f[4]);
    v['cv:inventario-final-unidades'] = num(f[5]);
  }
  const compras = [];
  const iCom = buscarFila(cv, r => r[0] === 'COMPRAS DE VEHÍCULOS POR FECHA');
  if (iCom >= 0) for (let i = iCom + 2; i < cv.length && typeof (cv[i] || [])[0] === 'number'; i++) {
    const r = cv[i];
    compras.push({ fecha: fechaExcel(r[0]), unidades: r[1], costo: num(r[4]), iva: num(r[5]), total: num(r[6]) });
    put(`cv:compra-${compras.length}:costo`, r[4]); put(`cv:compra-${compras.length}:iva`, r[5]); put(`cv:compra-${compras.length}:total`, r[6]);
  }
  const ventasMes = [];
  const iVen = buscarFila(cv, r => r[0] === 'VENTAS Y COSTO DE VENTAS POR MES');
  if (iVen >= 0) for (let i = iVen + 2; i < cv.length && cv[i] && cv[i][0]; i++) {
    const r = cv[i];
    const fila = { mes: txt(r[0]).replace('Mes ', ''), unidades: r[1], costo: num(r[4]), ventas: num(r[7]), iva: num(r[8]), utilidad: num(r[9]) };
    if (r[0] === 'TOTAL') { v['cv:unidades-vendidas'] = r[1]; continue; }
    ventasMes.push(fila);
    put(`cv:mes-${slug(fila.mes)}:costo`, r[4]); put(`cv:mes-${slug(fila.mes)}:ventas`, r[7]);
  }

  // ---------- Ingresos y Gastos ----------
  const ig = filas(wb, 'Ingresos y Gastos');
  const iHead = buscarFila(ig, r => r[0] === 'Mes');
  const igCols = iHead >= 0 ? ig[iHead].map(txt) : [];
  const ingresosGastos = [];
  if (iHead >= 0) for (let i = iHead + 1; i < ig.length && ig[i] && ig[i][0]; i++) {
    const r = ig[i];
    const mes = txt(r[0]).replace('Mes ', '');
    const obj = { mes };
    igCols.forEach((c, j) => { if (j) { obj[c] = num(r[j]); put(`ig:${slug(mes)}:${slug(c)}`, r[j]); } });
    ingresosGastos.push(obj);
  }

  // ---------- Planilla ----------
  const pl = filas(wb, 'Planilla');
  const iPl = buscarFila(pl, r => r[0] === 'N°');
  const plCols = iPl >= 0 ? pl[iPl].map(txt) : [];
  const empleados = [];
  let planillaMensual = {}, planillaAnual = {};
  if (iPl >= 0) for (let i = iPl + 1; i < pl.length; i++) {
    const r = pl[i] || [];
    const etiqueta = r.slice(0, 3).map(txt).join(' ');
    if (typeof r[0] === 'number') {
      const e = {}; plCols.forEach((c, j) => (e[c] = typeof r[j] === 'number' ? num(r[j]) : txt(r[j])));
      empleados.push(e);
      plCols.forEach((c, j) => { if (j >= 3) put(`pl:${r[0]}:${slug(c)}`, r[j]); });
    } else if (/TOTAL MENSUAL/.test(etiqueta)) {
      plCols.forEach((c, j) => { if (j >= 3) { planillaMensual[c] = num(r[j]); put(`pl:mensual:${slug(c)}`, r[j]); } });
    } else if (/TOTAL ANUAL/.test(etiqueta)) {
      plCols.forEach((c, j) => { if (j >= 3 && r[j] != null) { planillaAnual[c] = num(r[j]); put(`pl:anual:${slug(c)}`, r[j]); } });
    }
  }

  // ---------- Provisiones y depreciación ----------
  const pv = filas(wb, 'Provisiones');
  const prestaciones = [];
  const depreciacion = [];
  let enDep = false;
  pv.forEach(r => {
    if (/^DEPRECIACIÓN Y AMORTIZACIÓN/.test(txt(r[0]))) { enDep = true; return; }
    if (!enDep) {
      if (r[0] === 'TOTALES' || r[1] === 'TOTALES') {
        put('pv:total:salario', r[2]); put('pv:total:vacaciones', r[3]); put('pv:total:aguinaldo-pagado', r[4]);
        put('pv:total:aguinaldo-por-pagar', r[5]); put('pv:total:indemnizacion', r[6]);
      } else if (typeof r[2] === 'number' && r[0] && r[1]) {
        prestaciones.push({ empleado: txt(r[0]), cargo: txt(r[1]), salario: num(r[2]), vacaciones: num(r[3]),
          aguinaldoPagado: num(r[4]), aguinaldoPorPagar: num(r[5]), indemnizacion: num(r[6]) });
        const n = prestaciones.length;
        put(`pv:${n}:vacaciones`, r[3]); put(`pv:${n}:aguinaldo-pagado`, r[4]);
        put(`pv:${n}:aguinaldo-por-pagar`, r[5]); put(`pv:${n}:indemnizacion`, r[6]);
      }
    } else if (/^\d{6}$/.test(txt(r[1]))) {
      depreciacion.push({ cuenta: txt(r[0]), codigo: txt(r[1]), costo: num(r[2]), tasa: num(r[3]), meses: r[4], gasto: num(r[5]) });
      put(`pv:dep:${r[1]}:costo`, r[2]); put(`pv:dep:${r[1]}:gasto`, r[5]);
    } else if (/^Total depreciación/.test(txt(r[0]))) put('pv:total-depreciacion', r.filter(x => typeof x === 'number').pop());
    else if (/^Total amortización/.test(txt(r[0]))) put('pv:total-amortizacion', r.filter(x => typeof x === 'number').pop());
  });

  // ---------- Inventario inicial ----------
  const ii = filas(wb, 'Inventario Inicial');
  let seccion = '';
  ii.forEach(r => {
    const etiqueta = r.filter(x => typeof x === 'string').join(' ');
    const nums = r.filter(x => typeof x === 'number');
    const [sub, iva, tot] = nums.slice(-3);
    if (/^[A-D]\. /.test(txt(r[0]))) seccion = txt(r[0])[0];
    if (/^VH-\d+/.test(txt(r[0]))) put(`ii:${r[0]}:costo`, r[3]);
    if (/TOTAL VEHÍCULOS/.test(etiqueta)) { put('ii:vehiculos:subtotal', sub); put('ii:vehiculos:iva', iva); put('ii:vehiculos:total', tot); }
    if (/TOTAL ACTIVOS DE APERTURA/.test(etiqueta)) { put('ii:activos:subtotal', sub); put('ii:activos:iva', iva); put('ii:activos:total', tot); }
    if (/TOTAL INVERSIÓN INICIAL/.test(etiqueta)) { put('ii:inversion:subtotal', sub); put('ii:inversion:iva', iva); put('ii:inversion:total', tot); }
    if (seccion === 'C' && /^\d{6}$/.test(txt(r[0])) && nums.length >= 3) {
      put(`ii:cuenta-${r[0]}:subtotal`, sub); put(`ii:cuenta-${r[0]}:iva`, iva); put(`ii:cuenta-${r[0]}:total`, tot);
    }
  });

  // ---------- Libros: diario, comprobación, ajustado ----------
  const ld = filas(wb, 'Libro Diario');
  const partidas = ld.filter(r => /^PARTIDA N°/.test(txt(r[1]))).length;
  const tLd = ld.find(r => r[1] === 'TOTALES DEL LIBRO DIARIO') || [];
  put('ld:debe', tLd[4]); put('ld:haber', tLd[5]);
  v['ld:partidas'] = partidas;

  const bc = filas(wb, 'Balance de Comprobación');
  const tBc = bc.find(r => /^TOTALES/.test(txt(r[1]))) || [];
  put('bc:sumas-debe', tBc[2]); put('bc:saldos-deudor', tBc[4]);
  const cuentasComprobacion = bc.filter(r => /^\d{6}$/.test(txt(r[0]))).length;
  bc.filter(r => /^\d{6}$/.test(txt(r[0]))).forEach(r => { put(`bc:${r[0]}:deudor`, r[4]); put(`bc:${r[0]}:acreedor`, r[5]); });

  const ba = filas(wb, 'Balance Ajustado');
  const tBa = ba.find(r => /^TOTALES/.test(txt(r[1]))) || [];
  put('ba:comprobacion', tBa[2]); put('ba:ajustes', tBa[4]); put('ba:ajustado', tBa[6]);
  const cuentasAjustado = ba.filter(r => /^\d{6}$/.test(txt(r[0]))).length;
  ba.filter(r => /^\d{6}$/.test(txt(r[0]))).forEach(r => put(`ba:${r[0]}:ajustado`, (r[6] || 0) - (r[7] || 0) || r[6]));

  // ---------- Partidas de ajuste y de cierre ----------
  function partidasDe(hoja, patron, pref) {
    const lista = [];
    let actual = null;
    filas(wb, hoja).forEach(r => {
      const d = txt(r[1]);
      if (patron.test(d)) {
        actual = { numero: lista.length + 1, titulo: d, operacion: txt(r[6] || r[2]), monto: 0, cargos: [], abonos: [] };
        lista.push(actual);
      } else if (actual && /^\d{6}$/.test(txt(r[2]))) {
        if (typeof r[4] === 'number') { actual.monto += r[4]; actual.cargos.push(d); }
        if (typeof r[5] === 'number') actual.abonos.push(d);
      } else if (/^TOTAL/.test(d)) {
        put(pref + 'total', r[4]);
        actual = null;
      }
    });
    lista.forEach(p => { p.monto = r2(p.monto); put(`${pref}${p.numero}`, p.monto); });
    return lista;
  }
  const ajustes = partidasDe('Partidas de Ajuste', /^AJUSTE N°/, 'aj:');
  const cierres = partidasDe('Partidas de Cierre', /^CIERRE N°/, 'ci:');

  // ---------- Supuestos ----------
  const su = filas(wb, 'Supuestos');
  const supuestos = [];
  for (let i = 4; i < su.length && su[i] && su[i][0]; i++) {
    supuestos.push({ parametro: txt(su[i][0]), valor: num(su[i][1]), base: txt(su[i][2]) });
    put('su:' + slug(su[i][0]), su[i][1]);
  }

  // ---------- Cifras derivadas que usa la guía ----------
  if (compras.length) v['dv:compras-reabastecimiento'] = r2(compras.slice(1).reduce((a, c) => a + c.costo, 0));
  if (ajustes.length >= 7) v['dv:ajustes-saldos-nuevos'] = r2(ajustes.slice(0, 6).reduce((a, x) => a + x.monto, 0));
  v['dv:activo-fijo-bruto'] = r2(depreciacion.filter(d => d.codigo.startsWith('1201')).reduce((a, d) => a + d.costo, 0));
  v['ld:cuentas-comprobacion'] = cuentasComprobacion;
  v['ba:cuentas'] = cuentasAjustado;

  return {
    verificacion, estadoResultados, balanceGeneral, vehiculos, compras, ventasMes,
    ingresosGastos, planilla: { columnas: plCols, empleados, mensual: planillaMensual, anual: planillaAnual },
    prestaciones, depreciacion, ajustes, cierres, supuestos, valores: v,
  };
}

// ---------- caché: solo vuelve a leer si el archivo cambió ----------
let cache = null;
function leer() {
  const archivo = rutaExcel();
  if (!fs.existsSync(archivo)) {
    const e = new Error(`No encuentro el Excel contable en ${archivo}`); e.number = 50030; throw e;
  }
  const st = fs.statSync(archivo);
  if (cache && cache.archivo === archivo && cache.mtime === st.mtimeMs) return cache.datos;
  let buf;
  try { buf = fs.readFileSync(archivo); }
  catch (e) {                                   // si Excel lo tiene bloqueado, usa la última lectura
    if (cache) return { ...cache.datos, aviso: 'El Excel está ocupado; se muestran los últimos datos leídos.' };
    throw e;
  }
  const wb = XLSX.read(buf, { type: 'buffer' });
  const datos = {
    archivo: path.basename(archivo),
    ruta: archivo,
    modificado: new Date(st.mtimeMs).toISOString(),
    leido: new Date().toISOString(),
    ...interpretar(wb),
  };
  cache = { archivo, mtime: st.mtimeMs, datos };
  console.log('[Excel contable] leído:', path.basename(archivo));
  return datos;
}

module.exports = { leer, rutaExcel };
