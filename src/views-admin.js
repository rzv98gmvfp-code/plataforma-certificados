// Secciones del panel: uso del plan, corrección de documentos, usuarios, planes, solicitudes y ajustes.
const { esc, formatDate } = require('./util');
const { layout, alert, getViewer } = require('./layout');
const draftUser = () => `u${(getViewer() || {}).id || 0}`;

const money = (n) => `$${Number(n).toLocaleString('es-MX')}`;

function usageCard(u) {
  if (!u.plan) return '<div class="usage panel"><b>Sin plan asignado</b><span class="muted tiny">Puedes emitir sin límite mientras el administrador te asigna un plan. <a href="/admin/pagar">Contratar un plan</a></span></div>';
  const pct = u.limit ? Math.min(100, Math.round((u.used / u.limit) * 100)) : 0;
  return `<div class="usage panel ${u.expired ? 'bad' : pct >= 90 ? 'warn' : ''}">
    <div class="row between"><b>Plan ${esc(u.plan.name)}</b>
      <span class="muted tiny">${u.expired ? '<span class="bad-text">Vencido: renueva para seguir emitiendo</span>' : ''}</span></div>
    ${u.limit ? `<div class="meter" role="meter" aria-valuemin="0" aria-valuemax="${u.limit}" aria-valuenow="${u.used}"><span style="width:${pct}%"></span></div>
      <span class="tiny muted">${u.used} de ${u.limit} documentos este ${u.plan.period === 'año' ? 'año' : 'mes'} · te quedan ${u.remaining}</span>`
      : `<span class="tiny muted">${u.used} documentos este periodo · ilimitados</span>`}
    <span class="tiny muted">Usuarios: ${u.users}${u.plan.user_limit ? ` de ${u.plan.user_limit}` : ''} · <a href="/admin/pagar">${u.expired ? '<b>Renovar ahora</b>' : 'Pagar o renovar'}</a> · <a href="/planes" target="_blank">Ver planes</a></span>
  </div>`;
}

function usageTable(rows) {
  return `<details class="panel"><summary><b>Uso por empresa</b></summary><div class="table-wrap"><table>
  <thead><tr><th>Empresa</th><th>Plan</th><th>Emitidos este periodo</th><th>Usuarios</th><th>Pagado hasta</th></tr></thead>
  <tbody>${rows.map(({ e, u }) => `<tr><td>${esc(e.name)} ${e.active ? '' : '<span class="pill">Inactiva</span>'}</td>
    <td>${u.plan ? esc(u.plan.name) : '<span class="muted">Sin plan</span>'}</td>
    <td>${u.used}${u.limit ? ` / ${u.limit}` : ''}</td><td>${u.users}${u.plan && u.plan.user_limit ? ` / ${u.plan.user_limit}` : ''}</td>
    <td>${e.plan_until ? `${u.expired ? '<span class="bad-text">' : ''}${formatDate(e.plan_until)}${u.expired ? ' (vencido)</span>' : ''}` : '<span class="muted">—</span>'}</td></tr>`).join('')}</tbody></table></div>
  <p class="muted tiny">Asigna el plan y la fecha de pago en Empresas → (empresa) → Plan y estado.</p></details>`;
}

function adminCertEdit(c, entity, flash, isAdmin) {
  return layout({ admin: true, active: 'panel', title: `Corregir ${c.code}`, bodyClass: 'issue-page', body: `
<p><a href="/admin">← Documentos</a></p>
<h1>Corregir documento <code>${esc(c.code)}</code></h1>
${alert(flash)}
<p class="muted">El folio y el QR se conservan: quien ya tenga el enlace verá los datos corregidos. Emisor: <b>${esc(entity.name)}</b> ·
<a href="/v/${encodeURIComponent(c.code)}" target="_blank">ver documento ↗</a></p>
<form class="form panel" method="post" action="/admin/certificados/${c.id}" data-autosave="doc-${c.id}-${draftUser()}">
  <div class="cols"><label>Nombre del titular<input name="recipient_name" value="${esc(c.recipient_name)}" required maxlength="160" data-live="name"></label>
  <label>Correo del titular <span class="muted tiny">· opcional</span><input type="email" name="recipient_email" value="${esc(c.recipient_email)}"></label></div>
  <div class="cols"><label>Tipo<select name="type" data-live="type">${['Diploma', 'Certificado', 'Constancia'].map((t) => `<option ${c.type === t ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
  <label>Fecha de emisión<input type="date" name="issued_at" value="${esc(c.issued_at)}" required></label></div>
  ${require('./views').leadField(c.lead_text)}
  <label>Programa / curso<input name="course" value="${esc(c.course)}" required maxlength="200" data-live="course"></label>
  <div class="cols"><label>Horas (vacío si no aplica)<input type="number" name="hours" min="1" max="5000" value="${c.hours > 0 ? c.hours : ''}" data-live="hours"></label>
  <label>Descripción breve<input name="description" value="${esc(c.description || '')}" maxlength="220"></label></div>
  <details class="tpl-details" data-tpl-picker><summary><b>Diseño y letra del nombre</b> <span class="pill" data-tpl-label></span> <span class="muted tiny">Cambiarlos no afecta el folio ni la validez.</span></summary>
    <div class="tpl-preview" data-tpl-preview aria-live="polite"></div>
    <h3>Letra del nombre del alumno</h3>
    ${require('./cert-html').nameFontPicker(c.name_font || '')}
    <h3>Plantilla</h3>
    <div data-tpl-gallery>${require('./cert-html').templateGallery(entity, require('./db').signersFor(c, entity), c.template || entity.default_template)}</div>
  </details>
  <button class="btn primary">Guardar corrección</button>
</form>
${isAdmin ? `<form class="panel danger-zone" method="post" action="/admin/certificados/${c.id}/borrar" data-confirm="¿Eliminar ${esc(c.code)} para siempre? Su QR dejará de encontrarse. Si solo quieres invalidarlo, mejor revócalo.">
  <input type="hidden" name="reason"><b>Eliminar documento</b><p class="muted tiny">Borra el registro por completo. Para invalidar un documento y que la verificación diga «revocado», usa Revocar en la lista.</p>
  <button class="btn danger">Eliminar definitivamente</button></form>` : ''}` });
}

function adminUsers({ users, entities, isAdmin, me, flash, usage }) {
  const entityOpts = (sel) => entities.map((e) => `<option value="${e.id}" ${sel === e.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('');
  return layout({ admin: true, active: 'usuarios', title: isAdmin ? 'Usuarios' : 'Equipo', body: `
<h1>${isAdmin ? 'Usuarios' : 'Mi equipo'}</h1>
${alert(flash)}
<p class="muted">${isAdmin
    ? 'Los usuarios de empresa sólo ven y administran su empresa: emiten, corrigen, revocan, editan su perfil y su equipo. Los administradores ven todo.'
    : `Personas de tu empresa con acceso al panel.${usage && usage.plan && usage.plan.user_limit ? ` Tu plan permite ${usage.plan.user_limit}.` : ''}`}</p>
${isAdmin ? '<p class="muted tiny">La cuenta maestra (usuario y contraseña del hosting) siempre puede entrar y no aparece aquí.</p>' : ''}
<div class="table-wrap"><table><thead><tr><th>Nombre</th><th>Correo</th>${isAdmin ? '<th>Rol / empresa</th>' : ''}<th>Último acceso</th><th>Estado</th><th></th></tr></thead>
<tbody>${users.map((u) => `<tr>
  <td>${esc(u.name)}${u.id === me.id ? ' <span class="pill">tú</span>' : ''}</td><td>${esc(u.email)}</td>
  ${isAdmin ? `<td>${u.role === 'admin' ? '<span class="pill ok">Administrador</span>' : esc(u.entity_name || '—')}</td>` : ''}
  <td>${u.last_login ? esc(u.last_login.slice(0, 16)) : '<span class="muted">Nunca</span>'}</td>
  <td><span class="pill ${u.active ? 'ok' : ''}">${u.active ? 'Activo' : 'Inactivo'}</span></td>
  <td><details class="inline"><summary class="link">Editar</summary>
    <form class="form mini" method="post" action="/admin/usuarios/${u.id}">
      <label>Nombre<input name="name" value="${esc(u.name)}"></label>
      ${isAdmin ? `<label>Rol<select name="role"><option value="entity" ${u.role === 'entity' ? 'selected' : ''}>Empresa</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Administrador</option></select></label>
      <label>Empresa<select name="entity_id"><option value="">—</option>${entityOpts(u.entity_id)}</select></label>` : ''}
      <label class="check"><input type="checkbox" name="active" value="1" ${u.active ? 'checked' : ''}> Activo</label>
      <button class="btn small primary">Guardar</button>
    </form>
    <form method="post" action="/admin/usuarios/${u.id}"><input type="hidden" name="action" value="reset"><button class="link">Generar contraseña nueva</button></form>
    ${u.id !== me.id ? `<form method="post" action="/admin/usuarios/${u.id}" data-confirm="¿Eliminar el acceso de ${esc(u.name)}?"><input type="hidden" name="reason"><input type="hidden" name="action" value="delete"><button class="link danger">Eliminar</button></form>` : ''}
  </details></td></tr>`).join('') || `<tr><td colspan="6" class="muted">Aún no hay usuarios.</td></tr>`}</tbody></table></div>

<form class="form panel" method="post" action="/admin/usuarios" data-autosave="usuario-nuevo-${draftUser()}">
  <h2>Agregar usuario</h2>
  <div class="cols"><label>Nombre<input name="name" required maxlength="120"></label><label>Correo (con él inicia sesión)<input type="email" name="email" required></label></div>
  ${isAdmin ? `<div class="cols"><label>Rol<select name="role"><option value="entity">Empresa</option><option value="admin">Administrador de la plataforma</option></select></label>
  <label>Empresa<select name="entity_id">${entityOpts(null)}</select></label></div>` : ''}
  <label>Contraseña inicial (opcional, mínimo 10 caracteres; si la dejas vacía se genera una)<input type="text" name="password" minlength="10" autocomplete="new-password"></label>
  <button class="btn primary">Crear usuario</button>
</form>` });
}

function adminUserCreated({ email, name, password, generated, reset }) {
  return layout({ admin: true, active: 'usuarios', title: 'Acceso creado', body: `
<h1>${reset ? 'Contraseña restablecida' : 'Usuario creado'}</h1>
<div class="panel">
  <p>Comparte estos datos con <b>${esc(name)}</b> por un medio seguro. <b>La contraseña no se volverá a mostrar.</b></p>
  <dl class="kv"><dt>Dirección</dt><dd><code>${esc(process.env.BASE_URL || '')}/entrar</code></dd><dt>Correo</dt><dd><code>${esc(email)}</code></dd>
  <dt>Contraseña</dt><dd><code>${esc(password)}</code> <button class="btn small" data-copy="${esc(password)}">Copiar</button></dd></dl>
  ${generated ? '<p class="muted tiny">Contraseña generada automáticamente. Pídele que la cambie en «Mi cuenta» al entrar.</p>' : ''}
</div>
<p><a class="btn" href="/admin/usuarios">← Volver a usuarios</a></p>` });
}

function adminAccount(user, flash) {
  return layout({ admin: true, active: 'cuenta', title: 'Mi cuenta', body: `
<h1>Mi cuenta</h1>${alert(flash)}
<div class="panel"><dl class="kv"><dt>Nombre</dt><dd>${esc(user.name)}</dd><dt>Acceso</dt><dd>${esc(user.email || '')}</dd>
<dt>Rol</dt><dd>${user.role === 'admin' ? 'Administrador de la plataforma' : 'Usuario de empresa'}</dd></dl></div>
${user.id ? `<form class="form panel" method="post" action="/admin/cuenta"><h2>Cambiar contraseña</h2>
  <label>Contraseña actual<input type="password" name="current" required autocomplete="current-password"></label>
  <div class="cols"><label>Nueva contraseña (mínimo 10 caracteres)<input type="password" name="password" minlength="10" required autocomplete="new-password"></label>
  <label>Repítela<input type="password" name="confirm" minlength="10" required autocomplete="new-password"></label></div>
  <button class="btn primary">Cambiar contraseña</button></form>`
    : '<p class="muted">Esta es la cuenta maestra. Su contraseña se cambia en la variable ADMIN_PASSWORD del hosting. Para el día a día, crea tu propio usuario administrador en Usuarios.</p>'}` });
}

function planForm(p) {
  return `<form class="form" method="post" action="${p ? `/admin/planes/${p.id}` : '/admin/planes'}" data-autosave="plan-${p ? p.id : 'nuevo'}-${draftUser()}">
    <div class="cols"><label>Nombre<input name="name" value="${esc(p ? p.name : '')}" required maxlength="60"></label>
    <label>Descripción corta<input name="tagline" value="${esc(p ? p.tagline || '' : '')}" maxlength="120"></label></div>
    <div class="cols4"><label>Precio MXN (vacío = a cotizar)<input name="price_mxn" inputmode="numeric" value="${p && p.price_mxn != null ? p.price_mxn : ''}"></label>
    <label>Periodo<select name="period"><option value="mes" ${!p || p.period === 'mes' ? 'selected' : ''}>Mensual</option><option value="año" ${p && p.period === 'año' ? 'selected' : ''}>Anual</option></select></label>
    <label>Documentos por periodo (0 = ilimitados)<input type="number" min="0" name="doc_limit" value="${p ? p.doc_limit : 0}"></label>
    <label>Usuarios (0 = ilimitados)<input type="number" min="0" name="user_limit" value="${p ? p.user_limit : 0}"></label></div>
    <label>Características (una por línea)<textarea name="features" rows="5">${esc(p ? p.features || '' : '')}</textarea></label>
    <div class="cols"><label>Enlace de pago (opcional: Mercado Pago, Stripe, etc.)<input name="payment_url" value="${esc(p ? p.payment_url || '' : '')}" placeholder="https://…"></label>
    <label>Orden<input type="number" name="sort" value="${p ? p.sort : 0}"></label></div>
    <div class="row"><label class="check"><input type="checkbox" name="highlighted" value="1" ${p && p.highlighted ? 'checked' : ''}> Destacado («Más elegido»)</label>
    <label class="check"><input type="checkbox" name="active" value="1" ${!p || p.active ? 'checked' : ''}> Visible en la página de planes</label>
    <button class="btn primary">${p ? 'Guardar plan' : 'Crear plan'}</button></div></form>`;
}

function adminPlans(plans, entities, flash) {
  const count = (id) => entities.filter((e) => e.plan_id === id).length;
  return layout({ admin: true, active: 'planes', title: 'Planes', body: `
<div class="row between"><h1>Planes de pago</h1><a class="btn" href="/planes" target="_blank">Ver página pública ↗</a></div>
${alert(flash)}
<p class="muted">Lo que edites aquí se publica en la portada y en <a href="/planes" target="_blank">/planes</a>. Si agregas un enlace de pago, el botón «Contratar» lleva a él; si no, lleva al formulario de contacto.</p>
${plans.map((p) => `<details class="panel"><summary><b>${esc(p.name)}</b> · ${p.price_mxn != null ? `${money(p.price_mxn)} / ${esc(p.period)}` : 'A cotizar'}
  ${p.active ? '' : '<span class="pill">Oculto</span>'} ${p.highlighted ? '<span class="pill ok">Destacado</span>' : ''} <span class="muted tiny">· ${count(p.id)} empresa(s)</span></summary>
  ${planForm(p)}
  <form method="post" action="/admin/planes/${p.id}" data-confirm="¿Eliminar el plan ${esc(p.name)}? Las empresas que lo tengan quedarán sin plan."><input type="hidden" name="reason"><input type="hidden" name="action" value="delete"><button class="link danger">Eliminar plan</button></form>
</details>`).join('')}
<details class="panel"><summary><b>+ Nuevo plan</b></summary>${planForm(null)}</details>` });
}

const LEAD_STATES = { nuevo: 'Nuevo', contactado: 'Contactado', cliente: 'Cliente', descartado: 'Descartado' };
function adminLeads(leads, flash) {
  return layout({ admin: true, active: 'solicitudes', title: 'Solicitudes', body: `
<h1>Solicitudes de contratación</h1>${alert(flash)}
<p class="muted">Llegan desde <a href="/contratar" target="_blank">/contratar</a>. También se avisa por correo al contacto definido en Ajustes.</p>
<div class="table-wrap"><table><thead><tr><th>Fecha</th><th>Contacto</th><th>Empresa</th><th>Plan</th><th>Mensaje</th><th>Estado</th><th></th></tr></thead>
<tbody>${leads.map((l) => `<tr>
  <td class="nowrap">${esc(l.created_at.slice(0, 16))}</td>
  <td>${esc(l.name)}<br><a class="tiny" href="mailto:${esc(l.email)}">${esc(l.email)}</a>${l.phone ? `<br><small class="muted">${esc(l.phone)}</small>` : ''}</td>
  <td>${esc(l.company || '—')}</td><td>${esc(l.plan_name || '—')}</td><td class="msg">${esc(l.message || '')}</td>
  <td><form method="post" action="/admin/solicitudes/${l.id}" class="inline-form"><select name="status" onchange="this.form.submit()">${Object.entries(LEAD_STATES).map(([k, v]) => `<option value="${k}" ${l.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select><noscript><button class="link">Guardar</button></noscript></form></td>
  <td><form method="post" action="/admin/solicitudes/${l.id}" data-confirm="¿Eliminar esta solicitud?"><input type="hidden" name="reason"><input type="hidden" name="action" value="delete"><button class="link danger">Eliminar</button></form></td>
</tr>`).join('') || '<tr><td colspan="7" class="muted">Aún no hay solicitudes.</td></tr>'}</tbody></table></div>` });
}

function adminSettings(s, flash, { smtpReady }) {
  const f = (k, label, attrs = '') => `<label>${label}<input name="${k}" value="${esc(s[k] || '')}" ${attrs}></label>`;
  const missing = ['operator_legal_name', 'operator_address', 'contact_email'].filter((k) => !s[k]);
  return layout({ admin: true, active: 'ajustes', title: 'Ajustes', body: `
<h1>Ajustes de la plataforma</h1>${alert(flash)}
${missing.length ? '<p class="alert bad">Faltan datos del responsable. El aviso de privacidad los muestra como «por definir» hasta que los completes.</p>' : ''}
<form class="form panel" method="post" action="/admin/ajustes" data-autosave="ajustes-${draftUser()}">
  <h2>Datos del responsable</h2>
  <p class="muted tiny">Aparecen en el <a href="/privacidad" target="_blank">aviso de privacidad</a> y en los <a href="/terminos" target="_blank">términos</a>.</p>
  <div class="cols">${f('operator_name', 'Nombre comercial')}${f('operator_legal_name', 'Razón social o nombre de la persona física')}</div>
  <div class="cols">${f('operator_rfc', 'RFC (opcional)')}${f('phone', 'Teléfono (opcional)')}</div>
  ${f('operator_address', 'Domicilio completo', 'placeholder="Calle, número, colonia, alcaldía o municipio, C.P., estado"')}
  <div class="cols">${f('contact_email', 'Correo de contacto (recibe las solicitudes)', 'type="email"')}${f('privacy_email', 'Correo para temas de privacidad (opcional)', 'type="email"')}</div>
  ${f('legal_updated', 'Fecha de última actualización de los textos legales', 'type="date"')}
  <button class="btn primary">Guardar ajustes</button>
</form>
<div class="panel"><h2>Estado del sistema</h2>
<dl class="kv"><dt>Correo</dt><dd>${smtpReady ? '✓ SMTP configurado: los correos se envían de verdad' : 'Modo demo: los correos se guardan en data/outbox'}</dd>
<dt>Dirección pública</dt><dd><code>${esc(process.env.BASE_URL || '')}</code></dd></dl>
<p class="muted tiny">Los textos legales son una base redactada conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares (2025). Pide a un abogado que los revise antes de considerarlos definitivos.</p></div>` });
}

module.exports = { usageCard, usageTable, views: { adminCertEdit, adminUsers, adminUserCreated, adminAccount, adminPlans, adminLeads, adminSettings } };
