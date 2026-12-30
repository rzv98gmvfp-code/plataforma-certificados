// Diploma en HTML con la misma geometría que el PDF (hoja de 842 × 595 puntos; 1 punto = var(--u)).
// Lo usan la página de verificación, la corrección de documentos y la galería de plantillas.
const PDFDocument = require('pdfkit');
const path = require('path');
const { logoPath, esc, certUrl, hoursLabel, formatDate, hasLogo, SIGNATURE_FONTS, FONTS_DIR, signatureFont, signatureKind, signatureColor } = require('./util');
const { introText, bodySegments, TYPO, derivedCss, leadText, resolveTemplate, decoSvg, W, H, LAYOUTS, PALETTES, TEMPLATES, DEFAULT_TEMPLATE, isTemplate, NAME_FONTS, nameFontKey, nameTop, nameTopWeb, nameBase, logoLockup, footerLayout, sigScale } = require('./templates');

// Documento solo para medir textos con las mismas fuentes del PDF
const meter = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0 });
const registered = new Set();
function fit(font, text, size, maxW, min) {
  if (font.endsWith('.woff') && !registered.has(font)) { meter.registerFont(font, path.join(FONTS_DIR, font)); registered.add(font); }
  meter.font(font).fontSize(size);
  while (meter.widthOfString(String(text || '')) > maxW && size > min) meter.fontSize(--size);
  return { size, width: meter.widthOfString(String(text || '')) };
}

// Proporción del logo (ancho / alto), leída una vez por archivo
const ratios = new Map();
const logoRatio = (e) => {
  const f = logoPath(e);
  if (!ratios.has(f)) { try { const im = meter.openImage(f); ratios.set(f, im.width / im.height); } catch { ratios.set(f, 1); } }
  return ratios.get(f);
};
const u = (n) => `calc(var(--u) * ${+n.toFixed(2)})`;
const box = (x, y, w, extra = '') => `style="left:${u(x)};top:${u(y)};width:${u(w)};${extra}"`;

function logoBlock(entity, T, g) {
  const LG = TYPO.logo, src = logoUrl(entity);
  if (src && entity.show_name_cert) {
    const k = logoLockup(logoRatio(entity), (sz) => fit('Helvetica-Bold', entity.name, sz, 1e6, sz).width, g);
    return `<div class="c-logo c-lockup" ${box(k.x, k.y, k.total + 4, `height:${u(k.lh)}`)}><img src="${src}" alt="Logo de ${esc(entity.name)}" style="width:${u(k.lw)};height:${u(k.lh)}">`
      + `<span class="logo-text" style="margin-left:${u(k.tx - k.x - k.lw)};font-size:${u(k.size)};color:${T.titleInk ? 'var(--ink)' : 'var(--p)'}">${esc(entity.name)}</span></div>`;
  }
  return `<div class="c-logo" ${box(g.left ? g.x1 : g.cx - LG.w / 2, LG.y, LG.w, `height:${u(LG.h)};justify-content:${g.left ? 'flex-start' : 'center'}`)}>${src
    ? `<img src="${src}" alt="Logo de ${esc(entity.name)}">`
    : `<span class="logo-text" style="color:var(--p);font-size:${u(24)}">${esc(entity.name)}</span>`}</div>`;
}
const logoUrl = (e) => (hasLogo(e) ? `/logos/${encodeURIComponent(e.logo_file)}` : null);
const signatureUrl = (s) => `/logos/${encodeURIComponent(s.signature_file)}`;

// Firma: imagen, texto manuscrito (con rúbrica opcional) o nada
function signatureMark(s, w) {
  const kind = s.preview_src ? 'image' : signatureKind(s);
  if (kind === 'image') return `<img class="sig-img" src="${s.preview_src || signatureUrl(s)}" alt="Firma" style="max-height:${u(60 * sigScale(s))};max-width:calc(100% - var(--u) * 12)">`;
  if (kind !== 'generated') return '';
  const key = signatureFont(s);
  const f = SIGNATURE_FONTS[key];
  const { size, width } = fit(f.file, s.signer_name, f.size * 1.12 * sigScale(s), w - 16, 12);
  const color = signatureColor(s);
  const flourish = s.signature_flourish
    ? `<svg class="sig-flourish" viewBox="0 0 100 14" preserveAspectRatio="none" style="width:${u(width + 16)};margin-bottom:${u(Math.max(0, sigScale(s) - 1) * 10)}" aria-hidden="true"><path d="M1 8 C 30 15, 70 -2, 99 5" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>` : '';
  const lift = Math.max(0, sigScale(s) - 1) * 10;
  return `<span class="sig-text font-${key}" style="font-size:${u(size)};color:${color};${lift && !s.signature_flourish ? `margin-bottom:${u(lift)}` : ''}">${esc(s.signer_name)}</span>${flourish}`;
}

function certificateArt(cert, entity, { signers = [], templateId, qrSrc } = {}) {
  const T = resolveTemplate(templateId || cert.template || entity.default_template, entity);
  const K = T.colors;
  const left = T.align === 'left';
  const x1 = T.x1, x2 = T.x2, bw = x2 - x1, cx = (x1 + x2) / 2;
  const al = `text-align:${left ? 'left' : 'center'}`;
  const lead = leadText(cert);
  const leadSize = fit('Helvetica', lead, TYPO.lead.size, bw, TYPO.lead.min).size;
  const cSize = fit('Helvetica-Bold', cert.course, TYPO.course.size, bw, TYPO.course.min).size;
  const nk = nameFontKey(cert, T), NF = NAME_FONTS[nk];
  const nameSize = fit(NF.pdf || NF.file, cert.recipient_name, NF.base, bw, 18).size;
  const nameY = nameTopWeb(NF, nameSize);
  const nameCss = `font-family:${NF.css.replace(/"/g, "'")};font-style:${NF.style};font-weight:${NF.weight}`;

  // Pie: mismas cuentas que el PDF (footerLayout)
  const list = signers.length ? signers.slice(0, 2) : [{ signer_name: entity.name, signer_title: '', signature_mode: 'none' }];
  const { sigY, qrSize, qrX, qrY, slots, date: D } = footerLayout(T, signers.length);
  const sigs = list.map((s, i) => {
    const [x, w] = slots[i];
    const markH = (s.signature_flourish ? 52 : 58) * Math.max(1, sigScale(s));
    return `<div class="c-sig" ${box(x, sigY - 4 - markH, w)}><div class="sig-mark" style="height:${u(markH)}">${signatureMark(s, w)}</div>
      <span class="c-line"></span><b style="font-size:${u(12.5)}">${esc(s.signer_name || entity.name)}</b><small style="font-size:${u(10.5)}">${esc(s.signer_title || '')}</small></div>`;
  }).join('');
  const dLine = entity.city ? `${esc(entity.city)}, a ${formatDate(cert.issued_at)}` : `Expedido el ${formatDate(cert.issued_at)}`;
  const date = `<div class="c-t c-date" ${box(D.x, D.y, D.w, `font-size:${u(D.size)};text-align:${D.align};color:#3b4150`)}>${dLine}</div>`;
  const qr = qrSrc || `/v/${encodeURIComponent(cert.code)}/qr.png`;

  const vars = `--u:calc(100cqw / ${W});--p:${K.p};--a:${K.a};--bg:${K.bg};--ink:${K.ink};--muted:${K.muted};${derivedCss}`;
  const LG = TYPO.logo, B = TYPO.body;
  const titleSize = TYPO.title.size[T.title] || 40, titleSp = TYPO.title.spacing[T.title] || 10;
  const rw = left ? Math.min(bw, TYPO.rule.w + 60) : TYPO.rule.w;
  return `<div class="cert tpl tpl-${T.layout}${T.brand ? ' pal-marca' : ''}" style="${vars}" data-template="${T.id}">
  ${decoSvg(T)}
  ${logoBlock(entity, T, { cx, x1, left })}
  <div class="c-t c-title t-${T.title}" ${box(x1, TYPO.title.y, bw, `${al};font-size:${u(titleSize)};letter-spacing:${u(titleSp)};color:${T.titleInk ? 'var(--ink)' : 'var(--p)'}`)} data-f="type">${esc(cert.type.toUpperCase())}</div>
  <div class="c-t c-muted" ${box(x1, TYPO.intro.y, bw, `${al};font-size:${u(TYPO.intro.size)}`)} data-f="intro" data-entity="${esc(entity.name)}">${esc(introText(cert, entity))}</div>
  <div class="c-t c-name n-${nk}" ${box(x1, nameY, bw, `${al};font-size:${u(nameSize)};color:var(--${T.nameColor});${nameCss}`)} data-f="name" data-by="${nameBase(NF)}" data-k="${NF.k}">${esc(cert.recipient_name)}</div>
  <div class="c-rule" ${box(left ? x1 : cx - rw / 2, TYPO.rule.y, rw, `border-top:${u(TYPO.rule.sw)} solid var(--a)`)}></div>
  <div class="c-t c-muted c-lead" ${box(x1, TYPO.lead.y + (TYPO.lead.size - leadSize) / 2, bw, `${al};font-size:${u(leadSize)};white-space:nowrap`)} data-f="lead">${esc(lead)}</div>
  <div class="c-t c-course" ${box(x1, TYPO.course.y + (TYPO.course.size - cSize) / 2, bw, `${al};font-size:${u(cSize)};color:var(--p);white-space:nowrap`)} data-f="course">${esc(cert.course)}</div>
  <div class="c-muted c-body" ${box(x1, TYPO.course.y + TYPO.course.size + B.gap, bw, `${al};font-size:${u(B.size)};line-height:${((B.size * 1.16 + B.lineGap) / B.size).toFixed(3)}`)} data-f="body" data-hl="${T.brand ? 'var(--p)' : 'var(--a)'}">${bodySegments(cert).map((p) => (p.bold ? `<b style="color:${T.brand ? 'var(--p)' : 'var(--a)'}">${esc(p.t)}</b>` : esc(p.t))).join('')}</div>
  ${sigs}${date}
  <div class="c-qr" ${box(qrX + qrSize / 2 - (qrSize + 84) / 2, qrY, qrSize + 84)}><img src="${qr}" alt="QR de validación" style="width:${u(qrSize)}"><small style="font-size:${u(7.5)};margin-top:${u(4)}">Verificación de autenticidad</small><b style="font-size:${u(8)}">Folio ${esc(cert.code)}</b><small class="c-qr-url" style="font-size:${u(6.5)}">${esc(certUrl(cert.code).replace(/^https?:\/\//, ''))}</small></div>
</div>`;
}

// Galería de todas las plantillas, con datos de muestra y el logo y las firmas de la empresa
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
    <div class="chips" data-filter="layout"><button type="button" class="chip on" data-v="">Todas <small>${TEMPLATES.length}</small></button>${LAYOUTS.map((l) => `<button type="button" class="chip" data-v="${l.id}" title="${esc(l.desc)}">${esc(l.name)}</button>`).join('')}</div>
    <div class="chips" data-filter="palette"><button type="button" class="chip on" data-v="">Todas las paletas</button>${PALETTES.map((p) => `<button type="button" class="chip" data-v="${p.id}"><i class="dot" style="background:${p.brand ? esc(entity.color || '#1f3a8a') : p.p}"></i><i class="dot" style="background:${p.brand ? esc(entity.accent_color || '#c9a227') : p.a}"></i> ${esc(p.name)}</button>`).join('')}</div>
  </div>
  <div class="tpl-grid">${thumbs}</div>`;
}

// Selector de letra para el nombre del titular. Cada opción lleva los datos que usa la vista previa en vivo.
function nameFontPicker(selected, { sample = 'María López Hernández', autoLabel = 'Según la plantilla' } = {}) {
  const sel = Object.prototype.hasOwnProperty.call(NAME_FONTS, selected) ? selected : '';
  const opt = ([k, f]) => `<label class="nf-choice" title="${esc(f.label)}"><input type="radio" name="name_font" value="${k}" ${sel === k ? 'checked' : ''}
      data-css="${esc(f.css)}" data-style="${f.style}" data-weight="${f.weight}" data-base="${f.base}" data-top="${nameTopWeb(f, f.base)}" data-by="${nameBase(f)}" data-k="${f.k}">
    <span class="nf-art" style="font-family:${esc(f.css)};font-style:${f.style};font-weight:${f.weight};font-size:${(f.base / 44 * 22).toFixed(1)}px">${esc(sample)}</span>
    <small>${esc(f.label)}</small></label>`;
  return `<div class="nf-grid" role="radiogroup" aria-label="Letra del nombre">
    <label class="nf-choice nf-auto"><input type="radio" name="name_font" value="" ${sel ? '' : 'checked'}><span class="nf-art">Aa</span><small>${esc(autoLabel)}</small></label>
    ${Object.entries(NAME_FONTS).map(opt).join('')}</div>`;
}

module.exports = { nameFontPicker, certificateArt, signatureMark, templateGallery };
