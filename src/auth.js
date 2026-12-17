// Sesiones con cookie firmada (HMAC). Sin estado en servidor: la cookie guarda usuario, rol, empresa y vencimiento.
const crypto = require('crypto');
const { SESSION_KEY, q, checkPassword, touchLogin } = require('./db');

const COOKIE = 'ca_sess';
const MAX_AGE = 12 * 3600; // 12 horas
const SECURE = /^https:/.test(process.env.BASE_URL || '');
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'cambiar-esta-clave';

const b64 = (s) => Buffer.from(s).toString('base64url');
const mac = (s) => crypto.createHmac('sha256', SESSION_KEY).update(s).digest('base64url');
const safeEq = (a, b) => {
  const x = crypto.createHash('sha256').update(String(a)).digest(), y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

function parseCookies(req) {
  return Object.fromEntries(String(req.headers.cookie || '').split(';').map((p) => p.trim().split('='))
    .filter(([k, v]) => k && v).map(([k, v]) => [k, decodeURIComponent(v)]));
}

function setSession(res, user) {
  const body = b64(JSON.stringify({ u: user.id, r: user.role, e: user.entity_id || null, n: user.name, x: Date.now() + MAX_AGE * 1000 }));
  res.setHeader('Set-Cookie', `${COOKIE}=${body}.${mac(body)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}${SECURE ? '; Secure' : ''}`);
}
function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${SECURE ? '; Secure' : ''}`);
}

// Devuelve el usuario de la sesión o null. Los usuarios de la base se vuelven a leer para respetar bajas y cambios de rol.
function currentUser(req) {
  const raw = parseCookies(req)[COOKIE];
  if (!raw || !raw.includes('.')) return null;
  const [body, sig] = raw.split('.');
  if (!safeEq(mac(body), sig)) return null;
  let s; try { s = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch { return null; }
  if (!s.x || s.x < Date.now()) return null;
  if (s.u === 0) return { id: 0, name: 'Administrador', role: 'admin', entity_id: null, email: ADMIN_USER };
  const u = q.user(s.u);
  if (!u || !u.active) return null;
  if (u.role === 'entity' && !q.entity(u.entity_id)) return null;
  return { id: u.id, name: u.name, role: u.role, entity_id: u.entity_id, email: u.email };
}

// Inicio de sesión: la cuenta maestra (variables de entorno) o un usuario de la base
function login(identifier, password) {
  const id = String(identifier || '').trim();
  if (safeEq(id, ADMIN_USER) && safeEq(password, ADMIN_PASSWORD)) return { id: 0, name: 'Administrador', role: 'admin', entity_id: null };
  const u = q.userByEmail(id);
  if (!u || !u.active || !checkPassword(password, u.password_hash)) return null;
  touchLogin(u.id);
  return u;
}

// Límite simple de intentos por IP (10 cada 15 minutos)
const attempts = new Map();
function tooManyAttempts(ip) {
  const now = Date.now();
  const list = (attempts.get(ip) || []).filter((t) => now - t < 15 * 60e3);
  attempts.set(ip, list);
  return list.length >= 10;
}
const failedAttempt = (ip) => attempts.set(ip, [...(attempts.get(ip) || []), Date.now()]);

module.exports = { currentUser, setSession, clearSession, login, tooManyAttempts, failedAttempt, ADMIN_PASSWORD };
