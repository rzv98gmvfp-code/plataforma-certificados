// Plantilla común de todas las páginas: encabezado, menú (según la sesión) y pie con enlaces legales.
const { esc, SIGNATURE_CSS, BASE_URL } = require('./util');
const { LOGO_MARK, WORDMARK } = require('./brand');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Versión de los archivos estáticos: cambia con su contenido para que el navegador no use una copia vieja
const ASSET_V = crypto.createHash('sha1')
  .update(['styles.css', 'app.js', 'build/landing.js', 'build/profile.js', 'build/site.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'public', f))).join(''))
  .digest('hex').slice(0, 10);

// Usuario de la sesión de la petición en curso (se fija en un middleware; el render es síncrono)
let viewer = null;
const setViewer = (u) => { viewer = u; };
const getViewer = () => viewer;
// Ruta de la petición en curso, para la URL canónica
let reqPath = '/';
const setPath = (p) => { reqPath = p || '/'; };
// Datos estructurados (schema.org) en JSON-LD, sin permitir que el texto cierre la etiqueta
const jsonLd = (obj) => `\n<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, '\\u003c')}</script>`;

const alert = (flash) => (flash ? `<p class="alert ${flash.ok ? 'ok' : 'bad'}">${esc(flash.msg)}</p>` : '');

function adminNav(active = '') {
  const u = viewer;
  if (!u) return '';
  const isAdmin = u.role === 'admin';
  const links = [
    ['/admin', 'Documentos', 'panel'], ['/admin/emitir', 'Emitir', 'emitir'], ['/admin/consultas', 'Consultas', 'consultas'],
    ['/admin/entidades', isAdmin ? 'Empresas' : 'Mi empresa', 'entidades'], ['/admin/firmas', 'Firmas', 'firmas'], ['/admin/usuarios', isAdmin ? 'Usuarios' : 'Equipo', 'usuarios'], ['/admin/pagos', isAdmin ? 'Pagos' : 'Mi plan', 'pagos'],
    ...(isAdmin ? [['/admin/planes', 'Planes', 'planes'], ['/admin/solicitudes', 'Solicitudes', 'solicitudes'], ['/admin/ajustes', 'Ajustes', 'ajustes']] : []),
    ['/admin/cuenta', 'Mi cuenta', 'cuenta'],
  ];
  return `<nav class="adminbar"><div>${links.map(([href, label, key]) => `<a href="${href}" class="${active === key ? 'on' : ''}">${label}</a>`).join('')}</div>
  <form method="post" action="/salir"><span class="muted tiny">${esc(u.name)}${isAdmin && u.name !== 'Administrador' ? ' · administrador' : ''}</span><button class="link">Salir</button></form></nav>`;
}

function layout({ title, body, head = '', admin = false, active = '', nav = '', scripts = '', bodyClass = '', description = '', index, fullTitle = '' }) {
  // Solo las páginas públicas de la plataforma se indexan; panel, acceso y documentos de personas, no
  const indexable = index !== undefined ? index : !admin;
  const on = (k) => (nav === k ? ' class="on" aria-current="page"' : '');
  const desc = description || 'CertiAval: emite diplomas, certificados y constancias con código QR que cualquiera puede verificar en segundos.';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(fullTitle || `${title} · CertiAval`)}</title>
<meta name="description" content="${esc(desc)}">
${indexable ? `<link rel="canonical" href="${esc(BASE_URL + reqPath)}">` : '<meta name="robots" content="noindex, nofollow">'}${head}
<meta property="og:site_name" content="CertiAval">
<link rel="icon" href="/public/brand/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/public/styles.css?v=${ASSET_V}">${admin || /cert|tpl/.test(bodyClass) ? `<style>${SIGNATURE_CSS}</style>` : ''}</head>
<body class="${bodyClass}${admin ? ' admin-page' : ''}">
<a class="skip" href="#contenido">Saltar al contenido</a>
<header class="topbar"><a class="brand" href="/" aria-label="CertiAval, inicio">${LOGO_MARK('hdr')}${WORDMARK}</a>
<nav id="menu"><a href="/verificar"${on('verificar')}>Verificar</a><a href="/planes"${on('planes')}>Planes</a>
${viewer ? '<a class="btn small primary" href="/admin">Mi panel</a>' : '<a class="btn small" href="/entrar">Entrar</a>'}</nav>
<button class="menu-btn" type="button" aria-controls="menu" aria-expanded="false" aria-label="Abrir menú" data-menu><span></span><span></span><span></span></button></header>
${admin ? adminNav(active) : ''}
<main id="contenido">${body}</main>
<footer class="sitefoot"><div class="foot-inner">
  <div><a class="brand" href="/">${LOGO_MARK('ftr')}${WORDMARK}</a><p class="muted tiny">Diplomas y certificados verificables con código QR.</p></div>
  <div><b>Producto</b><a href="/#como-funciona">Cómo funciona</a><a href="/planes">Planes y precios</a></div>
  <div><b>Ayuda</b><a href="/verificar">Verificar un documento</a><a href="/contratar">Contacto</a><a href="/entrar">Entrar al panel</a></div>
  <div><b>Legal</b><a href="/privacidad">Aviso de privacidad</a><a href="/terminos">Términos y condiciones</a></div>
</div><p class="tiny muted copy">© ${new Date().getFullYear()} CertiAval</p></footer>
<script src="/public/app.js?v=${ASSET_V}"></script>${scripts}</body></html>`;
}

module.exports = { ASSET_V, layout, setViewer, getViewer, setPath, jsonLd, alert };
