// Plantillas HTML de los correos. Tablas y estilos en línea para que se vean bien en Gmail, Outlook, Apple Mail y
// en el celular (también en modo oscuro). Cada correo lleva su versión en texto plano.
const { esc, certUrl, formatDate, shareLinks, hoursLabel, hasLogo, BASE_URL, isFem } = require('./util');

const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const SERIF = "Georgia,'Times New Roman',serif";
const safeColor = (c, d) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : d);
const logoUrl = (e) => (hasLogo(e) ? `${BASE_URL}/logos/${encodeURIComponent(e.logo_file)}` : null);

// Botón compatible con Outlook (tabla con fondo)
const button = (href, label, bg, fg = '#ffffff', outline = false) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto"><tr>
  <td align="center" bgcolor="${outline ? '#ffffff' : bg}" style="border-radius:10px;${outline ? `border:2px solid ${bg};` : ''}">
    <a href="${href}" target="_blank" style="display:inline-block;padding:${outline ? '11px 22px' : '14px 28px'};font-family:${FONT};font-size:16px;font-weight:700;line-height:20px;color:${outline ? bg : fg};text-decoration:none;border-radius:10px">${label}</a>
  </td></tr></table>`;

// Armazón común: texto de vista previa, encabezado con logo, cuerpo y pie
function shell({ preheader, entity, accent, body, footer }) {
  const logo = logoUrl(entity);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${esc(preheader)}</title></head>
<body style="margin:0;padding:0;background:#eef1f6;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#eef1f6">${esc(preheader)}${'&nbsp;&zwnj;'.repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eef1f6" style="background:#eef1f6"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 2px 12px rgba(15,23,42,.08)">
    <tr><td height="6" bgcolor="${accent}" style="height:6px;line-height:6px;font-size:0;background:${accent}">&nbsp;</td></tr>
    <tr><td align="center" style="padding:28px 32px 8px">${logo
      ? `<img src="${logo}" alt="${esc(entity.name)}" height="56" style="display:block;height:56px;width:auto;max-width:220px;border:0">`
      : `<div style="font-family:${FONT};font-size:22px;font-weight:800;color:${accent}">${esc(entity.name)}</div>`}</td></tr>
    ${body}
  </table>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px"><tr><td align="center" style="padding:18px 24px;font-family:${FONT};font-size:12px;line-height:18px;color:#6b7280">${footer}</td></tr></table>
</td></tr></table></body></html>`;
}

// Correo al titular: su diploma o certificado
function certificateEmail(cert, entity) {
  const C = safeColor(entity.color, '#1f3a8a');
  const A = safeColor(entity.accent_color, '#c9a227');
  const url = `${certUrl(cert.code)}?o=mail`;
  const pdfUrl = `${certUrl(cert.code)}/pdf`;
  const li = shareLinks(cert, entity);
  const type = cert.type.toLowerCase();
  const first = String(cert.recipient_name).trim().split(/\s+/)[0];
  const preheader = `${entity.name} te entregó tu ${type} de ${cert.course}. Ábrelo, descárgalo y agrégalo a LinkedIn.`;
  const row = (k, v) => `<tr><td style="padding:7px 0;font-family:${FONT};font-size:13px;color:#6b7280;width:120px;vertical-align:top">${k}</td><td style="padding:7px 0;font-family:${FONT};font-size:14px;color:#111827;font-weight:600">${v}</td></tr>`;
  const step = (n, title, text) => `<tr><td width="34" valign="top" style="padding:8px 0"><div style="width:26px;height:26px;border-radius:13px;background:${C};color:#fff;font-family:${FONT};font-size:13px;font-weight:700;line-height:26px;text-align:center">${n}</div></td>
    <td style="padding:8px 0 8px 6px;font-family:${FONT};font-size:14px;line-height:21px;color:#374151"><b style="color:#111827">${title}</b><br>${text}</td></tr>`;

  const body = `
    <tr><td align="center" style="padding:10px 32px 0;font-family:${FONT}">
      <div style="font-size:13px;font-weight:700;letter-spacing:2px;text-transform:uppercase;color:${A}">¡Lo lograste!</div>
      <h1 style="margin:8px 0 6px;font-size:28px;line-height:34px;color:#111827;font-weight:800">Felicidades, ${esc(first)}</h1>
      <p style="margin:0;font-size:16px;line-height:24px;color:#4b5563">${esc(entity.name)} te entregó tu ${esc(type)}. Ya es oficial y cualquiera puede comprobarlo.</p>
    </td></tr>
    <tr><td style="padding:24px 28px 8px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:2px solid ${C};border-radius:12px;background:#fffdf8"><tr><td style="padding:6px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ${A};border-radius:8px"><tr><td align="center" style="padding:22px 18px 20px">
          <div style="font-family:${FONT};font-size:12px;font-weight:800;letter-spacing:4px;text-transform:uppercase;color:${C}">${esc(cert.type)}</div>
          <div style="font-family:${SERIF};font-style:italic;font-size:26px;line-height:32px;color:#111827;margin:10px 0 4px">${esc(cert.recipient_name)}</div>
          <div style="width:120px;height:1px;background:${A};margin:8px auto 10px;line-height:1px;font-size:0">&nbsp;</div>
          <div style="font-family:${FONT};font-size:17px;line-height:23px;font-weight:700;color:#111827">${esc(cert.course)}</div>
          <div style="font-family:${FONT};font-size:12px;color:#6b7280;margin-top:8px">Folio ${esc(cert.code)} · Verificado por CertiAval</div>
        </td></tr></table>
      </td></tr></table>
    </td></tr>
    <tr><td style="padding:8px 36px 4px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        ${row('Emitido por', esc(entity.name))}
        ${cert.hours > 0 ? row('Duración', hoursLabel(cert.hours)) : ''}
        ${row('Fecha', formatDate(cert.issued_at))}
        ${row('Folio', esc(cert.code))}
      </table>
    </td></tr>
    <tr><td align="center" style="padding:22px 32px 6px">${button(url, `Ver mi ${esc(type)}`, C)}</td></tr>
    <tr><td align="center" style="padding:8px 32px 4px">${button(li.linkedinProfile, 'Agregar a LinkedIn', '#0a66c2', '#fff', true)}</td></tr>
    <tr><td align="center" style="padding:10px 32px 0;font-family:${FONT};font-size:14px"><a href="${pdfUrl}" style="color:${C};font-weight:600;text-decoration:underline">Descargar PDF</a> <span style="color:#9ca3af">· también va adjunto</span></td></tr>
    <tr><td style="padding:26px 32px 6px"><div style="height:1px;background:#e5e7eb;line-height:1px;font-size:0">&nbsp;</div></td></tr>
    <tr><td style="padding:6px 32px 26px">
      <div style="font-family:${FONT};font-size:15px;font-weight:800;color:#111827;margin-bottom:4px">Saca provecho de tu ${esc(type)}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        ${step(1, 'Agrégalo a LinkedIn', 'Con un clic se llenan el nombre, la empresa emisora y la fecha. Los reclutadores pueden validarlo.')}
        ${step(2, 'Guarda el PDF', 'Va adjunto a este correo y puedes descargarlo cuando quieras desde tu enlace.')}
        ${step(3, 'Compártelo con confianza', `Tu ${esc(type)} tiene un código QR: quien lo escanee verá que es auténtico.`)}
      </table>
    </td></tr>`;
  const footer = `Recibiste este correo porque ${esc(entity.name)} emitió ${isFem(type) ? 'una' : 'un'} ${esc(type)} a tu nombre.${entity.contact_email ? ' ¿Algún dato está mal? Responde a este correo y le llegará a ' + esc(entity.name) + '.' : ''}<br>
    Verificación en <a href="${certUrl(cert.code)}" style="color:#6b7280">${esc(certUrl(cert.code).replace(/^https?:\/\//, ''))}</a> · Enviado con <a href="${BASE_URL}" style="color:#6b7280">CertiAval</a>`;

  const text = `¡Felicidades, ${first}!

${entity.name} te entregó tu ${type}:

  ${cert.course}
  Titular: ${cert.recipient_name}${cert.hours > 0 ? `\n  Duración: ${hoursLabel(cert.hours)}` : ''}
  Fecha: ${formatDate(cert.issued_at)}
  Folio: ${cert.code}

Ver y validar: ${certUrl(cert.code)}
Descargar PDF: ${pdfUrl}
Agregar a LinkedIn: ${li.linkedinProfile}

Adjuntamos tu ${type} en PDF. Cualquier persona puede comprobar su autenticidad con el código QR o en el enlace.
${entity.contact_email ? `\n¿Algún dato está mal? Responde a este correo.\n` : ''}
— ${entity.name}, enviado con CertiAval`;
  return { html: shell({ preheader, entity, accent: C, body, footer }), text, subject: `${entity.name} te entregó tu ${type}: ${cert.course}` };
}

// Correo agrupado al coordinador: todos los documentos de una emisión
function bundleEmail(certs, entity, { types, courses, note }) {
  const listos = certs.every((c) => isFem(c.type)) ? 'listas' : 'listos';
  const C = safeColor(entity.color, '#1f3a8a');
  const rows = certs.map((c, i) => `<tr><td style="padding:10px 12px;border-top:1px solid #eef0f3;font-family:${FONT};font-size:14px;color:#111827;${i % 2 ? 'background:#fafbfc;' : ''}">${esc(c.recipient_name)}</td>
    <td style="padding:10px 12px;border-top:1px solid #eef0f3;font-family:${FONT};font-size:13px;${i % 2 ? 'background:#fafbfc;' : ''}"><a href="${certUrl(c.code)}?o=mail" style="color:${C};font-weight:600">${esc(c.code)}</a></td></tr>`).join('');
  const preheader = `${certs.length} ${types} de ${courses[0]}${courses.length > 1 ? ' y otros' : ''}, ${listos} para entregar.`;
  const body = `
    <tr><td align="center" style="padding:10px 32px 0;font-family:${FONT}">
      <h1 style="margin:8px 0 6px;font-size:24px;line-height:30px;color:#111827;font-weight:800">${certs.length} ${esc(types)} ${listos}</h1>
      <p style="margin:0;font-size:15px;line-height:23px;color:#4b5563">${esc(courses.join(' · '))}</p>
    </td></tr>
    <tr><td style="padding:18px 32px 6px;font-family:${FONT};font-size:14px;line-height:22px;color:#374151">${esc(note)} Cada persona puede verificar el suyo con el código QR o en su enlace.</td></tr>
    <tr><td style="padding:10px 28px 28px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e5e7eb;border-radius:10px;overflow:hidden">
        <tr><th align="left" style="padding:10px 12px;background:#f3f4f6;font-family:${FONT};font-size:12px;letter-spacing:.5px;text-transform:uppercase;color:#6b7280">Titular</th><th align="left" style="padding:10px 12px;background:#f3f4f6;font-family:${FONT};font-size:12px;letter-spacing:.5px;text-transform:uppercase;color:#6b7280">Folio</th></tr>
        ${rows}
      </table>
    </td></tr>`;
  const footer = `Enviado por ${esc(entity.name)} con <a href="${BASE_URL}" style="color:#6b7280">CertiAval</a>.`;
  const text = `${certs.length} ${types} de ${entity.name}\n${courses.join(' · ')}\n\n${certs.map((c) => `${c.recipient_name}: ${certUrl(c.code)}`).join('\n')}\n\n${note}`;
  return { html: shell({ preheader, entity, accent: C, body, footer }), text };
}

module.exports = { certificateEmail, bundleEmail };
