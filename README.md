# CertiAval — plataforma de certificados

En línea: https://certiaval.com

Emisión y validación digital de diplomas, certificados y constancias a nombre de varias entidades
(Sprinteam, Dojo Evolve o las que se registren). Cada documento lleva folio único, código QR de validación
y una firma digital (HMAC) que detecta si alguien alteró sus datos.

## Funciones

- **Entidades emisoras**: registro público con logo, color, prefijo de folio y correo. Se administran desde el panel.
- **Firmantes por entidad**: nombre, cargo y firma (imagen subida, prefabricada en 3 estilos manuscritos, o ninguna).
  Cada documento lleva 1 o 2 firmas elegidas al emitir; nombre y cargo quedan congelados en el documento.
- **Emisión**: individual, pegando una lista o **subiendo un Excel (.xlsx) o CSV** con vista previa y validación
  (nombres vacíos, correos inválidos o repetidos). Plantillas descargables. Hasta 2000 titulares por emisión.
- **Horas opcionales**: si el programa las indica aparecen en el documento; si no, la línea se omite.
- **Página del documento** (destino del QR): estado de validez, vista, PDF, «Agregar a mi perfil de LinkedIn»,
  publicar en LinkedIn, X, Facebook, WhatsApp y copiar enlace.
- **Correo**: el PDF se envía solo al titular o a la entidad emisora (la página muestra la pista enmascarada).
  En emisiones masivas los correos salen en segundo plano.
- **Revocar / reactivar** documentos, búsqueda y estadísticas en el panel. API JSON de validación.

## Arrancar en local

```bash
npm install
ADMIN_PASSWORD=una-clave BASE_URL=http://localhost:3000 npm start
```

Requiere Node 22.5+ (usa `node:sqlite`, sin dependencias nativas). Sin SMTP configurado, los correos se guardan
como `.eml` en `data/outbox`. Al primer arranque se crean Sprinteam y Dojo Evolve con un diploma de ejemplo.

## Rutas

| Ruta | Para qué |
|---|---|
| `/` | Verificar por folio y lista de entidades |
| `/entidades` | Registro público de entidades emisoras |
| `/v/:folio` | Página del documento (destino del QR) |
| `/v/:folio/pdf` | PDF (`?ver=1` para verlo en el navegador) |
| `/api/verificar/:folio` | Validación en JSON |
| `/admin` | Panel (HTTP Basic): documentos, búsqueda, reenviar, revocar |
| `/admin/emitir` | Emisión individual o masiva (Excel/CSV) |
| `/admin/entidades` | Entidades y sus firmantes |

## Configuración

Ver `.env.example`. En producción son importantes:

- `BASE_URL`: dominio público; va dentro del QR, así que cambiarlo no actualiza los QR ya emitidos.
- `ADMIN_USER` / `ADMIN_PASSWORD`: acceso al panel.
- `CERT_SECRET`: llave de la firma digital. **No cambiarla** después de emitir: los documentos dejarían de validar.
- `DATA_DIR`: carpeta de la base SQLite, logos, firmas y llave; ponla fuera de la carpeta de la app y respáldala.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`: envío real de correo.
  El nombre visible del remitente es el de cada entidad.

## Despliegue

Corre como app Node.js (Express, archivo de entrada `server.js`, sin paso de compilación). En Hostinger se
publica como sitio Node.js con las variables anteriores configuradas en el sitio.

Las fuentes manuscritas de `public/fonts` (Great Vibes, Dancing Script, Allura) tienen licencia SIL OFL.

## Perfil público de empresas

Cada entidad tiene su página en `/entidades/<slug>`. Incluye:

- Una portada animada hecha con Remotion (`@remotion/player`).
- Contadores y aparición de secciones con Motion.
- Un carrusel con las empresas con las que trabaja.
- Los programas certificados y un verificador de folio.

El texto, el lema, el color de acento, el enlace a LinkedIn y los logos de las empresas se editan en **Admin → Entidades**.

El código del navegador está en `client/` y se compila a `public/build/profile.js`, que se incluye ya compilado en el repositorio:

```bash
npm install
npm run build:client
```

> Licencia de Remotion: es gratis para personas y organizaciones de hasta 3 personas. Las empresas más grandes necesitan una licencia de pago (https://www.remotion.dev/license). Motion es MIT.


## Cuentas, planes y textos legales

- **Inicio de sesión:** `/entrar`. La cuenta maestra usa `ADMIN_USER` y `ADMIN_PASSWORD`. Desde **Usuarios** se crean administradores y cuentas de empresa.
- **Cuentas de empresa:** cada una ve y administra solo su empresa. Puede emitir (también de forma masiva), corregir, revocar, reenviar y exportar documentos, editar su perfil público, sus firmantes y sus clientes, y gestionar su equipo.
- **Planes de pago:** se editan en **Planes**. Cada plan define precio, periodo, documentos por periodo, usuarios y un enlace de pago opcional. Se publican en `/planes` y en la portada. El administrador asigna el plan a cada empresa y la fecha hasta la que está pagado. Al llegar al límite, la empresa no puede emitir más hasta el siguiente periodo.
- **Solicitudes:** el formulario `/contratar` guarda cada solicitud y avisa por correo al contacto definido en **Ajustes**.
- **Textos legales:** `/privacidad` y `/terminos`. Los datos del responsable (razón social, domicilio, correos) se capturan en **Ajustes**. Son un texto base y deben revisarse con un abogado.
- **Portada:** `/`, con un video hecho en Remotion (`client/LandingHero.jsx`) y animaciones de Motion.
- **Logo:** está en `public/brand/`. Incluye el símbolo, el logo completo y el favicon.

## Plantillas y firmas

- **126 plantillas** (`src/templates.js`): 18 diseños × 7 paletas, con degradados metálicos; el QR va en la esquina inferior derecha y la fecha de expedición en el pie, debajo de las firmas (una usa los colores de la empresa). Cada diseño se define con trazos SVG sobre la hoja A4 (842 × 595 pt), así el PDF (`src/pdf.js`) y la vista web (`src/cert-html.js`) se ven iguales.
- **Textos editables** al emitir y al corregir: la *frase antes del nombre* (por defecto «{empresa} reconoce a»; cada empresa recuerda la última) y el *párrafo bajo el programa* (hasta 300 caracteres). Marcadores: `{empresa}`, `{tipo}` y `{horas}` (en negritas; si no se usa, se antepone «Con una duración total de… horas.»). No forman parte de la firma del documento.
- Se elige en **Emitir** con vista previa en vivo; la plantilla se guarda por documento y la empresa recuerda la última usada. En **Corregir** se puede cambiar el diseño sin afectar el folio ni la validez (la plantilla no forma parte de la firma digital).
- **Firmas**: 18 estilos de letra manuscrita, 4 colores de tinta, rúbrica opcional, firma dibujada a mano en el panel (se guarda como PNG transparente) o imagen subida.
- Fuentes con licencia libre (OFL / Apache) en `public/fonts`; las licencias están en `public/fonts/licencias`.

### Firmas y letra del nombre (menú «Firmas»)

- Página propia en el panel (`/admin/firmas`), con vista previa del diploma que se actualiza mientras editas.
- Cada firmante: estilo de letra (18), dibujada o imagen, color de tinta, rúbrica y **tamaño de la firma** (60 % a 160 %).
- **Letra del nombre del alumno:** 12 opciones (clásica, moderna, elegante, romana y 8 manuscritas) o «según la plantilla». La empresa guarda su letra preferida; al emitir y al corregir se puede elegir otra para esos documentos.
- El QR va en la esquina inferior derecha en todas las plantillas (misma geometría en web y PDF: `footerLayout` en `src/templates.js`).

## Descarga masiva

En **Documentos** cada fila vigente tiene una casilla. La barra «Descarga masiva» descarga:

- **Sin casillas marcadas:** todos los documentos vigentes de la lista o de la búsqueda actual (por ejemplo, busca el nombre de un programa para bajar todo ese grupo).
- **Con casillas marcadas:** solo los elegidos.

Formatos:

- **ZIP:** un PDF por persona (`Nombre - FOLIO.pdf`) más `indice.csv` con folio, titular, correo, programa y enlace de verificación. Si incluye varias empresas, cada una va en su carpeta.
- **Un solo PDF:** una página por documento, listo para imprimir.

Al terminar una emisión aparece el mismo botón para bajar el lote recién emitido. Solo se incluyen documentos vigentes con firma digital correcta; cada cuenta de empresa solo puede bajar los suyos. Límite: 500 documentos por descarga (`POST /admin/descargar`).

## Envío por correo y avance guardado

- Correos en HTML responsivo (`src/mail-templates.js`): tarjeta del documento, botones para verlo, descargarlo y agregarlo a LinkedIn, y versión en texto plano. El remitente es «CertiAval» con la dirección de `SMTP_USER` (la empresa va en el asunto y el cuerpo); las respuestas van al correo de contacto de la empresa. Solo se aceptan direcciones ASCII simples (`isEmail` en `src/util.js`).

En **Emitir**, paso 3, el bloque «Envío por correo» ofrece tres opciones:

- **A cada titular**: un correo por persona. Quien va solo con nombre recibe el suyo en el «Correo de envío».
- **Todos juntos a un solo correo**: un único correo al «Correo de envío» con todos los documentos. Hasta 10 van como PDF sueltos; más, en un ZIP. Si el ZIP pasa de 18 MB, solo van los enlaces.
- **No enviar**: solo se emiten; se descargan desde el panel.

Los titulares pueden ir solo con nombre, también en la carga desde Excel (la columna «Correo» es opcional).

Los formularios del panel (Emitir, Corregir, empresa, planes, ajustes y usuario nuevo) guardan el avance en el navegador mientras se escribe. Si sales a otra página o el envío falla, al volver se recupera, con la opción «Empezar de cero». El borrador se borra al guardar con éxito, al cerrar sesión o a los 30 días.

## Tablero de consultas

`/admin/consultas` (menú «Consultas») muestra:

- Cuántas veces se abre la validación de los documentos, cuántas personas distintas la abren (aproximado) y cuántos PDF se descargan.
- Cómo llegan: QR, LinkedIn, correo, buscador, etc.
- Los documentos más consultados, las últimas consultas y los folios buscados que no existen.

El administrador ve todas las empresas o filtra una; cada empresa ve solo las suyas.

No se cuentan las visitas con sesión iniciada ni las de robots. No se guarda la IP: solo una huella anónima que cambia cada día. Para distinguir el origen, el QR apunta a `/v/FOLIO?o=qr`, el botón del correo a `?o=mail` y LinkedIn a `?o=li`.

## Pagos con dLocal

Each company pays or renews its plan from the panel ("Mi plan" → "Pagar o renovar plan"). It pays on dLocal's secure page with card, OXXO or SPEI (Payins API, `REDIRECT` flow), so no card data passes through this server.

- **Environment variables** (only on the server, never in the repository). Two dLocal products are supported:
  - **dLocal Go** (API Key and Secret key in its dashboard): `DLOCAL_API_KEY` and `DLOCAL_SECRET_KEY`. Bearer authentication; notifications carry only `payment_id` and are signed with HMAC-SHA256 of API key + body.
  - **dLocal Payins** (X-Login, X-Trans-Key and Secret key): `DLOCAL_X_LOGIN`, `DLOCAL_X_TRANS_KEY` and `DLOCAL_SECRET_KEY`. If `DLOCAL_X_LOGIN` is set, this product is used.
  - Optionally `DLOCAL_ENV=sandbox` with sandbox keys (by default it charges in production).
- **IP allowlist:** dLocal Payins only accepts requests from registered IPs. The server's outbound IP is shown in "Pagos" → "Conexión con dLocal" → "Consultar".
- **Notifications:** `POST /pagos/dlocal/aviso`. Each notification is processed like this:
  - The `V2-HMAC-SHA256` signature is verified.
  - The payment is queried again from dLocal.
  - The plan is activated only if the order, the currency (MXN) and the amount match.
  - The plan is applied only once. If the company already had that plan in force, the period is added at the end.
- **Mexico:** dLocal requires the payer's document. The company's RFC (or a CURP) is requested and saved for the next payment.
