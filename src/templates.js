// Catálogo de plantillas: 18 diseños × 7 paletas = 126 plantillas.
// Cada diseño se describe con trazos SVG en el espacio de la hoja A4 horizontal (842 × 595 puntos),
// así el PDF (pdfkit) y la vista web (SVG) dibujan exactamente lo mismo.
// Los colores de los trazos son fichas ('p' principal, 'a' acento, 'ink', 'bg', 'white') que se resuelven
// por paleta; en la web se usan variables CSS para poder cambiar la paleta de marca al vuelo.
// Fichas derivadas: 'a2' acento claro, 'a3' acento oscuro, 'p2' principal oscuro, 'p3' tinte muy claro del principal.
// Un trazo puede llevar degradado: grad: [x1, y1, x2, y2] (coordenadas de la hoja) y gtype 'metal' (brillo metálico
// del acento) o 'deep' (principal → principal oscuro). rule: 'evenodd' permite marcos huecos.

const W = 842, H = 595;
// Bloque de texto (tipo, nombre, programa): baja BODY_DY puntos para dejar aire bajo el logo
const BODY_DY = 16;
// Jerarquía de textos del documento (puntos sobre la hoja). La usan el PDF y la vista web.
const TYPO = {
  logo: { y: 40, w: 290, h: 70 },
  title: { y: 134, size: { sans: 40, display: 38, serif: 40 }, spacing: { sans: 12, display: 8, serif: 10 } },
  intro: { y: 197, size: 13.5 },
  rule: { y: 272, w: 460, sw: 1.2 },
  lead: { y: 286, size: 14, min: 10 },
  course: { y: 306, size: 25, min: 15 },
  body: { gap: 12, size: 13, lineGap: 3.5 },
};

const PALETTES = [
  { id: 'marca', name: 'Colores de tu marca', brand: true },
  { id: 'azul-oro', name: 'Azul y oro', p: '#1e3a8a', a: '#b8892b' },
  { id: 'esmeralda', name: 'Esmeralda', p: '#065f46', a: '#c9a227' },
  { id: 'borgona', name: 'Borgoña', p: '#7a1f2b', a: '#c0883e' },
  { id: 'grafito', name: 'Grafito y turquesa', p: '#1f2937', a: '#0d9488' },
  { id: 'marino-oro', name: 'Marino y oro', p: '#132a4a', a: '#c99a3c' },
  { id: 'negro-oro', name: 'Negro y oro', p: '#1c1c1e', a: '#b8913a' },
];

// Mezcla de colores igual a color-mix(in srgb, c1 t, c2) de CSS (la web usa color-mix con los mismos porcentajes)
function mix(c1, c2, t) {
  const h = (c) => { c = c.replace('#', ''); if (c.length === 3) c = c.replace(/./g, '$&$&'); return [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16)); };
  const a = h(c1), b = h(c2);
  return `#${a.map((v, i) => Math.round(v * t + b[i] * (1 - t)).toString(16).padStart(2, '0')).join('')}`;
}
const DERIVED = { a2: ['a', '#ffffff', 0.5], a3: ['a', '#000000', 0.72], p2: ['p', '#000000', 0.62], p3: ['p', '#ffffff', 0.08] };
const GRADS = {
  metal: [[0, 'a3'], [0.32, 'a2'], [0.55, 'a'], [0.78, 'a2'], [1, 'a3']],
  deep: [[0, 'p'], [1, 'p2']],
};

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

// Generador pseudoaleatorio fijo (las plantillas se ven siempre igual)
function rng(seed) { let x = seed; return () => ((x = (x * 16807) % 2147483647) / 2147483647); }
const f1 = (n) => +n.toFixed(1);
// Líneas onduladas finas (efecto guilloche, como en billetes y documentos de seguridad)
function waves({ x0 = 0, x1 = W, y, amp, len, n, dy = 0, phase = 0.55, step = 6 }) {
  let d = '';
  for (let k = 0; k < n; k++) {
    for (let x = x0; x <= x1 + 0.1; x += step) {
      const yy = y + k * dy + amp * Math.sin((x / len) * 2 * Math.PI + k * phase);
      d += `${x === x0 ? 'M' : 'L'}${f1(x)} ${f1(yy)} `;
    }
  }
  return d;
}
function vwaves({ x, y0 = 0, y1 = H, amp, len, n, dx = 0, phase = 0.55, step = 6 }) {
  let d = '';
  for (let k = 0; k < n; k++) {
    for (let y = y0; y <= y1 + 0.1; y += step) {
      const xx = x + k * dx + amp * Math.sin((y / len) * 2 * Math.PI + k * phase);
      d += `${y === y0 ? 'M' : 'L'}${f1(xx)} ${f1(y)} `;
    }
  }
  return d;
}
// Roseta guilloche (hipotrocoide) para marcas de agua
function rosette(cx, cy, R, r, dd, turns = 1, steps = 900) {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * 2 * Math.PI * turns;
    const x = cx + (R - r) * Math.cos(t) + dd * Math.cos(((R - r) / r) * t);
    const y = cy + (R - r) * Math.sin(t) - dd * Math.sin(((R - r) / r) * t);
    d += `${i ? 'L' : 'M'}${f1(x)} ${f1(y)} `;
  }
  return d;
}
// Malla de triángulos (low poly) con puntos desplazados al azar de forma fija
function mesh(seed, cols = 13, rows = 10) {
  const r = rng(seed), P = [];
  for (let j = 0; j <= rows; j++) {
    P.push([]);
    for (let i = 0; i <= cols; i++) {
      const edgeX = i === 0 || i === cols, edgeY = j === 0 || j === rows;
      P[j].push([(i * W) / cols + (edgeX ? 0 : (r() - 0.5) * 50), (j * H) / rows + (edgeY ? 0 : (r() - 0.5) * 40)]);
    }
  }
  let d = '';
  const seg = (a, b) => { d += `M${f1(a[0])} ${f1(a[1])} L${f1(b[0])} ${f1(b[1])} `; };
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    if (i < cols) seg(P[j][i], P[j][i + 1]);
    if (j < rows) seg(P[j][i], P[j + 1][i]);
    if (i < cols && j < rows) (i + j) % 2 ? seg(P[j][i], P[j + 1][i + 1]) : seg(P[j][i + 1], P[j + 1][i]);
  }
  return d;
}
// Medalla con borde ondulado, listones y estrella (en cx, cy)
function medal(cx, cy, R, { tails = true } = {}) {
  const teeth = 28;
  let edge = '';
  for (let i = 0; i <= teeth * 2; i++) {
    const ang = (i * Math.PI) / teeth, rad = i % 2 ? R * 0.9 : R;
    edge += `${i ? 'L' : 'M'}${f1(cx + rad * Math.cos(ang))} ${f1(cy + rad * Math.sin(ang))} `;
  }
  const g = [cx - R, cy - R, cx + R, cy + R];
  return [
    ...(tails ? [
      { d: `M${cx - R * 0.62} ${cy + R * 0.4} L${cx - R * 0.95} ${cy + R * 2.05} L${cx - R * 0.55} ${cy + R * 1.75} L${cx - R * 0.3} ${cy + R * 2.15} L${cx - R * 0.05} ${cy + R * 0.6} Z`, fill: 'p2' },
      { d: `M${cx + R * 0.62} ${cy + R * 0.4} L${cx + R * 0.95} ${cy + R * 2.05} L${cx + R * 0.55} ${cy + R * 1.75} L${cx + R * 0.3} ${cy + R * 2.15} L${cx + R * 0.05} ${cy + R * 0.6} Z`, fill: 'p' },
    ] : []),
    { d: `${edge}Z`, fill: 'a', grad: g, gtype: 'metal' },
    { d: circle(cx, cy, R * 0.74), fill: 'a3' },
    { d: circle(cx, cy, R * 0.66), fill: 'a', grad: [cx + R, cy - R, cx - R, cy + R], gtype: 'metal' },
    { d: circle(cx, cy, R * 0.58), stroke: 'white', sw: 0.8, op: 0.7 },
    { d: star(cx, cy, R * 0.36, R * 0.15), fill: 'white' },
  ];
}

// Fuentes: título ('sans' | 'display' | 'serif') y nombre del titular ('serif' | 'playfair' | 'sans' | 'script')
const LAYOUTS = [
  {
    id: 'clasico', name: 'Clásico', desc: 'Marco doble con esquinas',
    title: 'sans', nameFont: 'serif', inset: 48,
    deco: () => [
      { d: rect(18, 18, W - 36, H - 36), stroke: 'p', sw: 5 },
      { d: rect(30, 30, W - 60, H - 60), stroke: 'p', sw: 0.8 },
      ...[[30, 30, 1, 1], [W - 30, 30, -1, 1], [30, H - 30, 1, -1], [W - 30, H - 30, -1, -1]]
        .map(([x, y, sx, sy]) => ({ d: `M${x} ${y + sy * 46} L${x} ${y} L${x + sx * 46} ${y}`, stroke: 'p', sw: 3 })),
    ],
  },
  {
    id: 'elegante', name: 'Elegante', desc: 'Filetes finos y nombre caligráfico',
    title: 'display', nameFont: 'script', bg: '#fffdf7', inset: 52,
    deco: () => [
      { d: rect(22, 22, W - 44, H - 44), stroke: 'a', sw: 1.4 },
      { d: rect(30, 30, W - 60, H - 60), stroke: 'a', sw: 0.6 },
      ...[[30, 30, 1, 1], [W - 30, 30, -1, 1], [30, H - 30, 1, -1], [W - 30, H - 30, -1, -1]].flatMap((c) => cornerOrnament(...c)),
      { d: 'M140 156 H226 M616 156 H702', stroke: 'a', sw: 1 },
      { d: `M${W / 2 - 5} 272 L${W / 2} 267 L${W / 2 + 5} 272 L${W / 2} 277 Z`, fill: 'a' },
    ],
  },
  {
    id: 'moderno', name: 'Moderno', desc: 'Banda lateral y texto alineado a la izquierda',
    title: 'sans', nameFont: 'playfair', x1: 250, x2: 790, align: 'left', inset: 40,
    deco: () => [
      { d: rect(0, 0, 200, H), fill: 'p', grad: [0, 0, 200, H], gtype: 'deep' },
      { d: rect(200, 0, 8, H), fill: 'a', grad: [200, 0, 208, H], gtype: 'metal' },
      { d: circle(100, 470, 72), fill: 'white', op: 0.07 },
      { d: circle(150, 90, 46), fill: 'white', op: 0.06 },
      { d: circle(40, 300, 26), fill: 'a', op: 0.5 },
    ],
  },
  {
    id: 'minimal', name: 'Minimalista', desc: 'Mucho aire y una línea de color',
    title: 'sans', titleInk: true, nameFont: 'sans', nameColor: 'p', inset: 40,
    deco: () => [
      { d: rect(0, 0, W, 10), fill: 'p' },
      { d: rect(0, 10, 280, 4), fill: 'a', grad: [0, 10, 280, 14], gtype: 'metal' },
    ],
  },
  {
    id: 'ejecutivo', name: 'Ejecutivo', desc: 'Cabecera de color con el logo al frente',
    title: 'sans', nameFont: 'serif', inset: 40,
    deco: () => [
      { d: rect(0, 0, W, 92), fill: 'p', grad: [0, 0, W, 92], gtype: 'deep' },
      { d: rect(0, 92, W, 5), fill: 'a', grad: [0, 92, W, 97], gtype: 'metal' },
      { d: rrect(W / 2 - 165, 30, 330, 88, 14), fill: 'white' },
      { d: rrect(W / 2 - 165, 30, 330, 88, 14), stroke: 'ink', sw: 0.6, op: 0.12 },
      { d: rect(0, H - 10, W, 10), fill: 'p' },
    ],
  },
  {
    id: 'academico', name: 'Académico', desc: 'Orla de rombos, estilo universitario',
    title: 'display', nameFont: 'playfair', inset: 58,
    deco: () => [
      { d: rect(14, 14, W - 28, H - 28), stroke: 'p', sw: 2.5 },
      { d: diamondBand(28), fill: 'a' },
      { d: rect(42, 42, W - 84, H - 84), stroke: 'p', sw: 1 },
      ...[[28, 28], [W - 28, 28], [28, H - 28], [W - 28, H - 28]].map(([x, y]) => ({ d: circle(x, y, 8), fill: 'p' })),
    ],
  },
  {
    id: 'geometrico', name: 'Geométrico', desc: 'Triángulos en esquinas opuestas',
    title: 'sans', nameFont: 'serif', inset: 44,
    deco: () => [
      { d: rect(24, 24, W - 48, H - 48), stroke: 'ink', sw: 0.8, op: 0.14 },
      { d: `M${W} 0 H${W - 190} L${W} 190 Z`, fill: 'p', grad: [W - 190, 0, W, 190], gtype: 'deep' },
      { d: `M${W} 0 H${W - 118} L${W} 118 Z`, fill: 'a', grad: [W - 118, 0, W, 118], gtype: 'metal' },
      { d: `M0 ${H} H112 L0 ${H - 112} Z`, fill: 'p', grad: [0, H - 112, 112, H], gtype: 'deep' },
      { d: `M0 ${H} H70 L0 ${H - 70} Z`, fill: 'a', grad: [0, H - 70, 70, H], gtype: 'metal' },
    ],
  },
  {
    id: 'ondas', name: 'Ondas', desc: 'Curvas suaves arriba y abajo',
    title: 'sans', nameFont: 'playfair', inset: 40,
    deco: () => [
      { d: `M0 0 H${W} V30 C640 70 420 0 210 34 C120 48 50 40 0 28 Z`, fill: 'p', grad: [0, 0, W, 60], gtype: 'deep' },
      { d: `M0 0 H${W} V16 C650 50 430 -6 210 20 C120 32 50 24 0 14 Z`, fill: 'a', grad: [0, 0, W, 40], gtype: 'metal' },
      { d: `M0 ${H} V580 C220 560 420 598 620 576 C720 566 800 572 ${W} 578 V${H} Z`, fill: 'p' },
      { d: `M0 ${H} V588 C220 574 420 600 620 586 C720 580 800 584 ${W} 588 V${H} Z`, fill: 'a', op: 0.8 },
    ],
  },
  {
    id: 'liston', name: 'Listón', desc: 'Listón con medalla a un costado',
    title: 'display', nameFont: 'serif', x1: 136, x2: 706, inset: 48,
    deco: () => [
      { d: rect(26, 26, W - 52, H - 52), stroke: 'p', sw: 1.2 },
      { d: 'M64 0 H116 V214 L90 194 L64 214 Z', fill: 'p', grad: [64, 0, 116, 0], gtype: 'deep' },
      { d: 'M74 0 H106 V200', stroke: 'white', sw: 0.8, op: 0.35 },
      ...medal(90, 150, 40, { tails: false }),
    ],
  },
  {
    id: 'galeria', name: 'Galería', desc: 'Marco ancho de color, como cuadro',
    title: 'sans', nameFont: 'playfair', inset: 52,
    deco: () => [
      { d: rect(0, 0, W, H), fill: 'p', grad: [0, 0, W, H], gtype: 'deep' },
      { d: rect(28, 28, W - 56, H - 56), fill: 'bg' },
      { d: rect(38, 38, W - 76, H - 76), stroke: 'a', sw: 1 },
    ],
  },
  // ---------- Diseños modernos ----------
  {
    id: 'ola', name: 'Ola y medalla', desc: 'Onda de color, listón vertical y medalla dorada',
    title: 'display', nameFont: 'script', x1: 136, x2: 706, inset: 40,
    deco: () => [
      { d: waves({ x0: 300, y: 330, amp: 16, len: 210, n: 22, dy: 7, phase: 0.32 }), stroke: 'p', sw: 0.45, op: 0.08 },
      { d: 'M0 0 H372 C300 34 228 52 150 84 C92 108 42 138 0 176 Z', fill: 'p', grad: [0, 0, 372, 176], gtype: 'deep' },
      { d: 'M0 176 C42 138 92 108 150 84 C228 52 300 34 372 0 H404 C318 44 240 68 164 98 C100 122 48 156 0 204 Z', fill: 'a', grad: [0, 0, 404, 204], gtype: 'metal' },
      { d: 'M0 204 C48 156 100 122 164 98 C240 68 318 44 404 0 H412 C326 48 246 74 170 104 C106 128 52 164 0 214 Z', fill: 'p', op: 0.25 },
      { d: `M0 ${H} V512 C46 540 116 574 230 ${H} Z`, fill: 'p', grad: [0, 512, 230, H], gtype: 'deep' },
      { d: `M0 512 C46 540 116 574 230 ${H} H252 C130 570 54 532 0 496 Z`, fill: 'a', grad: [0, 496, 252, H], gtype: 'metal' },
      { d: 'M56 0 H100 V330 H56 Z', fill: 'p2' },
      { d: 'M60 0 V330 M96 0 V330', stroke: 'a', sw: 1.2 },
      ...medal(78, 326, 40),
    ],
  },
  {
    id: 'facetas', name: 'Facetas', desc: 'Marco oscuro con líneas doradas y panel en punta',
    title: 'sans', nameFont: 'script', inset: 48, bg: '#ffffff',
    deco: () => [
      { d: rect(0, 0, W, H), fill: 'p2' },
      { d: mesh(7), stroke: 'a', sw: 0.7, op: 0.75 },
      { d: `M26 62 L${W / 2} 12 L${W - 26} 62 V${H - 30} H26 Z`, fill: 'bg' },
      ...[0, 1, 2].map((k) => ({ d: `M26 ${72 + k * 5} L${W / 2} ${22 + k * 5} L${W - 26} ${72 + k * 5}`, stroke: 'a', sw: 0.6, op: 0.55 })),
      { d: `M26 62 L${W / 2} 12 L${W - 26} 62 L${W - 26} 67 L${W / 2} 17 L26 67 Z`, fill: 'a', grad: [0, 12, W, 67], gtype: 'metal' },
      { d: `M26 ${H - 30} H${W - 26} V${H - 35} H26 Z`, fill: 'a', grad: [0, H - 35, W, H - 30], gtype: 'metal' },
    ],
  },
  {
    id: 'diagonal', name: 'Diagonal', desc: 'Bandas en diagonal, estilo corporativo',
    title: 'sans', nameFont: 'playfair', inset: 40,
    deco: () => [
      { d: `M600 0 H${W} V180 Z`, fill: 'p', grad: [600, 0, W, 180], gtype: 'deep' },
      { d: `M560 0 H578 L${W} 196 V210 Z`, fill: 'a', grad: [560, 0, W, 210], gtype: 'metal' },
      { d: `M528 0 H534 L${W} 228 V232 Z`, fill: 'p', op: 0.35 },
      { d: `M0 ${H - 70} V${H} H94 Z`, fill: 'p', grad: [0, H - 70, 94, H], gtype: 'deep' },
      { d: `M0 ${H - 96} L130 ${H} H114 L0 ${H - 84} Z`, fill: 'a', grad: [0, H - 96, 130, H], gtype: 'metal' },
    ],
  },
  {
    id: 'arcos', name: 'Arcos', desc: 'Círculos concéntricos en esquinas opuestas',
    title: 'sans', nameFont: 'serif', inset: 40,
    deco: () => [
      { d: circle(W, 0, 196), fill: 'p3' },
      { d: circle(W, 0, 168), fill: 'a', grad: [W - 168, 0, W, 168], gtype: 'metal' },
      { d: circle(W, 0, 160), fill: 'bg' },
      { d: circle(W, 0, 146), fill: 'p', grad: [W - 146, 0, W, 146], gtype: 'deep' },
      { d: circle(0, H, 92), fill: 'a', grad: [0, H - 92, 92, H], gtype: 'metal' },
      { d: circle(0, H, 86), fill: 'bg' },
      { d: circle(0, H, 76), fill: 'p', grad: [0, H - 76, 76, H], gtype: 'deep' },
      { d: [0, 1, 2, 3].flatMap((i) => [0, 1, 2].map((j) => circle(56 + i * 14, 52 + j * 14, 2.2))).join(' '), fill: 'a' },
    ],
  },
  {
    id: 'seguridad', name: 'Seguridad', desc: 'Orla guilloche como en documentos oficiales',
    title: 'display', nameFont: 'playfair', inset: 56,
    deco: () => [
      { d: rosette(W / 2, 300, 170, 61, 92, 61), stroke: 'p', sw: 0.35, op: 0.07 },
      { d: waves({ y: 25, amp: 6, len: 34, n: 4, phase: 1.57, step: 3 }), stroke: 'p', sw: 0.45, op: 0.55 },
      { d: waves({ y: H - 25, amp: 6, len: 34, n: 4, phase: 1.57, step: 3 }), stroke: 'p', sw: 0.45, op: 0.55 },
      { d: vwaves({ x: 25, amp: 6, len: 34, n: 4, phase: 1.57, step: 3 }), stroke: 'p', sw: 0.45, op: 0.55 },
      { d: vwaves({ x: W - 25, amp: 6, len: 34, n: 4, phase: 1.57, step: 3 }), stroke: 'p', sw: 0.45, op: 0.55 },
      { d: rect(10, 10, W - 20, H - 20), stroke: 'p', sw: 1.2 },
      { d: rect(40, 40, W - 80, H - 80), stroke: 'a', sw: 1.6 },
      { d: rect(44, 44, W - 88, H - 88), stroke: 'p', sw: 0.5 },
      ...[[40, 40], [W - 40, 40], [40, H - 40], [W - 40, H - 40]].flatMap(([x, y]) => [
        { d: circle(x, y, 11), fill: 'bg' }, { d: rosette(x, y, 11, 4, 6, 4, 240), stroke: 'a', sw: 0.6 },
      ]),
    ],
  },
  {
    id: 'lineas', name: 'Líneas doradas', desc: 'Filetes finos en punta y barra metálica',
    title: 'sans', nameFont: 'script', inset: 40, bg: '#ffffff',
    deco: () => [
      ...[0, 1, 2, 3, 4].map((k) => ({ d: `M0 ${138 + k * 5} L230 ${8 + k * 5} H${W - 230} L${W} ${138 + k * 5}`, stroke: k === 2 ? 'p' : 'a', sw: k === 2 ? 1.4 : 0.6, op: k === 2 ? 1 : 0.8 })),
      { d: `M0 ${H - 26} H${W} V${H} H0 Z`, fill: 'p', grad: [0, H - 26, W, H], gtype: 'deep' },
      { d: `M0 ${H - 32} H${W} V${H - 26} H0 Z`, fill: 'a', grad: [0, H - 32, W, H - 26], gtype: 'metal' },
      { d: `M0 ${H - 37} H${W}`, stroke: 'a', sw: 0.5, op: 0.6 },
    ],
  },
  {
    id: 'tech', name: 'Tecnológico', desc: 'Trazos de circuito y puntos, ideal para cursos técnicos',
    title: 'sans', nameFont: 'sans', nameColor: 'p', inset: 40,
    deco: () => [
      { d: rect(0, 0, 8, H), fill: 'p', grad: [0, 0, 8, H], gtype: 'deep' },
      { d: 'M8 60 H64 L94 90 H170 M8 96 H40 L74 130 V196 M60 8 V36 L96 72 H218 M8 150 H26 L46 170 V250 M120 8 V30 H250', stroke: 'p', sw: 1.2, op: 0.55 },
      { d: [[170, 90], [74, 196], [218, 72], [46, 250], [250, 30]].map(([x, y]) => circle(x, y, 4)).join(' '), fill: 'a' },
      { d: [[170, 90], [74, 196], [218, 72], [46, 250], [250, 30]].map(([x, y]) => circle(x, y, 1.6)).join(' '), fill: 'bg' },
      { d: `M${W - 8} 120 H${W - 60} L${W - 90} 90 H${W - 170} M${W - 8} 160 H${W - 40} L${W - 70} 190 V250 M${W - 120} 8 V40 H${W - 250}`, stroke: 'p', sw: 1.2, op: 0.55 },
      { d: [[W - 170, 90], [W - 70, 250], [W - 250, 40]].map(([x, y]) => circle(x, y, 4)).join(' '), fill: 'a' },
      { d: [0, 1, 2, 3, 4, 5].flatMap((i) => [0, 1, 2, 3].map((j) => circle(W - 40 - i * 12, 290 + j * 12, 1.6))).join(' '), fill: 'p', op: 0.35 },
      { d: `M8 ${H - 70} H40 L70 ${H - 40} H180`, stroke: 'p', sw: 1.2, op: 0.4 },
      { d: rect(W - 8, 0, 8, H), fill: 'a', grad: [W - 8, 0, W, H], gtype: 'metal' },
    ],
  },
  {
    id: 'premium', name: 'Marco dorado', desc: 'Marco metálico ancho con esquinas de color',
    title: 'display', nameFont: 'cinzel', inset: 52,
    deco: () => [
      { d: `${rect(14, 14, W - 28, H - 28)} ${rect(28, 28, W - 56, H - 56)}`, fill: 'a', grad: [0, 0, W, H], gtype: 'metal', rule: 'evenodd' },
      { d: rect(36, 36, W - 72, H - 72), stroke: 'p', sw: 0.8 },
      ...[[14, 14], [W - 42, 14], [14, H - 42], [W - 42, H - 42]].flatMap(([x, y]) => [
        { d: rect(x, y, 28, 28), fill: 'p' },
        { d: `M${x + 14} ${y + 6} L${x + 22} ${y + 14} L${x + 14} ${y + 22} L${x + 6} ${y + 14} Z`, fill: 'a', grad: [x, y, x + 28, y + 28], gtype: 'metal' },
      ]),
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
  for (const [k, [base, other, t]] of Object.entries(DERIVED)) colors[k] = mix(colors[base], other, t);
  return {
    ...t, colors, brand: !!P.brand,
    deco: L.deco(), x1: L.x1 || 90, x2: L.x2 || W - 90, align: L.align || 'center',
    title: L.title, titleInk: !!L.titleInk, nameFont: L.nameFont, nameColor: L.nameColor || 'ink', inset: L.inset || 44,
  };
}

// Capa SVG para la web: mismos trazos, colores como variables CSS (--p, --a…) para cambiar la paleta al vuelo
let gradSeq = 0;
function decoSvg(spec) {
  const paint = (k) => (k === 'white' ? '#fff' : `var(--${k})`);
  let defs = '';
  const paths = spec.deco.map((x) => {
    let fill = x.fill ? paint(x.fill) : 'none';
    if (x.fill && x.grad) {
      const id = `g${(++gradSeq).toString(36)}`;
      const [x1, y1, x2, y2] = x.grad;
      defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${GRADS[x.gtype || 'metal'].map(([o, c]) => `<stop offset="${o}" style="stop-color:${paint(c)}"/>`).join('')}</linearGradient>`;
      fill = `url(#${id})`;
    }
    return `<path d="${x.d}" style="fill:${fill};${x.rule ? 'fill-rule:evenodd;' : ''}${x.stroke ? `stroke:${paint(x.stroke)};stroke-width:${x.sw || 1}` : ''}${x.op != null ? `;opacity:${x.op}` : ''}"/>`;
  }).join('');
  return `<svg class="cert-bg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${defs ? `<defs>${defs}</defs>` : ''}<rect width="${W}" height="${H}" style="fill:var(--bg)"/>${paths}</svg>`;
}
// Variables CSS de los colores derivados (mismas mezclas que DERIVED)
const derivedCss = Object.entries(DERIVED).map(([k, [base, other, t]]) => `--${k}:color-mix(in srgb,var(--${base}) ${t * 100}%,${other})`).join(';');


// ---------- Letra del nombre del titular ----------
// 'pdf' = fuente estándar de PDF; 'file' = fuente incluida en /public/fonts. 'base' = tamaño en puntos antes de ajustar al ancho.
const { SIGNATURE_FONTS } = require('./util');
const NAME_FONTS = {
  serif: { label: 'Clásica', pdf: 'Times-BoldItalic', css: '"Times New Roman", Times, Georgia, serif', style: 'italic', weight: 700, base: 46 },
  sans: { label: 'Moderna', pdf: 'Helvetica-Bold', css: 'Helvetica, Arial, sans-serif', style: 'normal', weight: 700, base: 42 },
  playfair: { label: 'Elegante', file: 'playfair-bold-italic.woff', css: '"Playfair Display", Georgia, serif', style: 'italic', weight: 700, base: 44 },
  cinzel: { label: 'Romana', file: 'cinzel-bold.woff', css: 'Cinzel, Georgia, serif', style: 'normal', weight: 700, base: 36 },
  script: { label: 'Caligráfica', file: 'great-vibes.woff', css: '"Great Vibes", cursive', style: 'normal', weight: 400, base: 48, script: true },
};
// Letras manuscritas adicionales (las mismas fuentes de las firmas), con tamaño equivalente a la caligráfica
for (const [key, label] of [['parisienne', 'Parisina'], ['pinyon-script', 'Formal'], ['alex-brush', 'Pincel'], ['allura', 'Romántica'],
  ['dancing-script', 'Natural'], ['sacramento', 'Delicada'], ['satisfy', 'Fluida']]) {
  const f = SIGNATURE_FONTS[key], gv = SIGNATURE_FONTS['great-vibes'];
  if (!f) continue;
  NAME_FONTS[key] = { label, file: f.file, css: `"${f.family}", cursive`, style: 'normal', weight: f.weight || 400,
    base: Math.round((48 * f.size) / gv.size), script: true };
}
const isNameFont = (k) => Object.prototype.hasOwnProperty.call(NAME_FONTS, k);
// Letra que usa un documento: la elegida al emitir o, si no, la de su plantilla
const nameFontKey = (cert, T) => (isNameFont(cert && cert.name_font) ? cert.name_font : T.nameFont);
// Posición vertical del nombre según la letra y el tamaño final
// (centrado entre la frase de arriba y la línea de acento; las manuscritas suben un poco por sus trazos largos)
// Métricas de cada letra (ascendente/descendente en fracción del tamaño) para apoyar el nombre en la línea de acento.
// pdf: lo que usa pdfkit para colocar el texto; web: con line-height:1 (CSS centra el alto ascendente+descendente).
const STD_METRICS = { 'Times-BoldItalic': { pdfA: 0.683, a: 0.891, d: 0.216 }, 'Helvetica-Bold': { pdfA: 0.718, a: 0.905, d: 0.212 } };
for (const nf of Object.values(NAME_FONTS)) {
  if (nf.pdf) Object.assign(nf, STD_METRICS[nf.pdf]);
  else {
    try {
      const f = require('fontkit').openSync(require('path').join(__dirname, '..', 'public', 'fonts', nf.file));
      Object.assign(nf, { pdfA: f.ascent / f.unitsPerEm, a: f.hhea.ascent / f.unitsPerEm, d: -f.hhea.descent / f.unitsPerEm });
    } catch { Object.assign(nf, { pdfA: 0.9, a: 0.9, d: 0.3 }); }
  }
  nf.k = (1 + nf.a - nf.d) / 2; // distancia del borde superior a la línea base (web), en fracción del tamaño
}
// Línea base del nombre: justo sobre la línea de acento (las manuscritas la tocan con sus trazos)
const nameBase = (nf) => (nf.script ? 266 : 264);
const nameTop = (nf, size) => nameBase(nf) - nf.pdfA * size;        // PDF
const nameTopWeb = (nf, size) => nameBase(nf) - nf.k * size;        // vista web

// ---------- Logo con el nombre de la empresa al lado ----------
// Para empresas cuyo logo es solo un símbolo: logo a la izquierda y nombre a la derecha, centrados juntos.
// measure(size) = ancho del nombre en Helvetica-Bold a ese tamaño (lo da el PDF o el medidor de la web).
const LOCKUP = { h: 62, gap: 14, size: 28, min: 14, maxW: 520, maxLogo: 190 };
function logoLockup(ratio, measure, { cx, x1, left }) {
  const L = TYPO.logo, lw = Math.min(LOCKUP.h * (ratio || 1), LOCKUP.maxLogo);
  let size = LOCKUP.size;
  while (lw + LOCKUP.gap + measure(size) > LOCKUP.maxW && size > LOCKUP.min) size--;
  const tw = measure(size), total = lw + LOCKUP.gap + tw, sx = left ? x1 : cx - total / 2;
  return { x: sx, y: L.y + (L.h - LOCKUP.h) / 2, lw, lh: LOCKUP.h, total, tx: sx + lw + LOCKUP.gap, size, tw, mid: L.y + L.h / 2 };
}

// ---------- Pie del documento: firmas, QR y fecha ----------
// El QR va en la esquina inferior derecha, lo más abajo que permite el marco de cada diseño (inset).
// Las firmas (1 o 2) usan el espacio a su izquierda; la fecha de expedición va en el pie, debajo de las firmas.
function footerLayout(T, count) {
  const left = T.align === 'left';
  const inset = T.inset || 44;
  const sigY = H - 128;
  const qrSize = 84;
  const qrX = W - inset - 4 - qrSize; // el recuadro blanco del QR termina en W - inset
  const qrY = H - inset - 38 - qrSize; // leyenda, folio y enlace debajo, sin tocar el marco
  const start = Math.max(64, T.x1 - 20);
  const room = qrX - 28 - start; // espacio libre a la izquierda del QR
  const n = count >= 2 ? 2 : 1;
  const gap = 36;
  const sw = Math.floor(Math.min(240, n === 2 ? (room - gap) / 2 : 240));
  const total = n * sw + (n - 1) * gap;
  // Centradas con el texto del diploma (cx) mientras quepan a la izquierda del QR
  const cx = (T.x1 + T.x2) / 2, end = start + room;
  let x = left ? start : Math.min(Math.max(start, cx - total / 2), end - total);
  const slots = [];
  for (let i = 0; i < n; i++) { slots.push([x, sw]); x += sw + gap; }
  // Pie: fecha (10 pt) y, debajo, la leyenda de verificación (7 pt), en la misma franja que las firmas
  const half = Math.min(cx - start, end - cx);
  const date = left ? { x: start, w: room, y: H - 72, size: 11, align: 'left' }
    : { x: cx - half, w: half * 2, y: H - 72, size: 11, align: 'center' };
  return { sigY, qrSize, qrX, qrY, slots, date };
}
// Tamaño de la firma: 60 % a 160 % (100 = normal)
const sigScale = (s) => Math.min(1.6, Math.max(0.6, (Number(s && s.signature_size) || 100) / 100));

// ---------- Texto antes del programa («por haber concluido satisfactoriamente») ----------
const DEFAULT_LEAD = 'por haber concluido satisfactoriamente';
const LEAD_SUGGESTIONS = [DEFAULT_LEAD, 'por haber acreditado', 'por haber aprobado', 'por haber completado', 'por su participación en',
  'por haber asistido a', 'por haber cursado y aprobado', 'por su destacada participación en', 'por haber completado con éxito'];
const cleanLead = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 110);
// Texto guardado en el documento; si no tiene, el de siempre
const leadText = (cert) => cleanLead(cert && cert.lead_text) || DEFAULT_LEAD;

// ---------- Frase antes del nombre («Sprinteam reconoce a») ----------
// Admite {empresa} y {tipo}; se guarda en el documento y cada empresa recuerda la última que usó.
const DEFAULT_INTRO = '{empresa} reconoce a';
const INTRO_SUGGESTIONS = [DEFAULT_INTRO, '{empresa} otorga el presente {tipo} a', '{empresa} otorga la presente {tipo} a',
  '{empresa} certifica que', '{empresa} hace constar que', 'Se otorga a', 'Otorgado a', 'Reconocimiento a'];
const cleanIntro = (t) => String(t || '').replace(/\s+/g, ' ').trim().slice(0, 110);
const introText = (cert, entity) => (cleanIntro(cert && cert.intro_text) || DEFAULT_INTRO)
  .replace(/\{empresa\}/gi, entity.name).replace(/\{tipo\}/gi, String(cert.type || '').toLowerCase());

// ---------- Párrafo bajo el programa ----------
// Es la descripción del documento. Si incluye {horas}, ahí se escriben las horas (en negritas); si no, y el programa
// tiene horas, se antepone «Con una duración total de N horas.». Devuelve tramos [{ t, bold }].
const BODY_MAX = 300;
function bodySegments(cert) {
  const { hoursLabel } = require('./util');
  const hrs = cert.hours > 0 ? hoursLabel(cert.hours) : '';
  let t = String(cert.description || '').replace(/\s+/g, ' ').trim().slice(0, BODY_MAX);
  const sentence = (s) => { s = s.trim(); if (!s) return ''; s = s[0].toUpperCase() + s.slice(1); return /[.!?…:]$/.test(s) ? s : `${s}.`; };
  if (/\{horas\}/i.test(t)) {
    if (!hrs) t = t.replace(/\s*\{horas\}/gi, '');
    t = sentence(t);
    if (!hrs) return t ? [{ t }] : [];
    return t.split(/(\{horas\})/i).filter(Boolean).map((p) => (/^\{horas\}$/i.test(p) ? { t: hrs, bold: true } : { t: p }));
  }
  const out = [];
  if (hrs) out.push({ t: 'Con una duración total de ' }, { t: hrs, bold: true }, { t: t ? '. ' : '.' });
  if (t) out.push({ t: sentence(t) });
  return out;
}

module.exports = { DEFAULT_INTRO, INTRO_SUGGESTIONS, cleanIntro, introText, BODY_MAX, bodySegments, TYPO, derivedCss, mix, GRADS, BODY_DY, DEFAULT_LEAD, LEAD_SUGGESTIONS, cleanLead, leadText, NAME_FONTS, isNameFont, nameFontKey, nameTop, nameTopWeb, nameBase, logoLockup, footerLayout, sigScale, W, H, PALETTES, LAYOUTS, TEMPLATES, DEFAULT_TEMPLATE, isTemplate, resolveTemplate, decoSvg };
