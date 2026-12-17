// Catálogo de plantillas: 10 diseños × 5 paletas = 50 plantillas.
// Cada diseño se describe con trazos SVG en el espacio de la hoja A4 horizontal (842 × 595 puntos),
// así el PDF (pdfkit) y la vista web (SVG) dibujan exactamente lo mismo.
// Los colores de los trazos son fichas ('p' principal, 'a' acento, 'ink', 'bg', 'white') que se resuelven
// por paleta; en la web se usan variables CSS para poder cambiar la paleta de marca al vuelo.

const W = 842, H = 595;

const PALETTES = [
  { id: 'marca', name: 'Colores de tu marca', brand: true },
  { id: 'azul-oro', name: 'Azul y oro', p: '#1e3a8a', a: '#b8892b' },
  { id: 'esmeralda', name: 'Esmeralda', p: '#065f46', a: '#c9a227' },
  { id: 'borgona', name: 'Borgoña', p: '#7a1f2b', a: '#c0883e' },
  { id: 'grafito', name: 'Grafito y turquesa', p: '#1f2937', a: '#0d9488' },
];

const rect = (x, y, w, h) => `M${x} ${y} H${x + w} V${y + h} H${x} Z`;
const rrect = (x, y, w, h, r) => `M${x + r} ${y} H${x + w - r} Q${x + w} ${y} ${x + w} ${y + r} V${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} H${x + r} Q${x} ${y + h} ${x} ${y + h - r} V${y + r} Q${x} ${y} ${x + r} ${y} Z`;
const circle = (cx, cy, r) => `M${cx - r} ${cy} A${r} ${r} 0 1 0 ${cx + r} ${cy} A${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
function star(cx, cy, R, r) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r : R;
    pts.push(`${(cx + rad * Math.cos(ang)).toFixed(1)} ${(cy + rad * Math.sin(ang)).toFixed(1)}`);
  }
  return `M${pts.join(' L')} Z`;
}
// Adorno de esquina (rombo y dos volutas) reflejado según la esquina
function cornerOrnament(x, y, sx, sy) {
  const P = (dx, dy) => `${x + sx * dx} ${y + sy * dy}`;
  return [
    { d: `M${P(0, -11)} L${P(11, 0)} L${P(0, 11)} L${P(-11, 0)} Z`, fill: 'a' },
    { d: `M${P(18, 0)} Q${P(40, 14)} ${P(66, 0)} M${P(0, 18)} Q${P(14, 40)} ${P(0, 66)}`, stroke: 'a', sw: 0.9 },
  ];
}
// Banda de rombos pequeños alrededor de la hoja (diseño académico)
function diamondBand(inset, step = 19, s = 4.2) {
  let d = '';
  const dia = (cx, cy) => { d += `M${cx.toFixed(1)} ${cy - s} L${cx + s} ${cy} L${cx.toFixed(1)} ${cy + s} L${cx - s} ${cy} Z `; };
  for (let x = inset + 14; x <= W - inset - 14; x += step) { dia(x, inset); dia(x, H - inset); }
  for (let y = inset + 14; y <= H - inset - 14; y += step) { dia(inset, y); dia(W - inset, y); }
  return d;
}

// Fuentes: título ('sans' | 'display' | 'serif') y nombre del titular ('serif' | 'playfair' | 'sans' | 'script')
const LAYOUTS = [
  {
    id: 'clasico', name: 'Clásico', desc: 'Marco doble con esquinas',
    title: 'sans', nameFont: 'serif',
    deco: () => [
      { d: rect(18, 18, W - 36, H - 36), stroke: 'p', sw: 5 },
      { d: rect(30, 30, W - 60, H - 60), stroke: 'p', sw: 0.8 },
      ...[[30, 30, 1, 1], [W - 30, 30, -1, 1], [30, H - 30, 1, -1], [W - 30, H - 30, -1, -1]]
        .map(([x, y, sx, sy]) => ({ d: `M${x} ${y + sy * 46} L${x} ${y} L${x + sx * 46} ${y}`, stroke: 'p', sw: 3 })),
    ],
  },
  {
    id: 'elegante', name: 'Elegante', desc: 'Filetes finos y nombre caligráfico',
    title: 'display', nameFont: 'script', bg: '#fffdf7',
    deco: () => [
      { d: rect(22, 22, W - 44, H - 44), stroke: 'a', sw: 1.4 },
      { d: rect(30, 30, W - 60, H - 60), stroke: 'a', sw: 0.6 },
      ...[[30, 30, 1, 1], [W - 30, 30, -1, 1], [30, H - 30, 1, -1], [W - 30, H - 30, -1, -1]].flatMap((c) => cornerOrnament(...c)),
      { d: 'M150 152 H240 M602 152 H692', stroke: 'a', sw: 1 },
      { d: `M${W / 2 - 4} 258 L${W / 2} 254 L${W / 2 + 4} 258 L${W / 2} 262 Z`, fill: 'a' },
    ],
  },
  {
    id: 'moderno', name: 'Moderno', desc: 'Banda lateral y texto alineado a la izquierda',
    title: 'sans', nameFont: 'playfair', x1: 250, x2: 790, align: 'left',
    deco: () => [
      { d: rect(0, 0, 200, H), fill: 'p' },
      { d: rect(200, 0, 8, H), fill: 'a' },
      { d: circle(100, 470, 72), fill: 'white', op: 0.07 },
      { d: circle(150, 90, 46), fill: 'white', op: 0.06 },
      { d: circle(40, 300, 26), fill: 'a', op: 0.5 },
    ],
  },
  {
    id: 'minimal', name: 'Minimalista', desc: 'Mucho aire y una línea de color',
    title: 'sans', titleInk: true, nameFont: 'sans', nameColor: 'p',
    deco: () => [
      { d: rect(0, 0, W, 10), fill: 'p' },
      { d: rect(0, 10, 280, 4), fill: 'a' },
      { d: 'M70 540 H772', stroke: 'ink', sw: 0.6, op: 0.15 },
    ],
  },
  {
    id: 'ejecutivo', name: 'Ejecutivo', desc: 'Cabecera de color con el logo al frente',
    title: 'sans', nameFont: 'serif',
    deco: () => [
      { d: rect(0, 0, W, 92), fill: 'p' },
      { d: rect(0, 92, W, 5), fill: 'a' },
      { d: rrect(W / 2 - 150, 36, 300, 82, 14), fill: 'white' },
      { d: rrect(W / 2 - 150, 36, 300, 82, 14), stroke: 'ink', sw: 0.6, op: 0.12 },
      { d: rect(0, H - 10, W, 10), fill: 'p' },
    ],
  },
  {
    id: 'academico', name: 'Académico', desc: 'Orla de rombos, estilo universitario',
    title: 'display', nameFont: 'playfair',
    deco: () => [
      { d: rect(14, 14, W - 28, H - 28), stroke: 'p', sw: 2.5 },
      { d: diamondBand(28), fill: 'a' },
      { d: rect(42, 42, W - 84, H - 84), stroke: 'p', sw: 1 },
      ...[[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]].map(([x, y]) => ({ d: circle(x, y, 8), fill: 'p' })),
    ],
  },
  {
    id: 'geometrico', name: 'Geométrico', desc: 'Triángulos en esquinas opuestas',
    title: 'sans', nameFont: 'serif',
    deco: () => [
      { d: rect(24, 24, W - 48, H - 48), stroke: 'ink', sw: 0.8, op: 0.14 },
      { d: 'M0 0 H190 L0 190 Z', fill: 'p' },
      { d: 'M0 0 H118 L0 118 Z', fill: 'a' },
      { d: `M${W} ${H} H${W - 140} L${W} ${H - 140} Z`, fill: 'p' },
      { d: `M${W} ${H} H${W - 88} L${W} ${H - 88} Z`, fill: 'a' },
    ],
  },
  {
    id: 'ondas', name: 'Ondas', desc: 'Curvas suaves arriba y abajo',
    title: 'sans', nameFont: 'playfair',
    deco: () => [
      { d: `M0 0 H${W} V30 C640 70 420 0 210 34 C120 48 50 40 0 28 Z`, fill: 'p' },
      { d: `M0 0 H${W} V16 C650 50 430 -6 210 20 C120 32 50 24 0 14 Z`, fill: 'a', op: 0.9 },
      { d: `M0 ${H} V580 C220 560 420 598 620 576 C720 566 800 572 ${W} 578 V${H} Z`, fill: 'p' },
      { d: `M0 ${H} V588 C220 574 420 600 620 586 C720 580 800 584 ${W} 588 V${H} Z`, fill: 'a', op: 0.8 },
    ],
  },
  {
    id: 'liston', name: 'Listón', desc: 'Listón con medalla a un costado',
    title: 'display', nameFont: 'serif', x1: 150, x2: 790,
    deco: () => [
      { d: rect(26, 26, W - 52, H - 52), stroke: 'p', sw: 1.2 },
      { d: 'M64 0 H116 V214 L90 194 L64 214 Z', fill: 'p' },
      { d: 'M74 0 H106 V200', stroke: 'white', sw: 0.8, op: 0.35 },
      { d: circle(90, 150, 38), fill: 'a' },
      { d: circle(90, 150, 30), stroke: 'white', sw: 1.4 },
      { d: star(90, 150, 15, 6.5), fill: 'white' },
    ],
  },
  {
    id: 'galeria', name: 'Galería', desc: 'Marco ancho de color, como cuadro',
    title: 'sans', nameFont: 'playfair',
    deco: () => [
      { d: rect(0, 0, W, H), fill: 'p' },
      { d: rect(34, 34, W - 68, H - 68), fill: 'bg' },
      { d: rect(46, 46, W - 92, H - 92), stroke: 'a', sw: 1 },
    ],
  },
];

const TEMPLATES = LAYOUTS.flatMap((l) => PALETTES.map((p) => ({
  id: `${l.id}-${p.id}`, layout: l.id, palette: p.id, name: `${l.name} · ${p.name}`, layoutName: l.name, paletteName: p.name,
})));
const DEFAULT_TEMPLATE = 'clasico-marca';
const isTemplate = (id) => TEMPLATES.some((t) => t.id === id);

// Plantilla lista para dibujar: colores resueltos para la entidad, trazos y zona de texto
function resolveTemplate(id, entity = {}) {
  const t = TEMPLATES.find((x) => x.id === id) || TEMPLATES.find((x) => x.id === DEFAULT_TEMPLATE);
  const L = LAYOUTS.find((x) => x.id === t.layout);
  const P = PALETTES.find((x) => x.id === t.palette);
  const p = P.brand ? (entity.color || '#1f3a8a') : P.p;
  const a = P.brand ? (entity.accent_color || '#c9a227') : P.a;
  const colors = { p, a, ink: '#1b1f2a', muted: '#5b6170', bg: L.bg || '#fffdf8', white: '#ffffff' };
  return {
    ...t, colors, brand: !!P.brand,
    deco: L.deco(), x1: L.x1 || 90, x2: L.x2 || W - 90, align: L.align || 'center',
    title: L.title, titleInk: !!L.titleInk, nameFont: L.nameFont, nameColor: L.nameColor || 'ink',
  };
}

// Capa SVG para la web: mismos trazos, colores como variables CSS (--p, --a…) para cambiar la paleta al vuelo
function decoSvg(spec) {
  const paint = (k) => (k === 'white' ? '#fff' : `var(--${k})`);
  const paths = spec.deco.map((x) => `<path d="${x.d}" style="${x.fill ? `fill:${paint(x.fill)}` : 'fill:none'};${x.stroke ? `stroke:${paint(x.stroke)};stroke-width:${x.sw || 1}` : ''}${x.op != null ? `;opacity:${x.op}` : ''}"/>`).join('');
  return `<svg class="cert-bg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><rect width="${W}" height="${H}" style="fill:var(--bg)"/>${paths}</svg>`;
}

module.exports = { W, H, PALETTES, LAYOUTS, TEMPLATES, DEFAULT_TEMPLATE, isTemplate, resolveTemplate, decoSvg };
