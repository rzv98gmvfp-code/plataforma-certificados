// Cobros con dLocal (API de Payins, flujo REDIRECT): la persona paga en la página segura de dLocal
// (tarjeta, OXXO o SPEI), así ningún dato de tarjeta pasa por este servidor.
// Documentación: https://docs.dlocal.com/docs/integrate-checkout y https://docs.dlocal.com/docs/generate-signature
//
// Variables de entorno (nunca en el código ni en el repositorio):
//   DLOCAL_X_LOGIN, DLOCAL_X_TRANS_KEY, DLOCAL_SECRET_KEY  — credenciales del panel de dLocal (Developers → Integration)
//   DLOCAL_ENV = live | sandbox                             — por omisión, live
const crypto = require('crypto');

const X_LOGIN = process.env.DLOCAL_X_LOGIN || '';
const X_TRANS_KEY = process.env.DLOCAL_X_TRANS_KEY || '';
const SECRET = process.env.DLOCAL_SECRET_KEY || '';
const MODE = String(process.env.DLOCAL_ENV || 'live').toLowerCase() === 'sandbox' ? 'sandbox' : 'live';
// DLOCAL_BASE_URL solo para pruebas locales con un servidor simulado
const BASE = process.env.DLOCAL_BASE_URL || (MODE === 'sandbox' ? 'https://sandbox.dlocal.com' : 'https://api.dlocal.com');
const ready = !!(X_LOGIN && X_TRANS_KEY && SECRET);

// Firma V2: HMAC-SHA256 (hex) de X-Login + X-Date + cuerpo, con la llave secreta
const signature = (xDate, body) => crypto.createHmac('sha256', SECRET).update(`${X_LOGIN}${xDate}${body}`).digest('hex');

async function call(method, path, payload) {
  if (!ready) throw new Error('dLocal no está configurado');
  const body = payload ? JSON.stringify(payload) : '';
  const xDate = new Date().toISOString();
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'X-Date': xDate, 'X-Login': X_LOGIN, 'X-Trans-Key': X_TRANS_KEY, 'X-Version': '2.1',
      'Content-Type': 'application/json', 'User-Agent': 'CertiAval/1.0',
      Authorization: `V2-HMAC-SHA256, Signature: ${signature(xDate, body)}`,
    },
    body: payload ? body : undefined,
    signal: AbortSignal.timeout(20000),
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

// Crea el cobro y devuelve { id, status, redirect_url }. Sin payment_method_id: la página de dLocal muestra
// todos los métodos activos en la cuenta para México (tarjeta, OXXO, SPEI…).
function createPayment({ amount, orderId, description, payer, notificationUrl, callbackUrl }) {
  return call('POST', '/payments', {
    amount: Number(amount.toFixed(2)), currency: 'MXN', country: 'MX',
    payment_method_flow: 'REDIRECT',
    payer: { name: payer.name, email: payer.email, document: payer.document, user_reference: payer.reference },
    order_id: orderId, description: description.slice(0, 100),
    notification_url: notificationUrl, callback_url: callbackUrl,
  });
}

const getPayment = (id) => call('GET', `/payments/${encodeURIComponent(id)}`);

// Aviso de dLocal: viene firmado igual que nuestras peticiones (X-Login + X-Date + cuerpo tal como llegó)
function verifyNotification(headers, rawBody) {
  if (!ready) return false;
  const xDate = headers['x-date'] || '';
  const got = String(headers.authorization || '');
  const want = `V2-HMAC-SHA256, Signature: ${signature(xDate, rawBody)}`;
  const a = Buffer.from(got), b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { ready, MODE, createPayment, getPayment, verifyNotification };
