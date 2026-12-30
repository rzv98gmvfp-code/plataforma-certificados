process.removeAllListeners('warning');
const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const D = require('./src/db');
const { isTemplate, isNameFont, cleanLead, DEFAULT_LEAD, cleanIntro, DEFAULT_INTRO, BODY_MAX } = require('./src/templates');
// Texto antes del programa: vacío o igual al de siempre se guarda como null
const leadOrNull = (t) => { const v = cleanLead(t); return v && v !== DEFAULT_LEAD ? v : null; };
const introOrNull = (t) => { const v = cleanIntro(t); return v && v !== DEFAULT_INTRO ? v : null; };
const { q, createEntity, updateEntity, saveClient, deleteClient, saveSigner, issueCertificate, setStatus, logEmail, verifySignature, LOGO_DIR } = D;
const A = require('./src/auth');
const { renderPdf, renderPdfMany, qrPng } = require('./src/pdf');
const { ZipWriter } = require('./src/zip');
const { sendCertificate, sendBundle, sendNotice, smtpReady } = require('./src/mailer');
const dlocal = require('./src/dlocal');
const { BASE_URL, SIGNATURE_FONTS, SIGNATURE_COLORS, isEmail } = require('./src/util');
const V = require('./src/views');
const { parseList, TEMPLATE_CSV, MAX_ROWS } = require('./src/importer');

const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.use('/logos', express.static(LOGO_DIR, { maxAge: '1h' }));

// Acepta el folio tal cual, con espacios o pegado como enlace (…/v/FOLIO); corrige O→0 e I/L→1 en el año
const normCode = (s) => {
  let t = String(s || '').trim();
  const m = t.match(/\/v\/([^/?#\s]+)/i);
  if (m) { try { t = decodeURIComponent(m[1]); } catch { t = m[1]; } }
  const parts = t.toUpperCase().replace(/\s+/g, '').split('-');
  if (parts.length === 3 && /^[\dOIL]{4}$/.test(parts[1])) parts[1] = parts[1].replace(/O/g, '0').replace(/[IL]/g, '1');
  return parts.join('-');
};
const flashFrom = (req) => (req.query.msg ? { ok: req.query.ok === '1', msg: String(req.query.msg).slice(0, 300) } : null);
const withMsg = (url, ok, msg) => `${url}${url.includes("?") ? "&" : "?"}ok=${ok ? 1 : 0}&msg=${encodeURIComponent(msg)}`;

/* ---------- Público ---------- */

// Usuario de la sesión disponible en todas las vistas (para el menú)
app.set('trust proxy', 1);
app.use((req, res, next) => { req.user = A.currentUser(req); V.setViewer(req.user); next(); });
app.use((req, res, next) => { require('./src/layout').setPath(req.path); next(); });

// Buscadores: qué pueden recorrer y qué páginas públicas existen
app.get('/robots.txt', (req, res) => res.type('text/plain').send(`User-agent: *
Allow: /
Disallow: /admin
Disallow: /entrar
Disallow: /pagos/
Sitemap: ${BASE_URL}/sitemap.xml
`));
app.get('/sitemap.xml', (req, res) => {
  const pages = ['/', '/verificar', '/planes', '/contratar', '/privacidad', '/terminos',
    ...q.entities().filter((e) => e.active).map((e) => `/entidades/${e.slug}`)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((p) => `  <url><loc>${BASE_URL}${encodeURI(p)}</loc></url>`).join('\n')}
</urlset>`);
});

app.get('/', (req, res) => res.send(V.landing({ entities: q.entities().filter((e) => e.active), stats: q.publicStats(), plans: q.activePlans() })));
app.get('/planes', (req, res) => res.send(V.pricing(q.activePlans())));
app.get('/privacidad', (req, res) => res.send(V.privacy(D.getSettings())));
app.get('/aviso-de-privacidad', (req, res) => res.redirect(301, '/privacidad'));
app.get('/terminos', (req, res) => res.send(V.terms(D.getSettings(), q.activePlans())));

// Solicitud de contratación: guarda la solicitud y avisa por correo al contacto de la plataforma
const leadHits = new Map();
app.get('/contratar', (req, res) => res.send(V.contact(q.activePlans(), { plan_id: Number(req.query.plan) || '' })));
app.post('/contratar', async (req, res) => {
  const b = req.body;
  const form = { name: String(b.name || '').trim().slice(0, 120), company: String(b.company || '').trim().slice(0, 120),
    email: String(b.email || '').trim().toLowerCase().slice(0, 160), phone: String(b.phone || '').trim().slice(0, 40),
    plan_id: q.plan(Number(b.plan_id)) ? Number(b.plan_id) : null, message: String(b.message || '').trim().slice(0, 2000) };
  const plans = q.activePlans();
  if (b.website_url) return res.send(V.contact(plans, {}, { ok: true, msg: 'Gracias, te contactaremos pronto.' })); // trampa para bots
  const now = Date.now(); const hits = (leadHits.get(req.ip) || []).filter((t) => now - t < 3600e3);
  if (hits.length >= 5) return res.status(429).send(V.contact(plans, form, { ok: false, msg: 'Demasiadas solicitudes. Intenta en una hora.' }));
  if (!form.name || !isEmail(form.email)) return res.send(V.contact(plans, form, { ok: false, msg: 'Escribe tu nombre y un correo válido.' }));
  if (!b.consent) return res.send(V.contact(plans, form, { ok: false, msg: 'Necesitamos tu consentimiento con el aviso de privacidad para contactarte.' }));
  hits.push(now); leadHits.set(req.ip, hits);
  const lead = D.saveLead(form);
  const plan = form.plan_id ? q.plan(form.plan_id) : null;
  const st = D.getSettings();
  sendNotice({ to: st.contact_email, replyTo: form.email, subject: `Nueva solicitud CertiAval: ${form.company || form.name}${plan ? ` (${plan.name})` : ''}`,
    text: `Nombre: ${form.name}\nEmpresa: ${form.company}\nCorreo: ${form.email}\nTeléfono: ${form.phone}\nPlan: ${plan ? plan.name : '—'}\n\n${form.message}\n\nVer en el panel: ${BASE_URL}/admin/solicitudes` })
    .catch((e) => console.error('Aviso de solicitud', lead.id, e.message));
  res.send(V.contact(plans, {}, { ok: true, msg: 'Recibimos tu solicitud. Te contactaremos pronto.' }));
});

// Inicio de sesión
app.get('/entrar', (req, res) => (req.user ? res.redirect('/admin') : res.send(V.login({ next: req.query.next }))));
app.post('/entrar', (req, res) => {
  const next = /^\/admin(\/|$|\?)/.test(String(req.body.next || '')) ? req.body.next : '/admin';
  if (A.tooManyAttempts(req.ip)) return res.status(429).send(V.login({ next, error: 'Demasiados intentos. Espera 15 minutos.' }));
  const u = A.login(req.body.email, String(req.body.password || ''));
  if (!u) { A.failedAttempt(req.ip); return res.status(401).send(V.login({ next, email: req.body.email, error: 'Correo o contraseña incorrectos.' })); }
  A.setSession(res, u);
  res.redirect(next);
});
app.post('/salir', (req, res) => { A.clearSession(res); res.redirect('/'); });

// El listado público de empresas se retiró por confidencialidad; solo se muestran en la portada
app.get('/entidades', (req, res) => res.redirect(301, '/#empresas'));
app.get('/entidades/:slug', (req, res) => {
  const e = q.entityBySlug(String(req.params.slug).toLowerCase());
  if (!e) return res.status(404).send(V.notFound(req.params.slug, { kind: 'entity' }));
  res.send(V.entityProfile(e, { stats: q.entityStats(e.id), programs: q.entityPrograms(e.id), clients: q.clients(e.id) }));
});
app.get('/verificar', (req, res) => {
  const code = normCode(req.query.folio);
  if (!code) return res.send(V.verifyPage());
  res.redirect(`/v/${encodeURIComponent(code)}`);
});

/* Consultas: se cuenta quién abre, descarga o valida un documento. No cuenta a quien tiene sesión iniciada
   (el equipo revisando sus propios documentos) ni a robots. La IP no se guarda: solo una huella diaria anónima. */
const BOT_UA = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|skype|embedly|headless|curl|wget|python|axios|node-fetch|go-http|monitor|uptime|lighthouse/i;
function visitSource(req) {
  const o = String(req.query.o || '');
  if (['qr', 'mail', 'li'].includes(o)) return o === 'li' ? 'linkedin' : o;
  let host = '';
  try { host = new URL(req.get('referer') || '').host.toLowerCase(); } catch { /* sin referencia */ }
  if (!host) return 'directo';
  if (host === req.get('host')) return 'sitio';
  if (/linkedin|lnkd/.test(host)) return 'linkedin';
  if (/google|bing|duckduckgo|yahoo|ecosia|brave/.test(host)) return 'buscador';
  if (/facebook|fb\.|instagram|whatsapp|wa\.me|t\.co$|twitter|x\.com|telegram/.test(host)) return 'redes';
  if (/mail|outlook|live\.com/.test(host)) return 'mail';
  return 'otro';
}
function trackVisit(req, kind, cert = null, code = null) {
  try {
    if (req.user || req.method !== 'GET' || BOT_UA.test(req.get('user-agent') || '')) return;
    const day = new Date().toISOString().slice(0, 10);
    const visitor = crypto.createHash('sha256').update(`${process.env.CERT_SECRET || ''}|${day}|${req.ip}|${req.get('user-agent') || ''}`).digest('hex').slice(0, 16);
    D.logVisit({ cert_id: cert ? cert.id : null, entity_id: cert ? cert.entity_id : null, code: cert ? cert.code : code, kind, source: visitSource(req), visitor });
  } catch (e) { console.error('No se registró la consulta', e.message); }
}

function loadCert(req, res, next) {
  const cert = q.certByCode(normCode(req.params.code));
  if (!cert) { if (!req.path.endsWith('qr.png')) trackVisit(req, 'notfound', null, normCode(req.params.code)); return res.status(404).send(V.notFound(req.params.code)); }
  req.cert = cert;
  req.entity = q.entity(cert.entity_id);
  req.valid = cert.status === 'valid' && req.entity.active && verifySignature(cert, req.entity);
  next();
}

app.get('/v/:code', loadCert, (req, res) => {
  trackVisit(req, 'view', req.cert);
  res.send(V.certificatePage(req.cert, req.entity, {
    signatureOk: verifySignature(req.cert, req.entity), flash: flashFrom(req), smtpReady,
  }));
});

app.get('/v/:code/qr.png', loadCert, async (req, res) => {
  res.type('png').set('Cache-Control', 'public, max-age=86400').send(await qrPng(req.cert.code));
});

app.get('/v/:code/pdf', loadCert, async (req, res) => {
  if (!req.valid) return res.status(410).send(V.notFound(req.cert.code));
  trackVisit(req, 'pdf', req.cert);
  const pdf = await renderPdf(req.cert, req.entity);
  const name = `${req.cert.type}-${req.cert.code}.pdf`;
  res.type('pdf').set('X-Robots-Tag', 'noindex').set('Content-Disposition', `${req.query.ver ? 'inline' : 'attachment'}; filename="${name}"`).send(pdf);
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
  if (!cert) { trackVisit(req, 'notfound', null, normCode(req.params.code)); return res.status(404).json({ found: false }); }
  trackVisit(req, 'api', cert);
  const entity = q.entity(cert.entity_id);
  const signatureOk = verifySignature(cert, entity);
  res.json({
    found: true, valid: cert.status === 'valid' && signatureOk && !!entity.active, status: cert.status, signatureOk,
    code: cert.code, type: cert.type, recipient: cert.recipient_name, course: cert.course, hours: cert.hours > 0 ? cert.hours : null,
    issuedAt: cert.issued_at, issuer: { name: entity.name, slug: entity.slug, website: entity.website },
    url: `${BASE_URL}/v/${cert.code}`,
  });
});

/* ---------- Panel (con inicio de sesión) ----------
   admin  = control total de la plataforma.
   entity = cuenta de una empresa: todo lo de su empresa (emitir, carga masiva, firmantes, perfil, clientes, equipo). */

// Protección CSRF básica: la cookie es SameSite=Lax y además se exige que los POST vengan del mismo sitio
app.use('/admin', (req, res, next) => {
  if (!req.user) return res.redirect(`/entrar?next=${encodeURIComponent(req.originalUrl)}`);
  if (req.method === 'POST') {
    const origin = req.headers.origin || req.headers.referer || '';
    if (origin && new URL(origin).host !== req.headers.host) return res.status(403).send('Origen no permitido');
  }
  req.isAdmin = req.user.role === 'admin';
  next();
});
const adminOnly = (req, res, next) => (req.isAdmin ? next() : res.status(403).send(V.forbidden()));
// La empresa a la que el usuario puede tocar (o cualquiera, si es admin)
const canEntity = (req, entityId) => req.isAdmin || Number(entityId) === Number(req.user.entity_id);
const myEntities = (req) => (req.isAdmin ? q.activeEntities() : [q.entity(req.user.entity_id)].filter((e) => e && e.active));
const mySigners = (req) => q.activeSigners().filter((s) => canEntity(req, s.entity_id));
const loadOwnCert = (req, res, next) => {
  const c = q.cert(Number(req.params.id));
  if (!c || !canEntity(req, c.entity_id)) return res.redirect(withMsg('/admin', false, 'Documento no encontrado.'));
  req.cert = c; next();
};

app.get('/admin', (req, res) => {
  const search = String(req.query.q || '').slice(0, 100);
  const own = req.isAdmin ? null : q.entity(req.user.entity_id);
  res.send(V.adminDashboard({
    stats: q.stats(own ? own.id : null), certs: own ? q.certsFor(own.id, search) : q.certs(search), search, flash: flashFrom(req),
    usage: own ? D.usage(own) : null, entity: own, newLeads: req.isAdmin ? q.newLeads() : 0,
    usageAll: req.isAdmin ? q.entities().map((e) => ({ e, u: D.usage(e) })) : null,
    visits30: D.visitCount(own ? own.id : null, 30),
  }));
});

// Tablero de consultas: el administrador ve todas (o filtra por empresa); una empresa, solo las suyas
app.get('/admin/consultas', (req, res) => {
  const days = [7, 30, 90, 365].includes(Number(req.query.dias)) ? Number(req.query.dias) : 30;
  let entityId = req.isAdmin ? Number(req.query.entidad) || null : req.user.entity_id;
  if (entityId && !q.entity(entityId)) entityId = null;
  res.send(V.adminVisits({ stats: D.visitStats(entityId, days), days, entities: req.isAdmin ? q.entities() : [], entityId,
    isAdmin: req.isAdmin, entity: entityId ? q.entity(entityId) : null }));
});

// Exportar documentos a CSV (Excel lo abre directamente)
app.get('/admin/exportar.csv', (req, res) => {
  const rows = req.isAdmin ? q.certs('') : q.certsFor(req.user.entity_id, '');
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Folio,Tipo,Titular,Correo,Programa,Horas,Emisor,Fecha,Estado,Enlace']
    .concat(rows.map((c) => [c.code, c.type, c.recipient_name, c.recipient_email, c.course, c.hours || '', c.entity_name, c.issued_at,
      c.status === 'valid' ? 'Vigente' : 'Revocado', `${BASE_URL}/v/${c.code}`].map(cell).join(','))).join('\r\n');
  res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="documentos-certiaval.csv"').send('\ufeff' + csv);
});

// Descarga masiva: ZIP con un PDF por persona, o un solo PDF con todos para imprimir.
// Se puede pedir por selección (ids) o por todos los resultados de una búsqueda. Solo documentos vigentes.
const MAX_DOWNLOAD = 500;
let activeDownloads = 0;
const fileSafe = (s, max = 80) => String(s || '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) || 'documento';
function downloadSet(req) {
  const b = req.body;
  let ids;
  if (b.scope === 'busqueda') {
    const search = String(b.q || '').slice(0, 100);
    ids = (req.isAdmin ? q.certs(search) : q.certsFor(req.user.entity_id, search)).map((c) => c.id);
  } else {
    ids = [].concat(b.ids || []).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  }
  const entities = new Map();
  const items = [];
  let skipped = 0;
  for (const id of [...new Set(ids)].sort((a, b) => a - b)) {
    const cert = q.cert(id);
    if (!cert || !canEntity(req, cert.entity_id)) continue;
    if (!entities.has(cert.entity_id)) entities.set(cert.entity_id, q.entity(cert.entity_id));
    const entity = entities.get(cert.entity_id);
    if (cert.status !== 'valid' || !entity || !entity.active || !verifySignature(cert, entity)) { skipped++; continue; }
    items.push({ cert, entity });
  }
  return { items, skipped, entities };
}
app.post('/admin/descargar', async (req, res) => {
  const back = String(req.body.back || '').startsWith('/admin') ? String(req.body.back) : '/admin';
  const { items, skipped, entities } = downloadSet(req);
  if (!items.length) {
    return res.redirect(withMsg(back, false, skipped ? 'Los documentos elegidos están revocados o no son válidos; no hay nada que descargar.' : 'Elige al menos un documento para descargar.'));
  }
  if (items.length > MAX_DOWNLOAD) {
    return res.redirect(withMsg(back, false, `Puedes descargar hasta ${MAX_DOWNLOAD} documentos a la vez y elegiste ${items.length}. Usa la búsqueda para dividirlos (por ejemplo, por programa).`));
  }
  if (activeDownloads >= 2) return res.redirect(withMsg(back, false, 'Hay otra descarga grande en curso. Intenta de nuevo en un minuto.'));
  activeDownloads++;
  const courses = new Set(items.map((i) => i.cert.course));
  const base = fileSafe(courses.size === 1 ? [...courses][0] : `documentos-${new Date().toISOString().slice(0, 10)}`, 60);
  const asPdf = req.body.formato === 'pdf';
  const filename = `${base}.${asPdf ? 'pdf' : 'zip'}`;
  res.set({
    'Content-Type': asPdf ? 'application/pdf' : 'application/zip',
    'Content-Disposition': `attachment; filename="${filename.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '')}"`,
    'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no',
  });
  // La página detecta esta cookie para saber que la descarga ya empezó
  const token = String(req.body.token || '');
  if (/^[a-z0-9]{6,40}$/i.test(token)) res.append('Set-Cookie', `dl_token=${token}; Path=/; Max-Age=120; SameSite=Lax`);
  try {
    if (asPdf) {
      await renderPdfMany(items, res, base);
    } else {
      const zip = new ZipWriter(res);
      const folders = entities.size > 1; // varias empresas: una carpeta por empresa
      for (const { cert, entity } of items) {
        if (res.destroyed) break;
        const pdf = await renderPdf(cert, entity);
        await zip.add(`${folders ? fileSafe(entity.name, 40) + '/' : ''}${fileSafe(cert.recipient_name)} - ${cert.code}.pdf`, pdf);
      }
      const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const index = ['Folio,Tipo,Titular,Correo,Programa,Horas,Emisor,Fecha,Enlace de verificación,Archivo']
        .concat(items.map(({ cert: c, entity: e }) => [c.code, c.type, c.recipient_name, c.recipient_email, c.course, c.hours || '', e.name, c.issued_at,
          `${BASE_URL}/v/${c.code}`, `${fileSafe(c.recipient_name)} - ${c.code}.pdf`].map(cell).join(','))).join('\r\n');
      await zip.add('indice.csv', Buffer.from('\ufeff' + index, 'utf8'));
      await zip.finish();
    }
  } catch (e) {
    console.error('Descarga masiva fallida', e);
    res.destroy(e);
  } finally {
    activeDownloads--;
  }
});

const issueView = (req, flash, results = []) => V.adminIssue(myEntities(req), flash, results, mySigners(req));
app.get('/admin/emitir', (req, res) => res.send(issueView(req, flashFrom(req))));
// Galería de plantillas de otra empresa (al cambiar la entidad en el formulario de emisión)
app.get('/admin/plantillas', (req, res) => {
  const entity = q.entity(Number(req.query.entity));
  if (!entity || !canEntity(req, entity.id)) return res.status(404).end();
  res.send(V.galleryFor(entity, String(req.query.sel || '')));
});

app.post('/admin/emitir', async (req, res) => {
  const b = req.body;
  const entity = q.entity(Number(b.entity_id));
  const hoursRaw = String(b.hours || '').trim();
  const hours = hoursRaw ? parseInt(hoursRaw, 10) : 0; // vacío = el programa no indica horas
  const fail = (msg) => res.send(issueView(req, { ok: false, msg }));
  if (!entity || !entity.active || !canEntity(req, entity.id)) return fail('Entidad no válida.');
  if (!b.course) return fail('El programa es obligatorio.');
  if (hoursRaw && !(hours >= 1 && hours <= 5000)) return fail('Las horas deben ser un número entre 1 y 5000, o déjalas vacías.');
  // Un titular por línea o separados por «|». Cada uno puede traer su correo («Nombre, correo») o solo el nombre.
  // Envío: each = un correo a cada titular; one = todos juntos en UN correo al «Correo de envío»; none = no enviar.
  const delivery = ['each', 'one', 'none'].includes(b.delivery) ? b.delivery : (b.send ? 'each' : 'none');
  const lines = String(b.recipients || '').split(/\r?\n|\|/).map((l) => l.trim()).filter(Boolean);
  const sendTo = String(b.send_to || '').trim().toLowerCase();
  const EMAIL = { test: isEmail };
  if (sendTo && !EMAIL.test(sendTo)) return fail(`El correo de envío «${sendTo}» no es válido.`);
  if (delivery === 'one' && !sendTo) return fail('Elegiste enviar todos los documentos juntos: escribe el «Correo de envío».');
  const people = [], bad = [], noEmail = [];
  const seen = new Set();
  for (const l of lines) {
    const m = l.match(/^(.+?)[,;\t]\s*([^\s,;]+@[^\s,;]+\.[^\s,;]+)$/);
    let name, email;
    if (m && isEmail(m[2])) { name = m[1].trim(); email = m[2].toLowerCase(); }
    else if (m) { bad.push(`${l} (correo no válido)`); continue; }
    else if (!l.includes('@') && /\p{L}/u.test(l)) {
      name = l.replace(/[,;\t]+$/, '').trim();
      email = sendTo; // sin correo propio: el de envío (o vacío si no se envía nada)
      if (!email && delivery === 'each') { noEmail.push(name); continue; }
    } else { bad.push(l); continue; }
    // Con un correo propio no se repite el correo; sin él (o con el compartido), no se repite el nombre
    const key = m ? `e:${email}` : `n:${name.toLowerCase()}`;
    if (seen.has(key)) { bad.push(`${l} (${key.startsWith('n:') ? 'nombre' : 'correo'} repetido)`); continue; }
    seen.add(key); people.push({ name, email });
  }
  if (noEmail.length) {
    return fail(`${noEmail.length} titular(es) no tienen correo. Escribe un «Correo de envío», elige «Todos juntos a un solo correo» o «No enviar», o usa el formato "Nombre, correo".`);
  }
  if (bad.length || !people.length) {
    return fail(bad.length ? `Revisa ${bad.length} titular(es) (formato "Nombre" o "Nombre, correo"): ${bad.slice(0, 10).join(' | ')}${bad.length > 10 ? ' …' : ''}` : 'Agrega al menos un titular.');
  }
  if (people.length > MAX_ROWS) return fail(`Máximo ${MAX_ROWS} titulares por emisión.`);
  // Límites del plan (solo para cuentas de empresa; el administrador puede emitir siempre)
  if (!req.isAdmin) {
    const u = D.usage(entity);
    if (u.expired) return fail('Tu plan venció. Renueva para seguir emitiendo; tus documentos ya emitidos siguen siendo válidos.');
    if (u.limit && people.length > u.remaining) {
      return fail(`Tu plan ${u.plan.name} permite ${u.limit} documentos por ${u.plan.period}. Te quedan ${u.remaining} y estás emitiendo ${people.length}.`);
    }
  }
  const template = isTemplate(b.template) ? b.template : (entity.default_template || null);
  const name_font = isNameFont(b.name_font) ? b.name_font : null; // vacío = la letra de la plantilla
  const lead_text = leadOrNull(b.lead_text);
  const intro_text = introOrNull(b.intro_text);
  const description = String(b.description || '').slice(0, BODY_MAX);
  const results = people.map((p) => issueCertificate({ entity_id: entity.id, type: b.type, recipient_name: p.name,
    recipient_email: p.email, course: b.course, hours, description, issued_at: b.issued_at, signer_ids: b.signer_ids, template, name_font, lead_text, intro_text }));
  if (template) D.setDefaultTemplate(entity.id, template); // la próxima emisión propone el mismo diseño
  if (b.name_font !== undefined) D.setDefaultNameFont(entity.id, name_font); // y la misma letra para el nombre
  if (b.lead_text !== undefined) D.setDefaultLeadText(entity.id, lead_text); // y el mismo texto antes del programa
  if (b.intro_text !== undefined) D.setDefaultIntroText(entity.id, intro_text); // y la misma frase antes del nombre
  // Los correos salen en segundo plano para que una lista grande no deje la página esperando
  if (delivery === 'each') queueEmails(results.map((c) => c.id));
  if (delivery === 'one') {
    sendBundle(results, entity, sendTo).catch((e) => { console.error('Correo agrupado fallido', e.message); results.forEach((c) => logEmail(c.id, sendTo, 'error')); });
  }
  const msg = `Se emitieron ${results.length} documento(s).` + (delivery === 'each' ? ' Los correos se están enviando en segundo plano; el avance se ve en el panel.'
    : delivery === 'one' ? ` Todos van juntos en un solo correo a ${sendTo}.` : ' No se enviaron por correo: puedes descargarlos aquí abajo.');
  res.send(issueView(req, { ok: true, msg, issued: true }, results.map((c) => ({ ...c, mail: delivery === 'each' ? 'correo en cola' : '' }))));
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

app.post('/admin/certificados/:id/revocar', loadOwnCert, (req, res) => {
  setStatus(req.cert.id, 'revoked', req.body.reason);
  res.redirect(withMsg('/admin', true, 'Documento revocado.'));
});
app.post('/admin/certificados/:id/reactivar', loadOwnCert, (req, res) => {
  setStatus(req.cert.id, 'valid');
  res.redirect(withMsg('/admin', true, 'Documento reactivado.'));
});
app.post('/admin/certificados/:id/enviar', loadOwnCert, async (req, res) => {
  const cert = req.cert;
  if (cert.status !== 'valid') return res.redirect(withMsg('/admin', false, 'No se puede enviar.'));
  if (!cert.recipient_email) return res.redirect(withMsg(`/admin/certificados/${cert.id}`, false, 'Este documento no tiene correo. Agrégalo aquí y luego envíalo.'));
  try {
    const r = await sendCertificate(cert, q.entity(cert.entity_id), cert.recipient_email);
    res.redirect(withMsg('/admin', true, r.mode === 'demo' ? `Modo demo: correo guardado en data/outbox (${cert.recipient_email}).` : `Enviado a ${cert.recipient_email}.`));
  } catch (e) {
    console.error(e);
    res.redirect(withMsg('/admin', false, 'Falló el envío del correo.'));
  }
});
// Corregir un documento (nombre mal escrito, correo, horas…). El folio y el QR se conservan.
app.get('/admin/certificados/:id', loadOwnCert, (req, res) => res.send(V.adminCertEdit(req.cert, q.entity(req.cert.entity_id), flashFrom(req), req.isAdmin)));
app.post('/admin/certificados/:id', loadOwnCert, (req, res) => {
  const b = req.body;
  const back = `/admin/certificados/${req.cert.id}`;
  const hoursRaw = String(b.hours || '').trim();
  const hours = hoursRaw ? parseInt(hoursRaw, 10) : 0;
  if (!String(b.recipient_name || '').trim() || !String(b.course || '').trim()) return res.redirect(withMsg(back, false, 'Nombre y programa son obligatorios.'));
  const mail = String(b.recipient_email || '').trim();
  if (mail && !isEmail(mail)) return res.redirect(withMsg(back, false, 'Correo no válido.'));
  if (hoursRaw && !(hours >= 1 && hours <= 5000)) return res.redirect(withMsg(back, false, 'Horas entre 1 y 5000, o vacío.'));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(b.issued_at || ''))) return res.redirect(withMsg(back, false, 'Fecha no válida.'));
  D.updateCertificate(req.cert.id, { type: ['Diploma', 'Certificado', 'Constancia'].includes(b.type) ? b.type : req.cert.type,
    recipient_name: String(b.recipient_name).slice(0, 160), recipient_email: String(b.recipient_email), course: String(b.course).slice(0, 200),
    hours, description: String(b.description || '').slice(0, BODY_MAX), issued_at: b.issued_at,
    template: isTemplate(b.template) ? b.template : req.cert.template,
    name_font: b.name_font === undefined ? req.cert.name_font : (isNameFont(b.name_font) ? b.name_font : null),
    lead_text: b.lead_text === undefined ? req.cert.lead_text : leadOrNull(b.lead_text),
    intro_text: b.intro_text === undefined ? req.cert.intro_text : introOrNull(b.intro_text) });
  res.redirect(withMsg(back, true, 'Documento corregido. El folio y el QR no cambian.'));
});
app.post('/admin/certificados/:id/borrar', adminOnly, loadOwnCert, (req, res) => {
  D.deleteCertificate(req.cert.id);
  res.redirect(withMsg('/admin', true, `Documento ${req.cert.code} eliminado. Su QR ya no se encontrará.`));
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
const SIGNATURE_MODES = ['generated', 'image', 'none', 'draw'];
const SIGNATURE_FONT_KEYS = Object.keys(SIGNATURE_FONTS);
const SIGNATURE_COLOR_KEYS = SIGNATURE_COLORS.map(([c]) => c);

// Acepta el ID (12345678) o una URL que lo contenga (linkedin.com/company/12345678/admin). Una URL con
// nombre (linkedin.com/company/mi-empresa) no trae el ID, así que se descarta y LinkedIn usa el nombre de la entidad.
function linkedinId(v) {
  const m = String(v || '').match(/(?:^|company\/)(\d{3,})(?:\/|$)/);
  return m ? m[1] : null;
}

// Campos de la empresa. Los de plan y estado solo los cambia el administrador.
function entityFields(b, files = {}, isAdmin = false) {
  const e = {
    name: b.name?.trim(), prefix: b.prefix?.trim().toUpperCase(), legal_name: b.legal_name || null, website: b.website || null,
    contact_email: (b.contact_email || '').toLowerCase() || null, color: b.color,
    city: b.city || null, linkedin_org_id: linkedinId(b.linkedin_org_id),
    tagline: String(b.tagline || '').trim().slice(0, 80) || null, about: String(b.about || '').trim().slice(0, 1200) || null,
    linkedin_url: String(b.linkedin_url || '').trim() || null,
    accent_color: /^#[0-9a-f]{6}$/i.test(b.accent_color || '') ? b.accent_color : null,
    show_name: b.show_name ? 1 : 0, show_name_cert: b.show_name_cert ? 1 : 0,
  };
  if (isAdmin) {
    e.active = b.active ? 1 : 0;
    e.plan_id = q.plan(Number(b.plan_id)) ? Number(b.plan_id) : null;
    e.plan_until = /^\d{4}-\d{2}-\d{2}$/.test(b.plan_until || '') ? b.plan_until : null;
  }
  if (files.logo) e.logo_file = files.logo[0].filename;
  return e;
}

app.get('/admin/entidades', (req, res) => {
  const entities = req.isAdmin ? q.entities() : q.entities().filter((e) => e.id === req.user.entity_id);
  const signersByEntity = Object.fromEntries(entities.map((e) => [e.id, q.signers(e.id)]));
  const clientsByEntity = Object.fromEntries(entities.map((e) => [e.id, q.clients(e.id)]));
  const usageByEntity = Object.fromEntries(entities.map((e) => [e.id, D.usage(e)]));
  res.send(V.adminEntities(entities, flashFrom(req), signersByEntity, clientsByEntity,
    { isAdmin: req.isAdmin, plans: q.plans(), usageByEntity }));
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
  if (!entity || !canEntity(req, entity.id) || !name) return res.redirect(withMsg('/admin/entidades', false, 'La empresa necesita nombre.'));
  saveClient(entity.id, { name, website: String(req.body.website || '').trim() || null, logo_file: req.file ? req.file.filename : null });
  res.redirect(withMsg('/admin/entidades', true, `${name} agregada al perfil de ${entity.name}.`));
});
app.post('/admin/clientes/:id/borrar', (req, res) => {
  const c = q.client(Number(req.params.id));
  if (c && canEntity(req, c.entity_id)) deleteClient(c.id);
  res.redirect(withMsg('/admin/entidades', true, c ? `${c.name} se quitó del perfil.` : 'No encontrada.'));
});

function parseSigner(b) {
  return {
    signer_name: String(b.signer_name || '').trim(), signer_title: String(b.signer_title || '').trim() || null,
    signature_mode: SIGNATURE_MODES.includes(b.signature_mode) ? b.signature_mode : 'generated',
    signature_font: SIGNATURE_FONT_KEYS.includes(b.signature_font) ? b.signature_font : 'great-vibes',
    signature_color: SIGNATURE_COLOR_KEYS.includes(b.signature_color) ? b.signature_color : SIGNATURE_COLOR_KEYS[0],
    signature_flourish: b.signature_flourish ? 1 : 0,
    signature_size: Math.min(160, Math.max(60, parseInt(b.signature_size, 10) || 100)),
    is_default: b.is_default ? 1 : 0, active: b.active ? 1 : 0,
  };
}
function signerFields(b, files = {}, cur = {}) {
  const s = parseSigner(b);
  if (files.signature) s.signature_file = files.signature[0].filename;
  // Firma dibujada en el panel: llega como PNG en base64 y se guarda como imagen
  if (s.signature_mode === 'draw') {
    const m = String(b.signature_drawn || '').match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/);
    const png = m ? Buffer.from(m[1], 'base64') : null;
    if (png && png.length < 900 * 1024 && png.subarray(1, 4).toString() === 'PNG') {
      s.signature_file = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.png`;
      fs.writeFileSync(path.join(LOGO_DIR, s.signature_file), png);
      s.signature_mode = 'image';
    } else {
      s.signature_mode = cur.signature_file ? 'image' : 'generated'; // sin trazo nuevo: se conserva la firma que había
    }
  }
  return s;
}
// ---------- Firmas y letra del nombre ----------
const firmasUrl = (e) => (e && e.id ? `/admin/firmas?entidad=${e.id}` : '/admin/firmas');
function firmasEntity(req) {
  const list = req.isAdmin ? q.entities() : q.entities().filter((e) => e.id === req.user.entity_id);
  const want = Number(req.query.entidad || [].concat(req.body?.entity_id || [])[0]);
  return { list, entity: list.find((e) => e.id === want) || list[0] };
}
app.get('/admin/firmas', (req, res) => {
  const { list, entity } = firmasEntity(req);
  if (!entity) return res.redirect(withMsg('/admin', false, 'Primero registra una empresa.'));
  res.send(V.adminSignatures({ entities: list, entity, signers: q.signers(entity.id), flash: flashFrom(req) }));
});
// Vista previa en vivo: diploma de muestra con la firma que se está editando (no guarda nada)
app.post('/admin/firmas/vista', (req, res) => {
  const { entity } = firmasEntity(req);
  if (!entity || !canEntity(req, entity.id)) return res.status(404).end();
  const b = req.body;
  const all = q.signers(entity.id).filter((s) => s.active);
  let list = all.filter((s) => s.is_default).slice(0, 2);
  if (!list.length) list = all.slice(0, 2);
  if (b.signer_name !== undefined) {
    const cur = b.signer_id ? all.find((s) => s.id === Number(b.signer_id)) || q.signer(Number(b.signer_id)) : null;
    const edited = { ...(cur && cur.entity_id === entity.id ? cur : {}), ...parseSigner(b), signer_name: String(b.signer_name || '').trim() || 'Nombre de quien firma' };
    if (edited.signature_mode === 'draw') {
      const m = String(b.signature_drawn || '').match(/^data:image\/png;base64,[A-Za-z0-9+/=]+$/);
      if (m && m[0].length < 1.3e6) edited.preview_src = m[0];
      edited.signature_mode = edited.preview_src ? 'image' : (cur && cur.signature_file ? 'image' : 'none');
    }
    const i = list.findIndex((s) => cur && s.id === cur.id);
    if (i >= 0) list[i] = edited; else list = [edited, ...list].slice(0, 2);
  }
  const nameFont = b.name_font !== undefined ? b.name_font : entity.default_name_font;
  res.send(V.signaturePreview(entity, list, nameFont));
});
app.post('/admin/firmas/letra', (req, res) => {
  const { entity } = firmasEntity(req);
  if (!entity || !canEntity(req, entity.id)) return res.redirect('/admin/firmas');
  D.setDefaultNameFont(entity.id, isNameFont(req.body.name_font) ? req.body.name_font : null);
  res.redirect(withMsg(firmasUrl(entity), true, 'Letra del nombre guardada. Se propondrá en las próximas emisiones.') + '#letra');
});
app.post('/admin/entidades/:id/firmantes', uploadFiles, (req, res) => {
  const entity = q.entity(Number(req.params.id));
  const s = signerFields(req.body, req.files);
  if (!entity || !canEntity(req, entity.id) || !s.signer_name) return res.redirect(withMsg(firmasUrl(entity), false, 'El firmante necesita nombre.'));
  const saved = saveSigner(null, entity.id, s);
  res.redirect(withMsg(firmasUrl(entity), true, `Firmante ${s.signer_name} agregado a ${entity.name}.`) + `#firmante-${saved.id}`);
});
app.post('/admin/firmantes/:id', uploadFiles, (req, res) => {
  const cur = q.signer(Number(req.params.id));
  const s = signerFields(req.body, req.files, cur || {});
  if (!cur || !canEntity(req, cur.entity_id) || !s.signer_name) return res.redirect(withMsg(firmasUrl(cur && { id: cur.entity_id }), false, 'El firmante necesita nombre.'));
  saveSigner(cur.id, cur.entity_id, s);
  res.redirect(withMsg(firmasUrl({ id: cur.entity_id }), true, `Firma de ${s.signer_name} guardada.`) + `#firmante-${cur.id}`);
});
app.post('/admin/entidades', adminOnly, uploadFiles, (req, res) => {
  const slug = String(req.body.slug || '').trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(slug) || q.entityBySlug(slug)) return res.redirect(withMsg('/admin/entidades', false, 'Identificador inválido o repetido.'));
  const e = createEntity({ slug, ...entityFields(req.body, req.files, true) });
  updateEntity(e.id, entityFields(req.body, req.files, true));
  res.redirect(withMsg('/admin/entidades', true, `Entidad registrada. Crea su cuenta de acceso en Usuarios.`));
});
app.post('/admin/entidades/:id', uploadFiles, (req, res) => {
  const id = Number(req.params.id);
  if (!q.entity(id) || !canEntity(req, id)) return res.redirect('/admin/entidades');
  updateEntity(id, entityFields(req.body, req.files, req.isAdmin));
  res.redirect(withMsg('/admin/entidades', true, 'Cambios guardados.'));
});

/* ---------- Usuarios ---------- */
const EMAIL_RE = { test: isEmail };
app.get('/admin/usuarios', (req, res) => {
  const users = req.isAdmin ? q.users() : q.usersOf(req.user.entity_id);
  const own = req.isAdmin ? null : q.entity(req.user.entity_id);
  res.send(V.adminUsers({ users, entities: q.entities(), isAdmin: req.isAdmin, me: req.user, flash: flashFrom(req), usage: own ? D.usage(own) : null }));
});
app.post('/admin/usuarios', (req, res) => {
  const b = req.body;
  const role = req.isAdmin && b.role === 'admin' ? 'admin' : 'entity';
  const entityId = req.isAdmin ? Number(b.entity_id) : req.user.entity_id;
  const email = String(b.email || '').trim().toLowerCase();
  const name = String(b.name || '').trim().slice(0, 120);
  const back = '/admin/usuarios';
  if (!name || !EMAIL_RE.test(email)) return res.redirect(withMsg(back, false, 'Escribe nombre y correo válidos.'));
  if (q.userByEmail(email)) return res.redirect(withMsg(back, false, 'Ya existe un usuario con ese correo.'));
  if (role === 'entity' && !q.entity(entityId)) return res.redirect(withMsg(back, false, 'Elige la empresa del usuario.'));
  if (!req.isAdmin) {
    const u = D.usage(q.entity(entityId));
    if (u.plan && u.plan.user_limit && u.users >= u.plan.user_limit) return res.redirect(withMsg(back, false, `Tu plan permite ${u.plan.user_limit} usuario(s).`));
  }
  const password = String(b.password || '').length >= 10 ? String(b.password) : crypto.randomBytes(9).toString('base64url');
  D.saveUser(null, { email, name, role, entity_id: entityId, password });
  res.send(V.adminUserCreated({ email, name, password, generated: password !== b.password }));
});
app.post('/admin/usuarios/:id', (req, res) => {
  const u = q.user(Number(req.params.id));
  const back = '/admin/usuarios';
  if (!u || (!req.isAdmin && u.entity_id !== req.user.entity_id)) return res.redirect(withMsg(back, false, 'Usuario no encontrado.'));
  if (req.body.action === 'reset') {
    const password = crypto.randomBytes(9).toString('base64url');
    D.saveUser(u.id, { password });
    return res.send(V.adminUserCreated({ email: u.email, name: u.name, password, generated: true, reset: true }));
  }
  if (req.body.action === 'delete') {
    if (u.id === req.user.id) return res.redirect(withMsg(back, false, 'No puedes eliminar tu propia cuenta.'));
    D.deleteUser(u.id);
    return res.redirect(withMsg(back, true, `${u.name} eliminado.`));
  }
  if (u.id === req.user.id && !req.body.active) return res.redirect(withMsg(back, false, 'No puedes desactivar tu propia cuenta.'));
  D.saveUser(u.id, { name: String(req.body.name || u.name).trim().slice(0, 120), active: req.body.active ? 1 : 0,
    ...(req.isAdmin ? { role: req.body.role === 'admin' ? 'admin' : 'entity', entity_id: Number(req.body.entity_id) || u.entity_id } : {}) });
  res.redirect(withMsg(back, true, 'Usuario actualizado.'));
});

// Mi cuenta: cambiar contraseña
app.get('/admin/cuenta', (req, res) => res.send(V.adminAccount(req.user, flashFrom(req))));
app.post('/admin/cuenta', (req, res) => {
  if (!req.user.id) return res.redirect(withMsg('/admin/cuenta', false, 'La cuenta maestra se cambia con la variable ADMIN_PASSWORD en el hosting.'));
  const u = q.user(req.user.id);
  const { current, password, confirm } = req.body;
  if (!D.checkPassword(String(current || ''), u.password_hash)) return res.redirect(withMsg('/admin/cuenta', false, 'La contraseña actual no coincide.'));
  if (String(password || '').length < 10) return res.redirect(withMsg('/admin/cuenta', false, 'La nueva contraseña debe tener al menos 10 caracteres.'));
  if (password !== confirm) return res.redirect(withMsg('/admin/cuenta', false, 'Las contraseñas no coinciden.'));
  D.saveUser(u.id, { password });
  res.redirect(withMsg('/admin/cuenta', true, 'Contraseña actualizada.'));
});

/* ---------- Planes, solicitudes y ajustes (solo administrador) ---------- */
function planFields(b) {
  const price = String(b.price_mxn || '').replace(/[^\d]/g, '');
  return {
    name: String(b.name || '').trim().slice(0, 60), tagline: String(b.tagline || '').trim().slice(0, 120),
    price_mxn: price ? Number(price) : null, period: b.period === 'año' ? 'año' : 'mes',
    doc_limit: Math.max(0, parseInt(b.doc_limit, 10) || 0), user_limit: Math.max(0, parseInt(b.user_limit, 10) || 0),
    features: String(b.features || '').trim().slice(0, 2000), payment_url: /^https:\/\//.test(String(b.payment_url || '').trim()) ? String(b.payment_url).trim() : null,
    highlighted: b.highlighted ? 1 : 0, active: b.active ? 1 : 0, sort: parseInt(b.sort, 10) || 0,
  };
}
app.get('/admin/planes', adminOnly, (req, res) => res.send(V.adminPlans(q.plans(), q.entities(), flashFrom(req))));
app.post('/admin/planes', adminOnly, (req, res) => {
  const p = planFields(req.body);
  if (!p.name) return res.redirect(withMsg('/admin/planes', false, 'El plan necesita nombre.'));
  D.savePlan(null, p);
  res.redirect(withMsg('/admin/planes', true, `Plan ${p.name} creado.`));
});
app.post('/admin/planes/:id', adminOnly, (req, res) => {
  const plan = q.plan(Number(req.params.id));
  if (!plan) return res.redirect('/admin/planes');
  if (req.body.action === 'delete') { D.deletePlan(plan.id); return res.redirect(withMsg('/admin/planes', true, `Plan ${plan.name} eliminado.`)); }
  const p = planFields(req.body);
  if (!p.name) return res.redirect(withMsg('/admin/planes', false, 'El plan necesita nombre.'));
  D.savePlan(plan.id, p);
  res.redirect(withMsg('/admin/planes', true, `Plan ${p.name} guardado.`));
});

app.get('/admin/solicitudes', adminOnly, (req, res) => res.send(V.adminLeads(q.leads(), flashFrom(req))));
app.post('/admin/solicitudes/:id', adminOnly, (req, res) => {
  const l = q.lead(Number(req.params.id));
  if (!l) return res.redirect('/admin/solicitudes');
  if (req.body.action === 'delete') D.deleteLead(l.id);
  else if (['nuevo', 'contactado', 'cliente', 'descartado'].includes(req.body.status)) D.setLeadStatus(l.id, req.body.status);
  res.redirect(withMsg('/admin/solicitudes', true, 'Solicitud actualizada.'));
});

app.get('/admin/ajustes', adminOnly, (req, res) => res.send(V.adminSettings(D.getSettings(), flashFrom(req), { smtpReady })));
app.post('/admin/ajustes', adminOnly, (req, res) => {
  D.saveSettings(Object.fromEntries(Object.entries(req.body).map(([k, v]) => [k, String(v).slice(0, 500)])));
  res.redirect(withMsg('/admin/ajustes', true, 'Ajustes guardados. Los textos legales ya muestran los nuevos datos.'));
});


/* ---------- Pagos con dLocal ----------
   La empresa elige su plan en el panel y paga en la página segura de dLocal (tarjeta, OXXO o SPEI).
   dLocal avisa a /pagos/dlocal/aviso; ahí se verifica la firma, se vuelve a consultar el pago a dLocal
   y, si está PAID con el monto correcto, se activa o renueva el plan de la empresa. */
const RFC_RE = /^([A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}|[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d)$/; // RFC (12-13) o CURP (18)
const payableEntities = (req) => myEntities(req);
const ownPayment = (req) => { const p = q.paymentByOrder(String(req.query.order || req.params.order || '')); return p && canEntity(req, p.entity_id) ? p : null; };

// Aplica lo que dLocal reporta. Solo se confía en el pago si coinciden el folio, la moneda y el monto.
async function syncPayment(pay, data) {
  if (!data) data = await dlocal.getPayment(pay.dlocal_id);
  const ok = data.order_id === pay.order_id && data.currency === 'MXN' && Math.abs(Number(data.amount) - pay.amount) < 0.01;
  if (!ok) {
    console.error('Pago dLocal no coincide', pay.order_id, data.order_id, data.currency, data.amount);
    D.updatePayment(pay.id, { status: 'ERROR', status_detail: 'Los datos del pago no coinciden con el pedido. Revisar en dLocal.' });
    return q.payment(pay.id);
  }
  D.updatePayment(pay.id, { status: String(data.status || 'PENDING').toUpperCase(), status_detail: data.status_detail || null,
    method: [data.payment_method_type, data.payment_method_id].filter(Boolean).join(' · ') || null });
  const fresh = q.payment(pay.id);
  if (fresh.status === 'PAID') {
    const until = D.applyPayment(fresh.id);
    if (until) {
      const e = q.entity(fresh.entity_id), plan = q.plan(fresh.plan_id);
      sendNotice({ to: D.getSettings().contact_email, subject: `Pago recibido: ${e.name} · ${plan.name} ($${fresh.amount} MXN)`,
        text: `${e.name} pagó el plan ${plan.name} por $${fresh.amount} MXN con dLocal (${fresh.method || 'método no indicado'}).\nPedido ${fresh.order_id} · dLocal ${fresh.dlocal_id}\nPlan vigente hasta ${until}.\n\n${BASE_URL}/admin/pagos` })
        .catch((err) => console.error('Aviso de pago no enviado', err.message));
    }
  }
  return q.payment(pay.id);
}

app.get('/admin/pagos', (req, res) => {
  const own = req.isAdmin ? null : req.user.entity_id;
  res.send(V.adminPayments({ payments: q.payments(own), isAdmin: req.isAdmin, dlocal: { ready: dlocal.ready, mode: dlocal.MODE, product: dlocal.PRODUCT },
    notifyUrl: `${BASE_URL}/pagos/dlocal/aviso`, flash: flashFrom(req), entities: payableEntities(req) }));
});
// IP pública de salida del servidor: dLocal solo acepta peticiones de IP registradas (Developers → Integration → IP Whitelist)
app.get('/admin/pagos/ip', adminOnly, async (req, res) => {
  try { res.type('text').send((await (await fetch('https://api.ipify.org', { signal: AbortSignal.timeout(8000) })).text()).trim()); }
  catch { res.status(502).type('text').send('No se pudo consultar'); }
});
app.get('/admin/pagar', (req, res) => {
  const ents = payableEntities(req);
  const entity = ents.find((e) => e.id === Number(req.query.entidad)) || ents[0];
  if (!entity) return res.redirect(withMsg('/admin/pagos', false, 'No hay una empresa activa para pagar.'));
  res.send(V.adminPay({ entity, entities: ents, plans: q.activePlans(), user: req.user, ready: dlocal.ready, flash: flashFrom(req), planId: Number(req.query.plan) || null }));
});
const payHits = new Map();
app.post('/admin/pagar', async (req, res) => {
  const b = req.body;
  const entity = q.entity(Number(b.entity_id));
  const back = `/admin/pagar?entidad=${entity ? entity.id : ''}&plan=${Number(b.plan_id) || ''}`;
  if (!dlocal.ready) return res.redirect(withMsg(back, false, 'Los pagos en línea aún no están activos. Escríbenos para contratar.'));
  if (!entity || !entity.active || !canEntity(req, entity.id)) return res.redirect(withMsg('/admin/pagos', false, 'Empresa no válida.'));
  const plan = q.plan(Number(b.plan_id));
  if (!plan || !plan.active || !(plan.price_mxn > 0)) return res.redirect(withMsg(back, false, 'Elige un plan con precio. Los planes «a cotizar» se contratan con nosotros.'));
  const doc = String(b.document || '').toUpperCase().replace(/[\s-]/g, '');
  if (!RFC_RE.test(doc)) return res.redirect(withMsg(back, false, 'Escribe un RFC (12 o 13 caracteres) o una CURP (18) válidos. dLocal lo pide para cobrar en México.'));
  const email = String(b.email || '').trim().toLowerCase();
  if (!isEmail(email)) return res.redirect(withMsg(back, false, 'Escribe un correo válido para el comprobante.'));
  const name = String(b.name || '').trim().slice(0, 100) || entity.legal_name || entity.name;
  // Máximo 5 intentos por empresa cada 10 minutos
  const now = Date.now(), hits = (payHits.get(entity.id) || []).filter((t) => now - t < 600e3);
  if (hits.length >= 5) return res.redirect(withMsg(back, false, 'Demasiados intentos. Espera unos minutos.'));
  hits.push(now); payHits.set(entity.id, hits);
  D.setEntityRfc(entity.id, doc);
  const pay = D.createPaymentRow({ order_id: `CA-${entity.id}-${now.toString(36)}-${crypto.randomBytes(3).toString('hex')}`.toUpperCase(),
    entity_id: entity.id, plan_id: plan.id, user_id: req.user.id, amount: plan.price_mxn, payer_email: email, payer_document: doc });
  try {
    const r = await dlocal.createPayment({ amount: plan.price_mxn, orderId: pay.order_id,
      description: `CertiAval plan ${plan.name} (${plan.period === 'año' ? 'anual' : 'mensual'}) - ${entity.name}`,
      payer: { name, email, document: doc, reference: `E-${entity.id}` },
      notificationUrl: `${BASE_URL}/pagos/dlocal/aviso`, callbackUrl: `${BASE_URL}/admin/pagos/retorno?order=${encodeURIComponent(pay.order_id)}` });
    D.updatePayment(pay.id, { dlocal_id: r.id, status: String(r.status || 'PENDING').toUpperCase(), status_detail: r.status_detail || null });
    if (!r.redirect_url) throw new Error('dLocal no devolvió la página de pago');
    res.redirect(303, r.redirect_url);
  } catch (e) {
    console.error('dLocal: no se creó el pago', pay.order_id, e.message);
    D.updatePayment(pay.id, { status: 'ERROR', status_detail: String(e.message).slice(0, 300) });
    res.redirect(withMsg(back, false, 'No se pudo abrir la página de pago de dLocal. Intenta de nuevo en unos minutos; si sigue, escríbenos.'));
  }
});
// Regreso desde dLocal: se consulta el estado real del pago (no se confía en los parámetros de la URL)
app.get('/admin/pagos/retorno', async (req, res) => {
  let pay = ownPayment(req);
  if (!pay) return res.redirect(withMsg('/admin/pagos', false, 'No encontramos ese pago.'));
  if (pay.dlocal_id && dlocal.ready && !pay.applied_at) {
    try { pay = await syncPayment(pay); } catch (e) { console.error('dLocal: consulta de pago', pay.order_id, e.message); }
  }
  res.send(V.paymentResult({ pay, entity: q.entity(pay.entity_id), plan: q.plan(pay.plan_id) }));
});
app.post('/admin/pagos/:order/actualizar', async (req, res) => {
  const pay = ownPayment(req);
  if (!pay || !pay.dlocal_id) return res.redirect(withMsg('/admin/pagos', false, 'No encontramos ese pago.'));
  try { const p = await syncPayment(pay); res.redirect(withMsg('/admin/pagos', true, `Pago ${p.order_id}: ${p.status}.`)); }
  catch (e) { console.error(e); res.redirect(withMsg('/admin/pagos', false, 'No se pudo consultar el pago en dLocal.')); }
});
// Aviso (webhook) de dLocal. Se valida la firma y, aun así, se vuelve a consultar el pago a dLocal antes de activar nada.
app.post('/pagos/dlocal/aviso', express.raw({ type: '*/*', limit: '100kb' }), async (req, res) => {
  const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!dlocal.verifyNotification(req.headers, raw)) { console.warn('Aviso dLocal con firma inválida'); return res.status(401).send('firma inválida'); }
  let data;
  try { data = JSON.parse(raw); } catch { return res.status(400).send('json'); }
  const dlId = data.id || data.payment_id; // Payins manda el pago; dLocal Go solo { payment_id }
  const pay = (dlId && q.paymentByDlocal(String(dlId))) || (data.order_id && q.paymentByOrder(data.order_id));
  if (!pay) return res.status(200).send('ok'); // no es nuestro: se confirma para que no reintente
  if (!pay.dlocal_id && dlId) D.updatePayment(pay.id, { dlocal_id: String(dlId) });
  try { await syncPayment(q.payment(pay.id)); res.status(200).send('ok'); }
  catch (e) { console.error('Aviso dLocal: no se pudo confirmar', pay.order_id, e.message); res.status(500).send('reintentar'); }
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send('Error interno');
});

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => {
  console.log(`CertiAval en ${BASE_URL}`);
  if (!process.env.ADMIN_PASSWORD) console.warn('⚠ Usando la clave de administrador por defecto. Define ADMIN_PASSWORD.');
  if (!smtpReady) console.warn('ℹ Sin SMTP: los correos se guardan en data/outbox (modo demo).');
});
