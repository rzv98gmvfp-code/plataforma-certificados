// Genera el diploma/certificado en PDF (A4 horizontal) con la plantilla elegida, logo, firmas y QR de validación.
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const path = require('path');
const { signersFor } = require('./db');
const { hoursLabel, formatDate, certUrl, logoPath, hasLogo, SIGNATURE_FONTS, FONTS_DIR, signatureFont, signaturePath, signatureKind, signatureColor } = require('./util');
const { resolveTemplate } = require('./templates');

async function qrPng(code, color = '#111111') {
  return QRCode.toBuffer(certUrl(code), { width: 600, margin: 1, errorCorrectionLevel: 'M', color: { dark: color } });
}

const TITLE_FONTS = { sans: 'Helvetica-Bold', serif: 'Times-Bold', display: 'cinzel' };
const NAME_FONTS = { serif: 'Times-BoldItalic', sans: 'Helvetica-Bold', playfair: 'playfair', script: 'firma-great-vibes.woff' };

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
    if (x.fill) doc.fillOpacity(x.op ?? 1).fill(col(x.fill));
    else doc.lineWidth(x.sw || 1).strokeOpacity(x.op ?? 1).stroke(col(x.stroke));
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
  put(cert.type.toUpperCase(), T.title === 'display' ? 128 : 132, titleFont, T.title === 'display' ? 34 : 32, T.titleInk ? dark : C, { characterSpacing: T.title === 'display' ? 6 : 8 });
  put(`${entity.name} otorga el presente ${cert.type.toLowerCase()} a`, 180, 'Helvetica', 13, gray);
  // Nombre: se reduce si no cabe en una línea
  const nameFont = NAME_FONTS[T.nameFont] || 'Times-BoldItalic';
  let nameSize = T.nameFont === 'script' ? 44 : 36;
  doc.font(nameFont).fontSize(nameSize);
  while (doc.widthOfString(cert.recipient_name) > bw && nameSize > 20) doc.fontSize(--nameSize);
  put(cert.recipient_name, T.nameFont === 'script' ? 198 : 204 + (36 - nameSize) / 2, nameFont, nameSize, col(T.nameColor), { lineBreak: false });
  const lx = left ? x1 : cx - 190;
  doc.moveTo(lx, 252).lineTo(lx + 380, 252).lineWidth(0.8).stroke('#c9ccd3');
  put('por haber concluido satisfactoriamente', 266, 'Helvetica', 13, gray);
  put(cert.course, 288, 'Helvetica-Bold', 19, dark);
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
  const sigY = H - 128;
  const qrSize = 92, qrX = W - 110 - qrSize, qrY = sigY - 62;
  const signers = signersFor(cert, entity);
  const start = Math.max(70, x1 - 20);
  const w2 = Math.min(220, (qrX - 40 - start - 25) / 2);
  const slots = signers.length >= 2 ? [[start, w2], [start + w2 + 25, w2]] : [[left ? start : start + 40, 220]];
  const drawSigner = (sig, x, w) => {
    const kind = signatureKind(sig);
    if (kind === 'image') {
      doc.image(signaturePath(sig), x + 10, sigY - 58, { fit: [w - 20, 54], align: 'center', valign: 'bottom' });
    } else if (kind === 'generated') {
      const f = SIGNATURE_FONTS[signatureFont(sig)];
      const color = signatureColor(sig);
      doc.registerFont(`firma-${f.file}`, path.join(FONTS_DIR, f.file));
      let size = f.size;
      doc.font(`firma-${f.file}`).fontSize(size);
      while (doc.widthOfString(sig.signer_name) > w - 16 && size > 12) doc.fontSize(--size);
      const tw = doc.widthOfString(sig.signer_name);
      const baseY = sigY - (sig.signature_flourish ? 10 : 4);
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

  // Fecha: encima del QR con dos firmantes; si no, entre la firma y el QR
  const place = entity.city ? `${entity.city}, ` : '';
  doc.font('Helvetica').fontSize(10.5).fillColor(gray);
  if (signers.length >= 2) {
    doc.text(`${place}${formatDate(cert.issued_at)}`, qrX + qrSize / 2 - 110, qrY - 20, { width: 220, align: 'center' });
  } else {
    const mid = (slots[0][0] + slots[0][1] + qrX) / 2;
    doc.fontSize(10).text(`${place}${formatDate(cert.issued_at)}`, mid - 115, sigY + 8, { width: 230, align: 'center', lineBreak: false });
  }

  // QR de validación (sobre blanco, para que se lea en cualquier plantilla)
  doc.save().roundedRect(qrX - 4, qrY - 4, qrSize + 8, qrSize + 8, 4).fill('#ffffff').restore();
  doc.image(qr, qrX, qrY, { width: qrSize });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(dark).text(`Folio: ${cert.code}`, qrX - 40, qrY + qrSize + 6, { width: qrSize + 80, align: 'center' });
  doc.font('Helvetica').fontSize(7).fillColor(gray).text('Escanea para validar', qrX - 40, qrY + qrSize + 17, { width: qrSize + 80, align: 'center' });

  doc.font('Helvetica').fontSize(7).fillColor('#9aa0ab')
    .text(`Verifica la autenticidad en ${certUrl(cert.code)}`, x1, H - 64, { width: bw, align: left ? 'left' : 'center' });

}

module.exports = { renderPdf, renderPdfMany, qrPng };
