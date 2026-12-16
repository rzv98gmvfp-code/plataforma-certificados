// Genera el diploma/certificado en PDF (A4 horizontal) con logo, QR de validación y folio.
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const path = require('path');
const { signersFor } = require('./db');
const { hoursLabel, formatDate, certUrl, logoPath, hasLogo, SIGNATURE_FONTS, FONTS_DIR, signatureFont, signaturePath, signatureKind } = require('./util');

async function qrPng(code, color = '#111111') {
  return QRCode.toBuffer(certUrl(code), { width: 600, margin: 1, errorCorrectionLevel: 'M', color: { dark: color } });
}

async function renderPdf(cert, entity) {
  const qr = await qrPng(cert.code);
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 0,
    info: { Title: `${cert.type} - ${cert.recipient_name}`, Author: entity.name, Subject: cert.course, Keywords: cert.code } });
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((res) => doc.on('end', () => res(Buffer.concat(chunks))));

  const W = doc.page.width, H = doc.page.height, C = entity.color || '#1f3a8a';
  const dark = '#1b1f2a', gray = '#5b6170';

  // Marco
  doc.rect(0, 0, W, H).fill('#fffdf8');
  doc.rect(18, 18, W - 36, H - 36).lineWidth(5).stroke(C);
  doc.rect(30, 30, W - 60, H - 60).lineWidth(0.8).stroke(C);
  // Esquinas decorativas
  for (const [x, y, sx, sy] of [[30, 30, 1, 1], [W - 30, 30, -1, 1], [30, H - 30, 1, -1], [W - 30, H - 30, -1, -1]]) {
    doc.save().moveTo(x, y + sy * 46).lineTo(x, y).lineTo(x + sx * 46, y).lineWidth(3).stroke(C).restore();
  }

  // Logo
  if (hasLogo(entity)) {
    doc.image(logoPath(entity), W / 2 - 130, 50, { fit: [260, 66], align: 'center', valign: 'center' });
  } else {
    doc.font('Helvetica-Bold').fontSize(22).fillColor(C).text(entity.name, 0, 70, { width: W, align: 'center' });
  }

  const center = (txt, y, font, size, color, opts = {}) =>
    doc.font(font).fontSize(size).fillColor(color).text(txt, 90, y, { width: W - 180, align: 'center', ...opts });

  center(cert.type.toUpperCase(), 132, 'Helvetica-Bold', 32, C, { characterSpacing: 8 });
  center(`${entity.name} otorga el presente ${cert.type.toLowerCase()} a`, 180, 'Helvetica', 13, gray);
  center(cert.recipient_name, 204, 'Times-BoldItalic', 36, dark);
  doc.moveTo(W / 2 - 190, 252).lineTo(W / 2 + 190, 252).lineWidth(0.8).stroke('#c9ccd3');
  center('por haber concluido satisfactoriamente', 266, 'Helvetica', 13, gray);
  center(cert.course, 288, 'Helvetica-Bold', 19, dark);
  let yNext = doc.y + 8;
  if (cert.hours > 0) { // la línea de duración solo aparece si el programa indica horas
    doc.font('Helvetica').fontSize(13).fillColor(gray);
    const t1 = 'con una duración total de ', t2 = hoursLabel(cert.hours);
    const wTotal = doc.widthOfString(t1) + doc.font('Helvetica-Bold').widthOfString(t2);
    doc.font('Helvetica').text(t1, W / 2 - wTotal / 2, yNext, { continued: true, lineBreak: false })
      .font('Helvetica-Bold').fillColor(C).text(t2, { lineBreak: false });
    yNext += 24;
  }
  if (cert.description) {
    center(cert.description, yNext, 'Helvetica-Oblique', 10, gray);
  }

  // Firmas (1 o 2). Con dos firmantes, la fecha sube encima del QR para dejarles espacio.
  const sigY = H - 128;
  const signers = signersFor(cert, entity);
  const slots = signers.length >= 2 ? [[70, 220], [315, 220]] : [[110, 220]];
  const drawSigner = (sig, x, w) => {
    const kind = signatureKind(sig);
    if (kind === 'image') {
      doc.image(signaturePath(sig), x + 10, sigY - 58, { fit: [w - 20, 54], align: 'center', valign: 'bottom' });
    } else if (kind === 'generated') {
      const f = SIGNATURE_FONTS[signatureFont(sig)];
      doc.registerFont(`firma-${f.file}`, path.join(FONTS_DIR, f.file));
      let size = f.size;
      doc.font(`firma-${f.file}`).fontSize(size);
      while (doc.widthOfString(sig.signer_name) > w - 10 && size > 14) doc.fontSize(--size);
      doc.fillColor('#1a2a5e').text(sig.signer_name, x, sigY - size * 1.15, { width: w, align: 'center', lineBreak: false });
    }
    doc.moveTo(x, sigY).lineTo(x + w, sigY).lineWidth(0.8).stroke(dark);
    doc.font('Helvetica-Bold').fontSize(11).fillColor(dark).text(sig.signer_name || entity.name, x, sigY + 8, { width: w, align: 'center' });
    doc.font('Helvetica').fontSize(9.5).fillColor(gray).text(sig.signer_title || '', x, sigY + 23, { width: w, align: 'center' });
  };
  if (signers.length) signers.slice(0, 2).forEach((sig, i) => drawSigner(sig, ...slots[i]));
  else drawSigner({ signer_name: entity.name, signer_title: '', signature_mode: 'none' }, ...slots[0]);

  // Fecha
  const qrSize = 92, qrX = W - 110 - qrSize, qrY = sigY - 62;
  const place = entity.city ? `${entity.city}, ` : '';
  doc.font('Helvetica').fontSize(10.5).fillColor(gray);
  if (signers.length >= 2) {
    doc.text(`${place}${formatDate(cert.issued_at)}`, qrX + qrSize / 2 - 110, qrY - 20, { width: 220, align: 'center' });
  } else {
    doc.text(`${place}${formatDate(cert.issued_at)}`, W / 2 - 120, sigY + 8, { width: 240, align: 'center' });
  }

  // QR de validación
  doc.image(qr, qrX, qrY, { width: qrSize });
  doc.font('Helvetica-Bold').fontSize(8).fillColor(dark).text(`Folio: ${cert.code}`, qrX - 40, qrY + qrSize + 4, { width: qrSize + 80, align: 'center' });
  doc.font('Helvetica').fontSize(7).fillColor(gray).text('Escanea para validar', qrX - 40, qrY + qrSize + 15, { width: qrSize + 80, align: 'center' });

  doc.font('Helvetica').fontSize(7).fillColor('#9aa0ab')
    .text(`Verifica la autenticidad en ${certUrl(cert.code)}`, 0, H - 44, { width: W, align: 'center' });

  doc.end();
  return done;
}

module.exports = { renderPdf, qrPng };
