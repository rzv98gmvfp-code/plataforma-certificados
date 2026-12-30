// Genera el diploma/certificado en PDF (A4 horizontal) con la plantilla elegida, logo, firmas y QR de validación.
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const path = require('path');
const { signersFor } = require('./db');
const { hoursLabel, formatDate, certUrl, logoPath, hasLogo, SIGNATURE_FONTS, FONTS_DIR, signatureFont, signaturePath, signatureKind, signatureColor } = require('./util');
const { introText, bodySegments, TYPO, GRADS, leadText, resolveTemplate, NAME_FONTS, nameFontKey, nameTop, logoLockup, footerLayout, sigScale } = require('./templates');

async function qrPng(code, color = '#111111') {
  // ?o=qr permite contar en el tablero cuántas consultas llegan por escanear el QR
  return QRCode.toBuffer(`${certUrl(code)}?o=qr`, { width: 600, margin: 1, errorCorrectionLevel: 'M', color: { dark: color, light: '#ffffff00' } }); // fondo transparente
}

// Párrafo con tramos de distinta letra o color (p. ej. las horas en negritas), partido en líneas a mano para poder
// centrarlo: pdfkit no centra bien el texto «continued» con estilos mezclados. Corta en maxLines con «…».
function richParagraph(doc, segs, x, y, w, align, size, lh, maxLines) {
  const words = [];
  for (const [txt, font, color] of segs) {
    for (const part of txt.split(/(\s+)/)) if (part) words.push({ t: part, font, color, space: /^\s+$/.test(part) });
  }
  const width = (wd) => doc.font(wd.font).fontSize(size).widthOfString(wd.t);
  const lines = [[]]; let lw = 0;
  for (const wd of words) {
    const ww = width(wd);
    if (!wd.space && lw + ww > w && lines[lines.length - 1].length) { lines.push([]); lw = 0; }
    if (wd.space && !lines[lines.length - 1].length) continue;
    lines[lines.length - 1].push(wd); lw += ww;
  }
  if (lines.length > maxLines) { lines.length = maxLines; lines[maxLines - 1].push({ t: '…', font: 'Helvetica', color: segs[0][2] }); }
  lines.forEach((ln, i) => {
    while (ln.length && ln[ln.length - 1].space) ln.pop();
    const total = ln.reduce((a, wd) => a + width(wd), 0);
    let cx = align === 'center' ? x + (w - total) / 2 : x;
    for (const wd of ln) {
      const ww = width(wd);
      if (!wd.space) doc.font(wd.font).fontSize(size).fillColor(wd.color).text(wd.t, cx, y + i * lh, { lineBreak: false });
      cx += ww;
    }
  });
}

const TITLE_FONTS = { sans: 'Helvetica-Bold', serif: 'Times-Bold', display: 'cinzel' };

function newDoc(info) {
  const doc = new PDFDocument({ autoFirstPage: false, margin: 0, info });
  doc.registerFont('cinzel', path.join(FONTS_DIR, 'cinzel-bold.woff'));
  doc.registerFont('playfair', path.join(FONTS_DIR, 'playfair-bold-italic.woff'));
  doc.registerFont('firma-great-vibes.woff', path.join(FONTS_DIR, 'great-vibes.woff'));
  return doc;
}

// Un documento en PDF, como Buffer
async function renderPdf(cert, entity) {
  const doc = newDoc({ Title: `${cert.type} - ${cert.recipient_name}`, Author: entity.name, Subject: cert.course, Keywords: cert.code });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((res) => doc.on('end', () => res(Buffer.concat(chunks))));
  await drawCert(doc, cert, entity);
  doc.end();
  return done;
}

// Varios documentos en un solo PDF (una página cada uno), escrito en el stream `out` conforme se genera
async function renderPdfMany(items, out, title = 'Documentos') {
  const doc = newDoc({ Title: title, Author: 'CertiAval' });
  doc.pipe(out);
  for (const { cert, entity } of items) await drawCert(doc, cert, entity);
  doc.end();
  await new Promise((res) => out.on('finish', res).on('close', res));
}

async function drawCert(doc, cert, entity) {
  const qr = await qrPng(cert.code);
  doc.addPage({ size: 'A4', layout: 'landscape', margin: 0 });

  const W = doc.page.width, H = doc.page.height;
  const T = resolveTemplate(cert.template || entity.default_template, entity);
  const K = T.colors, C = K.p, dark = K.ink, gray = K.muted;
  const col = (k) => K[k] || k;

  // Fondo y adornos de la plantilla
  doc.rect(0, 0, W, H).fill(K.bg);
  for (const x of T.deco) {
    doc.save();
    doc.path(x.d);
    if (x.fill) {
      let paint = col(x.fill);
      if (x.grad) { // degradado (brillo metálico o principal profundo), mismas paradas que la web
        paint = doc.linearGradient(...x.grad);
        for (const [o, c] of GRADS[x.gtype || 'metal']) paint.stop(o, col(c));
      }
      doc.fillOpacity(x.op ?? 1).fill(paint, x.rule === 'evenodd' ? 'even-odd' : 'non-zero');
    } else doc.lineWidth(x.sw || 1).strokeOpacity(x.op ?? 1).stroke(col(x.stroke));
    doc.restore();
  }

  const left = T.align === 'left';
  const x1 = T.x1, x2 = T.x2, bw = x2 - x1, cx = (x1 + x2) / 2;

  // Logo
  const LG = TYPO.logo;
  if (hasLogo(entity)) {
    if (entity.show_name_cert) { // logo + nombre de la empresa al lado
      const img = doc.openImage(logoPath(entity));
      const k = logoLockup(img.width / img.height, (sz) => doc.font('Helvetica-Bold').fontSize(sz).widthOfString(entity.name), { cx, x1, left });
      doc.image(img, k.x, k.y, { fit: [k.lw, k.lh], align: 'center', valign: 'center' });
      doc.font('Helvetica-Bold').fontSize(k.size).fillColor(T.titleInk ? dark : C)
        .text(entity.name, k.tx, k.mid - 0.358 * k.size, { lineBreak: false });
    } else {
      doc.image(logoPath(entity), left ? x1 : cx - LG.w / 2, LG.y, { fit: [LG.w, LG.h], align: left ? 'left' : 'center', valign: 'center' });
    }
  } else {
    doc.font('Helvetica-Bold').fontSize(24).fillColor(C).text(entity.name, x1, LG.y + 24, { width: bw, align: left ? 'left' : 'center' });
  }

  const put = (txt, y, font, size, color, opts = {}) =>
    doc.font(font).fontSize(size).fillColor(color).text(txt, x1, y, { width: bw, align: left ? 'left' : 'center', ...opts });
  const fitSize = (font, txt, size, min) => { doc.font(font).fontSize(size); while (doc.widthOfString(txt) > bw && size > min) doc.fontSize(--size); return size; };

  // Título, frase de entrega y nombre
  const titleFont = TITLE_FONTS[T.title] || 'Helvetica-Bold';
  const tSize = TYPO.title.size[T.title] || 40, tSp = TYPO.title.spacing[T.title] || 10;
  put(cert.type.toUpperCase(), TYPO.title.y, titleFont, tSize, T.titleInk ? dark : C, { characterSpacing: tSp, lineBreak: false });
  put(introText(cert, entity), TYPO.intro.y, 'Helvetica', TYPO.intro.size, gray, { lineBreak: false });
  // Nombre: con la letra elegida al emitir (o la de la plantilla); se reduce si no cabe en una línea
  const nk = nameFontKey(cert, T), NF = NAME_FONTS[nk];
  let nameFont = NF.pdf;
  if (!nameFont) { nameFont = `nf-${nk}`; doc.registerFont(nameFont, path.join(FONTS_DIR, NF.file)); }
  const nameSize = fitSize(nameFont, cert.recipient_name, NF.base, 18);
  put(cert.recipient_name, nameTop(NF, nameSize), nameFont, nameSize, col(T.nameColor), { lineBreak: false });
  // Línea de acento bajo el nombre
  const rw = left ? Math.min(bw, TYPO.rule.w + 60) : TYPO.rule.w, lx = left ? x1 : cx - rw / 2;
  doc.moveTo(lx, TYPO.rule.y).lineTo(lx + rw, TYPO.rule.y).lineWidth(TYPO.rule.sw).stroke(col('a'));
  // Texto antes del programa (editable al emitir) y programa: una línea cada uno, se reducen si no caben
  const lead = leadText(cert);
  const leadSize = fitSize('Helvetica', lead, TYPO.lead.size, TYPO.lead.min);
  put(lead, TYPO.lead.y + (TYPO.lead.size - leadSize) / 2, 'Helvetica', leadSize, gray, { lineBreak: false });
  const cSize = fitSize('Helvetica-Bold', cert.course, TYPO.course.size, TYPO.course.min);
  put(cert.course, TYPO.course.y + (TYPO.course.size - cSize) / 2, 'Helvetica-Bold', cSize, C, { lineBreak: false });
  // Párrafo: duración (si la hay) y descripción
  const B = TYPO.body, parts = bodySegments(cert);
  if (parts.length) {
    const yB = TYPO.course.y + TYPO.course.size + B.gap;
    const opts = { align: left ? 'left' : 'center' };
    const segs = parts.map((p) => (p.bold ? [p.t, 'Helvetica-Bold', T.brand ? C : col('a')] : [p.t, 'Helvetica', gray]));
    richParagraph(doc, segs, x1, yB, bw, opts.align, B.size, B.size * 1.16 + B.lineGap, 3);
  }

  // Pie: firmas (1 o 2), fecha y QR. Las firmas empiezan donde empieza el texto de la plantilla.
  const signers = signersFor(cert, entity);
  const { sigY, qrSize, qrX, qrY, slots, date } = footerLayout(T, signers.length);
  const drawSigner = (sig, x, w) => {
    const kind = signatureKind(sig);
    const k = sigScale(sig);
    if (kind === 'image') {
      const h = 60 * k;
      doc.image(signaturePath(sig), x + 6, sigY - 4 - h, { fit: [w - 12, h], align: 'center', valign: 'bottom' });
    } else if (kind === 'generated') {
      const f = SIGNATURE_FONTS[signatureFont(sig)];
      const color = signatureColor(sig);
      doc.registerFont(`firma-${f.file}`, path.join(FONTS_DIR, f.file));
      let size = f.size * 1.12 * k;
      doc.font(`firma-${f.file}`).fontSize(size);
      while (doc.widthOfString(sig.signer_name) > w - 16 && size > 12) doc.fontSize(--size);
      const tw = doc.widthOfString(sig.signer_name);
      const baseY = sigY - (sig.signature_flourish ? 10 : 4) - Math.max(0, k - 1) * 10; // las firmas grandes suben un poco para no tocar la línea
      doc.fillColor(color).text(sig.signer_name, x, baseY - size * 1.05, { width: w, align: 'center', lineBreak: false });
      if (sig.signature_flourish) { // rúbrica: trazo curvo bajo el nombre
        const s0 = x + w / 2 - tw / 2 - 4, s1 = x + w / 2 + tw / 2 + 12;
        doc.save().moveTo(s0, baseY - 1)
          .bezierCurveTo(s0 + (s1 - s0) * 0.3, baseY + 7, s0 + (s1 - s0) * 0.7, baseY - 9, s1, baseY - 3)
          .lineWidth(1.1).lineCap('round').stroke(color).restore();
      }
    }
    doc.moveTo(x, sigY).lineTo(x + w, sigY).lineWidth(0.8).stroke(dark);
    doc.font('Helvetica-Bold').fontSize(12.5).fillColor(dark).text(sig.signer_name || entity.name, x, sigY + 7, { width: w, align: 'center' });
    doc.font('Helvetica').fontSize(10.5).fillColor(gray).text(sig.signer_title || '', x, sigY + 23, { width: w, align: 'center' });
  };
  if (signers.length) signers.slice(0, 2).forEach((sig, i) => drawSigner(sig, ...slots[i]));
  else drawSigner({ signer_name: entity.name, signer_title: '', signature_mode: 'none' }, ...slots[0]);

  // Pie: fecha de expedición (ver footerLayout)
  const dLine = entity.city ? `${entity.city}, a ${formatDate(cert.issued_at)}` : `Expedido el ${formatDate(cert.issued_at)}`;
  doc.font('Helvetica').fontSize(date.size).fillColor('#3b4150').text(dLine, date.x, date.y, { width: date.w, align: date.align, lineBreak: false });

  // QR de validación, con fondo transparente (todas las plantillas tienen fondo claro en esa esquina)
  doc.image(qr, qrX, qrY, { width: qrSize });
  const capW = qrSize + 84, capX = qrX + qrSize / 2 - capW / 2;
  doc.font('Helvetica').fontSize(7.5).fillColor(gray).text('Verificación de autenticidad', capX, qrY + qrSize + 5, { width: capW, align: 'center', lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(dark).text(`Folio ${cert.code}`, capX, qrY + qrSize + 15, { width: capW, align: 'center', lineBreak: false });
  doc.font('Helvetica').fontSize(6.5).fillColor('#9aa0ab').text(certUrl(cert.code).replace(/^https?:\/\//, ''), capX, qrY + qrSize + 26, { width: capW, align: 'center', lineBreak: false });

}

module.exports = { renderPdf, renderPdfMany, qrPng };
