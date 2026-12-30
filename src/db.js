// Base de datos SQLite (módulo nativo node:sqlite) + firma de integridad de certificados.
const { DatabaseSync } = require('node:sqlite');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const LOGO_DIR = path.join(DATA_DIR, 'logos');
fs.mkdirSync(LOGO_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'certificados.db'));
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS entities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  prefix TEXT NOT NULL,
  legal_name TEXT,
  website TEXT,
  contact_email TEXT,
  logo_file TEXT,
  color TEXT DEFAULT '#1f3a8a',
  signer_name TEXT,
  signer_title TEXT,
  linkedin_org_id TEXT,
  city TEXT,
  active INTEGER DEFAULT 1,
  signature_mode TEXT DEFAULT 'generated',
  signature_file TEXT,
  signature_font TEXT DEFAULT 'great-vibes',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT UNIQUE NOT NULL,
  entity_id INTEGER NOT NULL REFERENCES entities(id),
  type TEXT NOT NULL DEFAULT 'Diploma',
  recipient_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  course TEXT NOT NULL,
  hours INTEGER NOT NULL DEFAULT 0, -- 0 = el programa no indica horas
  description TEXT,
  issued_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'valid',
  revoked_reason TEXT,
  signature TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS signers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  entity_id INTEGER NOT NULL REFERENCES entities(id),
  signer_name TEXT NOT NULL,
  signer_title TEXT,
  signature_mode TEXT NOT NULL DEFAULT 'generated',
  signature_file TEXT,
  signature_font TEXT NOT NULL DEFAULT 'great-vibes',
  is_default INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS email_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  certificate_id INTEGER NOT NULL REFERENCES certificates(id),
  to_email TEXT NOT NULL,
  mode TEXT NOT NULL,
  sent_at TEXT DEFAULT (datetime('now'))
);
`);

// Migración: bases creadas antes de existir la firma de la entidad
{
  const cols = db.prepare('PRAGMA table_info(entities)').all().map((c) => c.name);
  if (!cols.includes('signature_mode')) db.exec("ALTER TABLE entities ADD COLUMN signature_mode TEXT DEFAULT 'generated'");
  if (!cols.includes('signature_file')) db.exec('ALTER TABLE entities ADD COLUMN signature_file TEXT');
  if (!cols.includes('signature_font')) db.exec("ALTER TABLE entities ADD COLUMN signature_font TEXT DEFAULT 'great-vibes'");
  const certCols = db.prepare('PRAGMA table_info(certificates)').all().map((c) => c.name);
  // Firmantes con que se emitió cada documento (nombre y cargo congelados al emitir)
  if (!certCols.includes('signers_json')) db.exec('ALTER TABLE certificates ADD COLUMN signers_json TEXT');
  // Plantilla de diseño del documento (no forma parte de la firma digital: solo cambia la apariencia)
  if (!certCols.includes('template')) db.exec('ALTER TABLE certificates ADD COLUMN template TEXT');
  if (!cols.includes('default_template')) db.exec('ALTER TABLE entities ADD COLUMN default_template TEXT');
  // Perfil público de la entidad
  for (const [col, type] of [['tagline', 'TEXT'], ['about', 'TEXT'], ['linkedin_url', 'TEXT'], ['accent_color', 'TEXT'], ['show_name', 'INTEGER DEFAULT 0'], ['show_name_cert', 'INTEGER DEFAULT 0']]) {
    if (!cols.includes(col)) db.exec(`ALTER TABLE entities ADD COLUMN ${col} ${type}`);
  }
  db.exec(`CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_id INTEGER NOT NULL REFERENCES entities(id),
    name TEXT NOT NULL,
    logo_file TEXT,
    website TEXT,
    sort INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  )`);
}

// Cuentas, planes, solicitudes y ajustes de la plataforma
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'entity', -- admin = toda la plataforma; entity = solo su empresa
  entity_id INTEGER REFERENCES entities(id),
  active INTEGER NOT NULL DEFAULT 1,
  last_login TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS plans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  tagline TEXT,
  price_mxn INTEGER,            -- NULL = precio a cotizar
  period TEXT NOT NULL DEFAULT 'mes',
  doc_limit INTEGER NOT NULL DEFAULT 0,   -- documentos por periodo; 0 = ilimitados
  user_limit INTEGER NOT NULL DEFAULT 0,  -- 0 = ilimitados
  features TEXT,                -- una característica por línea
  payment_url TEXT,             -- enlace de pago (Mercado Pago, Stripe, etc.)
  highlighted INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, company TEXT, email TEXT NOT NULL, phone TEXT,
  plan_id INTEGER, message TEXT, status TEXT NOT NULL DEFAULT 'nuevo',
  created_at TEXT DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
`);
{
  const cols = db.prepare('PRAGMA table_info(entities)').all().map((c) => c.name);
  if (!cols.includes('plan_id')) db.exec('ALTER TABLE entities ADD COLUMN plan_id INTEGER');
  if (!cols.includes('plan_until')) db.exec('ALTER TABLE entities ADD COLUMN plan_until TEXT');
}

// Las entidades creadas antes de existir los firmantes pasan su firma única a la tabla de firmantes
function migrateLegacySigners() {
  for (const e of db.prepare(`SELECT * FROM entities e WHERE signer_name IS NOT NULL AND signer_name <> ''
      AND NOT EXISTS (SELECT 1 FROM signers s WHERE s.entity_id = e.id)`).all()) {
    db.prepare(`INSERT INTO signers (entity_id, signer_name, signer_title, signature_mode, signature_file, signature_font, is_default)
      VALUES (?,?,?,?,?,?,1)`).run(e.id, e.signer_name, e.signer_title, e.signature_mode || 'generated', e.signature_file,
      e.signature_font || 'great-vibes');
  }
}
migrateLegacySigners();

// Secreto para firmar certificados (HMAC). Se toma de CERT_SECRET o se genera una vez.
function loadSecret() {
  if (process.env.CERT_SECRET) return process.env.CERT_SECRET;
  const f = path.join(DATA_DIR, 'secret.key');
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}
const SECRET = loadSecret();
// Llave para firmar las cookies de sesión (derivada del secreto, distinta de la de los documentos)
const SESSION_KEY = crypto.createHmac('sha256', SECRET).update('certiaval-session-v1').digest();

function sign(cert, entity) {
  const payload = [cert.code, entity.slug, cert.type, cert.recipient_name, cert.recipient_email.toLowerCase(),
    cert.course, cert.hours, cert.issued_at].join('|');
  return crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
}

function verifySignature(cert, entity) {
  const expected = Buffer.from(sign(cert, entity), 'hex');
  const actual = Buffer.from(cert.signature || '', 'hex');
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

// Folio legible y difícil de adivinar: ST-2026-7K3QH9XA
const ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function newCode(prefix, year) {
  for (;;) {
    const bytes = crypto.randomBytes(8);
    let s = '';
    for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
    const code = `${prefix}-${year}-${s}`;
    if (!db.prepare('SELECT 1 FROM certificates WHERE code = ?').get(code)) return code;
  }
}

const q = {
  payment: (id) => db.prepare('SELECT * FROM payments WHERE id = ?').get(id),
  paymentByOrder: (o) => db.prepare('SELECT * FROM payments WHERE order_id = ?').get(o),
  paymentByDlocal: (d) => db.prepare('SELECT * FROM payments WHERE dlocal_id = ?').get(d),
  payments: (entityId = null) => db.prepare(`SELECT p.*, e.name AS entity_name, pl.name AS plan_name, pl.period AS plan_period FROM payments p
    JOIN entities e ON e.id = p.entity_id JOIN plans pl ON pl.id = p.plan_id ${entityId ? 'WHERE p.entity_id = ' + Number(entityId) : ''}
    ORDER BY p.id DESC LIMIT 200`).all(),
  entities: () => db.prepare(`SELECT e.*, (SELECT COUNT(*) FROM certificates c WHERE c.entity_id = e.id) AS issued
                              FROM entities e ORDER BY e.active DESC, e.name`).all(),
  activeEntities: () => db.prepare('SELECT * FROM entities WHERE active = 1 ORDER BY name').all(),
  entity: (id) => db.prepare('SELECT * FROM entities WHERE id = ?').get(id),
  entityBySlug: (slug) => db.prepare('SELECT * FROM entities WHERE slug = ?').get(slug),
  certByCode: (code) => db.prepare('SELECT * FROM certificates WHERE code = ?').get(code),
  cert: (id) => db.prepare('SELECT * FROM certificates WHERE id = ?').get(id),
  certs: (search = '') => {
    const like = `%${search}%`;
    return db.prepare(`SELECT c.*, e.name AS entity_name FROM certificates c JOIN entities e ON e.id = c.entity_id
      WHERE c.code LIKE ? OR c.recipient_name LIKE ? OR c.recipient_email LIKE ? OR c.course LIKE ?
      ORDER BY c.id DESC LIMIT 500`).all(like, like, like, like);
  },
  signers: (entityId) => db.prepare('SELECT * FROM signers WHERE entity_id = ? ORDER BY active DESC, is_default DESC, id').all(entityId),
  activeSigners: () => db.prepare('SELECT * FROM signers WHERE active = 1 ORDER BY entity_id, is_default DESC, id').all(),
  signer: (id) => db.prepare('SELECT * FROM signers WHERE id = ?').get(id),
  defaultSigners: (entityId) => db.prepare('SELECT * FROM signers WHERE entity_id = ? AND active = 1 AND is_default = 1 ORDER BY id LIMIT 2').all(entityId),
  clients: (entityId) => db.prepare('SELECT * FROM clients WHERE entity_id = ? ORDER BY sort, id').all(entityId),
  client: (id) => db.prepare('SELECT * FROM clients WHERE id = ?').get(id),
  // Cifras públicas del perfil: solo documentos vigentes, sin datos personales
  entityStats: (entityId) => db.prepare(`SELECT COUNT(*) AS documents, COALESCE(SUM(hours),0) AS hours,
      COUNT(DISTINCT lower(recipient_name) || '|' || recipient_email) AS people, COUNT(DISTINCT course) AS programs
      FROM certificates WHERE entity_id = ? AND status = 'valid'`).get(entityId),
  entityPrograms: (entityId) => db.prepare(`SELECT course, MAX(hours) AS hours, COUNT(*) AS documents
      FROM certificates WHERE entity_id = ? AND status = 'valid' GROUP BY course ORDER BY documents DESC, course LIMIT 12`).all(entityId),
  // Cifras del panel; con entityId, solo las de esa empresa
  stats: (entityId = null) => {
    const w = entityId ? 'AND c.entity_id = ' + Number(entityId) : '';
    return db.prepare(`SELECT
      (SELECT COUNT(*) FROM certificates c WHERE 1=1 ${w}) AS total,
      (SELECT COUNT(*) FROM certificates c WHERE status = 'valid' ${w}) AS valid,
      (SELECT COUNT(*) FROM certificates c WHERE status = 'revoked' ${w}) AS revoked,
      (SELECT COALESCE(SUM(hours),0) FROM certificates c WHERE status = 'valid' ${w}) AS hours,
      (SELECT COUNT(*) FROM email_log l JOIN certificates c ON c.id = l.certificate_id WHERE mode <> 'error' ${w}) AS emails,
      (SELECT COUNT(*) FROM email_log l JOIN certificates c ON c.id = l.certificate_id WHERE mode = 'error' ${w}) AS email_errors`).get();
  },
  certsFor: (entityId, search = '') => {
    const like = `%${search}%`;
    return db.prepare(`SELECT c.*, e.name AS entity_name FROM certificates c JOIN entities e ON e.id = c.entity_id
      WHERE c.entity_id = ? AND (c.code LIKE ? OR c.recipient_name LIKE ? OR c.recipient_email LIKE ? OR c.course LIKE ?)
      ORDER BY c.id DESC LIMIT 500`).all(entityId, like, like, like, like);
  },
  publicStats: () => db.prepare(`SELECT
      (SELECT COUNT(*) FROM certificates WHERE status = 'valid') AS documents,
      (SELECT COUNT(*) FROM entities WHERE active = 1) AS entities,
      (SELECT COALESCE(SUM(hours),0) FROM certificates WHERE status = 'valid') AS hours`).get(),
  users: () => db.prepare(`SELECT u.*, e.name AS entity_name FROM users u LEFT JOIN entities e ON e.id = u.entity_id
      ORDER BY u.role, e.name, u.name`).all(),
  usersOf: (entityId) => db.prepare('SELECT * FROM users WHERE entity_id = ? ORDER BY name').all(entityId),
  user: (id) => db.prepare('SELECT * FROM users WHERE id = ?').get(id),
  userByEmail: (email) => db.prepare('SELECT * FROM users WHERE email = ?').get(String(email || '').toLowerCase()),
  plans: () => db.prepare('SELECT * FROM plans ORDER BY sort, id').all(),
  activePlans: () => db.prepare('SELECT * FROM plans WHERE active = 1 ORDER BY sort, id').all(),
  plan: (id) => db.prepare('SELECT * FROM plans WHERE id = ?').get(id),
  leads: () => db.prepare(`SELECT l.*, p.name AS plan_name FROM leads l LEFT JOIN plans p ON p.id = l.plan_id
      ORDER BY l.id DESC LIMIT 500`).all(),
  lead: (id) => db.prepare('SELECT * FROM leads WHERE id = ?').get(id),
  newLeads: () => db.prepare("SELECT COUNT(*) AS n FROM leads WHERE status = 'nuevo'").get().n,
};

function createEntity(e) {
  const r = db.prepare(`INSERT INTO entities (slug, name, prefix, legal_name, website, contact_email, logo_file, color,
      signer_name, signer_title, linkedin_org_id, city, active, signature_mode, signature_file, signature_font)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(e.slug, e.name, e.prefix, e.legal_name || null, e.website || null,
    e.contact_email || null, e.logo_file || null, e.color || '#1f3a8a', e.signer_name || null, e.signer_title || null,
    e.linkedin_org_id || null, e.city || null, e.active === 0 ? 0 : 1, e.signature_mode || 'generated',
    e.signature_file || null, e.signature_font || 'great-vibes');
  if (e.tagline || e.about || e.linkedin_url || e.accent_color || e.show_name || e.show_name_cert) {
    updateEntity(r.lastInsertRowid, { tagline: e.tagline, about: e.about, linkedin_url: e.linkedin_url, accent_color: e.accent_color, show_name: e.show_name, show_name_cert: e.show_name_cert });
  }
  return q.entity(r.lastInsertRowid);
}

function updateEntity(id, e) {
  const cur = q.entity(id);
  const m = { ...cur, ...e };
  db.prepare(`UPDATE entities SET name=?, prefix=?, legal_name=?, website=?, contact_email=?, logo_file=?, color=?,
      signer_name=?, signer_title=?, linkedin_org_id=?, city=?, active=?, signature_mode=?, signature_file=?,
      signature_font=?, tagline=?, about=?, linkedin_url=?, accent_color=?, show_name=?, show_name_cert=?, plan_id=?, plan_until=? WHERE id=?`)
    .run(m.name, m.prefix, m.legal_name, m.website, m.contact_email, m.logo_file, m.color, m.signer_name,
      m.signer_title, m.linkedin_org_id, m.city, m.active ? 1 : 0, m.signature_mode || 'generated', m.signature_file || null,
      m.signature_font || 'great-vibes', m.tagline || null, m.about || null, m.linkedin_url || null, m.accent_color || null, m.show_name ? 1 : 0, m.show_name_cert ? 1 : 0, m.plan_id || null, m.plan_until || null, id);
  return q.entity(id);
}

function saveClient(entityId, c) {
  const n = db.prepare('SELECT COALESCE(MAX(sort),0) + 1 AS n FROM clients WHERE entity_id = ?').get(entityId).n;
  db.prepare('INSERT INTO clients (entity_id, name, logo_file, website, sort) VALUES (?,?,?,?,?)')
    .run(entityId, c.name, c.logo_file || null, c.website || null, n);
}
const deleteClient = (id) => db.prepare('DELETE FROM clients WHERE id = ?').run(id);

// Firmantes: color de tinta y rúbrica (trazo bajo la firma generada)
{
  const sc = db.prepare('PRAGMA table_info(signers)').all().map((c) => c.name);
  if (!sc.includes('signature_color')) db.exec("ALTER TABLE signers ADD COLUMN signature_color TEXT DEFAULT '#1a2a5e'");
  if (!sc.includes('signature_flourish')) db.exec('ALTER TABLE signers ADD COLUMN signature_flourish INTEGER NOT NULL DEFAULT 0');
  if (!sc.includes('signature_size')) db.exec('ALTER TABLE signers ADD COLUMN signature_size INTEGER NOT NULL DEFAULT 100');
  // Letra del nombre del titular: por documento y la preferida de cada empresa
  const cc = db.prepare('PRAGMA table_info(certificates)').all().map((c) => c.name);
  if (!cc.includes('name_font')) db.exec('ALTER TABLE certificates ADD COLUMN name_font TEXT');
  if (!cc.includes('lead_text')) db.exec('ALTER TABLE certificates ADD COLUMN lead_text TEXT');
  if (!cc.includes('intro_text')) db.exec('ALTER TABLE certificates ADD COLUMN intro_text TEXT');
  const ec = db.prepare('PRAGMA table_info(entities)').all().map((c) => c.name);
  if (!ec.includes('default_name_font')) db.exec('ALTER TABLE entities ADD COLUMN default_name_font TEXT');
  if (!ec.includes('default_lead_text')) db.exec('ALTER TABLE entities ADD COLUMN default_lead_text TEXT');
  if (!ec.includes('default_intro_text')) db.exec('ALTER TABLE entities ADD COLUMN default_intro_text TEXT');
}
const sigSize = (v) => Math.min(160, Math.max(60, Math.round((parseInt(v, 10) || 100) / 5) * 5));

function saveSigner(id, entityId, s) {
  const cur = id ? q.signer(id) : {};
  const m = { ...cur, ...s };
  if (id) {
    db.prepare(`UPDATE signers SET signer_name=?, signer_title=?, signature_mode=?, signature_file=?, signature_font=?,
      signature_color=?, signature_flourish=?, signature_size=?, is_default=?, active=? WHERE id=?`).run(m.signer_name, m.signer_title || null, m.signature_mode || 'generated',
      m.signature_file || null, m.signature_font || 'great-vibes', m.signature_color || '#1a2a5e', m.signature_flourish ? 1 : 0, sigSize(m.signature_size),
      m.is_default ? 1 : 0, m.active ? 1 : 0, id);
    return q.signer(id);
  }
  const r = db.prepare(`INSERT INTO signers (entity_id, signer_name, signer_title, signature_mode, signature_file, signature_font,
    signature_color, signature_flourish, signature_size, is_default, active) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(entityId, m.signer_name, m.signer_title || null,
    m.signature_mode || 'generated', m.signature_file || null, m.signature_font || 'great-vibes', m.signature_color || '#1a2a5e',
    m.signature_flourish ? 1 : 0, sigSize(m.signature_size), m.is_default ? 1 : 0, m.active === 0 ? 0 : 1);
  return q.signer(r.lastInsertRowid);
}

// Firmas que se dibujan en un documento: las congeladas al emitir o, en documentos anteriores, las de la entidad.
// La apariencia (imagen o estilo) se toma del firmante actual; nombre y cargo, de lo guardado en el documento.
function signersFor(cert, entity) {
  const shape = (rec, name, title) => ({
    signer_name: name, signer_title: title || '',
    signature_mode: rec && rec.active !== undefined ? rec.signature_mode : 'none',
    signature_file: rec ? rec.signature_file : null, signature_font: rec ? rec.signature_font : null,
    signature_color: rec ? rec.signature_color : null, signature_flourish: rec ? rec.signature_flourish : 0,
    signature_size: rec && rec.signature_size ? rec.signature_size : 100,
  });
  if (cert.signers_json) {
    try {
      return JSON.parse(cert.signers_json).map((s) => shape(q.signer(s.id), s.name, s.title));
    } catch { /* datos dañados: se usan los de la entidad */ }
  }
  const defaults = q.defaultSigners(entity.id);
  if (defaults.length) return defaults.map((s) => shape(s, s.signer_name, s.signer_title));
  return entity.signer_name ? [shape(entity, entity.signer_name, entity.signer_title)] : [];
}

function issueCertificate({ entity_id, type, recipient_name, recipient_email, course, hours, description, issued_at, signer_ids, template, name_font, lead_text, intro_text }) {
  const entity = q.entity(entity_id);
  if (!entity) throw new Error('Entidad emisora no encontrada');
  const ids = [].concat(signer_ids || []).map(Number).filter(Boolean);
  const chosen = (ids.length ? ids.map((id) => q.signer(id)) : q.defaultSigners(entity.id))
    .filter((s) => s && s.entity_id === entity.id && s.active).slice(0, 2);
  const signersJson = JSON.stringify(chosen.map((s) => ({ id: s.id, name: s.signer_name, title: s.signer_title || '' })));
  const date = issued_at || new Date().toISOString().slice(0, 10);
  const cert = {
    code: newCode(entity.prefix, date.slice(0, 4)), type: type || 'Diploma',
    recipient_name: recipient_name.trim(), recipient_email: recipient_email.trim().toLowerCase(),
    course: course.trim(), hours: parseInt(hours, 10) > 0 ? parseInt(hours, 10) : 0, description: String(description || '').trim().slice(0, 300) || null, issued_at: date,
  };
  cert.signature = sign(cert, entity);
  const r = db.prepare(`INSERT INTO certificates (code, entity_id, type, recipient_name, recipient_email, course, hours,
      description, issued_at, signature, signers_json, template, name_font, lead_text, intro_text) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(cert.code, entity.id, cert.type, cert.recipient_name, cert.recipient_email, cert.course, cert.hours,
      cert.description, cert.issued_at, cert.signature, signersJson, template || null, name_font || null, lead_text || null, intro_text || null);
  return q.cert(r.lastInsertRowid);
}

function setStatus(id, status, reason) {
  db.prepare('UPDATE certificates SET status = ?, revoked_reason = ? WHERE id = ?')
    .run(status, status === 'revoked' ? (reason || 'Revocado por la entidad emisora') : null, id);
}

function logEmail(certId, to, mode) {
  db.prepare('INSERT INTO email_log (certificate_id, to_email, mode) VALUES (?,?,?)').run(certId, to, mode);
}


/* ---------- Ajustes de la plataforma (datos legales y de contacto) ---------- */
const SETTING_DEFAULTS = {
  operator_name: 'CertiAval', operator_legal_name: '', operator_rfc: '', operator_address: '',
  contact_email: process.env.SMTP_USER || '', privacy_email: '', phone: '', legal_updated: '2026-12-17',
};
function getSettings() {
  const rows = Object.fromEntries(db.prepare('SELECT key, value FROM settings').all().map((r) => [r.key, r.value]));
  return { ...SETTING_DEFAULTS, ...rows };
}
function saveSettings(obj) {
  const st = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const k of Object.keys(SETTING_DEFAULTS)) if (k in obj) st.run(k, String(obj[k] ?? '').trim());
}

/* ---------- Cuentas ---------- */
function hashPassword(pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(String(pw), salt, 64).toString('hex')}`;
}
function checkPassword(pw, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const a = crypto.scryptSync(String(pw), salt, 64), b = Buffer.from(hash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function saveUser(id, u) {
  if (id) {
    const cur = q.user(id); const m = { ...cur, ...u };
    db.prepare('UPDATE users SET email=?, name=?, role=?, entity_id=?, active=? WHERE id=?')
      .run(m.email.toLowerCase(), m.name, m.role, m.role === 'admin' ? null : m.entity_id, m.active ? 1 : 0, id);
    if (u.password) db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(hashPassword(u.password), id);
    return q.user(id);
  }
  const r = db.prepare('INSERT INTO users (email, name, password_hash, role, entity_id, active) VALUES (?,?,?,?,?,1)')
    .run(u.email.toLowerCase(), u.name, hashPassword(u.password), u.role, u.role === 'admin' ? null : u.entity_id);
  return q.user(r.lastInsertRowid);
}
const deleteUser = (id) => db.prepare('DELETE FROM users WHERE id = ?').run(id);
const touchLogin = (id) => db.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").run(id);

/* ---------- Planes y uso ---------- */
function savePlan(id, p) {
  const vals = [p.name, p.tagline || null, p.price_mxn ?? null, p.period || 'mes', p.doc_limit || 0, p.user_limit || 0,
    p.features || null, p.payment_url || null, p.highlighted ? 1 : 0, p.active ? 1 : 0, p.sort || 0];
  if (id) {
    db.prepare(`UPDATE plans SET name=?, tagline=?, price_mxn=?, period=?, doc_limit=?, user_limit=?, features=?, payment_url=?,
      highlighted=?, active=?, sort=? WHERE id=?`).run(...vals, id);
    return q.plan(id);
  }
  const r = db.prepare(`INSERT INTO plans (name, tagline, price_mxn, period, doc_limit, user_limit, features, payment_url,
    highlighted, active, sort) VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(...vals);
  return q.plan(r.lastInsertRowid);
}
const deletePlan = (id) => {
  db.prepare('UPDATE entities SET plan_id = NULL WHERE plan_id = ?').run(id);
  db.prepare('DELETE FROM plans WHERE id = ?').run(id);
};
// Documentos emitidos por la empresa en el periodo actual de su plan (mes o año calendario)
function usage(entity) {
  const plan = entity.plan_id ? q.plan(entity.plan_id) : null;
  const since = plan && plan.period === 'año' ? `${new Date().getFullYear()}-01-01` : new Date().toISOString().slice(0, 8) + '01';
  const used = db.prepare("SELECT COUNT(*) AS n FROM certificates WHERE entity_id = ? AND date(created_at) >= date(?)").get(entity.id, since).n;
  const limit = plan ? plan.doc_limit : 0;
  const expired = !!(entity.plan_until && entity.plan_until < new Date().toISOString().slice(0, 10));
  return { plan, used, limit, remaining: limit ? Math.max(0, limit - used) : Infinity, since, expired,
    users: db.prepare('SELECT COUNT(*) AS n FROM users WHERE entity_id = ?').get(entity.id).n };
}

/* ---------- Solicitudes de contratación ---------- */
function saveLead(l) {
  const r = db.prepare('INSERT INTO leads (name, company, email, phone, plan_id, message) VALUES (?,?,?,?,?,?)')
    .run(l.name, l.company || null, l.email.toLowerCase(), l.phone || null, l.plan_id || null, l.message || null);
  return q.lead(r.lastInsertRowid);
}
const setLeadStatus = (id, status) => db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(status, id);
const deleteLead = (id) => db.prepare('DELETE FROM leads WHERE id = ?').run(id);

/* ---------- Corrección y borrado de documentos ---------- */
// Corregir datos vuelve a firmar el documento: el folio y el QR no cambian.
function updateCertificate(id, f) {
  const cur = q.cert(id); if (!cur) return null;
  const entity = q.entity(cur.entity_id);
  const m = { ...cur, ...f };
  m.recipient_email = m.recipient_email.trim().toLowerCase();
  m.hours = parseInt(m.hours, 10) > 0 ? parseInt(m.hours, 10) : 0;
  m.signature = sign(m, entity);
  db.prepare(`UPDATE certificates SET type=?, recipient_name=?, recipient_email=?, course=?, hours=?, description=?, issued_at=?,
    signature=?, template=?, name_font=?, lead_text=?, intro_text=? WHERE id=?`).run(m.type, m.recipient_name.trim(), m.recipient_email, m.course.trim(), m.hours,
    (m.description || '').trim() || null, m.issued_at, m.signature, m.template || null, m.name_font || null, m.lead_text || null, m.intro_text || null, id);
  return q.cert(id);
}
const setDefaultTemplate = (entityId, t) => db.prepare('UPDATE entities SET default_template = ? WHERE id = ?').run(t, entityId);
const setDefaultLeadText = (entityId, t) => db.prepare('UPDATE entities SET default_lead_text = ? WHERE id = ?').run(t || null, entityId);
const setDefaultIntroText = (entityId, t) => db.prepare('UPDATE entities SET default_intro_text = ? WHERE id = ?').run(t || null, entityId);
const setDefaultNameFont = (entityId, f) => db.prepare('UPDATE entities SET default_name_font = ? WHERE id = ?').run(f || null, entityId);
function deleteCertificate(id) {
  db.prepare('DELETE FROM email_log WHERE certificate_id = ?').run(id);
  db.prepare('DELETE FROM visits WHERE cert_id = ?').run(id);
  db.prepare('DELETE FROM certificates WHERE id = ?').run(id);
}
// Firmar de nuevo todos los documentos de una entidad cuando cambia su identificador (slug)
function resignEntity(entityId) {
  const e = q.entity(entityId);
  for (const c of db.prepare('SELECT * FROM certificates WHERE entity_id = ?').all(entityId)) {
    db.prepare('UPDATE certificates SET signature = ? WHERE id = ?').run(sign(c, e), c.id);
  }
}

// Planes iniciales (sugeridos; se editan en el panel)
function seedPlans() {
  if (db.prepare('SELECT COUNT(*) AS n FROM plans').get().n > 0) return;
  savePlan(null, { name: 'Inicial', tagline: 'Para instructores y equipos pequeños', price_mxn: 990, period: 'mes', doc_limit: 50, user_limit: 1, active: 1, sort: 1,
    features: 'Hasta 50 documentos al mes\nValidación con QR y folio único\nPDF descargable y envío por correo\nPerfil público de la empresa\n1 usuario' });
  savePlan(null, { name: 'Profesional', tagline: 'Para empresas de capacitación', price_mxn: 2490, period: 'mes', doc_limit: 300, user_limit: 3, highlighted: 1, active: 1, sort: 2,
    features: 'Hasta 300 documentos al mes\nCarga masiva desde Excel o CSV\nHasta 2 firmas por documento\nCarrusel de clientes en el perfil\nCompartir en LinkedIn\n3 usuarios' });
  savePlan(null, { name: 'Empresarial', tagline: 'Para universidades y corporativos', price_mxn: null, period: 'mes', doc_limit: 0, user_limit: 0, active: 1, sort: 3,
    features: 'Documentos ilimitados\nUsuarios ilimitados\nAPI de verificación\nAcompañamiento en la puesta en marcha\nSoporte prioritario' });
}
seedPlans();

// Datos iniciales: Sprinteam (MVP) + Dojo Evolve como segunda entidad de ejemplo.
function seed() {
  if (db.prepare('SELECT COUNT(*) AS n FROM entities').get().n > 0) return;
  const assets = path.join(__dirname, '..', 'assets');
  const copyLogo = (name) => {
    const src = path.join(assets, name);
    if (!fs.existsSync(src)) return null;
    fs.copyFileSync(src, path.join(LOGO_DIR, name));
    return name;
  };
  const st = createEntity({
    slug: 'sprinteam', name: 'Sprinteam', prefix: 'ST', legal_name: 'Sprinteam Agile Solutions',
    website: 'https://sprinteam.example', contact_email: 'certificados@dojoevolve.com',
    logo_file: copyLogo('sprinteam.png'), color: '#0c1034', city: 'Ciudad de México', tagline: 'Agile Solutions', accent_color: '#e6da1d',
  });
  saveSigner(null, st.id, { signer_name: 'David Sánchez', signer_title: 'Director de Negocios', is_default: 1 });
  saveSigner(null, st.id, { signer_name: 'Jair González', signer_title: 'Agile Lead Coach', is_default: 1,
    signature_font: 'allura' });
  createEntity({
    slug: 'dojo-evolve', name: 'Dojo Evolve', prefix: 'DE', legal_name: 'Dojo Evolve',
    website: 'https://dojoevolve.example', contact_email: 'certificados@dojoevolve.example',
    logo_file: copyLogo('dojo-evolve.png'), color: '#1d3557', signer_name: 'Dirección Académica',
    signer_title: 'Dojo Evolve', city: 'Ciudad de México',
  });
  migrateLegacySigners();
  issueCertificate({
    entity_id: st.id, type: 'Diploma', recipient_name: 'Ana Sofía Ramírez', recipient_email: 'ana.demo@example.com',
    course: 'Programa de Agilidad y Scrum Master', hours: 112,
    description: 'Fundamentos ágiles, Scrum, Kanban, facilitación y métricas de flujo.', issued_at: '2026-12-12',
  });
}
seed();

/* ---------- Consultas de documentos (quién abre, descarga o valida) ----------
   No se guarda la IP ni datos de la persona: solo una huella anónima que cambia cada día,
   para contar visitantes únicos sin poder identificarlos. */
db.exec(`CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cert_id INTEGER, entity_id INTEGER, code TEXT,
  kind TEXT NOT NULL,      -- view = página de validación, pdf = descarga, api = validación por API, notfound = folio inexistente
  source TEXT NOT NULL,    -- qr, mail, linkedin, buscador, redes, sitio, otro, directo
  visitor TEXT,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS visits_at ON visits(at);
CREATE INDEX IF NOT EXISTS visits_entity ON visits(entity_id, at);`);

function logVisit({ cert_id = null, entity_id = null, code = null, kind, source, visitor }) {
  db.prepare('INSERT INTO visits (cert_id, entity_id, code, kind, source, visitor) VALUES (?,?,?,?,?,?)')
    .run(cert_id, entity_id, code ? String(code).slice(0, 40) : null, kind, source, visitor || null);
}

/* ---------- Pagos con dLocal ----------
   Cada intento de pago queda registrado. El plan se aplica una sola vez (applied_at), cuando dLocal confirma PAID. */
db.exec(`CREATE TABLE IF NOT EXISTS payments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT UNIQUE NOT NULL,
  entity_id INTEGER NOT NULL REFERENCES entities(id),
  plan_id INTEGER NOT NULL REFERENCES plans(id),
  user_id INTEGER,
  amount REAL NOT NULL, currency TEXT NOT NULL DEFAULT 'MXN',
  status TEXT NOT NULL DEFAULT 'CREATED',   -- CREATED, PENDING, PAID, REJECTED, CANCELLED, EXPIRED, ERROR
  status_detail TEXT, method TEXT,
  dlocal_id TEXT, payer_email TEXT, payer_document TEXT,
  applied_at TEXT, plan_until TEXT,
  created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS payments_entity ON payments(entity_id, created_at);`);
{
  const cols = db.prepare('PRAGMA table_info(entities)').all().map((c) => c.name);
  if (!cols.includes('rfc')) db.exec('ALTER TABLE entities ADD COLUMN rfc TEXT'); // para facturar y para dLocal (documento del pagador)
}
function createPaymentRow(p) {
  const r = db.prepare(`INSERT INTO payments (order_id, entity_id, plan_id, user_id, amount, payer_email, payer_document)
    VALUES (?,?,?,?,?,?,?)`).run(p.order_id, p.entity_id, p.plan_id, p.user_id ?? null, p.amount, p.payer_email || null, p.payer_document || null);
  return q.payment(r.lastInsertRowid);
}
function updatePayment(id, f) {
  const keys = Object.keys(f).filter((k) => ['status', 'status_detail', 'method', 'dlocal_id'].includes(k));
  if (!keys.length) return;
  db.prepare(`UPDATE payments SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...keys.map((k) => f[k] ?? null), id);
}
// Pago confirmado: activa el plan pagado. Si la empresa ya tenía ese plan vigente, el periodo se suma al final.
// Se aplica una sola vez aunque dLocal avise varias veces.
function applyPayment(id) {
  const pay = q.payment(id);
  if (!pay || pay.applied_at || pay.status !== 'PAID') return null;
  const e = q.entity(pay.entity_id), plan = q.plan(pay.plan_id);
  const today = new Date().toISOString().slice(0, 10);
  const from = e.plan_id === plan.id && e.plan_until && e.plan_until >= today ? e.plan_until : today;
  const d = new Date(`${from}T12:00:00Z`);
  if (plan.period === 'año') d.setUTCFullYear(d.getUTCFullYear() + 1); else d.setUTCMonth(d.getUTCMonth() + 1);
  const until = d.toISOString().slice(0, 10);
  const r = db.prepare("UPDATE payments SET applied_at = datetime('now'), plan_until = ? WHERE id = ? AND applied_at IS NULL").run(until, id);
  if (!r.changes) return null; // otro aviso ya lo aplicó
  db.prepare('UPDATE entities SET plan_id = ?, plan_until = ? WHERE id = ?').run(plan.id, until, e.id);
  return until;
}
const setEntityRfc = (id, rfc) => db.prepare('UPDATE entities SET rfc = ? WHERE id = ?').run(rfc || null, id);

const visitCount = (entityId, days) => db.prepare(`SELECT COUNT(*) AS n FROM visits WHERE kind = 'view' AND at >= datetime('now', ?)
  ${entityId ? 'AND entity_id = ' + Number(entityId) : ''}`).get(`-${Number(days)} days`).n;

// Cifras del tablero: últimos `days` días (y el periodo anterior para comparar). Horario de Ciudad de México (UTC-6).
function visitStats(entityId, days) {
  const LOCAL = "datetime(v.at, '-6 hours')";
  const ent = entityId ? 'AND v.entity_id = ' + Number(entityId) : '';
  const since = `-${Number(days)} days`, before = `-${Number(days) * 2} days`;
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const totals = one(`SELECT
      SUM(kind = 'view') AS views, COUNT(DISTINCT CASE WHEN kind = 'view' THEN visitor END) AS visitors,
      SUM(kind = 'pdf') AS pdfs, SUM(kind = 'api') AS api, SUM(kind = 'notfound') AS notfound,
      COUNT(DISTINCT CASE WHEN kind IN ('view','pdf') THEN cert_id END) AS docs,
      SUM(kind = 'view' AND source = 'qr') AS qr
    FROM visits v WHERE v.at >= datetime('now', ?) ${ent}`, since);
  const prev = one(`SELECT SUM(kind = 'view') AS views FROM visits v
    WHERE v.at >= datetime('now', ?) AND v.at < datetime('now', ?) ${ent}`, before, since);
  const daily = all(`SELECT date(${LOCAL}) AS d, SUM(kind = 'view') AS views, COUNT(DISTINCT CASE WHEN kind = 'view' THEN visitor END) AS visitors,
      SUM(kind = 'pdf') AS pdfs
    FROM visits v WHERE v.at >= datetime('now', ?) ${ent} GROUP BY d ORDER BY d`, since);
  const sources = all(`SELECT source, COUNT(*) AS n FROM visits v
    WHERE kind = 'view' AND v.at >= datetime('now', ?) ${ent} GROUP BY source ORDER BY n DESC`, since);
  const top = all(`SELECT c.id, c.code, c.recipient_name, c.course, c.type, e.name AS entity_name,
      SUM(v.kind = 'view') AS views, SUM(v.kind = 'pdf') AS pdfs, MAX(v.at) AS last
    FROM visits v JOIN certificates c ON c.id = v.cert_id JOIN entities e ON e.id = c.entity_id
    WHERE v.kind IN ('view','pdf') AND v.at >= datetime('now', ?) ${ent}
    GROUP BY c.id ORDER BY views DESC, pdfs DESC, last DESC LIMIT 10`, since);
  const byEntity = entityId ? [] : all(`SELECT e.id, e.name, SUM(v.kind = 'view') AS views, SUM(v.kind = 'pdf') AS pdfs,
      COUNT(DISTINCT v.cert_id) AS docs
    FROM visits v JOIN entities e ON e.id = v.entity_id
    WHERE v.kind IN ('view','pdf') AND v.at >= datetime('now', ?) GROUP BY e.id ORDER BY views DESC`, since);
  const recent = all(`SELECT ${LOCAL} AS at, v.kind, v.source, v.code, c.recipient_name, c.id AS cert_id
    FROM visits v LEFT JOIN certificates c ON c.id = v.cert_id
    WHERE v.kind != 'notfound' ${ent} ORDER BY v.at DESC, v.id DESC LIMIT 10`);
  const missing = entityId ? [] : all(`SELECT v.code, COUNT(*) AS n, MAX(${LOCAL}) AS last FROM visits v
    WHERE kind = 'notfound' AND v.at >= datetime('now', ?) GROUP BY v.code ORDER BY last DESC LIMIT 10`, since);
  const today = one(`SELECT date('now', '-6 hours') AS d`).d;
  return { days, totals, prev, daily, sources, top, byEntity, recent, missing, today };
}

module.exports = { createPaymentRow, updatePayment, applyPayment, setEntityRfc, logVisit, visitStats, visitCount, SESSION_KEY, getSettings, saveSettings, hashPassword, checkPassword, saveUser, deleteUser, touchLogin, savePlan, deletePlan, usage,
  saveLead, setLeadStatus, deleteLead, updateCertificate, deleteCertificate, setDefaultTemplate, setDefaultNameFont, setDefaultLeadText, setDefaultIntroText, resignEntity,
  db, q, createEntity, updateEntity, saveClient, deleteClient, saveSigner, signersFor, issueCertificate, setStatus, logEmail, verifySignature, LOGO_DIR, DATA_DIR };
