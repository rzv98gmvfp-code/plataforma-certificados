// Plantilla común de todas las páginas: encabezado, menú (según la sesión) y pie con enlaces legales.
const { esc } = require('./util');
const { LOGO_MARK, WORDMARK } = require('./brand');

// Usuario de la sesión de la petición en curso (se fija en un middleware; el render es síncrono)
let viewer = null;
const setViewer = (u) => { viewer = u; };
const getViewer = () => viewer;

const alert = (flash) => (flash ? `<p class="alert ${flash.ok ? 'ok' : 'bad'}">${esc(flash.msg)}</p>` : '');

function adminNav(active = '') {
  const u = viewer;
  if (!u) return '';
  const isAdmin = u.role === 'admin';
  const links = [
    ['/admin', 'Documentos', 'panel'], ['/admin/emitir', 'Emitir', 'emitir'],
    ['/admin/entidades', isAdmin ? 'Empresas' : 'Mi empresa', 'entidades'], ['/admin/usuarios', isAdmin ? 'Usuarios' : 'Equipo', 'usuarios'],
    ...(isAdmin ? [['/admin/planes', 'Planes', 'planes'], ['/admin/solicitudes', 'Solicitudes', 'solicitudes'], ['/admin/ajustes', 'Ajustes', 'ajustes']] : []),
    ['/admin/cuenta', 'Mi cuenta', 'cuenta'],
  ];
  return `<nav class="adminbar"><div>${links.map(([href, label, key]) => `<a href="${href}" class="${active === key ? 'on' : ''}">${label}</a>`).join('')}</div>
  <form method="post" action="/salir"><span class="muted tiny">${esc(u.name)}${isAdmin && u.name !== 'Administrador' ? ' · administrador' : ''}</span><button class="link">Salir</button></form></nav>`;
}

function layout({ title, body, head = '', admin = false, active = '', scripts = '', bodyClass = '', description = '' }) {
  const desc = description || 'CertiAval: emite diplomas, certificados y constancias con código QR que cualquiera puede verificar en segundos.';
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · CertiAval</title>
<meta name="description" content="${esc(desc)}">${head}
<meta property="og:site_name" content="CertiAval">
<link rel="icon" href="/public/brand/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/public/styles.css"></head>
<body class="${bodyClass}${admin ? ' admin-page' : ''}">
<header class="topbar"><a class="brand" href="/" aria-label="CertiAval, inicio">${LOGO_MARK('hdr')}${WORDMARK}</a>
<nav><a href="/#verificar">Verificar</a><a href="/entidades">Empresas emisoras</a><a href="/planes">Planes</a>
${viewer ? '<a class="btn small primary" href="/admin">Mi panel</a>' : '<a class="btn small" href="/entrar">Entrar</a>'}</nav></header>
${admin ? adminNav(active) : ''}
<main>${body}</main>
<footer class="sitefoot"><div class="foot-inner">
  <div><a class="brand" href="/">${LOGO_MARK('ftr')}${WORDMARK}</a><p class="muted tiny">Diplomas y certificados verificables con código QR.</p></div>
  <div><b>Producto</b><a href="/#como-funciona">Cómo funciona</a><a href="/planes">Planes y precios</a><a href="/entidades">Empresas emisoras</a></div>
  <div><b>Ayuda</b><a href="/#verificar">Verificar un documento</a><a href="/contratar">Contacto</a><a href="/entrar">Entrar al panel</a></div>
  <div><b>Legal</b><a href="/privacidad">Aviso de privacidad</a><a href="/terminos">Términos y condiciones</a></div>
</div><p class="tiny muted copy">© ${new Date().getFullYear()} CertiAval</p></footer>
<script src="/public/app.js"></script>${scripts}</body></html>`;
}

module.exports = { layout, setViewer, getViewer, alert };
