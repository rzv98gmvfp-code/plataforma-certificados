// Aviso de privacidad y términos y condiciones. Los datos del responsable salen de Ajustes en el panel.
// Base: Ley Federal de Protección de Datos Personales en Posesión de los Particulares (DOF 20/03/2025).
// Es un texto base: debe revisarlo un abogado antes de considerarlo definitivo.
const { esc, formatDate } = require('./util');
const { layout } = require('./layout');

const val = (v) => (v ? esc(v) : '<span class="pending">por definir</span>');

function legalPage(title, updated, toc, body) {
  return layout({ title, bodyClass: 'legal-page', body: `
<div class="legal">
  <aside class="legal-toc"><b>Contenido</b>${toc.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('')}</aside>
  <article><p class="kicker">Legal</p><h1>${title}</h1><p class="muted">Última actualización: ${formatDate(updated)}</p>${body}</article>
</div>` });
}

function privacy(s) {
  const who = s.operator_legal_name || s.operator_name;
  const mail = s.privacy_email || s.contact_email;
  const toc = [
    ['responsable', 'Responsable'], ['papeles', 'Dos tipos de datos'], ['datos', 'Datos que tratamos'], ['finalidades', 'Finalidades'],
    ['publico', 'Qué se muestra en público'], ['remisiones', 'Proveedores y transferencias'], ['arco', 'Tus derechos (ARCO)'],
    ['limitar', 'Limitar el uso'], ['cookies', 'Cookies'], ['conservacion', 'Conservación y seguridad'], ['cambios', 'Cambios al aviso'],
  ];
  return legalPage('Aviso de privacidad', s.legal_updated, toc, `
<section id="responsable"><h2>1. Responsable</h2>
<p>${s.operator_legal_name ? `<b>${esc(s.operator_legal_name)}</b>${s.operator_rfc ? `, RFC ${esc(s.operator_rfc)}` : ''}, que opera la plataforma <b>CertiAval</b> (en adelante, «CertiAval»),` : `El operador de la plataforma <b>CertiAval</b> (razón social: ${val('')}; en adelante, «CertiAval»),`} con domicilio en ${val(s.operator_address)}, es responsable del tratamiento de los datos personales que se describen en este aviso, conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.</p>
<p>Contacto para temas de privacidad: ${mail ? `<a href="mailto:${esc(mail)}">${esc(mail)}</a>` : val('')}${s.phone ? ` · ${esc(s.phone)}` : ''}.</p></section>

<section id="papeles"><h2>2. Dos tipos de datos, dos papeles</h2>
<p><b>Datos de nuestros clientes y contactos.</b> Cuando una empresa contrata CertiAval, crea usuarios del panel o nos envía una solicitud, CertiAval es el <b>responsable</b> de esos datos.</p>
<p><b>Datos de las personas que reciben un documento (titulares).</b> Los diplomas, certificados y constancias los emite la empresa que aparece en ellos (la «entidad emisora»). Esa entidad es la <b>responsable</b> de los datos de sus titulares; CertiAval los trata por su cuenta y siguiendo sus instrucciones, como <b>encargado</b>. Si recibiste un documento y quieres ejercer tus derechos, puedes dirigirte a la entidad emisora o escribirnos: canalizaremos tu solicitud y la apoyaremos.</p></section>

<section id="datos"><h2>3. Datos que tratamos</h2>
<ul>
<li><b>Titulares de documentos:</b> nombre completo, correo electrónico, programa o curso, horas, fecha de emisión, folio y, en su caso, una descripción breve del programa.</li>
<li><b>Usuarios del panel:</b> nombre, correo electrónico, empresa a la que pertenecen, contraseña (guardada cifrada, nunca en texto legible) y fecha del último acceso.</li>
<li><b>Solicitudes de contratación:</b> nombre, empresa, correo, teléfono (opcional), plan de interés y el mensaje que nos envíes.</li>
<li><b>Datos de las empresas emisoras:</b> razón social, logotipo, sitio web, correo de contacto, nombres y cargos de quienes firman, imágenes de firma y logotipos de sus clientes.</li>
<li><b>Datos técnicos:</b> dirección IP y registros del servidor, que usamos para seguridad (por ejemplo, para limitar intentos de acceso).</li>
</ul>
<p>CertiAval <b>no solicita datos personales sensibles</b>. Te pedimos no incluirlos en los documentos ni en los mensajes que nos envíes.</p></section>

<section id="finalidades"><h2>4. Finalidades</h2>
<p><b>Finalidades necesarias</b> para prestar el servicio:</p>
<ul>
<li>Emitir, alojar y permitir la verificación en línea de los documentos mediante su folio y código QR.</li>
<li>Generar el PDF de cada documento y enviarlo por correo al titular o a la entidad emisora.</li>
<li>Crear y administrar las cuentas de acceso al panel.</li>
<li>Atender solicitudes de contratación, dar soporte, cobrar y facturar los planes.</li>
<li>Proteger la plataforma, detectar documentos alterados y prevenir abusos.</li>
<li>Cumplir obligaciones legales y atender requerimientos de autoridades competentes.</li>
</ul>
<p><b>Finalidad no necesaria:</b> enviar a nuestros clientes y contactos información sobre novedades de CertiAval. Puedes negarte en cualquier momento escribiendo a ${mail ? `<a href="mailto:${esc(mail)}">${esc(mail)}</a>` : 'nuestro correo de contacto'}; esto no afecta el servicio.</p>
<p>No usamos los datos de los titulares para publicidad ni los vendemos.</p></section>

<section id="publico"><h2>5. Qué se muestra en público</h2>
<p>El objetivo del servicio es que un documento pueda verificarse. Por eso, quien tenga el folio o escanee el QR puede ver en la página de verificación: el nombre del titular, el programa, las horas, la fecha, la entidad emisora, quienes firman y el estado del documento (vigente o revocado). El correo del titular <b>se muestra parcialmente oculto</b> (por ejemplo, a***@correo.com).</p>
<p>El perfil público de cada entidad emisora muestra solo cifras agregadas (documentos, horas, personas y programas), sin datos de personas concretas.</p></section>

<section id="remisiones"><h2>6. Proveedores y transferencias</h2>
<p>Para operar usamos proveedores que tratan datos por nuestra cuenta: alojamiento web y servidores, el servicio de correo electrónico con el que se envían los documentos y el procesador de pagos (dLocal), que recibe el nombre o razón social, el RFC o CURP y el correo de quien paga un plan para procesar el cobro. Los datos de tarjeta se capturan directamente en la página de dLocal; CertiAval no los recibe ni los guarda. Sólo reciben lo necesario para prestar su servicio y están obligados a protegerlo.</p>
<p>No transferimos datos personales a terceros para sus propios fines, salvo en los casos en que la ley lo permite sin necesidad de consentimiento (por ejemplo, por requerimiento de una autoridad competente).</p></section>

<section id="arco"><h2>7. Tus derechos (ARCO) y revocación del consentimiento</h2>
<p>Puedes <b>acceder</b> a tus datos, <b>rectificarlos</b>, <b>cancelarlos</b> u <b>oponerte</b> a su tratamiento, así como revocar tu consentimiento, escribiendo a ${mail ? `<a href="mailto:${esc(mail)}">${esc(mail)}</a>` : val('')}. Tu solicitud debe incluir:</p>
<ul><li>Tu nombre y un correo o medio para responderte.</li><li>Un documento que acredite tu identidad (o la de tu representante).</li>
<li>La descripción clara de los datos y del derecho que quieres ejercer; si es sobre un documento, su folio.</li></ul>
<p>Responderemos dentro de los plazos que establece la ley. Si tu solicitud se refiere a un documento emitido por una entidad, la atenderemos en coordinación con ella. Ten en cuenta que, si cancelas los datos de un documento, ese documento dejará de poder verificarse.</p>
<p>Si consideras que tu derecho a la protección de datos fue vulnerado, puedes acudir a la autoridad competente, que actualmente es la Secretaría Anticorrupción y Buen Gobierno.</p></section>

<section id="limitar"><h2>8. Cómo limitar el uso o la divulgación</h2>
<p>Además de los derechos ARCO, puedes pedirnos por correo que dejemos de enviarte comunicaciones sobre CertiAval. Te incluiremos en nuestra lista interna de exclusión.</p></section>

<section id="cookies"><h2>9. Cookies</h2>
<p>CertiAval usa una sola cookie, necesaria para mantener abierta tu sesión en el panel. No usamos cookies de publicidad ni de rastreo de terceros. Si la bloqueas, el sitio público funciona, pero no podrás entrar al panel.</p></section>

<section id="conservacion"><h2>10. Conservación y seguridad</h2>
<p>Conservamos los datos de un documento mientras la entidad emisora lo mantenga en la plataforma, para que siga siendo verificable. Los documentos revocados se conservan para que la verificación indique que fueron revocados. Los datos de cuentas y solicitudes se conservan mientras exista la relación con el cliente y el tiempo que exijan las obligaciones legales aplicables.</p>
<p>Protegemos la información con conexión cifrada (HTTPS), contraseñas cifradas, acceso al panel separado por empresa y una firma digital en cada documento que permite detectar alteraciones.</p></section>

<section id="cambios"><h2>11. Cambios a este aviso</h2>
<p>Publicaremos cualquier cambio en esta misma página, con su fecha de actualización. Si el cambio es relevante para nuestros clientes, también se lo avisaremos por correo.</p></section>`);
}

function terms(s, plans) {
  const who = s.operator_legal_name || s.operator_name;
  const mail = s.contact_email;
  const toc = [
    ['aceptacion', 'Aceptación'], ['servicio', 'El servicio'], ['validez', 'Alcance de la verificación'], ['cuentas', 'Cuentas'],
    ['emisora', 'Obligaciones de la entidad emisora'], ['pagos', 'Planes y pagos'], ['uso', 'Uso aceptable'], ['propiedad', 'Propiedad intelectual'],
    ['datos', 'Datos personales'], ['disponibilidad', 'Disponibilidad'], ['responsabilidad', 'Responsabilidad'], ['terminacion', 'Terminación'],
    ['cambios', 'Cambios'], ['ley', 'Ley aplicable'],
  ];
  return legalPage('Términos y condiciones', s.legal_updated, toc, `
<section id="aceptacion"><h2>1. Aceptación</h2>
<p>Estos términos regulan el uso de CertiAval, plataforma operada por <b>${val(who)}</b>. Al crear una cuenta, contratar un plan o usar el panel, la empresa que contrata (la «entidad emisora») y cada uno de sus usuarios aceptan estos términos. Quien sólo consulta o verifica un documento puede hacerlo libremente; para ello le aplican las secciones 3, 7 y 11.</p></section>

<section id="servicio"><h2>2. El servicio</h2>
<p>CertiAval permite a las entidades emisoras crear diplomas, certificados y constancias digitales con folio único, código QR y firma digital; enviarlos por correo; descargarlos en PDF; compartirlos en redes; y publicar un perfil de la empresa. Cualquier persona puede verificar un documento en línea.</p></section>

<section id="validez"><h2>3. Alcance de la verificación</h2>
<p>La verificación de CertiAval confirma que un documento <b>fue emitido por la entidad que aparece en él desde su cuenta</b>, que sus datos no fueron alterados y si está vigente o revocado.</p>
<p>CertiAval <b>no certifica</b> el contenido académico de los programas, la asistencia o el desempeño de los titulares, ni otorga validez oficial ante autoridades educativas o laborales (por ejemplo, SEP o STPS). Esa validez, cuando exista, depende exclusivamente de la entidad emisora y de sus propios registros.</p></section>

<section id="cuentas"><h2>4. Cuentas y seguridad</h2>
<p>Cada usuario es responsable de mantener su contraseña en secreto y de lo que se haga con su cuenta. La entidad emisora decide quién de su equipo tiene acceso y debe dar de baja a quien ya no deba tenerlo. Avísanos de inmediato a ${mail ? `<a href="mailto:${esc(mail)}">${esc(mail)}</a>` : 'nuestro correo de contacto'} si sospechas un acceso no autorizado.</p></section>

<section id="emisora"><h2>5. Obligaciones de la entidad emisora</h2>
<ul>
<li>Emitir sólo documentos verdaderos, a personas que efectivamente cursaron o acreditaron el programa.</li>
<li>Revisar los datos antes de emitir y corregir o revocar oportunamente los documentos con errores.</li>
<li>Contar con la autorización para usar los logotipos, firmas y nombres que sube (incluidos los de las empresas que muestra como clientes).</li>
<li>Como responsable de los datos de sus titulares, informarles sobre el tratamiento de sus datos y contar con una base legal para ello.</li>
</ul></section>

<section id="pagos"><h2>6. Planes y pagos</h2>
<p>Los planes vigentes y sus precios se publican en <a href="/planes">Planes y precios</a>. Los precios están en pesos mexicanos y no incluyen IVA, salvo que se indique otra cosa.</p>
<ul>
<li>Cada plan establece un número de documentos por periodo (mes o año calendario) y de usuarios del panel. Al alcanzar el límite, el panel no permite emitir más documentos hasta el siguiente periodo o hasta cambiar de plan.</li>
<li>Los pagos se realizan por adelantado, por los medios que se indiquen al contratar.</li>
<li>Si un plan vence sin renovarse, se suspende la emisión de documentos nuevos. <b>Los documentos ya emitidos siguen siendo verificables.</b></li>
<li>Los precios pueden cambiar; los cambios se avisarán con anticipación y aplicarán a partir del siguiente periodo.</li>
</ul></section>

<section id="uso"><h2>7. Uso aceptable</h2>
<p>No está permitido: emitir documentos falsos o engañosos; suplantar a otra persona u organización; intentar alterar documentos o la verificación; acceder a cuentas ajenas; usar la plataforma para enviar correo no solicitado; ni interferir con su funcionamiento. CertiAval puede revocar documentos y suspender cuentas que incumplan estas reglas.</p></section>

<section id="propiedad"><h2>8. Propiedad intelectual</h2>
<p>La marca CertiAval, el software y el diseño de la plataforma pertenecen a su operador. Cada entidad conserva los derechos sobre su marca, logotipos y contenidos, y concede a CertiAval permiso para mostrarlos en los documentos, en su perfil público y en la lista de empresas emisoras mientras use el servicio.</p></section>

<section id="datos"><h2>9. Datos personales</h2>
<p>El tratamiento de datos personales se rige por nuestro <a href="/privacidad">aviso de privacidad</a>. Respecto de los datos de los titulares, CertiAval actúa como encargado por cuenta de la entidad emisora y sólo los usa para prestar el servicio.</p></section>

<section id="disponibilidad"><h2>10. Disponibilidad y soporte</h2>
<p>Trabajamos para que la plataforma y la verificación estén disponibles de forma continua, pero puede haber interrupciones por mantenimiento o causas ajenas. Procuraremos avisar con anticipación los mantenimientos programados.</p></section>

<section id="responsabilidad"><h2>11. Limitación de responsabilidad</h2>
<p>La entidad emisora es la única responsable del contenido y la veracidad de sus documentos. En la medida que lo permita la ley, la responsabilidad de CertiAval frente a una entidad emisora se limita al monto que esta haya pagado por el servicio en los doce meses anteriores al hecho que la origine.</p></section>

<section id="terminacion"><h2>12. Terminación</h2>
<p>La entidad emisora puede dejar de usar el servicio en cualquier momento. Al terminar la relación, se acordará con ella el periodo durante el cual sus documentos seguirán siendo verificables y la entrega de un respaldo de sus registros.</p></section>

<section id="cambios"><h2>13. Cambios a estos términos</h2>
<p>Podemos actualizar estos términos. La versión vigente siempre estará en esta página con su fecha. Si un cambio afecta de forma relevante a las entidades emisoras, se lo avisaremos por correo antes de que aplique.</p></section>

<section id="ley"><h2>14. Ley aplicable</h2>
<p>Estos términos se rigen por las leyes federales de los Estados Unidos Mexicanos. Para cualquier controversia, las partes se someten a los tribunales competentes de la Ciudad de México, salvo que la ley disponga otra cosa.</p>
<p>Dudas sobre estos términos: ${mail ? `<a href="mailto:${esc(mail)}">${esc(mail)}</a>` : val('')}.</p></section>`);
}

module.exports = { privacy, terms };
