// Tablero de consultas: cuántas personas abren, descargan o validan los documentos.
const { esc } = require('./util');
const { layout } = require('./layout');

const SOURCES = {
  qr: 'Escanearon el QR', linkedin: 'LinkedIn', mail: 'Enlace del correo', directo: 'Enlace directo o copiado',
  sitio: 'Buscador de folios de CertiAval', buscador: 'Google u otro buscador', redes: 'Redes sociales o WhatsApp', otro: 'Otros sitios',
};
const KINDS = { view: 'Abrió la validación', pdf: 'Descargó el PDF', api: 'Validación por API' };
const PERIODS = [[7, '7 días'], [30, '30 días'], [90, '90 días'], [365, '12 meses']];
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const n = (v) => Number(v || 0).toLocaleString('es-MX');
const dayLabel = (d) => { const [, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1]}`; };

// Serie completa (los días sin consultas cuentan como 0). 12 meses se agrupa por mes.
function series(daily, days, today) {
  const map = new Map(daily.map((r) => [r.d, r]));
  const end = new Date(`${today}T12:00:00Z`);
  const out = [];
  if (days > 90) {
    for (let i = 11; i >= 0; i--) {
      const dt = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() - i, 1));
      const key = dt.toISOString().slice(0, 7);
      const rows = daily.filter((r) => r.d.startsWith(key));
      out.push({ label: `${MONTHS[dt.getUTCMonth()]} ${String(dt.getUTCFullYear()).slice(2)}`, short: MONTHS[dt.getUTCMonth()],
        views: rows.reduce((a, r) => a + r.views, 0), visitors: rows.reduce((a, r) => a + r.visitors, 0), pdfs: rows.reduce((a, r) => a + r.pdfs, 0) });
    }
    return out;
  }
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(end.getTime() - i * 864e5).toISOString().slice(0, 10);
    const r = map.get(d) || { views: 0, visitors: 0, pdfs: 0 };
    out.push({ label: dayLabel(d), short: dayLabel(d), views: r.views, visitors: r.visitors, pdfs: r.pdfs });
  }
  return out;
}

// Escala "bonita" para el eje: 1, 2, 5 × 10^k
function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v);
}

// Gráfica de barras (una sola serie: consultas). Barras finas, ancladas a la base, punta redondeada de 4px.
function barChart(rows) {
  const W = 760, H = 210, L = 34, R = 8, T = 12, B = 26;
  const pw = W - L - R, ph = H - T - B;
  const max = niceMax(Math.max(...rows.map((r) => r.views), 0));
  const step = pw / rows.length;
  const bw = Math.max(2, Math.min(28, step - 2));
  const y = (v) => T + ph - (v / max) * ph;
  const ticks = [0, max / 2, max];
  const every = Math.ceil(rows.length / 8);
  const bar = (x, top, w) => {
    const h = T + ph - top; if (h <= 0) return '';
    const r = Math.min(4, w / 2, h);
    return `<path d="M${x} ${T + ph} V${top + r} Q${x} ${top} ${x + r} ${top} H${x + w - r} Q${x + w} ${top} ${x + w} ${top + r} V${T + ph} Z"/>`;
  };
  return `<svg class="vchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Consultas por ${rows.length > 12 ? 'día' : 'periodo'}">
  ${ticks.map((t) => `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="grid${t === 0 ? ' base' : ''}"/><text x="${L - 6}" y="${y(t) + 4}" class="tick" text-anchor="end">${n(t)}</text>`).join('')}
  <g class="bars">${rows.map((r, i) => bar(L + i * step + (step - bw) / 2, y(r.views), bw)).join('')}</g>
  ${rows.map((r, i) => (i % every === 0 || i === rows.length - 1) && (i === rows.length - 1 || rows.length - 1 - i >= every / 2)
    ? `<text x="${L + i * step + step / 2}" y="${H - 8}" class="tick" text-anchor="middle">${esc(r.short)}</text>` : '').join('')}
  ${rows.map((r, i) => `<rect class="hit" x="${L + i * step}" y="${T}" width="${step}" height="${ph}" data-tip="${esc(`${r.label}|${n(r.views)} consulta${r.views === 1 ? '' : 's'}|${n(r.visitors)} persona${r.visitors === 1 ? '' : 's'} · ${n(r.pdfs)} PDF`)}"/>`).join('')}
</svg>`;
}

function delta(cur, prev) {
  cur = Number(cur || 0); prev = Number(prev || 0);
  if (!prev) return cur ? '<small class="muted">sin datos del periodo anterior</small>' : '';
  const p = Math.round(((cur - prev) / prev) * 100);
  return `<small class="${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${Math.abs(p)}% vs. periodo anterior</small>`;
}

function adminVisits({ stats: s, days, entities, entityId, isAdmin, entity }) {
  const t = s.totals;
  const rows = series(s.daily, days, s.today);
  const views = Number(t.views || 0);
  const empty = !views && !Number(t.pdfs || 0) && !Number(t.api || 0);
  const qrPct = views ? Math.round((Number(t.qr || 0) / views) * 100) : 0;
  const srcMax = Math.max(1, ...s.sources.map((r) => r.n));
  const url = (o) => { const p = new URLSearchParams({ dias: o.dias ?? days, ...(o.entidad ?? entityId ? { entidad: o.entidad ?? entityId } : {}) }); return `/admin/consultas?${p}`; };
  const when = (at) => { const [d, h] = String(at).split(' '); return `${dayLabel(d)} · ${h.slice(0, 5)}`; };
  return layout({ admin: true, active: 'consultas', title: 'Consultas', body: `
<div class="row between"><h1>Consultas${entity ? ` · ${esc(entity.name)}` : isAdmin ? ' · todas las empresas' : ''}</h1></div>
<p class="muted">Cuántas veces se abren, descargan y validan los documentos. No cuenta tus propias visitas con la sesión iniciada ni las de robots. No se guarda la IP de nadie.</p>
<div class="vfilters">
  <nav class="chips" aria-label="Periodo">${PERIODS.map(([d, l]) => `<a class="chip ${d === days ? 'on' : ''}" href="${url({ dias: d })}">${l}</a>`).join('')}</nav>
  ${isAdmin ? `<form method="get" class="inline-form"><input type="hidden" name="dias" value="${days}">
    <select name="entidad" onchange="this.form.submit()" aria-label="Empresa"><option value="">Todas las empresas</option>${entities.map((e) => `<option value="${e.id}" ${e.id === entityId ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select>
    <noscript><button class="btn small">Ver</button></noscript></form>` : ''}
</div>
<div class="stats vstats">
  <div><b>${n(views)}</b><span>Consultas</span>${delta(views, s.prev.views)}</div>
  <div><b>${n(t.visitors)}</b><span>Personas distintas <small class="muted">(aprox., por día)</small></span></div>
  <div><b>${n(t.docs)}</b><span>Documentos consultados</span></div>
  <div><b>${n(t.pdfs)}</b><span>Descargas del PDF</span></div>
  <div><b>${qrPct}%</b><span>Llegaron escaneando el QR</span></div>
  ${Number(t.api) ? `<div><b>${n(t.api)}</b><span>Validaciones por API</span></div>` : ''}
  ${isAdmin && !entityId ? `<div><b>${n(t.notfound)}</b><span>Folios buscados que no existen</span></div>` : ''}
</div>
${empty ? `<div class="panel empty-visits"><h2>Aún no hay consultas en este periodo</h2>
  <p class="muted">Se cuentan a partir de la activación de este tablero: cada vez que alguien escanea el QR, abre el enlace de validación o descarga el PDF.
  Las consultas anteriores no se registraron.</p></div>` : `
<section class="panel">
  <div class="row between"><h2>Consultas por ${days > 90 ? 'mes' : 'día'}</h2><span class="muted tiny">Pasa el cursor sobre una barra para ver el detalle</span></div>
  <div class="vchart-wrap" data-vchart>${barChart(rows)}<div class="vtip" hidden></div></div>
  <details class="tiny"><summary>Ver como tabla</summary><div class="table-wrap"><table class="docs"><thead><tr><th>${days > 90 ? 'Mes' : 'Día'}</th><th>Consultas</th><th>Personas</th><th>PDF</th></tr></thead>
  <tbody>${rows.slice().reverse().filter((r) => r.views || r.pdfs).map((r) => `<tr><td>${esc(r.label)}</td><td>${n(r.views)}</td><td>${n(r.visitors)}</td><td>${n(r.pdfs)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Sin consultas</td></tr>'}</tbody></table></div></details>
</section>
<div class="vgrid">
  <section class="panel"><h2>¿Cómo llegan?</h2>
    ${s.sources.length ? `<ul class="hbars">${s.sources.map((r) => `<li><span class="hb-label">${esc(SOURCES[r.source] || r.source)}</span>
      <span class="hb-track"><span class="hb-bar" style="width:${Math.max(2, (r.n / srcMax) * 100)}%"></span></span>
      <span class="hb-val">${n(r.n)} <small class="muted">${Math.round((r.n / Math.max(1, views)) * 100)}%</small></span></li>`).join('')}</ul>
      <p class="muted tiny">«Escanearon el QR» cuenta los PDF generados desde hoy; los impresos antes llegan como «Enlace directo».</p>` : '<p class="muted">Sin datos.</p>'}
  </section>
  <section class="panel"><h2>Últimas consultas</h2>
    ${s.recent.length ? `<ul class="vrecent">${s.recent.map((r) => `<li><span class="muted tiny">${esc(when(r.at))}</span>
      <span>${r.cert_id ? `<a href="/admin/certificados/${r.cert_id}">${esc(r.recipient_name || r.code)}</a>` : esc(r.code || '—')} <small class="muted">${esc(KINDS[r.kind] || r.kind)} · ${esc(SOURCES[r.source] || r.source)}</small></span></li>`).join('')}</ul>` : '<p class="muted">Sin datos.</p>'}
  </section>
</div>
<section class="panel"><h2>Documentos más consultados</h2>
  <div class="table-wrap"><table class="docs"><thead><tr><th>Folio</th><th>Titular</th><th>Programa</th>${isAdmin && !entityId ? '<th>Emisor</th>' : ''}<th>Consultas</th><th>PDF</th></tr></thead>
  <tbody>${s.top.map((r) => `<tr><td><a href="/v/${encodeURIComponent(r.code)}"><code>${esc(r.code)}</code></a></td><td>${esc(r.recipient_name)}</td>
    <td>${esc(r.course)}<br><small class="muted">${esc(r.type)}</small></td>${isAdmin && !entityId ? `<td>${esc(r.entity_name)}</td>` : ''}<td><b>${n(r.views)}</b></td><td>${n(r.pdfs)}</td></tr>`).join('')
    || `<tr><td colspan="6" class="muted">Sin consultas</td></tr>`}</tbody></table></div>
</section>
${s.byEntity.length ? `<section class="panel"><h2>Por empresa</h2><div class="table-wrap"><table class="docs"><thead><tr><th>Empresa</th><th>Consultas</th><th>PDF</th><th>Documentos consultados</th></tr></thead>
  <tbody>${s.byEntity.map((r) => `<tr><td><a href="${url({ entidad: r.id })}">${esc(r.name)}</a></td><td><b>${n(r.views)}</b></td><td>${n(r.pdfs)}</td><td>${n(r.docs)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
${s.missing.length ? `<section class="panel"><h2>Folios buscados que no existen</h2>
  <p class="muted tiny">Pueden ser errores al teclear o documentos falsos que alguien intentó validar.</p>
  <ul class="vrecent">${s.missing.map((r) => `<li><span class="muted tiny">${esc(when(r.last))}</span><span><code>${esc(r.code || '—')}</code> <small class="muted">${r.n === 1 ? '1 vez' : `${n(r.n)} veces`}</small></span></li>`).join('')}</ul></section>` : ''}
`}` });
}

module.exports = { adminVisits };
