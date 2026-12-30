// Páginas públicas de CertiAval: portada, planes, contratación e inicio de sesión.
const { esc, hasLogo, BASE_URL } = require('./util');
const { layout, alert, jsonLd, ASSET_V } = require('./layout');
const { LOGO_MARK } = require('./brand');

const money = (n) => `$${Number(n).toLocaleString('es-MX')}`;
const lines = (t) => String(t || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
const entityLogo = (e) => (hasLogo(e) ? `<img src="/logos/${encodeURIComponent(e.logo_file)}" alt="${esc(e.name)}" loading="lazy">` : `<span>${esc(e.name)}</span>`);

const icon = {
  issue: '<path d="M7 3h7l5 5v13H7z M14 3v5h5 M10 13h6 M10 17h4" />',
  qr: '<path d="M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h2v2h-2z M18 14h2v2h-2z M14 18h2v2h-2z M18 18h2v2h-2z" />',
  shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z M8.5 12l2.5 2.5 4.5-5" />',
  linkedin: '<path d="M4 9h3.5v11H4z M5.75 4a2 2 0 110 4 2 2 0 010-4z M10 9h3.3v1.6c.5-.9 1.8-1.9 3.6-1.9 3.6 0 4.1 2.3 4.1 5.3V20h-3.5v-5.3c0-1.3 0-2.9-1.8-2.9s-2.1 1.4-2.1 2.8V20H10z" />',
  excel: '<path d="M5 4h14v16H5z M5 9h14 M5 14h14 M10 4v16" />',
  sign: '<path d="M3 17c3-4 5-9 7-9s-1 9 2 9 3-5 5-5 2 3 4 3 M3 21h18" />',
  mail: '<path d="M3 6h18v12H3z M3 7l9 6 9-6" />',
  profile: '<path d="M4 5h16v14H4z M8 10a2 2 0 104 0 2 2 0 00-4 0 M6.5 16c.6-1.8 2-2.8 3.5-2.8s2.9 1 3.5 2.8 M15 9h3 M15 12h3" />',
  lock: '<path d="M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 017 0v3" />',
  users: '<path d="M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5 M16 4.5a3.5 3.5 0 010 6.5 M18 14.8c1.8.7 3 2.5 3.5 5.2" />',
  search: '<path d="M11 18a7 7 0 100-14 7 7 0 000 14z M16 16l5 5" />',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z M12 17a3.5 3.5 0 100-7 3.5 3.5 0 000 7z" />',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5" />',
  x: '<path d="M6 6l12 12 M18 6L6 18" />',
  help: '<path d="M12 21a9 9 0 100-18 9 9 0 000 18z M9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5 M12 17.2v.1" />',
};
const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon[k]}</svg>`;

const perMonth = (p) => (p.doc_limit ? (p.period === 'año' ? p.doc_limit / 12 : p.doc_limit) : 0);
const perDoc = (p) => (p.price_mxn != null && p.doc_limit ? p.price_mxn / p.doc_limit : null);
const money2 = (n) => `$${n.toLocaleString('es-MX', { minimumFractionDigits: n < 100 ? 2 : 0, maximumFractionDigits: n < 100 ? 2 : 0 })}`;

// Las líneas de límites ya se muestran en el recuadro de límites del plan
const LIMIT_LINE = /^(hasta [\d,.]+ documentos|documentos ilimitados|usuarios ilimitados|[\d,.]+ usuarios?)\b/i;

function planCards(plans) {
  return `<div class="plans" data-stagger>${plans.map((p) => `
  <article class="plan ${p.highlighted ? 'featured' : ''}" data-plan data-name="${esc(p.name)}" data-docs="${perMonth(p)}" data-users="${p.user_limit || 0}" data-price="${p.price_mxn ?? ''}">
    ${p.highlighted ? '<span class="plan-badge">Más elegido</span>' : ''}
    <span class="plan-badge rec" hidden>Recomendado para ti</span>
    <h3>${esc(p.name)}</h3>
    ${p.tagline ? `<p class="muted">${esc(p.tagline)}</p>` : ''}
    <div class="price">${p.price_mxn != null ? `<b>${money(p.price_mxn)}</b><span>MXN / ${esc(p.period)}<br>más IVA</span>` : '<b class="quote">A la medida</b><span>Cotización según volumen</span>'}</div>
    <div class="plan-limits">
      <span>${svg('issue')}${p.doc_limit ? `${p.doc_limit.toLocaleString('es-MX')} documentos / ${esc(p.period)}` : 'Documentos ilimitados'}</span>
      <span>${svg('users')}${p.user_limit ? `${p.user_limit} ${p.user_limit === 1 ? 'usuario' : 'usuarios'} del panel` : 'Usuarios ilimitados'}</span>
    </div>
    ${perDoc(p) != null ? `<p class="per-doc">≈ <b>${money2(perDoc(p))}</b> por documento si usas el plan completo</p>` : '<p class="per-doc">Precio por volumen para grandes emisiones</p>'}
    <ul>${lines(p.features).filter((f) => !LIMIT_LINE.test(f)).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    ${p.payment_url
      ? `<a class="btn ${p.highlighted ? 'primary' : ''} block big" href="${esc(p.payment_url)}" target="_blank" rel="noopener">Contratar ${esc(p.name)}</a>
         <a class="tiny center-link" href="/contratar?plan=${p.id}">o habla con nosotros</a>`
      : `<a class="btn ${p.highlighted ? 'primary' : ''} block big" href="/contratar?plan=${p.id}">${p.price_mxn != null ? `Empezar con ${esc(p.name)}` : 'Solicitar cotización'}</a>`}
  </article>`).join('')}</div>`;
}

const FAQ = [
  ['¿Cómo sabe alguien que un diploma es auténtico?', 'Cada documento lleva un folio único y un código QR. Al escanearlo se abre su página de verificación en CertiAval, que confirma quién lo emitió, a quién, el programa, las horas y la fecha. Además, cada documento tiene una firma digital: si alguien cambia un dato, la verificación lo detecta.'],
  ['¿Tiene validez oficial?', 'CertiAval acredita que el documento fue emitido por la empresa que aparece en él. La validez académica u oficial (por ejemplo ante la SEP o la STPS) depende de la empresa emisora y de sus registros, no de la plataforma.'],
  ['¿Puedo cargar a todo mi grupo de una vez?', 'Sí. Subes un Excel o CSV con nombre y correo, revisas la lista y emites todos los documentos en un paso. Cada persona recibe el suyo por correo.'],
  ['¿Qué pasa si me equivoco en un nombre?', 'Lo corriges desde tu panel. El folio y el QR no cambian, así que el documento que ya se compartió sigue funcionando. También puedes revocar un documento y la verificación lo mostrará como revocado.'],
  ['¿Mis documentos siguen validando si cambio de plan?', 'Sí. Los documentos ya emitidos se mantienen verificables; el plan solo limita cuántos documentos nuevos puedes emitir por periodo.'],
  ['¿Cómo pago?', 'Si el plan tiene enlace de pago, puedes pagar en línea al contratarlo. Si no, escríbenos desde “Contratar” y te indicamos las formas de pago disponibles.'],
];

function landing({ entities, stats, plans }) {
  const features = [
    ['qr', 'QR y folio único', 'Cada documento se verifica al instante desde cualquier celular, sin instalar nada.'],
    ['shield', 'A prueba de alteraciones', 'Una firma digital protege nombre, programa, horas y fecha. Si algo cambia, se detecta.'],
    ['excel', 'Carga masiva', 'Emite a todo un grupo desde Excel o CSV y envía cada documento por correo.'],
    ['sign', '126 plantillas y firmas', 'Elige entre 126 diseños, clásicos y modernos. Hasta dos firmas: dibujada, escaneada o en 18 estilos de letra.'],
    ['linkedin', 'Directo a LinkedIn', 'Tus egresados lo agregan a su perfil con un clic, con tu empresa como emisora.'],
    ['profile', 'Perfil público de tu empresa', 'Tus programas, cifras y clientes en una página animada que da confianza.'],
  ];
  return layout({
    title: 'Diplomas y certificados verificables con QR', bodyClass: 'landing',
    fullTitle: 'CertiAval: diplomas y certificados verificables con QR',
    description: 'Emite diplomas, certificados y constancias con tu marca y código QR. Envíalos por correo y deja que cualquiera compruebe en segundos que son auténticos.',
    head: `<meta property="og:type" content="website">
<meta property="og:title" content="CertiAval: diplomas y certificados verificables con QR">
<meta property="og:description" content="Emite documentos con tu marca y un QR que cualquiera verifica en segundos.">
<meta property="og:url" content="${BASE_URL}/">${jsonLd({ '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebSite', '@id': `${BASE_URL}/#web`, name: 'CertiAval', alternateName: 'certiaval.com', url: `${BASE_URL}/`, inLanguage: 'es-MX' },
      { '@type': 'Organization', '@id': `${BASE_URL}/#org`, name: 'CertiAval', url: `${BASE_URL}/`, logo: `${BASE_URL}/public/brand/logo.svg`,
        description: 'Plataforma para emitir y verificar diplomas, certificados y constancias con código QR.' },
    ] })}`,
    scripts: `<script type="module" src="/public/build/landing.js?v=${ASSET_V}"></script>`,
    body: `
<section class="l-hero">
  <div class="l-hero-copy">
    <span class="eyebrow">${LOGO_MARK('eb', true)} Diplomas, certificados y constancias</span>
    <h1 data-words>Documentos que cualquiera puede verificar en segundos</h1>
    <p class="lead">Emite con tu marca, envía por correo y deja que un QR responda por ti. Sin papeles que se falsifican, sin llamadas para confirmar.</p>
    <div class="l-ctas"><a class="btn primary big" href="/planes">Ver planes</a><a class="btn ghost big" href="/contratar">Solicitar una demo</a></div>
    ${verifyForm({ id: 'verificar', dark: true })}
    <p class="v-hint"><a href="/verificar#folio">¿Dónde encuentro el folio?</a></p>
  </div>
  <div class="l-hero-media" data-landing-hero>
    <div data-hero-player></div>
    <div class="l-hero-fallback" data-hero-fallback>${LOGO_MARK('fb', true)}</div>
  </div>
</section>

<section class="l-stats" data-stagger>
  <div><b data-count="${stats.documents}">${stats.documents.toLocaleString('es-MX')}</b><span>documentos vigentes</span></div>
  <div><b data-count="${stats.entities}">${stats.entities}</b><span>empresas emisoras</span></div>
  <div><b data-count="${stats.hours}">${stats.hours.toLocaleString('es-MX')}</b><span>horas certificadas</span></div>
  <div><b>24/7</b><span>verificación en línea</span></div>
</section>

<section class="l-section" id="como-funciona" data-reveal>
  <p class="kicker">Cómo funciona</p><h2>De la lista de asistentes al diploma verificado, en tres pasos</h2>
  <div class="steps" data-stagger>
    <article><span class="step-n">1</span><span class="f-icon">${svg('issue')}</span><h3>Emite</h3><p>Escribe o sube la lista, elige el programa, las horas y quién firma.</p></article>
    <article><span class="step-n">2</span><span class="f-icon">${svg('mail')}</span><h3>Entrega</h3><p>Cada persona recibe su PDF por correo, con su enlace y su QR.</p></article>
    <article><span class="step-n">3</span><span class="f-icon">${svg('qr')}</span><h3>Verifica</h3><p>Reclutadores y clientes escanean el QR y ven al instante si es válido.</p></article>
  </div>
</section>

<section class="l-section" data-reveal>
  <p class="kicker">Funciones</p><h2>Todo lo que necesitas para certificar con confianza</h2>
  <div class="features" data-stagger>${features.map(([k, t, d]) => `<article><span class="f-icon">${svg(k)}</span><h3>${t}</h3><p>${d}</p></article>`).join('')}</div>
</section>

${entities.length ? `<section class="l-section" id="empresas" data-reveal>
  <p class="kicker">Empresas emisoras</p><h2>Ellas ya emiten con CertiAval</h2>
  <div class="marquee"><div class="marquee-track" data-marquee>${entities.map((e) => `<a class="client${e.show_name && hasLogo(e) ? ' with-name' : ''}" href="/entidades/${encodeURIComponent(e.slug)}" title="${esc(e.name)}">${entityLogo(e)}${e.show_name && hasLogo(e) ? `<span>${esc(e.name)}</span>` : ''}</a>`).join('')}</div></div>
</section>` : ''}

<section class="l-section l-split" data-reveal>
  <div><p class="kicker">Para empresas</p><h2>Un perfil público que trabaja por tu marca</h2>
    <p class="muted">Cada empresa emisora tiene su página con video animado, cifras reales, programas certificados y las empresas con las que trabaja. Es el lugar al que llega quien escanea tus documentos.</p>
    <ul class="checks"><li>Tu logo, tus colores y tu lema</li><li>Documentos, horas y personas certificadas, siempre al día</li><li>Carrusel de clientes y enlace a tu LinkedIn</li><li>Tu propio panel: emite, corrige, revoca y administra a tu equipo</li></ul>
    ${(() => { const ex = entities.find((e) => e.slug === 'sprinteam') || entities[0]; // perfil de ejemplo: Sprinteam
      return ex ? `<a class="btn" href="/entidades/${encodeURIComponent(ex.slug)}">Ver el perfil de ${esc(ex.name)} →</a>` : ''; })()}</div>
  <div class="mock-profile" aria-hidden="true">
    <span class="mp-tag">Vista de ejemplo</span>
    <div class="mp-hero"><span class="mp-logo">TU LOGO</span><b>Tu empresa</b><span class="mp-tagline">Tu lema aquí</span></div>
    <div class="mp-stats"><div><b>1,240</b><span>Documentos</span></div><div><b>8,600</b><span>Horas</span></div><div><b>980</b><span>Personas</span></div></div>
    <p class="mp-sub">Empresas con las que trabajamos</p>
    <div class="mp-logos"><span>Cliente</span><span>Cliente</span><span>Cliente</span><span>Cliente</span></div>
  </div>
</section>

${plans.length ? `<section class="l-section" id="planes" data-reveal>
  <p class="kicker">Planes</p><h2>Elige cómo empezar</h2>${planCards(plans)}
  <p class="center muted tiny">Precios en pesos mexicanos. <a href="/planes">Comparar planes</a> · <a href="/terminos#pagos">Condiciones de pago</a></p>
</section>` : ''}

<section class="l-section faq" data-reveal>
  <p class="kicker">Preguntas frecuentes</p><h2>Lo que más nos preguntan</h2>
  ${FAQ.map(([qq, a]) => `<details><summary>${esc(qq)}</summary><p>${esc(a)}</p></details>`).join('')}
</section>

<section class="l-cta" data-reveal>
  <div><h2>Tu próximo grupo puede recibir documentos verificables</h2><p>Te ayudamos a cargar tu logo, tus firmas y tu primera emisión.</p></div>
  <a class="btn big mint" href="/contratar">Hablemos</a>
</section>` });
}

// Formulario de verificación con búsqueda en vivo y lectura de QR con la cámara (client/verify.js)
function verifyForm({ id = '', dark = false, autofocus = false, value = '', nocheck = false } = {}) {
  return `<div class="vbox ${dark ? 'dark' : ''}" data-verify${nocheck ? ' data-nocheck' : ''}>
  <form class="verify vform" ${id ? `id="${id}"` : ''} action="/verificar" method="get" role="search">
    <label class="sr" for="folio-${id || 'f'}">Folio del documento</label>
    <span class="vform-icon">${svg('search')}</span>
    <input id="folio-${id || 'f'}" name="folio" value="${esc(value)}" placeholder="Folio o enlace" required autocomplete="off" autocapitalize="characters" spellcheck="false" ${autofocus ? 'autofocus' : ''} data-verify-input>
    <button class="vform-scan" type="button" data-scan hidden aria-label="Escanear el código QR con la cámara" title="Escanear QR">${svg('camera')}</button>
    <button class="vform-go">Verificar</button>
  </form>
  <div class="vresult" data-verify-result aria-live="polite"></div>
</div>`;
}

function verifyPage({ value = '' } = {}) {
  const meanings = [
    ['ok', 'check', 'Válido', 'El documento existe, la empresa emisora está activa y sus datos no han cambiado desde que se emitió.'],
    ['bad', 'x', 'Revocado o alterado', 'La empresa lo anuló, o los datos ya no coinciden con su firma digital. No debe aceptarse.'],
    ['none', 'help', 'No encontrado', 'No hay ningún documento con ese folio. Revisa que esté bien escrito o escanea el QR.'],
  ];
  return layout({
    title: 'Verificar un documento', bodyClass: 'landing', nav: 'verificar',
    description: 'Comprueba al instante si un diploma, certificado o constancia emitido con CertiAval es auténtico.',
    scripts: `<script type="module" src="/public/build/site.js?v=${ASSET_V}"></script>`,
    body: `
<section class="v-hero">
  <span class="eyebrow">${svg('shield')} Verificación pública y gratuita</span>
  <h1>Verifica un diploma o certificado</h1>
  <p class="lead">Escribe el folio que aparece en el documento, pega su enlace o escanea su código QR. No necesitas cuenta.</p>
  ${verifyForm({ id: 'verificar', dark: true, autofocus: !value, value })}
  <p class="v-hint">Ejemplo de folio: <code>ST-2026-7K3QH9XA</code></p>
</section>

<section class="l-section v-where" id="folio" data-reveal>
  <div>
    <p class="kicker">¿Dónde está el folio?</p><h2>Lo encuentras en la parte inferior del documento</h2>
    <ol class="v-steps">
      <li><b>En el PDF o impreso:</b> el folio está en la parte inferior, junto al código QR.</li>
      <li><b>Con el celular:</b> abre la cámara y apunta al QR; se abre esta verificación con el documento.</li>
      <li><b>En LinkedIn:</b> en el certificado publicado, el folio aparece como “ID de la credencial”.</li>
    </ol>
    <p class="muted tiny">Tip: después del año, los folios nunca llevan O, I, L, 0 ni 1, para que no se confundan. Si pegas el enlace completo del documento, también funciona.</p>
  </div>
  <div class="mini-cert" aria-hidden="true">
    <div class="mc-in">
      <span class="mc-logo"></span><span class="mc-type">DIPLOMA</span><span class="mc-line w50"></span>
      <span class="mc-name">Nombre de la persona</span><span class="mc-line w70"></span><span class="mc-line w50"></span>
      <div class="mc-foot"><span class="mc-sig"></span><span class="mc-sig"></span>
        <span class="mc-qr">${svg('qr')}<em>ST-2026-…</em></span></div>
    </div>
    <span class="mc-callout">Folio y QR</span>
  </div>
</section>

<section class="l-section" data-reveal>
  <p class="kicker">Cómo leer el resultado</p><h2>Tres respuestas posibles, sin letra chica</h2>
  <div class="v-meanings" data-stagger>${meanings.map(([c, i, t, d]) => `<article class="${c}"><span class="vm-icon">${svg(i)}</span><h3>${t}</h3><p>${d}</p></article>`).join('')}</div>
</section>

<section class="l-section l-split v-api" data-reveal>
  <div><p class="kicker">Para reclutadores y RR. HH.</p><h2>Verifica en volumen desde tus sistemas</h2>
    <p class="muted">Cada verificación también está disponible como respuesta JSON. Úsala para validar documentos de candidatos sin capturar folios a mano.</p>
    <a class="btn" href="/contratar">Hablar con nosotros</a></div>
  <pre class="code"><span class="c">GET</span> /api/verificar/<b>{folio}</b>

{ "found": true, "valid": true,
  "recipient": "…", "course": "…",
  "issuer": { "name": "…" } }</pre>
</section>

<section class="l-cta" data-reveal>
  <div><h2>¿Emites diplomas o certificados?</h2><p>Haz que cualquiera pueda comprobar los tuyos en segundos.</p></div>
  <a class="btn big mint" href="/planes">Ver planes</a>
</section>` });
}

const PRICING_FAQ = [
  ['¿Qué cuenta como un documento?', 'Cada diploma, certificado o constancia que emites con un folio propio. Corregir un documento ya emitido no consume uno nuevo.'],
  ['¿Qué pasa si llego al límite de mi plan?', 'El panel te avisa antes de llegar. Al alcanzarlo ya no podrás emitir documentos nuevos en ese periodo, pero todo lo emitido sigue verificable. Puedes cambiar a un plan mayor cuando quieras.'],
  ['¿Cobran por verificar?', 'No. Cualquier persona puede verificar documentos gratis, sin cuenta y sin límite.'],
];

function pricing(plans) {
  const yes = `<span class="yes">${svg('check')}<span class="sr">Incluido</span></span>`;
  const rows = [
    ['Uso', [['Documentos por periodo', (p) => (p.doc_limit ? `${p.doc_limit.toLocaleString('es-MX')} / ${esc(p.period)}` : 'Ilimitados')],
      ['Usuarios del panel', (p) => (p.user_limit ? String(p.user_limit) : 'Ilimitados')],
      ['Costo por documento (plan completo)', (p) => (perDoc(p) != null ? `≈ ${money2(perDoc(p))}` : 'A la medida')]]],
    ['Verificación', [['QR, folio y firma digital', () => yes], ['Página pública de verificación', () => yes], ['Verificación gratis para quien consulta', () => yes]]],
    ['Emisión y entrega', [['PDF con tu marca y hasta 2 firmas', () => yes], ['Carga masiva (Excel / CSV)', () => yes], ['Envío por correo', () => yes], ['Compartir en LinkedIn', () => yes], ['Corregir y revocar documentos', () => yes]]],
    ['Tu empresa', [['Perfil público animado', () => yes], ['Exportar a CSV', () => yes]]],
  ];
  const included = [
    ['qr', 'QR y folio único'], ['shield', 'Firma digital anti-alteraciones'], ['excel', 'Carga masiva'], ['sign', '126 plantillas y 2 firmas'],
    ['mail', 'Envío por correo'], ['linkedin', 'Botón de LinkedIn'], ['profile', 'Perfil público'], ['lock', 'Panel con usuarios'],
  ];
  const featured = plans.findIndex((p) => p.highlighted);
  return layout({
    title: 'Planes y precios', bodyClass: 'landing', nav: 'planes',
    description: 'Planes de CertiAval para emitir diplomas y certificados verificables con QR.',
    scripts: `<script type="module" src="/public/build/site.js?v=${ASSET_V}"></script>`,
    body: `
<section class="pr-hero">
  <p class="kicker">Planes y precios</p>
  <h1>Paga por lo que emites.<br><span>Verificar siempre es gratis.</span></h1>
  <p class="lead">Todos los planes incluyen QR, firma digital, perfil público y carga masiva. Solo cambia cuántos documentos emites y cuántas personas usan el panel.</p>
  <ul class="pr-trust"><li>${svg('check')} Verificación gratis e ilimitada</li><li>${svg('check')} Lo emitido sigue válido si cambias de plan</li><li>${svg('check')} Precios en pesos mexicanos</li></ul>
</section>

<section class="finder" data-plan-finder data-reveal>
  <div class="finder-q">
    <h2>¿Cuál plan te conviene?</h2>
    <label><span>Documentos que emites al mes <output data-docs-out>40</output></span>
      <input type="range" min="10" max="1000" step="10" value="40" data-docs-in aria-label="Documentos al mes"></label>
    <label><span>Personas que usarán el panel <output data-users-out>1</output></span>
      <input type="range" min="1" max="10" step="1" value="1" data-users-in aria-label="Personas en el panel"></label>
  </div>
  <div class="finder-a" data-finder-answer aria-live="polite"><p class="muted">Mueve los controles y te decimos qué plan elegir.</p></div>
</section>

${planCards(plans)}

<section class="l-section" data-reveal>
  <p class="kicker">Incluido en todos los planes</p><h2>Sin funciones bloqueadas</h2>
  <div class="included" data-stagger>${included.map(([k, t]) => `<div><span class="f-icon">${svg(k)}</span>${t}</div>`).join('')}</div>
</section>

<section class="l-section" data-reveal><p class="kicker">Detalle</p><h2>Compara los planes</h2>
  <div class="table-wrap compare-wrap"><table class="compare">
  <thead><tr><th scope="col"><span class="sr">Característica</span></th>${plans.map((p, i) => `<th scope="col" class="${i === featured ? 'hl' : ''}">${esc(p.name)}<small>${p.price_mxn != null ? `${money(p.price_mxn)} / ${esc(p.period)}` : 'A la medida'}</small></th>`).join('')}</tr></thead>
  ${rows.map(([group, items]) => `<tbody><tr class="grp"><th colspan="${plans.length + 1}" scope="colgroup">${group}</th></tr>
  ${items.map(([label, fn]) => `<tr><th scope="row">${label}</th>${plans.map((p, i) => `<td class="${i === featured ? 'hl' : ''}">${fn(p)}</td>`).join('')}</tr>`).join('')}</tbody>`).join('')}
  <tfoot><tr><th></th>${plans.map((p, i) => `<td class="${i === featured ? 'hl' : ''}"><a class="btn small ${i === featured ? 'primary' : ''}" href="${p.payment_url ? esc(p.payment_url) : `/contratar?plan=${p.id}`}"${p.payment_url ? ' target="_blank" rel="noopener"' : ''}>${p.price_mxn != null ? 'Elegir' : 'Cotizar'}</a></td>`).join('')}</tr></tfoot>
  </table></div>
  <p class="muted tiny">Precios en MXN más IVA. Consulta las <a href="/terminos#pagos">condiciones de pago</a>.</p>
</section>

<section class="l-section faq faq-2" data-reveal><p class="kicker">Preguntas frecuentes</p><h2>Antes de contratar</h2>
  <div>${[...PRICING_FAQ, ...FAQ].map(([qq, a]) => `<details><summary>${esc(qq)}</summary><p>${esc(a)}</p></details>`).join('')}</div></section>

<section class="l-cta" data-reveal>
  <div><h2>¿Tienes dudas sobre qué plan elegir?</h2><p>Cuéntanos cuántos documentos emites y te recomendamos el mejor.</p></div>
  <a class="btn big mint" href="/contratar">Hablar con nosotros</a>
</section>` });
}

function contact(plans, form = {}, flash = null) {
  const v = (k) => esc(form[k] || '');
  return layout({ title: 'Contratar CertiAval', body: `
<div class="contact-wrap">
  <section><p class="kicker">Contratar</p><h1>Activemos tu cuenta</h1>
    <p class="muted">Déjanos tus datos y te contactamos para configurar tu empresa: logo, colores, firmas y tu primera emisión. También puedes pedir una demostración.</p>
    <ul class="checks"><li>Configuramos tu logo, colores y firmas</li><li>Puedes empezar con tus listas de Excel actuales</li><li>Tus documentos se verifican desde el primer día</li></ul>
  </section>
  <form class="form panel" method="post" action="/contratar">
    ${alert(flash)}
    <div class="cols"><label>Nombre<input name="name" value="${v('name')}" required maxlength="120" autocomplete="name"></label>
    <label>Empresa<input name="company" value="${v('company')}" maxlength="120" autocomplete="organization"></label></div>
    <div class="cols"><label>Correo<input type="email" name="email" value="${v('email')}" required autocomplete="email"></label>
    <label>Teléfono (opcional)<input name="phone" value="${v('phone')}" maxlength="40" autocomplete="tel"></label></div>
    <label>Plan de interés<select name="plan_id"><option value="">Aún no lo sé</option>${plans.map((p) => `<option value="${p.id}" ${Number(form.plan_id) === p.id ? 'selected' : ''}>${esc(p.name)}${p.price_mxn != null ? ` — ${money(p.price_mxn)} / ${esc(p.period)}` : ''}</option>`).join('')}</select></label>
    <label>¿Cuántos documentos emites y para qué? (opcional)<textarea name="message" rows="4" maxlength="2000">${v('message')}</textarea></label>
    <label class="hp" aria-hidden="true">No llenar<input name="website_url" tabindex="-1" autocomplete="off"></label>
    <label class="check"><input type="checkbox" name="consent" value="1" required> Acepto el <a href="/privacidad" target="_blank">aviso de privacidad</a> para que me contacten sobre CertiAval.</label>
    <button class="btn primary">Enviar solicitud</button>
  </form>
</div>` });
}

function login({ next = '', email = '', error = '' } = {}) {
  return layout({ title: 'Entrar', index: false, bodyClass: 'auth-page', body: `
<div class="auth-card panel">
  <div class="auth-brand">${LOGO_MARK('lg')}<h1>Entrar a CertiAval</h1><p class="muted">Panel para empresas emisoras.</p></div>
  ${error ? `<p class="alert bad">${esc(error)}</p>` : ''}
  <form class="form" method="post" action="/entrar">
    <input type="hidden" name="next" value="${esc(next || '/admin')}">
    <label>Correo o usuario<input name="email" value="${esc(email)}" required autocomplete="username" autofocus></label>
    <label>Contraseña<input type="password" name="password" required autocomplete="current-password"></label>
    <button class="btn primary">Entrar</button>
  </form>
  <p class="muted tiny">¿Olvidaste tu contraseña? Pide al administrador de tu empresa que la restablezca. ¿Aún no tienes cuenta? <a href="/contratar">Contrata CertiAval</a>.</p>
</div>` });
}

const forbidden = () => layout({ title: 'Sin permiso', admin: true, body: '<h1>Sin permiso</h1><p class="muted">Esta sección es solo para el administrador de la plataforma.</p><p><a class="btn" href="/admin">Volver al panel</a></p>' });

module.exports = { verifyForm, landing, pricing, verifyPage, contact, login, forbidden, planCards };
