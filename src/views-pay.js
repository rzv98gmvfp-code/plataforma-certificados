// Pantallas de pago: elegir plan y pagar con dLocal, resultado del pago y lista de pagos.
const { esc, formatDate } = require('./util');
const { layout, alert } = require('./layout');

const money = (n) => `$${Number(n).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
const STATUS = {
  CREATED: ['Iniciado', ''], PENDING: ['Pendiente', 'warn'], PAID: ['Pagado', 'ok'], AUTHORIZED: ['Autorizado', 'warn'],
  REJECTED: ['Rechazado', 'bad'], CANCELLED: ['Cancelado', 'bad'], EXPIRED: ['Vencido', 'bad'], ERROR: ['Error', 'bad'],
};
const pill = (s) => { const [l, c] = STATUS[s] || [s, '']; return `<span class="pill ${c}">${esc(l)}</span>`; };
const per = (p) => (p.period === 'año' ? 'año' : 'mes');

function adminPay({ entity, entities, plans, user, ready, flash, planId }) {
  const priced = plans.filter((p) => p.price_mxn > 0);
  const quoted = plans.filter((p) => !(p.price_mxn > 0));
  const sel = priced.find((p) => p.id === planId) || priced.find((p) => p.id === entity.plan_id) || priced.find((p) => p.highlighted) || priced[0];
  return layout({ admin: true, active: 'pagos', title: 'Pagar plan', body: `
<h1>Pagar o renovar tu plan</h1>
${alert(flash)}
${!ready ? '<p class="alert bad">Los pagos en línea todavía no están activos. Mientras tanto, escríbenos desde <a href="/contratar">Contacto</a>.</p>' : ''}
<form class="form panel pay-form" method="post" action="/admin/pagar">
  ${entities.length > 1 ? `<label>Empresa<select name="entity_id" onchange="location.href='/admin/pagar?entidad='+this.value">${entities.map((e) => `<option value="${e.id}" ${e.id === entity.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>`
    : `<input type="hidden" name="entity_id" value="${entity.id}"><p class="muted">Empresa: <b>${esc(entity.name)}</b>${entity.plan_until ? ` · plan vigente hasta <b>${formatDate(entity.plan_until)}</b>` : ''}</p>`}
  <fieldset class="plan-pick"><legend>Plan</legend>
    ${priced.map((p) => `<label class="plan-opt"><input type="radio" name="plan_id" value="${p.id}" ${sel && p.id === sel.id ? 'checked' : ''} required>
      <span><b>${esc(p.name)}</b>${p.id === entity.plan_id ? ' <span class="pill">tu plan actual</span>' : ''}<small>${esc(p.tagline || '')}</small>
      <small>${p.doc_limit ? `${p.doc_limit} documentos por ${per(p)}` : 'Documentos ilimitados'} · ${p.user_limit ? `${p.user_limit} usuario(s)` : 'usuarios ilimitados'}</small></span>
      <span class="plan-price">${money(p.price_mxn)}<small>MXN / ${per(p)}</small></span></label>`).join('') || '<p class="muted">No hay planes con precio para pagar en línea.</p>'}
  </fieldset>
  ${quoted.length ? `<p class="muted tiny">${quoted.map((p) => esc(p.name)).join(', ')}: precio a cotizar, <a href="/contratar">escríbenos</a>.</p>` : ''}
  <div class="cols">
    <label>RFC de la empresa (o CURP) <span class="muted tiny">· dLocal lo pide para cobrar en México</span>
      <input name="document" value="${esc(entity.rfc || '')}" required maxlength="18" autocomplete="off" style="text-transform:uppercase" placeholder="ABC123456XY9"></label>
    <label>Correo para el comprobante<input type="email" name="email" value="${esc(user.email && user.email.includes('@') ? user.email : entity.contact_email || '')}" required></label>
  </div>
  <label>Nombre o razón social de quien paga<input name="name" maxlength="100" value="${esc(entity.legal_name || entity.name)}"></label>
  <p class="muted tiny">Pagarás en la página segura de dLocal con tarjeta de crédito o débito, OXXO o transferencia SPEI. CertiAval no recibe ni guarda los datos de tu tarjeta.
    Con tarjeta el plan se activa al instante; con OXXO o SPEI, en cuanto dLocal confirme el pago. Si ya tienes este plan vigente, el nuevo periodo se suma al final.</p>
  <button class="btn primary big" ${!ready || !priced.length ? 'disabled' : ''}>Ir a pagar con dLocal →</button>
</form>
<p><a href="/admin/pagos">Ver mis pagos</a></p>` });
}

function paymentResult({ pay, entity, plan }) {
  const s = pay.status;
  const head = s === 'PAID' ? ['✓ Pago recibido', `Tu plan <b>${esc(plan.name)}</b> está activo${pay.plan_until ? ` hasta el <b>${formatDate(pay.plan_until)}</b>` : ''}. Gracias.`, 'ok']
    : ['PENDING', 'CREATED', 'AUTHORIZED'].includes(s) ? ['Pago en proceso', 'Si pagaste en OXXO o con SPEI, dLocal nos avisará en cuanto se acredite (puede tardar de minutos a horas) y tu plan se activará solo. Si no terminaste de pagar, puedes intentarlo de nuevo.', 'info']
      : ['El pago no se completó', `${esc(pay.status_detail || 'dLocal no aprobó el pago.')} No se hizo ningún cargo. Puedes intentarlo de nuevo con otro método.`, 'bad'];
  return layout({ admin: true, active: 'pagos', title: 'Resultado del pago', body: `
<div class="panel pay-result ${head[2]}"><h1>${head[0]}</h1><p>${head[1]}</p>
<dl class="kv"><dt>Empresa</dt><dd>${esc(entity.name)}</dd><dt>Plan</dt><dd>${esc(plan.name)} · ${money(pay.amount)} MXN</dd>
<dt>Pedido</dt><dd><code>${esc(pay.order_id)}</code></dd><dt>Estado</dt><dd>${pill(s)}</dd></dl>
<div class="row">${s === 'PAID' ? '<a class="btn primary" href="/admin/emitir">Emitir documentos</a>' : `<a class="btn primary" href="/admin/pagar?entidad=${entity.id}&plan=${plan.id}">Intentar de nuevo</a>`}
<a class="btn" href="/admin/pagos">Ver mis pagos</a></div></div>` });
}

function adminPayments({ payments, isAdmin, dlocal, notifyUrl, flash, entities }) {
  return layout({ admin: true, active: 'pagos', title: 'Pagos', body: `
<div class="row between"><h1>${isAdmin ? 'Pagos' : 'Mi plan y pagos'}</h1>${entities.length ? '<a class="btn primary" href="/admin/pagar">Pagar o renovar plan</a>' : ''}</div>
${alert(flash)}
${isAdmin ? `<details class="panel" ${dlocal.ready ? '' : 'open'}><summary><b>Conexión con dLocal</b> ${dlocal.ready ? `<span class="pill ok">Activa · ${dlocal.product === 'go' ? 'dLocal Go · ' : ''}${dlocal.mode === 'live' ? 'producción' : 'pruebas (sandbox)'}</span>` : '<span class="pill bad">Sin configurar</span>'}</summary>
  <ol class="tiny">
    <li>En Hostinger → sitio <b>certiaval.com</b> → Variables de entorno, agrega las claves de tu panel de dLocal. No borres las variables que ya están.
      <ul><li><b>dLocal Go</b> (API Key y Secret key): <code>DLOCAL_API_KEY</code> y <code>DLOCAL_SECRET_KEY</code>.</li>
      <li><b>dLocal empresas</b> (X-Login, X-Trans-Key y Secret key): <code>DLOCAL_X_LOGIN</code>, <code>DLOCAL_X_TRANS_KEY</code> y <code>DLOCAL_SECRET_KEY</code>.</li>
      <li>Solo para pruebas con claves de sandbox: <code>DLOCAL_ENV=sandbox</code>.</li></ul></li>
    <li>Si tu cuenta pide lista de IP permitidas, agrega la IP de salida del servidor: <b data-server-ip>…</b> <button type="button" class="link" data-get-ip>Consultar</button></li>
    <li>URL de notificaciones: <code>${esc(notifyUrl)}</code> (se envía en cada pago; no hace falta configurarla en dLocal).</li>
  </ol>${dlocal.ready ? `<p class="tiny muted">Conectado con ${dlocal.product === 'go' ? 'dLocal Go' : 'dLocal (Payins)'}.</p>` : ''}
  </ol></details>` : ''}
<div class="table-wrap"><table class="docs"><thead><tr><th>Fecha</th>${isAdmin ? '<th>Empresa</th>' : ''}<th>Plan</th><th>Monto</th><th>Método</th><th>Estado</th><th>Vigencia</th><th></th></tr></thead>
<tbody>${payments.map((p) => `<tr><td>${esc(String(p.created_at).slice(0, 16))}<br><small class="muted"><code>${esc(p.order_id)}</code></small></td>${isAdmin ? `<td>${esc(p.entity_name)}</td>` : ''}
  <td>${esc(p.plan_name)}</td><td>${money(p.amount)} MXN</td><td>${esc(p.method || '—')}</td><td>${pill(p.status)}${p.status_detail && p.status !== 'PAID' ? `<br><small class="muted">${esc(p.status_detail)}</small>` : ''}</td>
  <td>${p.plan_until ? `hasta ${formatDate(p.plan_until)}` : '<span class="muted">—</span>'}</td>
  <td>${p.dlocal_id && !p.applied_at && !['REJECTED', 'CANCELLED', 'EXPIRED'].includes(p.status) ? `<form method="post" action="/admin/pagos/${encodeURIComponent(p.order_id)}/actualizar"><button class="link">Actualizar estado</button></form>` : ''}</td></tr>`).join('')
  || `<tr><td colspan="${isAdmin ? 8 : 7}" class="muted">Todavía no hay pagos.</td></tr>`}</tbody></table></div>` });
}

module.exports = { adminPay, paymentResult, adminPayments };
