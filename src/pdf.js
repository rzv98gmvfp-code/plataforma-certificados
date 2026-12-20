// Genera el diploma/certificado en PDF (A4 horizontal) con la plantilla elegida, logo, firmas y QR de validación.
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const path = require('path');
const { signersFor } = require('./db');
const { hoursLabel, formatDate, certUrl, logoPath, hasLogo, SIGNATURE_FONTS, FONTS_DIR, signatureFont, signaturePath, signatureKind, signatureColor } = require('./util');
const { GRADS, BODY_DY, leadText, resolveTemplate, NAME_FONTS, nameFontKey, nameTop, footerLayout, sigScale } = require('./templates');

async function qrPng(code, color = '#111111') {
  // ?o=qr permite contar en el tablero cuántas consultas llegan por escanear el QR
  return QRCode.toBuffer(`${certUrl(code)}?o=qr`, { width: 600, margin: 1, errorCorrectionLevel: 'M', color: { dark: color } });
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
  if (hasLogo(entity)) {
    doc.image(logoPath(entity), left ? x1 : cx - 130, 50, { fit: [260, 66], align: left ? 'left' : 'center', valign: 'center' });
  } else {
    doc.font('Helvetica-Bold').fontSize(22).fillColor(C).text(entity.name, x1, 70, { width: bw, align: left ? 'left' : 'center' });
  }

  const put = (txt, y, font, size, color, opts = {}) =>
    doc.font(font).fontSize(size).fillColor(color).text(txt, x1, y, { width: bw, align: left ? 'left' : 'center', ...opts });

  const titleFont = TITLE_FONTS[T.title] || 'Helvetica-Bold';
  put(cert.type.toUpperCase(), (T.title === 'display' ? 128 : 132) + BODY_DY, titleFont, T.title === 'display' ? 34 : 32, T.titleInk ? dark : C, { characterSpacing: T.title === 'display' ? 6 : 8 });
  put(`${entity.name} otorga el presente ${cert.type.toLowerCase()} a`, 180 + BODY_DY, 'Helvetica', 13, gray);
  // Nombre: con la letra elegida al emitir (o la de la plantilla); se reduce si no cabe en una línea
  const nk = nameFontKey(cert, T), NF = NAME_FONTS[nk];
  let nameFont = NF.pdf;
  if (!nameFont) { nameFont = `nf-${nk}`; doc.registerFont(nameFont, path.join(FONTS_DIR, NF.file)); }
  let nameSize = NF.base;
  doc.font(nameFont).fontSize(nameSize);
  while (doc.widthOfString(cert.recipient_name) > bw && nameSize > 18) doc.fontSize(--nameSize);
  put(cert.recipient_name, nameTop(NF, nameSize), nameFont, nameSize, col(T.nameColor), { lineBreak: false });
  const lx = left ? x1 : cx - 190;
  doc.moveTo(lx, 252 + BODY_DY).lineTo(lx + 380, 252 + BODY_DY).lineWidth(0.8).stroke('#c9ccd3');
  // Texto antes del programa (editable al emitir); se reduce si no cabe en una línea
  const lead = leadText(cert);
  let leadSize = 13;
  doc.font('Helvetica').fontSize(leadSize);
  while (doc.widthOfString(lead) > bw && leadSize > 9) doc.fontSize(--leadSize);
  put(lead, 266 + BODY_DY + (13 - leadSize) / 2, 'Helvetica', leadSize, gray, { lineBreak: false });
  put(cert.course, 288 + BODY_DY, 'Helvetica-Bold', 19, dark);
  let yNext = doc.y + 8;
  if (cert.hours > 0) { // la línea de duración solo aparece si el programa indica horas
    doc.font('Helvetica').fontSize(13).fillColor(gray);
    const t1 = 'con una duración total de ', t2 = hoursLabel(cert.hours);
    const wTotal = doc.widthOfString(t1) + doc.font('Helvetica-Bold').widthOfString(t2);
    doc.font('Helvetica').text(t1, left ? x1 : cx - wTotal / 2, yNext, { continued: true, lineBreak: false })
      .font('Helvetica-Bold').fillColor(T.palette === 'marca' ? C : col('a')).text(t2, { lineBreak: false });
    yNext += 24;
  }
  if (cert.description) put(cert.description, yNext, 'Helvetica-Oblique', 10, gray);

  // Pie: firmas (1 o 2), fecha y QR. Las firmas empiezan donde empieza el texto de la plantilla.
  const signers = signersFor(cert, entity);
  const { sigY, qrSize, qrX, qrY, slots, date } = footerLayout(T, signers.length);
  const drawSigner = (sig, x, w) => {
    const kind = signatureKind(sig);
    const k = sigScale(sig);
    if (kind === 'image') {
      const h = 54 * k;
      doc.image(signaturePath(sig), x + 6, sigY - 4 - h, { fit: [w - 12, h], align: 'center', valign: 'bottom' });
    } else if (kind === 'generated') {
      const f = SIGNATURE_FONTS[signatureFont(sig)];
      const color = signatureColor(sig);
      doc.registerFont(`firma-${f.file}`, path.join(FONTS_DIR, f.file));
      let size = f.size * k;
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
    doc.font('Helvetica-Bold').fontSize(11).fillColor(dark).text(sig.signer_name || entity.name, x, sigY + 8, { width: w, align: 'center' });
    doc.font('Helvetica').fontSize(9.5).fillColor(gray).text(sig.signer_title || '', x, sigY + 23, { width: w, align: 'center' });
  };
  if (signers.length) signers.slice(0, 2).forEach((sig, i) => drawSigner(sig, ...slots[i]));
  else drawSigner({ signer_name: entity.name, signer_title: '', signature_mode: 'none' }, ...slots[0]);

  // Casilla de la fecha, a la izquierda de las firmas: la fecha sobre la línea, la ciudad debajo
  const dTxt = formatDate(cert.issued_at);
  let dSize = 15;
  doc.font('Times-Italic').fontSize(dSize);
  while (doc.widthOfString(dTxt) > date.w - 6 && dSize > 9) doc.fontSize(--dSize);
  doc.fillColor(dark).text(dTxt, date.x, sigY - 8 - dSize, { width: date.w, align: 'center', lineBreak: false });
  doc.moveTo(date.x, sigY).lineTo(date.x + date.w, sigY).lineWidth(0.8).stroke(dark);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(dark).text('Fecha de expedición', date.x - 10, sigY + 8, { width: date.w + 20, align: 'center', lineBreak: false });
  if (entity.city) doc.font('Helvetica').fontSize(9.5).fillColor(gray).text(entity.city, date.x, sigY + 23, { width: date.w, align: 'center' });

  // QR de validación (sobre blanco, para que se lea en cualquier plantilla)
  doc.save().roundedRect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 8, 4).fill('#ffffff').restore();
  doc.image(qr, qrX, qrY, { width: qrSize });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(dark).text(`Folio: ${cert.code}`, qrX - 40, qrY + qrSize + 6, { width: qrSize + 80, align: 'center' });
  doc.font('Helvetica').fontSize(7).fillColor(gray).text('Escanea para validar', qrX - 40, qrY + qrSize + 17, { width: qrSize + 80, align: 'center' });

  doc.font('Helvetica').fontSize(7).fillColor('#9aa0ab')
    .text(`Verifica la autenticidad en ${certUrl(cert.code)}`, x1, H - 64, { width: bw, align: left ? 'left' : 'center' });

}

module.exports = { renderPdf, renderPdfMany, qrPng };
