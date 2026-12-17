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
  // Perfil público de la entidad
  for (const [col, type] of [['tagline', 'TEXT'], ['about', 'TEXT'], ['linkedin_url', 'TEXT'], ['accent_color', 'TEXT']]) {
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
      COUNT(DISTINCT recipient_email) AS people, COUNT(DISTINCT course) AS programs
      FROM certificates WHERE entity_id = ? AND status = 'valid'`).get(entityId),
  entityPrograms: (entityId) => db.prepare(`SELECT course, MAX(hours) AS hours, COUNT(*) AS documents
      FROM certificates WHERE entity_id = ? AND status = 'valid' GROUP BY course ORDER BY documents DESC, course LIMIT 12`).all(entityId),
  stats: () => db.prepare(`SELECT
      (SELECT COUNT(*) FROM certificates) AS total,
      (SELECT COUNT(*) FROM certificates WHERE status = 'valid') AS valid,
      (SELECT COUNT(*) FROM certificates WHERE status = 'revoked') AS revoked,
      (SELECT COALESCE(SUM(hours),0) FROM certificates WHERE status = 'valid') AS hours,
      (SELECT COUNT(*) FROM email_log WHERE mode <> 'error') AS emails,
      (SELECT COUNT(*) FROM email_log WHERE mode = 'error') AS email_errors`).get(),
};

function createEntity(e) {
  const r = db.prepare(`INSERT INTO entities (slug, name, prefix, legal_name, website, contact_email, logo_file, color,
      signer_name, signer_title, linkedin_org_id, city, active, signature_mode, signature_file, signature_font)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(e.slug, e.name, e.prefix, e.legal_name || null, e.website || null,
    e.contact_email || null, e.logo_file || null, e.color || '#1f3a8a', e.signer_name || null, e.signer_title || null,
    e.linkedin_org_id || null, e.city || null, e.active === 0 ? 0 : 1, e.signature_mode || 'generated',
    e.signature_file || null, e.signature_font || 'great-vibes');
  if (e.tagline || e.about || e.linkedin_url || e.accent_color) {
    updateEntity(r.lastInsertRowid, { tagline: e.tagline, about: e.about, linkedin_url: e.linkedin_url, accent_color: e.accent_color });
  }
  return q.entity(r.lastInsertRowid);
}

function updateEntity(id, e) {
  const cur = q.entity(id);
  const m = { ...cur, ...e };
  db.prepare(`UPDATE entities SET name=?, prefix=?, legal_name=?, website=?, contact_email=?, logo_file=?, color=?,
      signer_name=?, signer_title=?, linkedin_org_id=?, city=?, active=?, signature_mode=?, signature_file=?,
      signature_font=?, tagline=?, about=?, linkedin_url=?, accent_color=? WHERE id=?`)
    .run(m.name, m.prefix, m.legal_name, m.website, m.contact_email, m.logo_file, m.color, m.signer_name,
      m.signer_title, m.linkedin_org_id, m.city, m.active ? 1 : 0, m.signature_mode || 'generated', m.signature_file || null,
      m.signature_font || 'great-vibes', m.tagline || null, m.about || null, m.linkedin_url || null, m.accent_color || null, id);
  return q.entity(id);
}

function saveClient(entityId, c) {
  const n = db.prepare('SELECT COALESCE(MAX(sort),0) + 1 AS n FROM clients WHERE entity_id = ?').get(entityId).n;
  db.prepare('INSERT INTO clients (entity_id, name, logo_file, website, sort) VALUES (?,?,?,?,?)')
    .run(entityId, c.name, c.logo_file || null, c.website || null, n);
}
const deleteClient = (id) => db.prepare('DELETE FROM clients WHERE id = ?').run(id);

function saveSigner(id, entityId, s) {
  const cur = id ? q.signer(id) : {};
  const m = { ...cur, ...s };
  if (id) {
    db.prepare(`UPDATE signers SET signer_name=?, signer_title=?, signature_mode=?, signature_file=?, signature_font=?,
      is_default=?, active=? WHERE id=?`).run(m.signer_name, m.signer_title || null, m.signature_mode || 'generated',
      m.signature_file || null, m.signature_font || 'great-vibes', m.is_default ? 1 : 0, m.active ? 1 : 0, id);
    return q.signer(id);
  }
  const r = db.prepare(`INSERT INTO signers (entity_id, signer_name, signer_title, signature_mode, signature_file, signature_font,
    is_default, active) VALUES (?,?,?,?,?,?,?,?)`).run(entityId, m.signer_name, m.signer_title || null, m.signature_mode || 'generated',
    m.signature_file || null, m.signature_font || 'great-vibes', m.is_default ? 1 : 0, m.active === 0 ? 0 : 1);
  return q.signer(r.lastInsertRowid);
}

// Firmas que se dibujan en un documento: las congeladas al emitir o, en documentos anteriores, las de la entidad.
// La apariencia (imagen o estilo) se toma del firmante actual; nombre y cargo, de lo guardado en el documento.
function signersFor(cert, entity) {
  const shape = (rec, name, title) => ({
    signer_name: name, signer_title: title || '',
    signature_mode: rec && rec.active !== undefined ? rec.signature_mode : 'none',
    signature_file: rec ? rec.signature_file : null, signature_font: rec ? rec.signature_font : null,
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

function issueCertificate({ entity_id, type, recipient_name, recipient_email, course, hours, description, issued_at, signer_ids }) {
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
    course: course.trim(), hours: parseInt(hours, 10) > 0 ? parseInt(hours, 10) : 0, description: (description || '').trim() || null, issued_at: date,
  };
  cert.signature = sign(cert, entity);
  const r = db.prepare(`INSERT INTO certificates (code, entity_id, type, recipient_name, recipient_email, course, hours,
      description, issued_at, signature, signers_json) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
    .run(cert.code, entity.id, cert.type, cert.recipient_name, cert.recipient_email, cert.course, cert.hours,
      cert.description, cert.issued_at, cert.signature, signersJson);
  return q.cert(r.lastInsertRowid);
}

function setStatus(id, status, reason) {
  db.prepare('UPDATE certificates SET status = ?, revoked_reason = ? WHERE id = ?')
    .run(status, status === 'revoked' ? (reason || 'Revocado por la entidad emisora') : null, id);
}

function logEmail(certId, to, mode) {
  db.prepare('INSERT INTO email_log (certificate_id, to_email, mode) VALUES (?,?,?)').run(certId, to, mode);
}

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

module.exports = { db, q, createEntity, updateEntity, saveClient, deleteClient, saveSigner, signersFor, issueCertificate, setStatus, logEmail, verifySignature, LOGO_DIR, DATA_DIR };
