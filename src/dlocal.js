// Cobros con dLocal: la persona paga en la página segura de dLocal (tarjeta, OXXO o SPEI),
// así ningún dato de tarjeta pasa por este servidor. Admite dos productos de dLocal:
//
// 1) dLocal Go (negocios pequeños) — https://docs.dlocalgo.com/integration-api/
//    DLOCAL_API_KEY, DLOCAL_SECRET_KEY  — panel de dLocal Go → Integraciones → API
// 2) dLocal Payins (empresas)         — https://docs.dlocal.com/docs/integrate-checkout
//    DLOCAL_X_LOGIN, DLOCAL_X_TRANS_KEY, DLOCAL_SECRET_KEY
//
// DLOCAL_ENV = live | sandbox — por omisión, live. Las claves de pruebas y de producción son distintas.
// Variables solo en el servidor: nunca en el código ni en el repositorio.
const crypto = require('crypto');

const API_KEY = process.env.DLOCAL_API_KEY || '';
const X_LOGIN = process.env.DLOCAL_X_LOGIN || '';
const X_TRANS_KEY = process.env.DLOCAL_X_TRANS_KEY || '';
const SECRET = process.env.DLOCAL_SECRET_KEY || '';
const MODE = String(process.env.DLOCAL_ENV || 'live').toLowerCase() === 'sandbox' ? 'sandbox' : 'live';
// Con X-Login se usa la API de Payins; si no, dLocal Go
const PRODUCT = X_LOGIN ? 'payins' : 'go';
const ready = PRODUCT === 'payins' ? !!(X_LOGIN && X_TRANS_KEY && SECRET) : !!(API_KEY && SECRET);
// DLOCAL_BASE_URL solo para pruebas locales con un servidor simulado
const BASE = process.env.DLOCAL_BASE_URL || (PRODUCT === 'go'
  ? (MODE === 'sandbox' ? 'https://api-sbx.dlocalgo.com' : 'https://api.dlocalgo.com')
  : (MODE === 'sandbox' ? 'https://sandbox.dlocal.com' : 'https://api.dlocal.com'));

const hmac = (msg) => crypto.createHmac('sha256', SECRET).update(msg).digest('hex');
const sameText = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

async function call(method, path, payload) {
  if (!ready) throw new Error('dLocal no está configurado');
  const body = payload ? JSON.stringify(payload) : '';
  const headers = { 'Content-Type': 'application/json', 'User-Agent': 'CertiAval/1.0' };
  if (PRODUCT === 'go') {
    headers.Authorization = `Bearer ${API_KEY}:${SECRET}`;
  } else {
    // Firma V2: HMAC-SHA256 (hex) de X-Login + X-Date + cuerpo, con la llave secreta
    const xDate = new Date().toISOString();
    Object.assign(headers, { 'X-Date': xDate, 'X-Login': X_LOGIN, 'X-Trans-Key': X_TRANS_KEY, 'X-Version': '2.1',
      Authorization: `V2-HMAC-SHA256, Signature: ${hmac(`${X_LOGIN}${xDate}${body}`)}` });
  }
  const res = await fetch(BASE + (PRODUCT === 'go' ? `/v1${path}` : path), {
    method, headers, body: payload ? body : undefined, signal: AbortSignal.timeout(20000),
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { /* respuesta no JSON */ }
  if (!res.ok) {
    const err = new Error(`dLocal ${res.status}: ${data && (data.message || data.code) ? `${data.code || ''} ${data.message || ''}`.trim() : text.slice(0, 200)}`);
    err.status = res.status; err.data = data;
    throw err;
  }
  return data;
}

// Crea el cobro y devuelve { id, status, redirect_url }. Sin método fijo: la página de dLocal muestra
// todos los métodos activos en la cuenta para México (tarjeta, OXXO, SPEI…).
function createPayment({ amount, orderId, description, payer, notificationUrl, callbackUrl }) {
  const base = { amount: Number(amount.toFixed(2)), currency: 'MXN', country: 'MX', order_id: orderId,
    description: description.slice(0, 100), notification_url: notificationUrl };
  if (PRODUCT === 'go') {
    return call('POST', '/payments', { ...base, success_url: callbackUrl, back_url: callbackUrl,
      payer: { name: payer.name, email: payer.email, document_type: payer.document.length === 18 ? 'CURP' : 'RFC',
        document: payer.document, user_reference: payer.reference } });
  }
  return call('POST', '/payments', { ...base, payment_method_flow: 'REDIRECT', callback_url: callbackUrl,
    payer: { name: payer.name, email: payer.email, document: payer.document, user_reference: payer.reference } });
}

const getPayment = (id) => call('GET', `/payments/${encodeURIComponent(id)}`);

// Aviso de dLocal. Go firma API key + cuerpo; Payins firma X-Login + X-Date + cuerpo (tal como llegó).
function verifyNotification(headers, rawBody) {
  if (!ready) return false;
  const msg = PRODUCT === 'go' ? `${API_KEY}${rawBody}` : `${X_LOGIN}${headers['x-date'] || ''}${rawBody}`;
  return sameText(String(headers.authorization || '').trim(), `V2-HMAC-SHA256, Signature: ${hmac(msg)}`);
}

module.exports = { ready, MODE, PRODUCT, createPayment, getPayment, verifyNotification };
