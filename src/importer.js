// Lectura de listas de titulares desde Excel (.xlsx) o CSV para la emisión masiva.
const { readSheet } = require('read-excel-file/node');

const MAX_ROWS = 2000;
const { isEmail } = require('./util');
const EMAIL_RE = { test: (c) => isEmail(String(c).trim()) };
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

function decodeText(buf) {
  let text = buf.toString('utf8');
  if (text.includes('\uFFFD')) text = buf.toString('latin1'); // CSV guardado por Excel en Windows (ANSI)
  return text.replace(/^\uFEFF/, '');
}

// CSV con comillas; detecta separador , ; o tabulador por la primera línea
function parseCsv(text) {
  const first = text.split(/\r?\n/, 1)[0];
  const counts = [',', ';', '\t'].map((d) => [d, first.split(d).length]);
  const delim = counts.sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// Detecta columnas por encabezado: nombre / apellidos / correo. Sin encabezado: nombre y correo por contenido.
function mapColumns(header) {
  const h = header.map(norm);
  const email = h.findIndex((c) => /correo|e-?mail|mail/.test(c));
  const surnames = h.map((c, i) => (/apellido|surname|last ?name/.test(c) ? i : -1)).filter((i) => i >= 0);
  let name = h.findIndex((c, i) => !surnames.includes(i) && /nombre|name|participante|alumno|titular|asistente/.test(c));
  if (name < 0) return null; // la columna de correo es opcional: sin ella se usa el «Correo de envío»
  return { name, surnames, email };
}

function toPeople(rows) {
  rows = rows.map((r) => r.map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : clean(c))))
    .filter((r) => r.some((c) => c !== ''));
  const cols = rows.length ? mapColumns(rows[0]) : null;
  const start = cols ? 1 : 0;
  const people = [], errors = [], seen = new Map();
  if (rows.length - start > MAX_ROWS) {
    return { people, errors: [{ row: 0, text: '', reason: `La lista tiene más de ${MAX_ROWS} filas. Divídela en varios archivos.` }] };
  }
  for (let i = start; i < rows.length; i++) {
    const r = rows[i];
    let name, email;
    if (cols) {
      name = clean([r[cols.name], ...cols.surnames.map((j) => r[j])].filter(Boolean).join(' '));
      email = cols.email >= 0 ? (r[cols.email] || '').toLowerCase() : '';
    } else {
      const ei = r.findIndex((c) => EMAIL_RE.test(c));
      email = ei >= 0 ? r[ei].toLowerCase() : '';
      name = clean(r.filter((c, j) => j !== ei).join(' '));
    }
    const rowNum = i + 1, text = r.join(' | ');
    if (!name) { errors.push({ row: rowNum, text, reason: 'Falta el nombre' }); continue; }
    if (email && !EMAIL_RE.test(email)) { errors.push({ row: rowNum, text, reason: 'Correo no válido' }); continue; }
    const key = email || `nombre:${name.toLowerCase()}`; // sin correo, no se repite el nombre
    if (seen.has(key)) { errors.push({ row: rowNum, text, reason: `${email ? 'Correo' : 'Nombre'} repetido (fila ${seen.get(key)})` }); continue; }
    seen.set(key, rowNum);
    people.push({ name, email });
  }
  return { people, errors, hasHeader: !!cols };
}

async function parseList(buffer, filename) {
  const isXlsx = /\.xlsx$/i.test(filename) || buffer.slice(0, 2).toString() === 'PK';
  const rows = isXlsx ? await readSheet(buffer) : parseCsv(decodeText(buffer));
  return toPeople(rows);
}

// Plantilla CSV (con BOM para que Excel respete los acentos)
const TEMPLATE_CSV = '\uFEFFNombre completo,Correo\r\nAna Sofía Ramírez,ana@correo.com\r\nLuis Pérez,luis@correo.com\r\n';

module.exports = { parseList, TEMPLATE_CSV, MAX_ROWS };
