// Páginas públicas de CertiAval: portada, planes, contratación e inicio de sesión.
const { esc, hasLogo } = require('./util');
const { layout, alert } = require('./layout');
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
};
const svg = (k) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icon[k]}</svg>`;

function planCards(plans, { compact = false } = {}) {
  return `<div class="plans" data-stagger>${plans.map((p) => `
  <article class="plan ${p.highlighted ? 'featured' : ''}">
    ${p.highlighted ? '<span class="plan-badge">Más elegido</span>' : ''}
    <h3>${esc(p.name)}</h3>
    ${p.tagline ? `<p class="muted">${esc(p.tagline)}</p>` : ''}
    <div class="price">${p.price_mxn != null ? `<b>${money(p.price_mxn)}</b><span>MXN / ${esc(p.period)}</span>` : '<b class="quote">A la medida</b><span>Cotización según volumen</span>'}</div>
    ${p.price_mxn != null ? '<p class="tiny muted">Más IVA.</p>' : '<p class="tiny muted">&nbsp;</p>'}
    <ul>${lines(p.features).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
    ${p.payment_url
      ? `<a class="btn ${p.highlighted ? 'primary' : ''} block" href="${esc(p.payment_url)}" target="_blank" rel="noopener">Contratar ${esc(p.name)}</a>
         <a class="tiny center-link" href="/contratar?plan=${p.id}">o habla con nosotros</a>`
      : `<a class="btn ${p.highlighted ? 'primary' : ''} block" href="/contratar?plan=${p.id}">${p.price_mxn != null ? `Empezar con ${esc(p.name)}` : 'Solicitar cotización'}</a>`}
  </article>`).join('')}</div>${compact ? '' : ''}`;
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
    ['sign', 'Firmas y cargos', 'Hasta dos firmas por documento: imagen escaneada o firma generada con el nombre.'],
    ['linkedin', 'Directo a LinkedIn', 'Tus egresados lo agregan a su perfil con un clic, con tu empresa como emisora.'],
    ['profile', 'Perfil público de tu empresa', 'Tus programas, cifras y clientes en una página animada que da confianza.'],
  ];
  return layout({
    title: 'Diplomas y certificados verificables con QR', bodyClass: 'landing',
    scripts: '<script type="module" src="/public/build/landing.js"></script>',
    body: `
<section class="l-hero">
  <div class="l-hero-copy">
    <span class="eyebrow">${LOGO_MARK('eb', true)} Diplomas, certificados y constancias</span>
    <h1 data-words>Documentos que cualquiera puede verificar en segundos</h1>
    <p class="lead">Emite con tu marca, envía por correo y deja que un QR responda por ti. Sin papeles que se falsifican, sin llamadas para confirmar.</p>
    <div class="l-ctas"><a class="btn primary big" href="/planes">Ver planes</a><a class="btn ghost big" href="/contratar">Solicitar una demo</a></div>
    <form class="verify l-verify" id="verificar" action="/verificar" method="get">
      <label class="sr" for="folio">Folio</label>
      <input id="folio" name="folio" placeholder="Escribe un folio, ej. ST-2026-7K3QH9XA" required autocomplete="off" autocapitalize="characters">
      <button>Verificar</button>
    </form>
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

${entities.length ? `<section class="l-section" data-reveal>
  <p class="kicker">Empresas emisoras</p><h2>Ellas ya emiten con CertiAval</h2>
  <div class="marquee"><div class="marquee-track" data-marquee>${entities.map((e) => `<a class="client" href="/entidades/${encodeURIComponent(e.slug)}" title="${esc(e.name)}">${entityLogo(e)}</a>`).join('')}</div></div>
</section>` : ''}

<section class="l-section l-split" data-reveal>
  <div><p class="kicker">Para empresas</p><h2>Un perfil público que trabaja por tu marca</h2>
    <p class="muted">Cada empresa emisora tiene su página con video animado, cifras reales, programas certificados y las empresas con las que trabaja. Es el lugar al que llega quien escanea tus documentos.</p>
    <ul class="checks"><li>Tu logo, tus colores y tu lema</li><li>Documentos, horas y personas certificadas, siempre al día</li><li>Carrusel de clientes y enlace a tu LinkedIn</li><li>Tu propio panel: emite, corrige, revoca y administra a tu equipo</li></ul>
    ${entities[0] ? `<a class="btn" href="/entidades/${encodeURIComponent(entities[0].slug)}">Ver un perfil de ejemplo →</a>` : ''}</div>
  <div class="mock-profile" aria-hidden="true">
    <div class="mp-hero"><span class="mp-logo"></span><span class="mp-line w60"></span><span class="mp-line w40 accent"></span></div>
    <div class="mp-stats"><span></span><span></span><span></span></div>
    <div class="mp-logos"><span></span><span></span><span></span><span></span></div>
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

function pricing(plans) {
  const rows = [
    ['Documentos por periodo', (p) => (p.doc_limit ? `${p.doc_limit.toLocaleString('es-MX')} / ${p.period}` : 'Ilimitados')],
    ['Usuarios del panel', (p) => (p.user_limit ? p.user_limit : 'Ilimitados')],
    ['QR, folio y firma digital', () => '✓'], ['PDF y envío por correo', () => '✓'], ['Perfil público de la empresa', () => '✓'],
    ['Carga masiva (Excel / CSV)', () => '✓'], ['Compartir en LinkedIn', () => '✓'],
  ];
  return layout({
    title: 'Planes y precios', bodyClass: 'landing',
    description: 'Planes de CertiAval para emitir diplomas y certificados verificables con QR.',
    scripts: '<script type="module" src="/public/build/landing.js"></script>',
    body: `
<section class="page-head" data-reveal><p class="kicker">Planes y precios</p><h1>Paga por lo que emites</h1>
  <p class="lead muted">Todos los planes incluyen verificación con QR, firma digital y perfil público. Cambia de plan cuando lo necesites.</p></section>
${planCards(plans)}
<section class="l-section" data-reveal><h2>Compara los planes</h2>
  <div class="table-wrap"><table class="compare"><thead><tr><th></th>${plans.map((p) => `<th>${esc(p.name)}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(([label, fn]) => `<tr><td>${label}</td>${plans.map((p) => `<td>${esc(String(fn(p)))}</td>`).join('')}</tr>`).join('')}
  <tr><td>Precio</td>${plans.map((p) => `<td><b>${p.price_mxn != null ? `${money(p.price_mxn)} / ${esc(p.period)}` : 'A la medida'}</b></td>`).join('')}</tr></tbody></table></div>
  <p class="muted tiny">Precios en MXN más IVA. Los documentos ya emitidos siguen siendo verificables aunque cambies o pauses tu plan. Consulta las <a href="/terminos#pagos">condiciones de pago</a>.</p>
</section>
<section class="l-section faq" data-reveal><h2>Preguntas frecuentes</h2>
  ${FAQ.map(([qq, a]) => `<details><summary>${esc(qq)}</summary><p>${esc(a)}</p></details>`).join('')}</section>` });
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
  return layout({ title: 'Entrar', bodyClass: 'auth-page', body: `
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

module.exports = { landing, pricing, contact, login, forbidden, planCards };
