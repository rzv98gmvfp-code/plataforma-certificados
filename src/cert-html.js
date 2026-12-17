// Diploma en HTML con la misma geometría que el PDF (hoja de 842 × 595 puntos; 1 punto = var(--u)).
// Lo usan la página de verificación, la corrección de documentos y la galería de plantillas.
const PDFDocument = require('pdfkit');
const path = require('path');
const { esc, hoursLabel, formatDate, hasLogo, SIGNATURE_FONTS, FONTS_DIR, signatureFont, signatureKind, signatureColor } = require('./util');
const { resolveTemplate, decoSvg, W, H, LAYOUTS, PALETTES, TEMPLATES, DEFAULT_TEMPLATE, isTemplate } = require('./templates');

// Documento solo para medir textos con las mismas fuentes del PDF
const meter = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
meter.registerFont('playfair', path.join(FONTS_DIR, 'playfair-bold-italic.woff'));
meter.registerFont('script', path.join(FONTS_DIR, 'great-vibes.woff'));
const registered = new Set();
function fit(font, text, size, maxW, min) {
  if (font.endsWith('.woff') && !registered.has(font)) { meter.registerFont(font, path.join(FONTS_DIR, font)); registered.add(font); }
  meter.font(font).fontSize(size);
  while (meter.widthOfString(String(text || '')) > maxW && size > min) meter.fontSize(--size);
  return { size, width: meter.widthOfString(String(text || '')) };
}
const NAME_MEASURE = { serif: 'Times-BoldItalic', sans: 'Helvetica-Bold', playfair: 'playfair', script: 'script' };

const u = (n) => `calc(var(--u) * ${+n.toFixed(2)})`;
const box = (x, y, w, extra = '') => `style="left:${u(x)};top:${u(y)};width:${u(w)};${extra}"`;

const logoUrl = (e) => (hasLogo(e) ? `/logos/${encodeURIComponent(e.logo_file)}` : null);
const signatureUrl = (s) => `/logos/${encodeURIComponent(s.signature_file)}`;

// Firma: imagen, texto manuscrito (con rúbrica opcional) o nada
function signatureMark(s, w) {
  const kind = signatureKind(s);
  if (kind === 'image') return `<img class="sig-img" src="${signatureUrl(s)}" alt="Firma">`;
  if (kind !== 'generated') return '';
  const key = signatureFont(s);
  const f = SIGNATURE_FONTS[key];
  const { size, width } = fit(f.file, s.signer_name, f.size, w - 16, 12);
  const color = signatureColor(s);
  const flourish = s.signature_flourish
    ? `<svg class="sig-flourish" viewBox="0 0 100 14" preserveAspectRatio="none" style="width:${u(width + 16)}" aria-hidden="true"><path d="M1 8 C 30 15, 70 -2, 99 5" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>` : '';
  return `<span class="sig-text font-${key}" style="font-size:${u(size)};color:${color}">${esc(s.signer_name)}</span>${flourish}`;
}

function certificateArt(cert, entity, { signers = [], templateId, qrSrc } = {}) {
  const T = resolveTemplate(templateId || cert.template || entity.default_template, entity);
  const K = T.colors;
  const left = T.align === 'left';
  const x1 = T.x1, x2 = T.x2, bw = x2 - x1, cx = (x1 + x2) / 2;
  const al = `text-align:${left ? 'left' : 'center'}`;
  const nameSize = fit(NAME_MEASURE[T.nameFont], cert.recipient_name, T.nameFont === 'script' ? 44 : 36, bw, 20).size;
  const nameY = T.nameFont === 'script' ? 198 : 204 + (36 - nameSize) / 2;

  // Pie: mismas cuentas que el PDF
  const sigY = H - 128, qrSize = 92, qrX = W - 110 - qrSize, qrY = sigY - 62;
  const list = signers.length ? signers.slice(0, 2) : [{ signer_name: entity.name, signer_title: '', signature_mode: 'none' }];
  const start = Math.max(70, x1 - 20);
  const w2 = Math.min(220, (qrX - 40 - start - 25) / 2);
  const slots = list.length >= 2 ? [[start, w2], [start + w2 + 25, w2]] : [[left ? start : start + 40, 220]];
  const sigs = list.map((s, i) => {
    const [x, w] = slots[i];
    return `<div class="c-sig" ${box(x, sigY - 62, w)}><div class="sig-mark" style="height:${u(s.signature_flourish ? 52 : 58)}">${signatureMark(s, w)}</div>
      <span class="c-line"></span><b style="font-size:${u(11)}">${esc(s.signer_name || entity.name)}</b><small style="font-size:${u(9.5)}">${esc(s.signer_title || '')}</small></div>`;
  }).join('');
  const dateTxt = `${esc(entity.city ? `${entity.city}, ` : '')}${formatDate(cert.issued_at)}`;
  const date = list.length >= 2
    ? `<div class="c-t c-muted" ${box(qrX + qrSize / 2 - 110, qrY - 20, 220, `font-size:${u(10.5)};text-align:center`)}>${dateTxt}</div>`
    : `<div class="c-t c-muted" ${box((slots[0][0] + slots[0][1] + qrX) / 2 - 115, sigY + 8, 230, `font-size:${u(10)};text-align:center`)}>${dateTxt}</div>`;
  const qr = qrSrc || `/v/${encodeURIComponent(cert.code)}/qr.png`;

  const vars = `--u:calc(100cqw / ${W});--p:${K.p};--a:${K.a};--bg:${K.bg};--ink:${K.ink};--muted:${K.muted}`;
  const titleSize = T.title === 'display' ? 34 : 32;
  return `<div class="cert tpl tpl-${T.layout}${T.brand ? ' pal-marca' : ''}" style="${vars}" data-template="${T.id}">
  ${decoSvg(T)}
  <div class="c-logo" ${box(left ? x1 : cx - 130, 50, 260, `height:${u(66)};justify-content:${left ? 'flex-start' : 'center'}`)}>${logoUrl(entity)
    ? `<img src="${logoUrl(entity)}" alt="Logo de ${esc(entity.name)}">`
    : `<span class="logo-text" style="color:var(--p);font-size:${u(22)}">${esc(entity.name)}</span>`}</div>
  <div class="c-t c-title t-${T.title}" ${box(x1, T.title === 'display' ? 128 : 132, bw, `${al};font-size:${u(titleSize)};letter-spacing:${u(T.title === 'display' ? 6 : 8)};color:${T.titleInk ? 'var(--ink)' : 'var(--p)'}`)} data-f="type">${esc(cert.type.toUpperCase())}</div>
  <div class="c-t c-muted" ${box(x1, 180, bw, `${al};font-size:${u(13)}`)}>${esc(entity.name)} otorga el presente <span data-f="type-l">${esc(cert.type.toLowerCase())}</span> a</div>
  <div class="c-t c-name n-${T.nameFont}" ${box(x1, nameY, bw, `${al};font-size:${u(nameSize)};color:var(--${T.nameColor})`)} data-f="name">${esc(cert.recipient_name)}</div>
  <div class="c-rule" ${box(left ? x1 : cx - 190, 252, 380)}></div>
  <div class="c-t c-muted" ${box(x1, 266, bw, `${al};font-size:${u(13)}`)}>por haber concluido satisfactoriamente</div>
  <div class="c-flow" ${box(x1, 288, bw, al)}>
    <div class="c-course" style="font-size:${u(19)}" data-f="course">${esc(cert.course)}</div>
    <div class="c-muted c-hours" style="font-size:${u(13)};margin-top:${u(8)}" data-f="hours" ${cert.hours > 0 ? '' : 'hidden'}>con una duración total de <b style="color:${T.brand ? 'var(--p)' : 'var(--a)'}">${cert.hours > 0 ? hoursLabel(cert.hours) : ''}</b></div>
    ${cert.description ? `<div class="c-muted c-desc" style="font-size:${u(10)};margin-top:${u(6)}">${esc(cert.description)}</div>` : ''}
  </div>
  ${sigs}${date}
  <div class="c-qr" ${box(qrX - 40, qrY - 4, qrSize + 80)}><img src="${qr}" alt="QR de validación" style="width:${u(qrSize + 8)};padding:${u(4)}"><b style="font-size:${u(8)}">Folio: ${esc(cert.code)}</b><small style="font-size:${u(7)}">Escanea para validar</small></div>
</div>`;
}

// Galería de las 50 plantillas, con datos de muestra y el logo y las firmas de la empresa
function templateGallery(entity, signers, selected) {
  const sel = isTemplate(selected) ? selected : (isTemplate(entity.default_template) ? entity.default_template : DEFAULT_TEMPLATE);
  const sample = { code: `${entity.prefix || 'XX'}-${new Date().getFullYear()}-MUESTRA1`, type: 'Diploma', recipient_name: 'Nombre del titular',
    course: 'Nombre del programa', hours: 40, issued_at: new Date().toISOString().slice(0, 10) };
  const thumbs = TEMPLATES.map((t) => `<label class="tpl-card" data-layout="${t.layout}" data-palette="${t.palette}" title="${esc(t.name)}">
    <input type="radio" name="template" value="${t.id}" ${t.id === sel ? 'checked' : ''}>
    <span class="tpl-thumb">${certificateArt(sample, entity, { signers, templateId: t.id, qrSrc: '/public/brand/qr-muestra.png' })}</span>
    <span class="tpl-name"><b>${esc(t.layoutName)}</b> <i class="dot" style="background:${t.palette === 'marca' ? esc(entity.color || '#1f3a8a') : PALETTES.find((x) => x.id === t.palette).p}"></i> ${esc(t.paletteName)}</span>
  </label>`).join('');
  return `<div class="tpl-filters" role="group" aria-label="Filtrar plantillas">
    <div class="chips" data-filter="layout"><button type="button" class="chip on" data-v="">Todas <small>50</small></button>${LAYOUTS.map((l) => `<button type="button" class="chip" data-v="${l.id}" title="${esc(l.desc)}">${esc(l.name)}</button>`).join('')}</div>
    <div class="chips" data-filter="palette"><button type="button" class="chip on" data-v="">Todas las paletas</button>${PALETTES.map((p) => `<button type="button" class="chip" data-v="${p.id}"><i class="dot" style="background:${p.brand ? esc(entity.color || '#1f3a8a') : p.p}"></i><i class="dot" style="background:${p.brand ? esc(entity.accent_color || '#c9a227') : p.a}"></i> ${esc(p.name)}</button>`).join('')}</div>
  </div>
  <div class="tpl-grid">${thumbs}</div>`;
}

module.exports = { certificateArt, signatureMark, templateGallery };
