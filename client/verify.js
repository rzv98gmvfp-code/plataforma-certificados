// Verificación en vivo: al escribir o pegar un folio se consulta /api/verificar y se muestra el resultado
// sin salir de la página. El botón de cámara lee el QR con BarcodeDetector cuando el navegador lo ofrece.
import { animate } from 'motion';
import { reduce } from './page-motion.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const fmtDate = (d) => { const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return y ? `${dd} de ${MONTHS[m - 1]} de ${y}` : ''; };
const FULL = /^[A-Z0-9]{2,6}-\d{4}-[A-Z0-9]{8}$/;

// Misma limpieza que el servidor: enlaces …/v/FOLIO, espacios, O/I/L en el año
export function normCode(s) {
  let t = String(s || '').trim();
  const m = t.match(/\/v\/([^/?#\s]+)/i);
  if (m) { try { t = decodeURIComponent(m[1]); } catch { t = m[1]; } }
  const parts = t.toUpperCase().replace(/\s+/g, '').split('-');
  if (parts.length === 3 && /^[\dOIL]{4}$/.test(parts[1])) parts[1] = parts[1].replace(/O/g, '0').replace(/[IL]/g, '1');
  return parts.join('-');
}

const ICON = {
  ok: '<path d="M5 12.5l4.5 4.5L19 7.5" />',
  bad: '<path d="M6 6l12 12 M18 6L6 18" />',
  none: '<path d="M11 18a7 7 0 100-14 7 7 0 000 14z M16 16l5 5" />',
};
const ico = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

function card(r) {
  if (!r.found) {
    return `<div class="vcard none"><span class="vc-icon">${ico('none')}</span><div>
      <b>No encontramos ese folio</b><p>Revisa que esté completo y bien escrito, o escanea el QR del documento.</p></div></div>`;
  }
  const state = r.valid ? 'ok' : 'bad';
  const label = r.valid ? 'Documento válido' : r.status === 'revoked' ? 'Documento revocado' : 'Documento no válido';
  return `<div class="vcard ${state}"><span class="vc-icon">${ico(state)}</span><div class="vc-body">
    <b>${label}</b>
    <p class="vc-who">${esc(r.type)} de <strong>${esc(r.recipient)}</strong></p>
    <p>${esc(r.course)}${r.hours ? ` · ${r.hours} horas` : ''}</p>
    <p class="vc-meta">Emitido por <strong>${esc(r.issuer.name)}</strong> el ${fmtDate(r.issuedAt)} · Folio ${esc(r.code)}</p>
    </div><a class="btn ${r.valid ? 'primary' : ''}" href="/v/${encodeURIComponent(r.code)}">Ver documento</a></div>`;
}

function setup(box) {
  const form = box.querySelector('form');
  const input = box.querySelector('[data-verify-input]');
  const out = box.querySelector('[data-verify-result]');
  let timer; let last = ''; let ctrl;

  const show = (html) => {
    out.innerHTML = html;
    const el = out.firstElementChild;
    if (el && !reduce) animate(el, { opacity: [0, 1], y: [8, 0] }, { duration: 0.3, ease: [0.16, 1, 0.3, 1] });
  };

  async function check(code, { force = false } = {}) {
    if (!code || (code === last && !force)) return;
    last = code;
    ctrl?.abort(); ctrl = new AbortController();
    show('<div class="vcard loading"><span class="spin" aria-hidden="true"></span><span>Buscando el folio…</span></div>');
    try {
      const res = await fetch(`/api/verificar/${encodeURIComponent(code)}`, { signal: ctrl.signal, headers: { accept: 'application/json' } });
      const r = await res.json();
      show(card(r));
    } catch (e) {
      if (e.name !== 'AbortError') { last = ''; out.innerHTML = ''; }
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const code = normCode(input.value);
    if (!code) { last = ''; out.innerHTML = ''; return; }
    if (/\/v\//i.test(input.value)) input.value = code; // un enlace pegado se convierte en su folio
    // Consulta solo cuando el folio está completo (o se pegó un enlace) para no mostrar errores a medio escribir
    if (FULL.test(code)) timer = setTimeout(() => check(code), 250);
    else if (out.querySelector('.vcard')) { last = ''; out.innerHTML = ''; }
  });
  input.addEventListener('paste', () => setTimeout(() => {
    const code = normCode(input.value);
    if (code !== input.value) input.value = code;
  }, 0));
  if (!('nocheck' in box.dataset) && input.value && FULL.test(normCode(input.value))) check(normCode(input.value));

  // Escáner de QR con la cámara
  const scanBtn = box.querySelector('[data-scan]');
  if (scanBtn && 'BarcodeDetector' in window && navigator.mediaDevices?.getUserMedia) {
    scanBtn.hidden = false;
    scanBtn.addEventListener('click', () => scan((text) => {
      const code = normCode(text);
      input.value = code;
      check(code, { force: true });
    }));
  }
}

async function scan(onCode) {
  let detector;
  try { detector = new window.BarcodeDetector({ formats: ['qr_code'] }); } catch { return; }
  const dlg = document.createElement('dialog');
  dlg.className = 'scanner';
  dlg.innerHTML = `<div class="sc-frame"><video playsinline muted></video><span class="sc-target"></span></div>
    <p>Apunta la cámara al código QR del documento.</p><button class="btn" type="button">Cancelar</button>`;
  document.body.appendChild(dlg);
  const video = dlg.querySelector('video');
  let stream; let running = true;
  const close = () => { running = false; stream?.getTracks().forEach((t) => t.stop()); dlg.close(); dlg.remove(); };
  dlg.querySelector('button').addEventListener('click', close);
  dlg.addEventListener('cancel', close);
  dlg.showModal();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch {
    dlg.querySelector('p').textContent = 'No pudimos usar la cámara. Revisa el permiso del navegador o escribe el folio.';
    return;
  }
  video.srcObject = stream; await video.play();
  const tick = async () => {
    if (!running) return;
    try {
      const [hit] = await detector.detect(video);
      if (hit?.rawValue) { close(); onCode(hit.rawValue); return; }
    } catch { /* cuadro aún no listo */ }
    requestAnimationFrame(tick);
  };
  tick();
}

export function setupVerify() {
  document.querySelectorAll('[data-verify]').forEach(setup);
}
