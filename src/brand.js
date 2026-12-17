// Marca CertiAval: una "C" que se cierra con una palomita (certificado + aval).
// LOGO_MARK: símbolo en línea para la web. dark=true aclara la "C" para fondos oscuros.
const LOGO_MARK = (id = 'h', dark = false) => `<svg class="brand-mark" viewBox="0 0 64 64" aria-hidden="true">
  <defs>
    <linearGradient id="${id}c" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="${dark ? '#a5b4fc' : '#4f46e5'}"/><stop offset="1" stop-color="${dark ? '#6366f1' : '#1e1b4b'}"/>
    </linearGradient>
    <linearGradient id="${id}k" x1="20" y1="44" x2="60" y2="8" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#2dd4bf"/><stop offset="1" stop-color="#10b981"/>
    </linearGradient>
  </defs>
  <path class="mark-c" d="M47.5 17.5 A21 21 0 1 0 49 44" fill="none" stroke="url(#${id}c)" stroke-width="9" stroke-linecap="round"/>
  <path class="check" d="M22 33 L30 41 L57 12" fill="none" stroke="url(#${id}k)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const WORDMARK = '<span class="wordmark"><b>Certi</b><span>Aval</span></span>';
const BRAND_NAME = 'CertiAval';

module.exports = { LOGO_MARK, WORDMARK, BRAND_NAME };
