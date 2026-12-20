// Envío de certificados por correo. Si no hay SMTP configurado, guarda el correo como .eml en data/outbox (modo demo).
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const { renderPdf } = require('./pdf');
const { certUrl, isEmail } = require('./util');
const { certificateEmail, bundleEmail } = require('./mail-templates');
const { DATA_DIR, logEmail } = require('./db');

const OUTBOX = path.join(DATA_DIR, 'outbox');
const smtpReady = !!process.env.SMTP_HOST;

// Remitente: siempre «CertiAval» con la dirección del buzón de CertiAval (nombre y dominio coinciden, lo que ayuda
// contra el spam). La empresa emisora va en el asunto y en el cuerpo, y las respuestas le llegan a ella (Reply-To).
const MAIL_FROM = process.env.MAIL_FROM_ADDRESS || process.env.SMTP_USER || 'no-reply@localhost';
const fromFor = () => ({ name: 'CertiAval', address: MAIL_FROM });

// Solo direcciones ASCII simples: descarta comillas, <>, comentarios y caracteres Unicode que algunas librerías de
// correo reinterpretan como otro dominio.
function safeAddress(addr) {
  const a = String(addr || '').trim();
  if (!isEmail(a)) throw new Error(`Dirección de correo no válida: ${a.slice(0, 80)}`);
  return a;
}
const safeReplyTo = (addr) => { try { return addr ? safeAddress(addr) : undefined; } catch { return undefined; } };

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
  const mail = certificateEmail(cert, entity);
  const info = await transport.sendMail({
    from: fromFor(entity), to: safeAddress(to), replyTo: safeReplyTo(entity.contact_email),
    subject: mail.subject, text: mail.text, html: mail.html,
    headers: { 'Auto-Submitted': 'auto-generated', 'X-Entity-Ref-ID': cert.code },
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
  const types = [...new Set(certs.map((c) => c.type.toLowerCase()))].map((t) => (certs.length > 1 ? (t.endsWith('a') || t.endsWith('o') ? `${t}s` : `${t}es`) : t)).join(' / ');
  const courses = [...new Set(certs.map((c) => c.course))];
  const mail = bundleEmail(certs, entity, { types, courses, note });
  const info = await transport.sendMail({
    from: fromFor(entity), to: safeAddress(to), replyTo: safeReplyTo(entity.contact_email),
    subject: `${entity.name}: ${certs.length} ${types} ${certs.every((c) => /a$/i.test(c.type)) ? 'listas' : 'listos'} de ${courses[0]}${courses.length > 1 ? ' y otros' : ''}`,
    text: mail.text, html: mail.html, attachments, headers: { 'Auto-Submitted': 'auto-generated' },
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
  const info = await transport.sendMail({ from: fromFor(null), to: safeAddress(to), replyTo: safeReplyTo(replyTo), subject, text });
  if (!smtpReady) {
    fs.mkdirSync(OUTBOX, { recursive: true });
    fs.writeFileSync(path.join(OUTBOX, `${Date.now()}-aviso.eml`), info.message);
    return { mode: 'demo' };
  }
  return { mode: 'smtp' };
}

module.exports = { sendCertificate, sendBundle, sendNotice, smtpReady };
