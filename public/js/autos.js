// Ilustración del vehículo según su tipo y color (sin fotos)
const COLORES = {
  'blanco': '#F4F5F7', 'blanco perla': '#EEEAE0', 'negro': '#1C1F26', 'rojo': '#B3262E', 'azul': '#1F3F9A',
  'gris plata': '#AAB2BE', 'plateado': '#C3C9D2', 'gris oscuro': '#4A5160', 'gris': '#8A919C', 'verde': '#2F6B4F',
  'café': '#6B4A35', 'beige': '#CDBA97', 'dorado': '#B8923A', 'naranja': '#D9692A', 'amarillo': '#E3B53A'
};
const FORMAS = {
  'Sedán':    { cuerpo: 'M20 95 Q20 80 40 76 L95 70 Q120 45 150 42 L205 42 Q230 44 255 68 L290 74 Q305 78 305 95 L305 104 L20 104 Z',
                vidrio: 'M110 70 Q128 51 152 48 L174 48 L174 70 Z M182 48 L203 48 Q224 50 242 70 L182 70 Z', r: [80, 245] },
  'SUV':      { cuerpo: 'M18 96 L18 72 Q20 62 34 60 L78 56 L104 30 Q110 25 120 25 L250 25 Q262 25 268 35 L290 58 Q306 62 306 80 L306 104 L18 104 Z',
                vidrio: 'M112 33 L176 33 L176 56 L92 56 Z M184 33 L252 33 Q258 33 262 40 L278 56 L184 56 Z', r: [78, 248] },
  'Pick-up':  { cuerpo: 'M16 98 L16 74 Q18 66 30 64 L92 60 L112 34 Q116 30 124 30 L178 30 Q186 30 188 38 L190 62 L304 62 L304 104 L16 104 Z',
                vidrio: 'M120 38 L178 38 L180 58 L104 58 Z', r: [72, 250] },
  'Compacto': { cuerpo: 'M30 96 Q30 80 48 76 L95 70 Q118 42 150 40 L215 40 Q232 42 250 66 L278 74 Q292 80 292 96 L292 104 L30 104 Z',
                vidrio: 'M108 70 Q126 48 152 46 L176 46 L176 70 Z M184 46 L212 46 Q228 48 242 68 L184 68 Z', r: [84, 238] }
};
function colorHex(nombre) { return COLORES[(nombre || '').toLowerCase()] || '#8A919C'; }
function autoSVG(tipo, color) {
  const f = FORMAS[tipo] || FORMAS['Sedán'];
  const c = colorHex(color);
  const rueda = x => `<circle cx="${x}" cy="104" r="22" fill="#16192A"/><circle cx="${x}" cy="104" r="11" fill="#C9CED6"/><circle cx="${x}" cy="104" r="4" fill="#16192A"/>`;
  return `<svg viewBox="0 0 320 140" role="img" aria-label="${tipo} color ${color}">
    <ellipse cx="162" cy="128" rx="140" ry="7" fill="rgb(10 22 56 / .12)"/>
    <path d="${f.cuerpo}" fill="${c}" stroke="rgb(10 22 56 / .35)" stroke-width="2"/>
    <path d="${f.vidrio}" fill="#24345F" opacity=".85"/>
    <rect x="292" y="80" width="12" height="6" rx="2" fill="#F5D36B"/>
    <rect x="18" y="82" width="10" height="6" rx="2" fill="#D94A3D"/>
    ${rueda(f.r[0])}${rueda(f.r[1])}
  </svg>`;
}
const dinero = n => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dineroCorto = n => '$' + Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 });
const km = n => Number(n || 0).toLocaleString('en-US') + ' km';

// WhatsApp del negocio (7501-7840)
const WHATSAPP = '50375017840';
const TELEFONO = '7501-7840';
const waLink = texto => `https://wa.me/${WHATSAPP}${texto ? '?text=' + encodeURIComponent(texto) : ''}`;
const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
