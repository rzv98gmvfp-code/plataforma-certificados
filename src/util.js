const path = require('path');
const fs = require('fs');
const { LOGO_DIR } = require('./db');

const BASE_URL = (process.env.BASE_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/$/, '');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(y, m - 1, d)));
}

// ana.demo@example.com -> an•••mo@example.com
function maskEmail(email) {
  if (!email) return '';
  const [local, domain] = email.split('@');
  const shown = local.length <= 4 ? local[0] + '•••' : local.slice(0, 2) + '•••' + local.slice(-2);
  return `${shown}@${domain}`;
}

// Estilos de firma "prefabricada": fuentes manuscritas con licencia libre (OFL / Apache), en public/fonts
const SIGNATURE_FONTS = {
  'great-vibes': { label: 'Elegante', file: 'great-vibes.woff', family: 'Great Vibes' },
  'dancing-script': { label: 'Natural', file: 'dancing-script.woff', family: 'Dancing Script', weight: 700 },
  allura: { label: 'Clásica', file: 'allura.woff', family: 'Allura' },
  sacramento: { label: 'Delicada', file: 'sacramento.woff', family: 'Sacramento' },
  'alex-brush': { label: 'Pincel', file: 'alex-brush.woff', family: 'Alex Brush' },
  parisienne: { label: 'Parisina', file: 'parisienne.woff', family: 'Parisienne' },
  'pinyon-script': { label: 'Formal', file: 'pinyon-script.woff', family: 'Pinyon Script' },
  'mr-dafoe': { label: 'Ejecutiva', file: 'mr-dafoe.woff', family: 'Mr Dafoe' },
  'herr-von-muellerhoff': { label: 'Rápida', file: 'herr-von-muellerhoff.woff', family: 'Herr Von Muellerhoff' },
  'mrs-saint-delafield': { label: 'Rúbrica', file: 'mrs-saint-delafield.woff', family: 'Mrs Saint Delafield' },
  'monsieur-la-doulaise': { label: 'Ornamental', file: 'monsieur-la-doulaise.woff', family: 'Monsieur La Doulaise' },
  satisfy: { label: 'Fluida', file: 'satisfy.woff', family: 'Satisfy' },
  yellowtail: { label: 'Retro', file: 'yellowtail.woff', family: 'Yellowtail' },
  'homemade-apple': { label: 'Manuscrita', file: 'homemade-apple.woff', family: 'Homemade Apple' },
  'cedarville-cursive': { label: 'Personal', file: 'cedarville-cursive.woff', family: 'Cedarville Cursive' },
  'la-belle-aurore': { label: 'Espontánea', file: 'la-belle-aurore.woff', family: 'La Belle Aurore' },
  zeyada: { label: 'Trazo libre', file: 'zeyada.woff', family: 'Zeyada' },
  caveat: { label: 'Casual', file: 'caveat.woff', family: 'Caveat', weight: 600 },
};
// Tamaño de cada fuente para que todas se vean de una altura parecida (según sus métricas)
{
  const fontkit = require('fontkit');
  for (const f of Object.values(SIGNATURE_FONTS)) {
    let k = 0.5;
    try {
      const font = fontkit.openSync(path.join(__dirname, '..', 'public', 'fonts', f.file));
      const v = (font.xHeight + font.capHeight) / 2 / font.unitsPerEm;
      if (v > 0.2 && v < 1) k = v;
    } catch { /* se usa el valor medio */ }
    f.size = Math.round((15.5 / k) * 10) / 10; // puntos en el PDF
    f.scale = +(f.size / 30).toFixed(3); // relativo al tamaño base en la web
  }
}
const SIGNATURE_COLORS = [['#1a2a5e', 'Azul tinta'], ['#111827', 'Negro'], ['#1d4ed8', 'Azul brillante'], ['#5b3a1e', 'Sepia']];
const signatureColor = (s) => (SIGNATURE_COLORS.some(([c]) => c === s.signature_color) ? s.signature_color : '#1a2a5e');
// CSS de las fuentes de firma (se incluye en el <head>)
const SIGNATURE_CSS = Object.entries(SIGNATURE_FONTS).map(([k, f]) =>
  `@font-face{font-family:"${f.family}";src:url(/public/fonts/${f.file}) format("woff");font-display:swap;${f.weight ? `font-weight:${f.weight};` : ''}}`
  + `.font-${k}{font-family:"${f.family}",cursive;${f.weight ? `font-weight:${f.weight};` : 'font-weight:400;'}--fs:${f.scale}}`).join('');
const FONTS_DIR = path.join(__dirname, '..', 'public', 'fonts');
const signatureFont = (entity) => SIGNATURE_FONTS[entity.signature_font] ? entity.signature_font : 'great-vibes';
const signaturePath = (entity) => (entity.signature_file ? path.join(LOGO_DIR, entity.signature_file) : null);
// Qué firma se dibuja: 'image' (subida), 'generated' (prefabricada) o 'none'
function signatureKind(entity) {
  if (entity.signature_mode === 'image') return entity.signature_file && fs.existsSync(signaturePath(entity)) ? 'image' : 'none';
  if (entity.signature_mode === 'none') return 'none';
  return entity.signer_name ? 'generated' : 'none';
}

// "112 horas" / "1 hora" / '' cuando el programa no indica horas
const hoursLabel = (h) => (h > 0 ? `${h} ${h === 1 ? 'hora' : 'horas'}` : '');

const certUrl = (code) => `${BASE_URL}/v/${encodeURIComponent(code)}`;
const logoPath = (entity) => (entity.logo_file ? path.join(LOGO_DIR, entity.logo_file) : null);
const hasLogo = (entity) => !!(entity.logo_file && fs.existsSync(logoPath(entity)));

function shareLinks(cert, entity) {
  const url = certUrl(cert.code);
  const [year, month] = cert.issued_at.split('-').map(Number);
  const text = `Obtuve mi ${cert.type.toLowerCase()} "${cert.course}"${cert.hours > 0 ? ` (${hoursLabel(cert.hours)})` : ''} ${isFem(cert.type) ? 'emitida' : 'emitido'} por ${entity.name}.`;
  const addToProfile = new URL('https://www.linkedin.com/profile/add');
  addToProfile.searchParams.set('startTask', 'CERTIFICATION_NAME');
  addToProfile.searchParams.set('name', cert.course);
  // Empresa emisora: siempre el nombre (la app de LinkedIn en el celular ignora el ID y dejaba el campo vacío)
  // y, si se conoce, también el ID numérico, con el que LinkedIn en la web enlaza la página y el logo de la empresa.
  addToProfile.searchParams.set('organizationName', entity.name);
  if (/^\d+$/.test(entity.linkedin_org_id || '')) addToProfile.searchParams.set('organizationId', entity.linkedin_org_id);
  addToProfile.searchParams.set('issueYear', year);
  addToProfile.searchParams.set('issueMonth', month);
  addToProfile.searchParams.set('certUrl', `${url}?o=li`); // ?o=li: el tablero cuenta las visitas desde LinkedIn
  addToProfile.searchParams.set('certId', cert.code);
  return {
    url, text,
    linkedinProfile: addToProfile.toString(),
    linkedinPost: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`,
  };
}

// Correo válido y seguro para enviar: solo ASCII, sin comillas, <> ni comentarios
const SAFE_EMAIL = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const isEmail = (s) => typeof s === 'string' && s.length <= 254 && SAFE_EMAIL.test(s);

// Género del tipo de documento (Constancia es femenino; Diploma y Certificado, masculinos)
const isFem = (type) => /a$/i.test(String(type || '').trim());
// Descripción como oración: inicial mayúscula y punto final
const asSentence = (t) => { t = String(t || '').trim(); if (!t) return ''; t = t[0].toUpperCase() + t.slice(1); return /[.!?…]$/.test(t) ? t : `${t}.`; };

module.exports = { isFem, asSentence, SAFE_EMAIL, isEmail, hoursLabel, SIGNATURE_FONTS, SIGNATURE_COLORS, SIGNATURE_CSS, signatureColor, FONTS_DIR, signatureFont, signaturePath, signatureKind, BASE_URL, esc, formatDate, maskEmail, certUrl, logoPath, hasLogo, shareLinks };
