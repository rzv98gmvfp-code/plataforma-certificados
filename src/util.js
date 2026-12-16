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

// Estilos de firma "prefabricada" (fuentes manuscritas con licencia OFL, en public/fonts)
const SIGNATURE_FONTS = {
  'great-vibes': { label: 'Elegante', file: 'great-vibes.woff', size: 30 },
  'dancing-script': { label: 'Natural', file: 'dancing-script.woff', size: 26 },
  allura: { label: 'Clásica', file: 'allura.woff', size: 32 },
};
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
  const text = `Obtuve mi ${cert.type.toLowerCase()} "${cert.course}"${cert.hours > 0 ? ` (${hoursLabel(cert.hours)})` : ''} emitido por ${entity.name}.`;
  const addToProfile = new URL('https://www.linkedin.com/profile/add');
  addToProfile.searchParams.set('startTask', 'CERTIFICATION_NAME');
  addToProfile.searchParams.set('name', cert.course);
  // LinkedIn solo acepta el ID numérico; si no lo hay, se usa el nombre de la empresa
  if (/^\d+$/.test(entity.linkedin_org_id || '')) addToProfile.searchParams.set('organizationId', entity.linkedin_org_id);
  else addToProfile.searchParams.set('organizationName', entity.name);
  addToProfile.searchParams.set('issueYear', year);
  addToProfile.searchParams.set('issueMonth', month);
  addToProfile.searchParams.set('certUrl', url);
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

module.exports = { hoursLabel, SIGNATURE_FONTS, FONTS_DIR, signatureFont, signaturePath, signatureKind, BASE_URL, esc, formatDate, maskEmail, certUrl, logoPath, hasLogo, shareLinks };
