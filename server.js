process.removeAllListeners('warning');
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { q, createEntity, updateEntity, saveClient, deleteClient, saveSigner, issueCertificate, setStatus, logEmail, verifySignature, LOGO_DIR } = require('./src/db');
const { renderPdf, qrPng } = require('./src/pdf');
const { sendCertificate, smtpReady } = require('./src/mailer');
const { BASE_URL } = require('./src/util');
const V = require('./src/views');
const { parseList, TEMPLATE_CSV, MAX_ROWS } = require('./src/importer');

const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.use('/logos', express.static(LOGO_DIR, { maxAge: '1h' }));

const normCode = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, '');
const flashFrom = (req) => (req.query.msg ? { ok: req.query.ok === '1', msg: String(req.query.msg).slice(0, 300) } : null);
const withMsg = (url, ok, msg) => `${url}?ok=${ok ? 1 : 0}&msg=${encodeURIComponent(msg)}`;

/* ---------- Público ---------- */

app.get('/', (req, res) => res.send(V.home(q.entities(), req.query.error)));
app.get('/entidades', (req, res) => res.send(V.registry(q.entities())));
app.get('/entidades/:slug', (req, res) => {
  const e = q.entityBySlug(String(req.params.slug).toLowerCase());
  if (!e) return res.status(404).send(V.notFound(req.params.slug));
  res.send(V.entityProfile(e, { stats: q.entityStats(e.id), programs: q.entityPrograms(e.id), clients: q.clients(e.id) }));
});
app.get('/verificar', (req, res) => {
  const code = normCode(req.query.folio);
  if (!code) return res.redirect('/');
  res.redirect(`/v/${encodeURIComponent(code)}`);
});

function loadCert(req, res, next) {
  const cert = q.certByCode(normCode(req.params.code));
  if (!cert) return res.status(404).send(V.notFound(req.params.code));
  req.cert = cert;
  req.entity = q.entity(cert.entity_id);
  req.valid = cert.status === 'valid' && req.entity.active && verifySignature(cert, req.entity);
  next();
}

app.get('/v/:code', loadCert, (req, res) => {
  res.send(V.certificatePage(req.cert, req.entity, {
    signatureOk: verifySignature(req.cert, req.entity), flash: flashFrom(req), smtpReady,
  }));
});

app.get('/v/:code/qr.png', loadCert, async (req, res) => {
  res.type('png').set('Cache-Control', 'public, max-age=86400').send(await qrPng(req.cert.code));
});

app.get('/v/:code/pdf', loadCert, async (req, res) => {
  if (!req.valid) return res.status(410).send(V.notFound(req.cert.code));
  const pdf = await renderPdf(req.cert, req.entity);
  const name = `${req.cert.type}-${req.cert.code}.pdf`;
  res.type('pdf').set('Content-Disposition', `${req.query.ver ? 'inline' : 'attachment'}; filename="${name}"`).send(pdf);
});

// Envío por correo: solo al titular o a la entidad emisora. Límite de 5 envíos por hora por folio.
const mailHits = new Map();
app.post('/v/:code/enviar', loadCert, async (req, res) => {
  const back = `/v/${encodeURIComponent(req.cert.code)}`;
  const email = String(req.body.email || '').trim().toLowerCase();
  const allowed = [req.cert.recipient_email, req.entity.contact_email].filter(Boolean).map((e) => e.toLowerCase());
  const now = Date.now();
  const hits = (mailHits.get(req.cert.code) || []).filter((t) => now - t < 3600e3);
  if (!req.valid) return res.redirect(withMsg(back, false, 'Este documento no es válido y no puede enviarse.'));
  if (hits.length >= 5) return res.redirect(withMsg(back, false, 'Se alcanzó el límite de envíos. Intenta en una hora.'));
  hits.push(now); mailHits.set(req.cert.code, hits);
  if (!allowed.includes(email)) {
    return res.redirect(withMsg(back, false, 'Ese correo no corresponde al titular ni a la entidad emisora.'));
  }
  try {
    const r = await sendCertificate(req.cert, req.entity, email);
    res.redirect(withMsg(back, true, r.mode === 'demo'
      ? `Modo demo: el correo para ${email} se guardó en data/outbox.` : `Enviado a ${email}.`));
  } catch (e) {
    console.error(e);
    res.redirect(withMsg(back, false, 'No se pudo enviar el correo. Intenta más tarde.'));
  }
});

// API JSON para integraciones (p. ej. otra plataforma que quiera validar un folio)
app.get('/api/verificar/:code', (req, res) => {
  const cert = q.certByCode(normCode(req.params.code));
  if (!cert) return res.status(404).json({ found: false });
  const entity = q.entity(cert.entity_id);
  const signatureOk = verifySignature(cert, entity);
  res.json({
    found: true, valid: cert.status === 'valid' && signatureOk && !!entity.active, status: cert.status, signatureOk,
    code: cert.code, type: cert.type, recipient: cert.recipient_name, course: cert.course, hours: cert.hours > 0 ? cert.hours : null,
    issuedAt: cert.issued_at, issuer: { name: entity.name, slug: entity.slug, website: entity.website },
    url: `${BASE_URL}/v/${cert.code}`,
  });
});

/* ---------- Administración (HTTP Basic) ---------- */

const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'cambiar-esta-clave';
const safeEq = (a, b) => {
  const x = crypto.createHash('sha256').update(a).digest(), y = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(x, y);
};
app.use('/admin', (req, res, next) => {
  const [type, token] = (req.headers.authorization || '').split(' ');
  if (type === 'Basic' && token) {
    const [u, ...p] = Buffer.from(token, 'base64').toString().split(':');
    if (safeEq(u, ADMIN_USER) && safeEq(p.join(':'), ADMIN_PASSWORD)) return next();
  }
  res.set('WWW-Authenticate', 'Basic realm="Panel de emision"').status(401).send('Acceso restringido');
});

app.get('/admin', (req, res) => {
  const search = String(req.query.q || '').slice(0, 100);
  res.send(V.adminDashboard(q.stats(), q.certs(search), search, flashFrom(req)));
});

app.get('/admin/emitir', (req, res) => res.send(V.adminIssue(q.activeEntities(), flashFrom(req), [], q.activeSigners())));

app.post('/admin/emitir', async (req, res) => {
  const b = req.body;
  const entity = q.entity(Number(b.entity_id));
  const hoursRaw = String(b.hours || '').trim();
  const hours = hoursRaw ? parseInt(hoursRaw, 10) : 0; // vacío = el programa no indica horas
  if (!entity || !entity.active) return res.send(V.adminIssue(q.activeEntities(), { ok: false, msg: 'Entidad no válida.' }, [], q.activeSigners()));
  if (!b.course) return res.send(V.adminIssue(q.activeEntities(), { ok: false, msg: 'El programa es obligatorio.' }, [], q.activeSigners()));
  if (hoursRaw && !(hours >= 1 && hours <= 5000)) return res.send(V.adminIssue(q.activeEntities(), { ok: false, msg: 'Las horas deben ser un número entre 1 y 5000, o déjalas vacías.' }, [], q.activeSigners()));
  const lines = String(b.recipients || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const people = [], bad = [];
  const seen = new Set();
  for (const l of lines) {
    const m = l.match(/^(.+?)[,;\t]\s*([^\s,;]+@[^\s,;]+\.[^\s,;]+)$/);
    if (!m) { bad.push(l); continue; }
    const email = m[2].toLowerCase();
    if (seen.has(email)) { bad.push(`${l} (correo repetido)`); continue; }
    seen.add(email); people.push({ name: m[1].trim(), email });
  }
  if (bad.length || !people.length) {
    return res.send(V.adminIssue(q.activeEntities(), { ok: false,
      msg: bad.length ? `Revisa ${bad.length} línea(s) (formato "Nombre, correo"): ${bad.slice(0, 10).join(' | ')}${bad.length > 10 ? ' …' : ''}` : 'Agrega al menos un titular.' }, [], q.activeSigners()));
  }
  if (people.length > MAX_ROWS) {
    return res.send(V.adminIssue(q.activeEntities(), { ok: false, msg: `Máximo ${MAX_ROWS} titulares por emisión.` }, [], q.activeSigners()));
  }
  const results = people.map((p) => issueCertificate({ entity_id: entity.id, type: b.type, recipient_name: p.name,
    recipient_email: p.email, course: b.course, hours, description: b.description, issued_at: b.issued_at, signer_ids: b.signer_ids }));
  // Los correos salen en segundo plano para que una lista grande no deje la página esperando
  if (b.send) queueEmails(results.map((c) => c.id));
  const msg = `Se emitieron ${results.length} documento(s).` + (b.send ? ` Los correos se están enviando en segundo plano; el avance se ve en el panel.` : '');
  res.send(V.adminIssue(q.activeEntities(), { ok: true, msg }, results.map((c) => ({ ...c, mail: b.send ? 'correo en cola' : '' })), q.activeSigners()));
});

// Cola de envío: un correo a la vez, con una pausa corta para no saturar el SMTP
const emailQueue = [];
let sending = false;
function queueEmails(ids) {
  emailQueue.push(...ids);
  if (sending) return;
  sending = true;
  (async () => {
    while (emailQueue.length) {
      const cert = q.cert(emailQueue.shift());
      if (!cert || cert.status !== 'valid') continue;
      const entity = q.entity(cert.entity_id);
      try { await sendCertificate(cert, entity, cert.recipient_email); }
      catch (e) { console.error('Correo fallido', cert.code, e.message); logEmail(cert.id, cert.recipient_email, 'error'); }
      await new Promise((r) => setTimeout(r, 400));
    }
    sending = false;
  })();
}

// Importar lista desde Excel/CSV: devuelve los titulares detectados para revisarlos antes de emitir
const listUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
app.post('/admin/importar', listUpload.single('lista'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Selecciona un archivo .xlsx o .csv' });
  if (!/\.(xlsx|csv|txt)$/i.test(req.file.originalname)) return res.status(400).json({ error: 'Formato no soportado. Usa Excel (.xlsx) o CSV.' });
  try { res.json(await parseList(req.file.buffer, req.file.originalname)); }
  catch (e) { console.error(e); res.status(400).json({ error: 'No se pudo leer el archivo. ¿Es un Excel (.xlsx) o CSV válido?' }); }
});
app.get('/admin/plantilla.csv', (req, res) => {
  res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="plantilla-titulares.csv"').send(TEMPLATE_CSV);
});
app.get('/admin/plantilla.xlsx', (req, res) => res.download(path.join(__dirname, 'assets', 'plantilla-titulares.xlsx')));

app.post('/admin/certificados/:id/revocar', (req, res) => {
  setStatus(Number(req.params.id), 'revoked', req.body.reason);
  res.redirect(withMsg('/admin', true, 'Documento revocado.'));
});
app.post('/admin/certificados/:id/reactivar', (req, res) => {
  setStatus(Number(req.params.id), 'valid');
  res.redirect(withMsg('/admin', true, 'Documento reactivado.'));
});
app.post('/admin/certificados/:id/enviar', async (req, res) => {
  const cert = q.cert(Number(req.params.id));
  if (!cert || cert.status !== 'valid') return res.redirect(withMsg('/admin', false, 'No se puede enviar.'));
  try {
    const r = await sendCertificate(cert, q.entity(cert.entity_id), cert.recipient_email);
    res.redirect(withMsg('/admin', true, r.mode === 'demo' ? `Modo demo: correo guardado en data/outbox (${cert.recipient_email}).` : `Enviado a ${cert.recipient_email}.`));
  } catch (e) {
    console.error(e);
    res.redirect(withMsg('/admin', false, 'Falló el envío del correo.'));
  }
});

const upload = multer({
  storage: multer.diskStorage({
    destination: LOGO_DIR,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${file.mimetype === 'image/png' ? '.png' : '.jpg'}`),
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, ['image/png', 'image/jpeg'].includes(file.mimetype)),
});

const uploadFiles = upload.fields([{ name: 'logo', maxCount: 1 }, { name: 'signature', maxCount: 1 }]);
const SIGNATURE_MODES = ['generated', 'image', 'none'];
const SIGNATURE_FONT_KEYS = ['great-vibes', 'dancing-script', 'allura'];

// Acepta el ID (12345678) o una URL que lo contenga (linkedin.com/company/12345678/admin). Una URL con
// nombre (linkedin.com/company/mi-empresa) no trae el ID, así que se descarta y LinkedIn usa el nombre de la entidad.
function linkedinId(v) {
  const m = String(v || '').match(/(?:^|company\/)(\d{3,})(?:\/|$)/);
  return m ? m[1] : null;
}

function entityFields(b, files = {}) {
  const e = {
    name: b.name?.trim(), prefix: b.prefix?.trim().toUpperCase(), legal_name: b.legal_name || null, website: b.website || null,
    contact_email: (b.contact_email || '').toLowerCase() || null, color: b.color,
    city: b.city || null, linkedin_org_id: linkedinId(b.linkedin_org_id), active: b.active ? 1 : 0,
    tagline: String(b.tagline || '').trim().slice(0, 80) || null, about: String(b.about || '').trim().slice(0, 1200) || null,
    linkedin_url: String(b.linkedin_url || '').trim() || null,
    accent_color: /^#[0-9a-f]{6}$/i.test(b.accent_color || '') ? b.accent_color : null,
  };
  if (files.logo) e.logo_file = files.logo[0].filename;
  return e;
}

app.get('/admin/entidades', (req, res) => {
  const entities = q.entities();
  const signersByEntity = Object.fromEntries(entities.map((e) => [e.id, q.signers(e.id)]));
  const clientsByEntity = Object.fromEntries(entities.map((e) => [e.id, q.clients(e.id)]));
  res.send(V.adminEntities(entities, flashFrom(req), signersByEntity, clientsByEntity));
});

// Empresas con las que trabaja la entidad (carrusel del perfil público)
const clientUpload = multer({
  storage: multer.diskStorage({
    destination: LOGO_DIR,
    filename: (req, file, cb) => cb(null, `cliente-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${{ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[file.mimetype]}`),
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, ['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype)),
});
app.post('/admin/entidades/:id/clientes', clientUpload.single('logo'), (req, res) => {
  const entity = q.entity(Number(req.params.id));
  const name = String(req.body.name || '').trim().slice(0, 80);
  if (!entity || !name) return res.redirect(withMsg('/admin/entidades', false, 'La empresa necesita nombre.'));
  saveClient(entity.id, { name, website: String(req.body.website || '').trim() || null, logo_file: req.file ? req.file.filename : null });
  res.redirect(withMsg('/admin/entidades', true, `${name} agregada al perfil de ${entity.name}.`));
});
app.post('/admin/clientes/:id/borrar', (req, res) => {
  const c = q.client(Number(req.params.id));
  if (c) deleteClient(c.id);
  res.redirect(withMsg('/admin/entidades', true, c ? `${c.name} se quitó del perfil.` : 'No encontrada.'));
});

function signerFields(b, files = {}) {
  const s = {
    signer_name: String(b.signer_name || '').trim(), signer_title: String(b.signer_title || '').trim() || null,
    signature_mode: SIGNATURE_MODES.includes(b.signature_mode) ? b.signature_mode : 'generated',
    signature_font: SIGNATURE_FONT_KEYS.includes(b.signature_font) ? b.signature_font : 'great-vibes',
    is_default: b.is_default ? 1 : 0, active: b.active ? 1 : 0,
  };
  if (files.signature) s.signature_file = files.signature[0].filename;
  return s;
}
app.post('/admin/entidades/:id/firmantes', uploadFiles, (req, res) => {
  const entity = q.entity(Number(req.params.id));
  const s = signerFields(req.body, req.files);
  if (!entity || !s.signer_name) return res.redirect(withMsg('/admin/entidades', false, 'El firmante necesita nombre.'));
  saveSigner(null, entity.id, s);
  res.redirect(withMsg('/admin/entidades', true, `Firmante ${s.signer_name} agregado a ${entity.name}.`));
});
app.post('/admin/firmantes/:id', uploadFiles, (req, res) => {
  const cur = q.signer(Number(req.params.id));
  const s = signerFields(req.body, req.files);
  if (!cur || !s.signer_name) return res.redirect(withMsg('/admin/entidades', false, 'El firmante necesita nombre.'));
  saveSigner(cur.id, cur.entity_id, s);
  res.redirect(withMsg('/admin/entidades', true, `Firmante ${s.signer_name} actualizado.`));
});
app.post('/admin/entidades', uploadFiles, (req, res) => {
  const slug = String(req.body.slug || '').trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(slug) || q.entityBySlug(slug)) return res.redirect(withMsg('/admin/entidades', false, 'Identificador inválido o repetido.'));
  createEntity({ slug, ...entityFields(req.body, req.files) });
  res.redirect(withMsg('/admin/entidades', true, 'Entidad registrada.'));
});
app.post('/admin/entidades/:id', uploadFiles, (req, res) => {
  if (!q.entity(Number(req.params.id))) return res.redirect('/admin/entidades');
  updateEntity(Number(req.params.id), entityFields(req.body, req.files));
  res.redirect(withMsg('/admin/entidades', true, 'Cambios guardados.'));
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Error interno');
});

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`Plataforma de certificados en ${BASE_URL}`);
  if (!process.env.ADMIN_PASSWORD) console.warn('⚠ Usando la clave de administrador por defecto. Define ADMIN_PASSWORD.');
  if (!smtpReady) console.warn('ℹ Sin SMTP: los correos se guardan en data/outbox (modo demo).');
});
