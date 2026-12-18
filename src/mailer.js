// Envío de certificados por correo. Si no hay SMTP configurado, guarda el correo como .eml en data/outbox (modo demo).
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const { renderPdf } = require('./pdf');
const { esc, certUrl, formatDate, shareLinks, hoursLabel } = require('./util');
const { DATA_DIR, logEmail } = require('./db');

const OUTBOX = path.join(DATA_DIR, 'outbox');
const smtpReady = !!process.env.SMTP_HOST;

const transport = smtpReady
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE || 'false') === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    })
  : nodemailer.createTransport({ streamTransport: true, buffer: true, newline: 'unix' });

async function sendCertificate(cert, entity, to) {
  const pdf = await renderPdf(cert, entity);
  const url = certUrl(cert.code);
  const links = shareLinks(cert, entity);
  const C = entity.color || '#1f3a8a';
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1b1f2a">
    <h2 style="color:${C};margin-bottom:4px">¡Felicidades, ${esc(cert.recipient_name)}!</h2>
    <p>${esc(entity.name)} te ha emitido el ${esc(cert.type.toLowerCase())} <b>${esc(cert.course)}</b>
       ${cert.hours > 0 ? `(${hoursLabel(cert.hours)}) ` : ''}con fecha ${formatDate(cert.issued_at)}.</p>
    <p>Folio: <b>${esc(cert.code)}</b>. Adjuntamos tu ${esc(cert.type.toLowerCase())} en PDF.</p>
    <p><a href="${url}?o=mail" style="background:${C};color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Ver y validar</a>
       &nbsp; <a href="${links.linkedinProfile}" style="background:#0a66c2;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Agregar a LinkedIn</a></p>
    <p style="font-size:12px;color:#5b6170">Cualquier persona puede verificar su autenticidad escaneando el código QR o en ${url}</p>
  </div>`;
  // El nombre visible es el de la entidad; la dirección es la del buzón SMTP (debe coincidir para que el servidor acepte el envío).
  const fromAddress = process.env.MAIL_FROM_ADDRESS || process.env.SMTP_USER || entity.contact_email || 'no-reply@localhost';
  const from = `"${entity.name.replace(/"/g, '')}" <${fromAddress}>`;
  const info = await transport.sendMail({
    from, to, replyTo: entity.contact_email || undefined,
    subject: `Tu ${cert.type.toLowerCase()}: ${cert.course} — ${entity.name}`,
    text: `¡Felicidades, ${cert.recipient_name}! ${entity.name} te ha emitido el ${cert.type.toLowerCase()} "${cert.course}"${cert.hours > 0 ? ` (${hoursLabel(cert.hours)})` : ''}. Folio ${cert.code}. Verifícalo en ${url}`,
    html,
    attachments: [{ filename: `${cert.type}-${cert.code}.pdf`, content: pdf, contentType: 'application/pdf' }],
  });
  if (!smtpReady) {
    fs.mkdirSync(OUTBOX, { recursive: true });
    const file = path.join(OUTBOX, `${Date.now()}-${cert.code}.eml`);
    fs.writeFileSync(file, info.message);
    logEmail(cert.id, to, 'demo');
    return { mode: 'demo', file };
  }
  logEmail(cert.id, to, 'smtp');
  return { mode: 'smtp' };
}

// Envío agrupado: todos los documentos de una emisión en UN solo correo (p. ej. al coordinador del curso).
// Hasta 10 documentos van como PDF sueltos; más, en un ZIP. Si el ZIP pasa de 18 MB, solo van los enlaces.
async function sendBundle(certs, entity, to) {
  const { ZipWriter } = require('./zip');
  const safe = (s) => String(s).normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'documento';
  const files = [];
  for (const c of certs) files.push({ filename: `${safe(c.recipient_name)} - ${c.code}.pdf`, content: await renderPdf(c, entity), contentType: 'application/pdf' });
  let attachments = files, note = 'Adjuntamos cada documento en PDF.';
  if (files.length > 10) {
    const chunks = [];
    const zip = new ZipWriter({ write: (b) => (chunks.push(b), true), end() {} });
    for (const f of files) await zip.add(f.filename, f.content);
    await zip.finish();
    const buf = Buffer.concat(chunks);
    const course = certs[0].course;
    if (buf.length <= 18 * 1024 * 1024) {
      attachments = [{ filename: `${safe(course).slice(0, 50)}.zip`, content: buf, contentType: 'application/zip' }];
      note = 'Adjuntamos todos los documentos en un archivo ZIP (un PDF por persona).';
    } else {
      attachments = [];
      note = 'Son demasiados para adjuntarlos: descárgalos desde cada enlace o, en el panel de CertiAval, con «Descargar todos».';
    }
  }
  const C = entity.color || '#1f3a8a';
  const types = [...new Set(certs.map((c) => c.type.toLowerCase()))].map((t) => (certs.length > 1 ? (t.endsWith('a') || t.endsWith('o') ? `${t}s` : `${t}es`) : t)).join(' / ');
  const courses = [...new Set(certs.map((c) => c.course))];
  const rows = certs.map((c) => `<tr><td style="padding:6px 8px;border-bottom:1px solid #e3e5ea">${esc(c.recipient_name)}</td>
    <td style="padding:6px 8px;border-bottom:1px solid #e3e5ea"><a href="${certUrl(c.code)}?o=mail">${esc(c.code)}</a></td></tr>`).join('');
  const html = `<div style="font-family:Arial,sans-serif;max-width:620px;margin:auto;color:#1b1f2a">
    <h2 style="color:${C};margin-bottom:4px">${certs.length} ${esc(types)} de ${esc(entity.name)}</h2>
    <p>${esc(courses.join(' · '))}</p>
    <p>${esc(note)} Cada persona puede verificar el suyo con el código QR o en su enlace.</p>
    <table style="border-collapse:collapse;width:100%;font-size:14px"><thead><tr><th align="left" style="padding:6px 8px">Titular</th><th align="left" style="padding:6px 8px">Folio</th></tr></thead><tbody>${rows}</tbody></table>
  </div>`;
  const fromAddress = process.env.MAIL_FROM_ADDRESS || process.env.SMTP_USER || entity.contact_email || 'no-reply@localhost';
  const info = await transport.sendMail({
    from: `"${entity.name.replace(/"/g, '')}" <${fromAddress}>`, to, replyTo: entity.contact_email || undefined,
    subject: `${certs.length} ${types}: ${courses[0]}${courses.length > 1 ? ' y otros' : ''} — ${entity.name}`,
    text: `${certs.length} ${types} de ${entity.name}.\n\n${certs.map((c) => `${c.recipient_name}: ${certUrl(c.code)}`).join('\n')}\n\n${note}`,
    html, attachments,
  });
  const mode = smtpReady ? 'smtp' : 'demo';
  if (!smtpReady) {
    fs.mkdirSync(OUTBOX, { recursive: true });
    fs.writeFileSync(path.join(OUTBOX, `${Date.now()}-lote-${certs.length}.eml`), info.message);
  }
  for (const c of certs) logEmail(c.id, to, mode);
  return { mode };
}

// Aviso interno (p. ej. nueva solicitud de contratación). En modo demo se guarda en data/outbox.
async function sendNotice({ to, subject, text, replyTo }) {
  if (!to) return { mode: 'skip' };
  const fromAddress = process.env.MAIL_FROM_ADDRESS || process.env.SMTP_USER || 'no-reply@localhost';
  const info = await transport.sendMail({ from: `"CertiAval" <${fromAddress}>`, to, replyTo, subject, text });
  if (!smtpReady) {
    fs.mkdirSync(OUTBOX, { recursive: true });
    fs.writeFileSync(path.join(OUTBOX, `${Date.now()}-aviso.eml`), info.message);
    return { mode: 'demo' };
  }
  return { mode: 'smtp' };
}

module.exports = { sendCertificate, sendBundle, sendNotice, smtpReady };
