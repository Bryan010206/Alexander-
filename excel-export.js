// Autolote Royal · arma un Excel (.xlsx) con los datos actuales de la base de datos
const XLSX = require('./lib/xlsx.full.min.js');

const HOJAS = [
  { nombre: 'Indicadores', vista: 'vw_Indicadores' },
  { nombre: 'Inventario', vista: 'vw_Inventario', orden: 'Codigo' },
  { nombre: 'Compras', vista: 'vw_Compras', orden: 'Fecha' },
  { nombre: 'Ventas', vista: 'vw_Ventas', orden: 'Fecha' },
  { nombre: 'Resumen mensual', vista: 'vw_ResumenMensual', orden: 'Mes' },
  { nombre: 'Kardex', vista: 'vw_Kardex', orden: 'Fecha' },
  { nombre: 'Asientos contables', vista: 'vw_AsientosContables', orden: 'Fecha' },
  { nombre: 'Car wash', vista: 'vw_CarWash', orden: 'Fecha' },
];

const MONEDA = '"$"#,##0.00';
const esDinero = c => /costo|precio|iva|total|venta|compra|valor|utilidad|debe|haber|saldo|monto|importe/i.test(c)
  && !/vehículos|unidades|n°|forma|días|cantidad|documento|concepto|código/i.test(c);

function hoja(filas, titulo, generado) {
  const cols = filas.length ? Object.keys(filas[0]) : ['Sin datos'];
  const aoa = [
    [`AUTOLOTEROYAL, S.A. de C.V. — ${titulo}`],
    [`Datos de la base de datos al ${generado} · Valores en USD`],
    [],
    cols,
    ...filas.map(f => cols.map(c => {
      const v = f[c];
      // fechas sin hora: se arman en hora local para que Excel no las corra un día
      const d = typeof v === 'string' && /^(\d{4})-(\d{2})-(\d{2})T00:00:00(\.0+)?Z$/.exec(v);
      if (d) return new Date(+d[1], +d[2] - 1, +d[3]);
      if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return new Date(v);
      return v instanceof Date ? v : v;
    })),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  // formatos: dinero y fechas
  cols.forEach((c, j) => {
    for (let i = 4; i < aoa.length; i++) {
      const cell = ws[XLSX.utils.encode_cell({ r: i, c: j })];
      if (!cell) continue;
      if (cell.t === 'n' && esDinero(c)) cell.z = MONEDA;
      if (cell.t === 'd') cell.z = 'dd/mm/yyyy';
    }
  });
  ws['!cols'] = cols.map(c => ({ wch: Math.min(40, Math.max(12, c.length + 4, ...filas.slice(0, 200).map(f => String(f[c] ?? '').length + 2))) }));
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: Math.max(3, aoa.length - 1), c: cols.length - 1 } }) };
  ws['!freeze'] = { xSplit: 0, ySplit: 4 };
  return ws;
}

// Indicadores es una sola fila: mejor de forma vertical (Indicador | Valor)
function hojaIndicadores(fila, generado) {
  const aoa = [
    ['AUTOLOTEROYAL, S.A. de C.V. — Indicadores'],
    [`Datos de la base de datos al ${generado} · Valores en USD`],
    [],
    ['Indicador', 'Valor'],
    ...Object.entries(fila || {}).map(([k, v]) => [k, v]),
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let i = 4; i < aoa.length; i++) {
    const cell = ws[XLSX.utils.encode_cell({ r: i, c: 1 })];
    if (cell && cell.t === 'n' && esDinero(aoa[i][0])) cell.z = MONEDA;
  }
  ws['!cols'] = [{ wch: 34 }, { wch: 18 }];
  return ws;
}

async function generarExcel(q) {
  const r = { recordsets: await Promise.all(HOJAS.map(h => q(`SELECT * FROM "${h.vista}"`))) };
  const generado = new Date().toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'short' });
  const wb = XLSX.utils.book_new();
  HOJAS.forEach((h, i) => {
    let filas = r.recordsets[i] || [];
    if (h.nombre === 'Indicadores') return XLSX.utils.book_append_sheet(wb, hojaIndicadores(filas[0], generado), h.nombre);
    if (h.orden && filas.length && h.orden in filas[0]) {
      filas = [...filas].sort((a, b) => String(a[h.orden]).localeCompare(String(b[h.orden])));
    }
    XLSX.utils.book_append_sheet(wb, hoja(filas, h.nombre, generado), h.nombre);
  });
  wb.Props = { Title: 'Autolote Royal · datos actuales', Author: 'Autolote Royal' };
  return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx', cellDates: true }));
}

module.exports = { generarExcel };
