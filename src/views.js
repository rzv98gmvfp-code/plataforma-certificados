// Vistas HTML renderizadas en servidor (sin motor de plantillas).
const { signersFor } = require('./db');
const { hoursLabel, esc, formatDate, maskEmail, shareLinks, hasLogo, BASE_URL, SIGNATURE_FONTS, signatureFont, signatureKind } = require('./util');

const { LOGO_MARK } = require('./brand');
const { layout, setViewer, alert, ASSET_V } = require('./layout');
const site = require('./views-site');
const legal = require('./views-legal');
const adm = require('./views-admin');

// Enlaces externos escritos sin protocolo ("www.empresa.com") se volvían relativos al sitio
const extUrl = (u) => (!u ? '' : /^https?:\/\//i.test(u) ? u : `https://${u}`);
const shortUrl = (u) => String(u || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
const fileUrl = (f) => `/logos/${encodeURIComponent(f)}`;

const signatureUrl = (e) => `/logos/${encodeURIComponent(e.signature_file)}`;
function signatureHtml(e) {
  const kind = signatureKind(e);
  if (kind === 'image') return `<img class="sig-img" src="${signatureUrl(e)}" alt="Firma">`;
  if (kind === 'generated') return `<span class="sig-text font-${signatureFont(e)}">${esc(e.signer_name)}</span>`;
  return '';
}

const logoUrl = (e) => (hasLogo(e) ? `/logos/${encodeURIComponent(e.logo_file)}` : null);
const logoImg = (e, cls = '') => (logoUrl(e)
  ? `<img class="${cls}" src="${logoUrl(e)}" alt="Logo de ${esc(e.name)}">`
  : `<span class="${cls} logo-text" style="color:${esc(e.color)}">${esc(e.name)}</span>`);

function entityGrid(entities) {
  return `<div class="grid">${entities.map((e) => `
  <article class="card entity ${e.active ? '' : 'inactive'}" style="--c:${esc(e.color)}">
    <div class="logo-box">${logoImg(e)}</div>
    <h3><a class="stretched" href="/entidades/${encodeURIComponent(e.slug)}">${esc(e.name)}</a></h3>
    <p class="muted">${esc(e.legal_name || '')}</p>
    <p>Prefijo de folio: <code>${esc(e.prefix)}</code>${e.issued !== undefined ? ` · ${e.issued} emitidos` : ''}</p>
    ${e.website ? `<p><a class="above" href="${esc(extUrl(e.website))}" rel="noopener" target="_blank">${esc(shortUrl(e.website))}</a></p>` : ''}
    <div class="card-foot"><span class="pill ${e.active ? 'ok' : ''}">${e.active ? 'Activa' : 'Inactiva'}</span><span class="go">Ver perfil →</span></div>
  </article>`).join('')}</div>`;
}

function entityProfile(e, { stats, programs, clients }) {
  const accent = e.accent_color || '#14b8a6';
  const heroProps = {
    name: e.name, tagline: e.tagline || '', color: e.color || '#1f3a8a', accent,
    logoUrl: logoUrl(e) ? `${BASE_URL}${logoUrl(e)}` : null,
    stats: { documents: stats.documents, hours: stats.hours, people: stats.people },
    clients: clients.map((c) => ({ name: c.name, logoUrl: c.logo_file ? `${BASE_URL}${fileUrl(c.logo_file)}` : null })),
  };
  const statCard = (value, label, icon) => `<div class="stat-card"><span class="stat-icon">${icon}</span>
    <b data-count="${value}">${Number(value).toLocaleString('es-MX')}</b><span>${label}</span></div>`;
  const icons = {
    doc: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7z M14 3v5h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5V12l3 2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    people: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8.5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M15.5 5.5a3 3 0 010 6M17 14.2c2 .6 3.2 2.2 3.6 4.8" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z M12 5.5V19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>',
  };
  const head = `<meta property="og:type" content="profile">
<meta property="og:title" content="${esc(`${e.name} · Entidad emisora verificada`)}">
<meta property="og:description" content="${esc(e.tagline || `Diplomas y certificados de ${e.name}, verificables con código QR.`)}">
${logoUrl(e) ? `<meta property="og:image" content="${esc(BASE_URL + logoUrl(e))}">` : ''}`;
  return layout({
    title: `${e.name} · Perfil de entidad emisora`, head, bodyClass: 'profile-page',
    scripts: `<script type="module" src="/public/build/profile.js?v=${ASSET_V}"></script>`,
    body: `
<section class="p-hero" data-hero data-props="${esc(JSON.stringify(heroProps))}" style="--c:${esc(e.color)};--a:${esc(accent)}">
  <div data-hero-player></div>
  <div class="p-hero-fallback" data-hero-fallback><div class="logo-card">${logoImg(e)}</div><h1>${esc(e.name)}</h1></div>
</section>

<section class="p-head" data-reveal style="--c:${esc(e.color)};--a:${esc(accent)}">
  <div class="p-logo">${logoImg(e)}</div>
  <div class="p-title">
    <div class="p-badges"><span class="pill verified">${LOGO_MARK('pb')} Entidad emisora verificada</span>
      ${e.active ? '<span class="pill ok">Activa</span>' : '<span class="pill">Inactiva</span>'}
      ${e.city ? `<span class="pill">${esc(e.city)}</span>` : ''}</div>
    <h1>${esc(e.name)}</h1>
    ${e.tagline ? `<p class="p-tagline">${esc(e.tagline)}</p>` : ''}
    ${e.legal_name && e.legal_name !== e.name ? `<p class="muted">${esc(e.legal_name)}</p>` : ''}
  </div>
  <div class="p-actions">
    ${e.website ? `<a class="btn" href="${esc(extUrl(e.website))}" target="_blank" rel="noopener">Sitio web ↗</a>` : ''}
    ${e.linkedin_url ? `<a class="btn linkedin" href="${esc(extUrl(e.linkedin_url))}" target="_blank" rel="noopener">LinkedIn ↗</a>` : ''}
    <a class="btn primary" href="#verificar">Verificar un documento</a>
  </div>
</section>

<section class="p-stats" data-stagger>
  ${statCard(stats.documents, 'Documentos emitidos', icons.doc)}
  ${statCard(stats.hours, 'Horas certificadas', icons.clock)}
  ${statCard(stats.people, 'Personas certificadas', icons.people)}
  ${statCard(stats.programs, 'Programas', icons.book)}
</section>

${e.about ? `<section class="p-section" data-reveal><h2>Acerca de ${esc(e.name)}</h2>
  <div class="p-about">${esc(e.about).split(/\n{2,}/).map((para) => `<p>${para.replace(/\n/g, '<br>')}</p>`).join('')}</div></section>` : ''}

${clients.length ? `<section class="p-section" data-reveal><h2>Empresas con las que trabajamos</h2>
  <div class="marquee" tabindex="-1"><div class="marquee-track" data-marquee>
    ${clients.map((c) => {
      const inner = c.logo_file ? `<img src="${fileUrl(c.logo_file)}" alt="${esc(c.name)}" loading="lazy">` : `<span>${esc(c.name)}</span>`;
      return `<div class="client" title="${esc(c.name)}">${c.website ? `<a href="${esc(extUrl(c.website))}" target="_blank" rel="noopener">${inner}</a>` : inner}</div>`;
    }).join('')}
  </div></div></section>` : ''}

${programs.length ? `<section class="p-section" data-reveal><h2>Programas certificados</h2>
  <div class="programs" data-stagger>${programs.map((p) => `<article class="program" style="--c:${esc(e.color)};--a:${esc(accent)}">
    <h3>${esc(p.course)}</h3>
    <p>${p.hours > 0 ? `<span class="pill">${hoursLabel(p.hours)}</span> ` : ''}<span class="muted">${p.documents} ${p.documents === 1 ? 'documento emitido' : 'documentos emitidos'}</span></p>
  </article>`).join('')}</div></section>` : ''}

<section class="p-verify" id="verificar" data-reveal style="--c:${esc(e.color)};--a:${esc(accent)}">
  <div><h2>¿Recibiste un documento de ${esc(e.name)}?</h2>
  <p>Escanea su código QR o escribe el folio para confirmar que es auténtico.</p></div>
  <form class="verify" action="/verificar" method="get">
    <input name="folio" placeholder="Ej. ${esc(e.prefix)}-${new Date().getFullYear()}-7K3QH9XA" required autocomplete="off" autocapitalize="characters">
    <button>Verificar</button>
  </form>
</section>` });
}

function registry(entities) {
  return layout({ title: 'Empresas emisoras', nav: 'entidades', body: `<section class="page-head"><p class="kicker">Registro público</p><h1>Empresas emisoras</h1>
<p class="lead">Solo los documentos emitidos por estas empresas pueden verificarse en CertiAval. Entra a su perfil para ver sus programas y cifras.</p></section>${entityGrid(entities)}
<p class="center muted">¿Tienes un documento a la mano? <a href="/verificar">Verifícalo aquí</a>.</p>` });
}

// Pie del diploma: 1 firma + fecha + QR, o 2 firmas + QR con la fecha encima
function certFoot(cert, entity) {
  const signers = signersFor(cert, entity).slice(0, 2);
  const sigBlock = (s) => `<div class="sig"><div class="sig-mark">${signatureHtml(s)}</div><span></span><b>${esc(s.signer_name || entity.name)}</b><small>${esc(s.signer_title || '')}</small></div>`;
  const date = `<div class="date">${esc(entity.city ? entity.city + ', ' : '')}${formatDate(cert.issued_at)}</div>`;
  const qr = (withDate) => `<div class="qr">${withDate ? date : ''}<img src="/v/${encodeURIComponent(cert.code)}/qr.png" alt="QR de validación"><b>Folio: ${esc(cert.code)}</b></div>`;
  if (signers.length >= 2) return `<div class="cert-foot two">${signers.map(sigBlock).join('')}${qr(true)}</div>`;
  return `<div class="cert-foot">${sigBlock(signers[0] || { signer_name: entity.name })}${date}${qr(false)}</div>`;
}

function certificateArt(cert, entity) {
  return `<div class="cert" style="--c:${esc(entity.color)}">
  <div class="cert-inner">
    <div class="cert-logo">${logoImg(entity)}</div>
    <div class="cert-type">${esc(cert.type.toUpperCase())}</div>
    <div class="cert-small">${esc(entity.name)} otorga el presente ${esc(cert.type.toLowerCase())} a</div>
    <div class="cert-name">${esc(cert.recipient_name)}</div>
    <div class="cert-small">por haber concluido satisfactoriamente</div>
    <div class="cert-course">${esc(cert.course)}</div>
    ${cert.hours > 0 ? `<div class="cert-small">con una duración total de <b class="accent">${hoursLabel(cert.hours)}</b></div>` : ''}
    ${cert.description ? `<div class="cert-desc">${esc(cert.description)}</div>` : ''}
    ${certFoot(cert, entity)}
  </div>
</div>`;
}

function certificatePage(cert, entity, { signatureOk, flash, smtpReady }) {
  const links = shareLinks(cert, entity);
  const valid = cert.status === 'valid' && signatureOk && entity.active;
  const statusMsg = !signatureOk ? 'Los datos no coinciden con la firma original: este documento pudo ser alterado.'
    : cert.status === 'revoked' ? `Este documento fue revocado por ${entity.name}. ${cert.revoked_reason || ''}`
    : !entity.active ? 'La entidad emisora está inactiva en el registro.'
    : `Emitido por ${entity.name}, entidad registrada en esta plataforma.`;
  const img = logoUrl(entity) ? `${BASE_URL}${logoUrl(entity)}` : '';
  const head = `
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(`${cert.recipient_name} — ${cert.type}: ${cert.course}${cert.hours > 0 ? ` (${cert.hours} h)` : ''}`)}">
<meta property="og:description" content="${esc(`${cert.type} emitido por ${entity.name}. Folio ${cert.code}. Verificable en línea.`)}">
<meta property="og:url" content="${esc(links.url)}">${img ? `\n<meta property="og:image" content="${esc(img)}">` : ''}
<meta name="twitter:card" content="summary">`;
  return layout({ title: `${cert.type} · ${cert.recipient_name} · ${entity.name}`, head, body: `
${flash ? `<p class="alert ${flash.ok ? 'ok' : 'bad'}">${esc(flash.msg)}</p>` : ''}
<section class="status ${valid ? 'ok' : 'bad'}">
  <div class="status-icon">${valid ? '✓' : '✕'}</div>
  <div><h1>${valid ? `${esc(cert.type)} válido` : `${esc(cert.type)} no válido`}</h1><p>${esc(statusMsg)}</p></div>
</section>

<div class="cert-layout">
  <div>${certificateArt(cert, entity)}</div>
  <aside class="panel">
    <h2>Datos verificados</h2>
    <dl>
      <dt>Titular</dt><dd>${esc(cert.recipient_name)}</dd>
      <dt>Programa</dt><dd>${esc(cert.course)}</dd>
      ${cert.hours > 0 ? `<dt>Duración</dt><dd><b>${hoursLabel(cert.hours)}</b></dd>` : ''}
      <dt>Emisor</dt><dd>${esc(entity.name)}</dd>
      ${signersFor(cert, entity).map((s, i) => `<dt>${i ? '' : 'Firmado por'}</dt><dd>${esc(s.signer_name)}${s.signer_title ? `<br><small class="muted">${esc(s.signer_title)}</small>` : ''}</dd>`).join('')}
      <dt>Fecha</dt><dd>${formatDate(cert.issued_at)}</dd>
      <dt>Folio</dt><dd><code>${esc(cert.code)}</code></dd>
      <dt>Integridad</dt><dd>${signatureOk ? '✓ Firma digital correcta' : '✕ Firma no coincide'}</dd>
    </dl>
    ${valid ? `
    <h3>Ver y descargar</h3>
    <div class="actions">
      <a class="btn" href="/v/${encodeURIComponent(cert.code)}/pdf?ver=1" target="_blank">Ver PDF</a>
      <a class="btn primary" href="/v/${encodeURIComponent(cert.code)}/pdf">Descargar PDF</a>
    </div>
    <h3>Compartir</h3>
    <div class="actions">
      <a class="btn linkedin" href="${esc(links.linkedinProfile)}" target="_blank" rel="noopener">Agregar a mi perfil de LinkedIn</a>
      <a class="btn linkedin-o" href="${esc(links.linkedinPost)}" target="_blank" rel="noopener">Publicar en LinkedIn</a>
    </div>
    <div class="actions small">
      <a class="btn" href="${esc(links.x)}" target="_blank" rel="noopener">X</a>
      <a class="btn" href="${esc(links.facebook)}" target="_blank" rel="noopener">Facebook</a>
      <a class="btn" href="${esc(links.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>
      <button class="btn" data-copy="${esc(links.url)}">Copiar enlace</button>
      <button class="btn" data-share="${esc(links.url)}" data-text="${esc(links.text)}" hidden>Más…</button>
    </div>
    <h3>Enviar por correo</h3>
    <form class="mailform" method="post" action="/v/${encodeURIComponent(cert.code)}/enviar">
      <p class="muted">Solo se envía al correo del titular (<b>${esc(maskEmail(cert.recipient_email))}</b>)${entity.contact_email ? ` o al de ${esc(entity.name)} (<b>${esc(maskEmail(entity.contact_email))}</b>)` : ''}. Escríbelo completo para confirmar.</p>
      <input type="email" name="email" required placeholder="tu@correo.com">
      <button class="btn primary">Enviar</button>
      ${smtpReady ? '' : '<p class="muted tiny">Modo demo: sin SMTP configurado, el correo se guarda en data/outbox.</p>'}
    </form>` : ''}
  </aside>
</div>` });
}

function notFound(code, { kind = 'folio' } = {}) {
  if (kind !== 'folio') {
    return layout({ title: 'Página no encontrada', body: `
<section class="nf"><span class="nf-icon">?</span><h1>No encontramos esta página</h1>
<p class="muted">Puede que el enlace haya cambiado. Consulta la lista de empresas emisoras o vuelve al inicio.</p>
<p class="nf-actions"><a class="btn primary" href="/entidades">Ver empresas emisoras</a><a class="btn" href="/">Ir al inicio</a></p></section>` });
  }
  const c = String(code || '');
  const tips = [];
  if (/[OIL01]/.test(c.split('-').slice(2).join(''))) tips.push('Los folios nunca llevan <b>O</b>, <b>I</b>, <b>L</b>, <b>0</b> ni <b>1</b> después del año: revisa esos caracteres en el documento.');
  tips.push('Si tienes el documento a la mano, escanea su código QR: es lo más rápido y no hay errores de captura.');
  tips.push('Si el documento se emitió hace poco y sigue sin aparecer, pide a la empresa emisora que confirme el folio.');
  return layout({ title: 'Folio no encontrado', nav: 'verificar', scripts: `<script type="module" src="/public/build/site.js?v=${ASSET_V}"></script>`, body: `
<section class="nf">
  <span class="nf-icon bad">✕</span>
  <h1>No encontramos el folio <code>${esc(c)}</code></h1>
  <p class="muted">No existe ningún documento con ese folio en el registro de CertiAval. Esto no siempre significa que sea falso: revisa que esté bien escrito.</p>
  <div class="nf-form">${site.verifyForm({ id: 'reintentar', value: c, nocheck: true })}</div>
  <ul class="nf-tips">${tips.map((t) => `<li>${t}</li>`).join('')}</ul>
  <p><a href="/verificar#folio">¿Dónde está el folio en el documento?</a></p>
</section>` });
}

/* ---------- Administración ---------- */

function adminDashboard({ stats, certs, search, flash, usage, entity, newLeads, usageAll }) {
  const isAdmin = !entity;
  return layout({ admin: true, active: 'panel', title: 'Documentos', body: `
<div class="row between"><h1>${isAdmin ? 'Documentos de todas las empresas' : `Documentos de ${esc(entity.name)}`}</h1>
<a class="btn primary" href="/admin/emitir">+ Emitir documentos</a></div>
${alert(flash)}
${isAdmin && newLeads ? `<p class="alert info"><b>${newLeads}</b> solicitud(es) de contratación nueva(s). <a href="/admin/solicitudes">Revisar</a></p>` : ''}
${usage ? adm.usageCard(usage) : ''}
<div class="stats">
  <div><b>${stats.total}</b><span>Emitidos</span></div>
  <div><b>${stats.valid}</b><span>Vigentes</span></div>
  <div><b>${stats.revoked}</b><span>Revocados</span></div>
  <div><b>${stats.hours}</b><span>Horas certificadas</span></div>
  <div><b>${stats.emails}</b><span>Correos enviados${stats.email_errors ? ` · <span class="bad-text">${stats.email_errors} fallidos</span>` : ''}</span></div>
</div>
${usageAll ? adm.usageTable(usageAll) : ''}
<div class="row"><form method="get" class="search"><input name="q" value="${esc(search)}" placeholder="Buscar por folio, nombre, correo o programa"><button class="btn">Buscar</button></form>
<a class="btn" href="/admin/exportar.csv">Exportar a Excel (CSV)</a></div>
<div class="table-wrap"><table>
<thead><tr><th>Folio</th><th>Titular</th><th>Programa</th><th>Horas</th>${isAdmin ? '<th>Emisor</th>' : ''}<th>Fecha</th><th>Estado</th><th></th></tr></thead>
<tbody>${certs.map((c) => `<tr>
  <td><a href="/v/${encodeURIComponent(c.code)}"><code>${esc(c.code)}</code></a></td>
  <td>${esc(c.recipient_name)}<br><small class="muted">${esc(c.recipient_email)}</small></td>
  <td>${esc(c.course)}<br><small class="muted">${esc(c.type)}</small></td>
  <td>${c.hours > 0 ? c.hours : '<span class="muted">—</span>'}</td>${isAdmin ? `<td>${esc(c.entity_name)}</td>` : ''}<td>${c.issued_at}</td>
  <td><span class="pill ${c.status === 'valid' ? 'ok' : 'bad'}">${c.status === 'valid' ? 'Vigente' : 'Revocado'}</span></td>
  <td class="nowrap">
    <a class="link" href="/admin/certificados/${c.id}">Corregir</a>
    <form method="post" action="/admin/certificados/${c.id}/enviar"><button class="link">Enviar</button></form>
    ${c.status === 'valid'
      ? `<form method="post" action="/admin/certificados/${c.id}/revocar" data-confirm="¿Revocar ${esc(c.code)}? Dejará de validarse."><input type="hidden" name="reason" value=""><button class="link danger">Revocar</button></form>`
      : `<form method="post" action="/admin/certificados/${c.id}/reactivar"><button class="link">Reactivar</button></form>`}
  </td></tr>`).join('') || `<tr><td colspan="${isAdmin ? 8 : 7}" class="muted">Sin resultados</td></tr>`}</tbody></table></div>` });
}

function adminIssue(entities, flash, results = [], signers = []) {
  const today = new Date().toISOString().slice(0, 10);
  return layout({ admin: true, active: 'emitir', title: 'Emitir diplomas', body: `
<h1>Emitir diplomas y certificados</h1>
${flash ? `<p class="alert ${flash.ok ? 'ok' : 'bad'}">${esc(flash.msg)}</p>` : ''}
${results.length ? `<div class="panel"><h2>Emitidos</h2><ul>${results.map((r) => `<li><a href="/v/${encodeURIComponent(r.code)}"><code>${esc(r.code)}</code></a> — ${esc(r.recipient_name)} ${r.mail ? `<small class="muted">(${esc(r.mail)})</small>` : ''}</li>`).join('')}</ul></div>` : ''}
<form class="form panel" method="post" action="/admin/emitir">
  <div class="cols">
    <label>Entidad emisora<select name="entity_id" required ${entities.length === 1 ? 'data-single' : ''}>${entities.map((e) => `<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select></label>
    <label>Tipo<select name="type"><option>Diploma</option><option>Certificado</option><option>Constancia</option></select></label>
  </div>
  <label>Programa / curso<input name="course" required placeholder="Programa de Agilidad y Scrum Master"></label>
  <div class="cols">
    <label>Horas (opcional)<input type="number" name="hours" min="1" max="5000" placeholder="Ej. 112 — vacío si no aplica"></label>
    <label>Fecha de emisión<input type="date" name="issued_at" value="${today}" required></label>
  </div>
  <label>Descripción breve (opcional)<input name="description" maxlength="160" placeholder="Temas o competencias acreditadas"></label>
  <fieldset class="sigset" data-signer-picker>
    <legend>Firman el documento (máximo 2)</legend>
    ${signers.map((s) => `<label class="check" data-entity="${s.entity_id}"><input type="checkbox" name="signer_ids" value="${s.id}" ${s.is_default ? 'checked data-default' : ''}> <b>${esc(s.signer_name)}</b> <span class="muted">${esc(s.signer_title || '')}</span></label>`).join('')}
    <p class="muted tiny" data-no-signers hidden>Esta entidad no tiene firmantes. Agrégalos en Entidades.</p>
  </fieldset>
  <div class="import-box" data-import>
    <div>
      <b>Carga masiva desde Excel o CSV</b>
      <p class="muted tiny">Columnas «Nombre» y «Correo» (también acepta «Apellidos» por separado). Hasta 2000 filas.
        Plantilla: <a href="/admin/plantilla.xlsx">Excel</a> · <a href="/admin/plantilla.csv">CSV</a></p>
    </div>
    <label class="btn">Subir lista<input type="file" accept=".xlsx,.csv,.txt" data-import-file hidden></label>
  </div>
  <div data-import-result hidden></div>
  <label>Titulares — uno por línea: <code>Nombre completo, correo</code> <span class="muted" data-count></span>
    <textarea name="recipients" rows="8" required placeholder="Ana Sofía Ramírez, ana@correo.com&#10;Luis Pérez, luis@correo.com"></textarea></label>
  <label class="check"><input type="checkbox" name="send" value="1" checked> Enviar por correo a cada titular al emitir</label>
  <button class="btn primary" data-issue-btn>Emitir</button>
</form>` });
}

function signatureFields(e) {
  const mode = e ? e.signature_mode || 'generated' : 'generated';
  const font = e ? signatureFont(e) : 'great-vibes';
  const name = e && e.signer_name ? e.signer_name : 'Nombre de quien firma';
  return `<fieldset class="sigset" data-sigset>
    <legend>Firma en el diploma</legend>
    <div class="sig-modes">
      <label class="check"><input type="radio" name="signature_mode" value="generated" ${mode === 'generated' ? 'checked' : ''}> Firma prefabricada (con el nombre de quien firma)</label>
      <label class="check"><input type="radio" name="signature_mode" value="image" ${mode === 'image' ? 'checked' : ''}> Subir imagen de la firma</label>
      <label class="check"><input type="radio" name="signature_mode" value="none" ${mode === 'none' ? 'checked' : ''}> Sin firma (solo la línea)</label>
    </div>
    <div class="sig-opt" data-for="generated">
      <div class="font-choices">${Object.entries(SIGNATURE_FONTS).map(([key, f]) => `
        <label class="font-choice"><input type="radio" name="signature_font" value="${key}" ${font === key ? 'checked' : ''}>
          <span class="sig-text font-${key}" data-sig-preview>${esc(name)}</span><small>${f.label}</small></label>`).join('')}
      </div>
      <p class="muted tiny">Se escribe con el campo «Nombre» del firmante.</p>
    </div>
    <div class="sig-opt" data-for="image">
      ${e && e.signature_file ? `<p class="muted tiny">Firma actual:</p><img class="sig-current" src="${signatureUrl(e)}" alt="Firma actual">` : ''}
      <label>Imagen de la firma (PNG con fondo transparente, recomendado)<input type="file" name="signature" accept="image/png,image/jpeg"></label>
    </div>
  </fieldset>`;
}

function signerForm(entity, s) {
  return `<form class="form signer" method="post" enctype="multipart/form-data" action="${s ? `/admin/firmantes/${s.id}` : `/admin/entidades/${entity.id}/firmantes`}">
    <div class="cols"><label>Nombre<input name="signer_name" value="${esc(s ? s.signer_name : '')}" required></label>
    <label>Cargo<input name="signer_title" value="${esc(s ? s.signer_title || '' : '')}" placeholder="Ej. Director de Negocios"></label></div>
    ${signatureFields(s)}
    <div class="row">
      <label class="check"><input type="checkbox" name="is_default" value="1" ${!s || s.is_default ? 'checked' : ''}> Firma por defecto</label>
      <label class="check"><input type="checkbox" name="active" value="1" ${!s || s.active ? 'checked' : ''}> Activo</label>
      <button class="btn primary">${s ? 'Guardar firmante' : 'Agregar firmante'}</button>
    </div></form>`;
}

function signersSection(entity, signers) {
  return `<h3>Firmantes</h3>
  <p class="muted tiny">Al emitir eliges quién firma (hasta 2). Los marcados «por defecto» se seleccionan solos.</p>
  ${signers.map((s) => `<details class="subpanel"><summary><b>${esc(s.signer_name)}</b> <span class="muted">${esc(s.signer_title || '')}</span>
    ${s.is_default ? '<span class="pill ok">Por defecto</span>' : ''} ${s.active ? '' : '<span class="pill">Inactivo</span>'}</summary>${signerForm(entity, s)}</details>`).join('')}
  <details class="subpanel"><summary><b>+ Agregar firmante</b></summary>${signerForm(entity, null)}</details>`;
}

function clientsSection(entity, clients) {
  return `<h3>Empresas con las que trabajan <a class="tiny" href="/entidades/${encodeURIComponent(entity.slug)}" target="_blank">ver perfil ↗</a></h3>
  <p class="muted tiny">Aparecen en el perfil público como carrusel de logos. Usa logos con permiso de cada empresa.</p>
  <div class="client-admin">${clients.map((c) => `<div class="client-chip">
    ${c.logo_file ? `<img src="${fileUrl(c.logo_file)}" alt="">` : ''}<span>${esc(c.name)}</span>
    <form method="post" action="/admin/clientes/${c.id}/borrar" data-confirm="¿Quitar ${esc(c.name)} del perfil?"><input type="hidden" name="reason"><button class="link danger" title="Quitar">✕</button></form>
  </div>`).join('') || '<span class="muted tiny">Aún no hay empresas.</span>'}</div>
  <form class="form client-add" method="post" enctype="multipart/form-data" action="/admin/entidades/${entity.id}/clientes">
    <div class="cols3"><label>Empresa<input name="name" required></label><label>Sitio web (opcional)<input name="website"></label>
    <label>Logo (PNG, JPG o WebP)<input type="file" name="logo" accept="image/png,image/jpeg,image/webp"></label></div>
    <button class="btn">+ Agregar empresa</button>
  </form>`;
}

function adminEntities(entities, flash, signersByEntity = {}, clientsByEntity = {}, { isAdmin = true, plans = [], usageByEntity = {} } = {}) {
  const field = (e, name, label, attrs = '') =>
    `<label>${label}<input name="${name}" value="${esc(e ? e[name] ?? '' : '')}" ${attrs}></label>`;
  const form = (e) => `<form class="form" method="post" enctype="multipart/form-data" action="${e ? `/admin/entidades/${e.id}` : '/admin/entidades'}">
    <div class="cols">${field(e, 'name', 'Nombre', 'required')}${field(e, 'prefix', 'Prefijo de folio', 'required maxlength="5" pattern="[A-Za-z0-9]+"')}</div>
    <div class="cols">${e ? '' : field(e, 'slug', 'Identificador (slug)', 'required pattern="[a-z0-9-]+"')}${field(e, 'legal_name', 'Razón social')}</div>
    <div class="cols">${field(e, 'website', 'Sitio web', 'placeholder="www.empresa.com"')}${field(e, 'contact_email', 'Correo de la entidad', 'type="email"')}</div>
    <div class="cols">${field(e, 'city', 'Ciudad')}${field(e, 'linkedin_org_id', 'ID numérico de la empresa en LinkedIn (opcional)', 'placeholder="Ej. 12345678, o pega la URL de administración"')}</div>
    <div class="cols">${field(e, 'tagline', 'Lema (aparece en el perfil)', 'maxlength="80" placeholder="Ej. Agile Solutions"')}${field(e, 'linkedin_url', 'Página de LinkedIn (enlace)', 'placeholder="linkedin.com/company/mi-empresa"')}</div>
    <label>Acerca de la empresa (perfil público)<textarea name="about" rows="4" maxlength="1200" placeholder="Quiénes son, qué formación ofrecen, a quién va dirigida…">${esc(e ? e.about || '' : '')}</textarea></label>
    <div class="cols"><label>Color de acento<input type="color" name="accent_color" value="${esc(e ? e.accent_color || '#14b8a6' : '#14b8a6')}"></label><span></span></div>
    <div class="cols"><label>Color de marca<input type="color" name="color" value="${esc(e ? e.color : '#1f3a8a')}"></label>
    <label>Logo (PNG o JPG)<input type="file" name="logo" accept="image/png,image/jpeg"></label></div>
    ${isAdmin ? `<fieldset class="sigset"><legend>Plan y estado (solo administrador)</legend>
      <div class="cols"><label>Plan<select name="plan_id"><option value="">Sin plan (sin límites)</option>${plans.map((p) => `<option value="${p.id}" ${e && e.plan_id === p.id ? 'selected' : ''}>${esc(p.name)}${p.doc_limit ? ` · ${p.doc_limit} docs/${esc(p.period)}` : ' · ilimitado'}</option>`).join('')}</select></label>
      <label>Pagado hasta (opcional)<input type="date" name="plan_until" value="${esc(e ? e.plan_until || '' : '')}"></label></div>
      <label class="check"><input type="checkbox" name="active" value="1" ${!e || e.active ? 'checked' : ''}> Activa (puede emitir y sus documentos validan)</label></fieldset>` : ''}
    <button class="btn primary">${e ? 'Guardar cambios' : 'Registrar entidad'}</button></form>`;
  return layout({ admin: true, active: 'entidades', title: isAdmin ? 'Empresas emisoras' : 'Mi empresa', body: `
<h1>${isAdmin ? 'Empresas emisoras' : 'Mi empresa'}</h1>
${alert(flash)}
${!isAdmin && entities[0] ? `<p class="muted">Aquí editas tu perfil público, tus firmantes y las empresas con las que trabajas. <a href="/entidades/${encodeURIComponent(entities[0].slug)}" target="_blank">Ver mi perfil ↗</a></p>` : ''}
${entities.map((e) => `<details class="panel" ${entities.length === 1 ? 'open' : ''}><summary><span class="logo-sm">${logoImg(e)}</span> <b>${esc(e.name)}</b> <code>${esc(e.prefix)}</code> · ${e.issued} emitidos
  ${usageByEntity[e.id] && usageByEntity[e.id].plan ? `<span class="pill">${esc(usageByEntity[e.id].plan.name)}</span>` : ''} ${e.active ? '' : '<span class="pill">Inactiva</span>'}</summary>
  <h3>Datos y perfil público</h3>${form(e)}${signersSection(e, signersByEntity[e.id] || [])}${clientsSection(e, clientsByEntity[e.id] || [])}</details>`).join('')}
${isAdmin ? `<details class="panel"><summary><b>+ Registrar nueva empresa</b></summary>${form(null)}</details>` : ''}` });
}

module.exports = { setViewer, entityProfile, registry, certificatePage, notFound, adminDashboard, adminIssue, adminEntities,
  ...site, ...legal, ...adm.views };
