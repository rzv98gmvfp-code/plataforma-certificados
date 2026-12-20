document.addEventListener('click', async (ev) => {
  const copy = ev.target.closest('[data-copy]');
  if (copy) {
    await navigator.clipboard.writeText(copy.dataset.copy);
    const t = copy.textContent; copy.textContent = '¡Copiado!'; setTimeout(() => (copy.textContent = t), 1500);
  }
  const share = ev.target.closest('[data-share]');
  if (share) navigator.share({ title: document.title, text: share.dataset.text, url: share.dataset.share }).catch(() => {});
});
document.addEventListener('submit', (ev) => {
  const msg = ev.target.dataset.confirm;
  if (!msg) return;
  const reason = prompt(msg + '\n\nMotivo (opcional):', '');
  if (reason === null) ev.preventDefault(); else ev.target.querySelector('[name=reason]').value = reason;
});
// Botón "Más…" solo donde el navegador soporta compartir nativo (móviles)
if (navigator.share) document.querySelectorAll('[data-share]').forEach((b) => (b.hidden = false));

// Vista previa de la firma prefabricada mientras se escribe el nombre de quien firma
document.querySelectorAll('form').forEach((form) => {
  const input = form.querySelector('[name=signer_name]');
  if (!input) return;
  input.addEventListener('input', () => form.querySelectorAll('[data-sig-preview]')
    .forEach((el) => (el.textContent = input.value || 'Nombre de quien firma')));
});

// Formulario de emisión: mostrar solo los firmantes de la entidad elegida, máximo 2
const picker = document.querySelector('[data-signer-picker]');
if (picker) {
  const sel = document.querySelector('[name=entity_id]');
  const sync = () => {
    let shown = 0;
    picker.querySelectorAll('[data-entity]').forEach((l) => {
      const mine = l.dataset.entity === sel.value;
      l.hidden = !mine; if (mine) shown++;
      const cb = l.querySelector('input'); cb.checked = mine && cb.hasAttribute('data-default');
    });
    picker.querySelector('[data-no-signers]').hidden = shown > 0;
  };
  sel.addEventListener('change', sync); sync();
  picker.addEventListener('change', (ev) => {
    const checked = picker.querySelectorAll('input:checked');
    if (checked.length > 2) { ev.target.checked = false; alert('Máximo 2 firmas por documento.'); }
  });
}

// Carga masiva: sube el Excel/CSV, muestra vista previa y llena la lista de titulares
const importBox = document.querySelector('[data-import]');
if (importBox) {
  const fileInput = importBox.querySelector('[data-import-file]');
  const out = document.querySelector('[data-import-result]');
  const area = document.querySelector('[name=recipients]');
  const count = document.querySelector('[data-count]');
  const btn = document.querySelector('[data-issue-btn]');
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const recount = () => {
    const items = area.value.split(/\n|\|/).filter((l) => l.trim());
    const n = items.length;
    // Correo de envío: siempre visible; obligatorio si va todo junto o si hay titulares sin correo que se van a enviar
    const sendTo = document.querySelector('[data-send-to]');
    if (sendTo) {
      const mode = (document.querySelector('[name=delivery]:checked') || {}).value || 'each';
      const noMail = items.filter((l) => !l.includes('@')).length;
      const input = sendTo.querySelector('input');
      const hint = sendTo.querySelector('[data-send-hint]');
      input.required = mode === 'one' || (mode === 'each' && noMail > 0);
      sendTo.hidden = mode === 'none';
      hint.textContent = mode === 'one'
        ? `· obligatorio: aquí llegan ${n > 1 ? `los ${n} documentos` : 'los documentos'} en un solo correo`
        : noMail ? `· obligatorio: aquí llegan los documentos de ${noMail} titular(es) que pusiste solo con nombre`
          : '· opcional: aquí llegan los documentos de quienes pusiste solo con nombre';
      document.querySelectorAll('.dl-opt').forEach((o) => o.classList.toggle('on', o.querySelector('input').checked));
    }
    count.textContent = n ? `(${n})` : '';
    btn.textContent = n > 1 ? `Emitir ${n} documentos` : 'Emitir';
  };
  area.addEventListener('input', recount);
  document.querySelectorAll('[name=delivery]').forEach((r) => r.addEventListener('change', recount));
  recount();
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0]; if (!f) return;
    out.hidden = false; out.className = 'import-result'; out.textContent = `Leyendo ${f.name}…`;
    const fd = new FormData(); fd.append('lista', f);
    try {
      const r = await fetch('/admin/importar', { method: 'POST', body: fd });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      const { people, errors } = data;
      if (people.length) {
        const existing = area.value.trim();
        area.value = (existing ? existing + '\n' : '') + people.map((p) => (p.email ? `${p.name}, ${p.email}` : p.name)).join('\n');
        area.dispatchEvent(new Event('input', { bubbles: true })); // cuenta, vista previa y guardado del avance
      }
      out.innerHTML = `<b>${people.length} titular(es) listos</b> de ${esc(f.name)}${errors.length ? ` · <span class="bad-text">${errors.length} fila(s) con problemas</span>` : ''}.
        ${people.length ? 'Se agregaron a la lista de abajo; revísala antes de emitir.' : ''}
        ${people.length ? `<table><thead><tr><th>Nombre</th><th>Correo</th></tr></thead><tbody>${people.slice(0, 8).map((p) => `<tr><td>${esc(p.name)}</td><td>${p.email ? esc(p.email) : '<span class="muted">sin correo</span>'}</td></tr>`).join('')}${people.length > 8 ? `<tr><td colspan=2 class="muted">… y ${people.length - 8} más</td></tr>` : ''}</tbody></table>` : ''}
        ${errors.length ? `<ul class="errs">${errors.slice(0, 15).map((e) => `<li>${e.row ? `Fila ${e.row}: ` : ''}${esc(e.reason)}${e.text ? ` — <span class="muted">${esc(e.text)}</span>` : ''}</li>`).join('')}${errors.length > 15 ? `<li>… y ${errors.length - 15} más</li>` : ''}</ul>` : ''}`;
    } catch (e) {
      out.innerHTML = `<span class="bad-text">${esc(e.message || 'No se pudo leer el archivo')}</span>`;
    }
    fileInput.value = '';
  });
}

// Menú del encabezado en celulares
const menuBtn = document.querySelector('[data-menu]');
if (menuBtn) {
  const set = (open) => { document.body.classList.toggle('menu-open', open); menuBtn.setAttribute('aria-expanded', String(open)); menuBtn.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú'); };
  menuBtn.addEventListener('click', () => set(!document.body.classList.contains('menu-open')));
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  document.querySelectorAll('#menu a').forEach((a) => a.addEventListener('click', () => set(false)));
}

// Galería de plantillas: filtros, selección y vista previa en vivo con los datos del formulario
document.querySelectorAll('[data-tpl-picker]').forEach((picker) => {
  const form = picker.closest('form');
  const gallery = picker.querySelector('[data-tpl-gallery]');
  const preview = picker.querySelector('[data-tpl-preview]');
  const label = picker.querySelector('[data-tpl-label]');
  const val = (n) => (form.querySelector(`[data-live="${n}"]`) || {}).value || '';

  const fill = (root) => {
    if (!root) return;
    const type = val('type') || 'Diploma';
    const course = val('course').trim();
    const hours = parseInt(val('hours'), 10);
    const first = val('name').trim() || val('recipients').split(/\r?\n|\|/).map((l) => l.split(/[,;\t]/)[0].trim()).find(Boolean);
    root.querySelectorAll('[data-f="type"]').forEach((el) => (el.textContent = type.toUpperCase()));
    root.querySelectorAll('[data-f="type-l"]').forEach((el) => (el.textContent = type.toLowerCase()));
    if (course) root.querySelectorAll('[data-f="course"]').forEach((el) => {
      el.textContent = course;
      if (!el.dataset.fs) el.dataset.fs = el.style.fontSize;
      el.style.fontSize = el.dataset.fs;
      let px = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && px > 6) { px -= 0.5; el.style.fontSize = `${px}px`; }
    });
    const lead = val('lead').trim();
    root.querySelectorAll('[data-f="lead"]').forEach((el) => {
      el.textContent = lead || 'por haber concluido satisfactoriamente';
      if (!el.dataset.fs) el.dataset.fs = el.style.fontSize;
      el.style.fontSize = el.dataset.fs;
      let px = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && px > 6) { px -= 0.5; el.style.fontSize = `${px}px`; }
    });
    if (first) root.querySelectorAll('[data-f="name"]').forEach((el) => (el.textContent = first));
    // Frase antes del nombre: {empresa} y {tipo}
    const intro = val('intro').trim() || '{empresa} reconoce a';
    root.querySelectorAll('[data-f="intro"]').forEach((el) => {
      el.textContent = intro.replace(/\{empresa\}/gi, el.dataset.entity || '').replace(/\{tipo\}/gi, type.toLowerCase());
    });
    // Párrafo bajo el programa: mismas reglas que el servidor (bodySegments en src/templates.js)
    root.querySelectorAll('[data-f="body"]').forEach((el) => {
      const hrs = hours > 0 ? `${hours} ${hours === 1 ? 'hora' : 'horas'}` : '';
      let t = val('desc').replace(/\s+/g, ' ').trim();
      const sentence = (s) => { s = s.trim(); if (!s) return ''; s = s[0].toUpperCase() + s.slice(1); return /[.!?…:]$/.test(s) ? s : `${s}.`; };
      let parts = [];
      if (/\{horas\}/i.test(t)) {
        if (!hrs) t = t.replace(/\s*\{horas\}/gi, '');
        t = sentence(t);
        parts = hrs ? t.split(/(\{horas\})/i).filter(Boolean).map((p) => (/^\{horas\}$/i.test(p) ? { t: hrs, b: 1 } : { t: p })) : (t ? [{ t }] : []);
      } else {
        if (hrs) parts.push({ t: 'Con una duración total de ' }, { t: hrs, b: 1 }, { t: t ? '. ' : '.' });
        if (t) parts.push({ t: sentence(t) });
      }
      el.replaceChildren(...parts.map((p) => {
        if (!p.b) return document.createTextNode(p.t);
        const b = document.createElement('b'); b.textContent = p.t; b.style.color = el.dataset.hl; return b;
      }));
    });
    // El nombre se reduce si no cabe en una línea, igual que en el PDF
    root.querySelectorAll('[data-f="name"]').forEach((el) => {
      if (!el.dataset.fs) el.dataset.fs = el.style.fontSize; // tamaño original (calc) calculado en el servidor
      el.style.fontSize = el.dataset.fs;
      let px = parseFloat(getComputedStyle(el).fontSize);
      while (el.scrollWidth > el.clientWidth + 1 && px > 8) { px -= 1; el.style.fontSize = `${px}px`; }
    seatName(el, px);
    });
  };

  const refresh = () => {
    const checked = gallery.querySelector('input[name=template]:checked');
    if (!checked) return;
    const card = checked.closest('.tpl-card');
    if (label) label.textContent = card.title;
    if (preview) {
      preview.innerHTML = '';
      const art = card.querySelector('.cert').cloneNode(true);
      preview.appendChild(art);
      requestAnimationFrame(() => fill(art));
    }
  };

  const bind = () => {
    gallery.querySelectorAll('.chips').forEach((group) => group.addEventListener('click', (e) => {
      const chip = e.target.closest('.chip'); if (!chip) return;
      group.querySelectorAll('.chip').forEach((c) => c.classList.toggle('on', c === chip));
      const want = {};
      gallery.querySelectorAll('.chips').forEach((g) => { want[g.dataset.filter] = g.querySelector('.chip.on').dataset.v; });
      gallery.querySelectorAll('.tpl-card').forEach((c) => {
        c.hidden = (want.layout && c.dataset.layout !== want.layout) || (want.palette && c.dataset.palette !== want.palette);
      });
    }));
    refresh();
  };
  gallery.addEventListener('change', (e) => { if (e.target.name === 'template') refresh(); });
  bind();

  form.querySelectorAll('[data-live]').forEach((el) => el.addEventListener('input', () => fill(preview && preview.querySelector('.cert'))));
  // Al cambiar de empresa se pide su galería (logo, colores y firmas propias)
  const sel = form.querySelector('[data-entity-select]');
  if (sel) sel.addEventListener('change', () => {
    const cur = gallery.querySelector('input[name=template]:checked');
    // La promesa queda en el formulario: el guardado automático espera a la galería antes de restaurar la plantilla
    form._galleryLoad = fetch(`/admin/plantillas?entity=${sel.value}&sel=${cur ? cur.value : ''}`)
      .then(async (r) => { if (r.ok) { gallery.innerHTML = await r.text(); bind(); } }).catch(() => {});
  });
});

// Firmas: color de tinta en las vistas previas y área para dibujar la firma
document.querySelectorAll('[data-sigset]').forEach((set) => {
  set.addEventListener('change', (e) => { if (e.target.name === 'signature_color') set.style.setProperty('--sig', e.target.value); });
  const canvas = set.querySelector('[data-sig-pad]');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const pad = canvas.parentElement;
  const hidden = set.querySelector('[name=signature_drawn]');
  let drawing = false, last = null, mid = null, inked = false;
  const ink = () => (set.querySelector('[name=signature_color]:checked') || {}).value || '#1a2a5e';
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height), t: e.timeStamp }; };
  canvas.addEventListener('pointerdown', (e) => {
    drawing = true; canvas.setPointerCapture(e.pointerId); last = pos(e); mid = last;
    ctx.beginPath(); ctx.arc(last.x, last.y, 2.2, 0, Math.PI * 2); ctx.fillStyle = ink(); ctx.fill();
    inked = true; pad.classList.add('has-ink');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const p = pos(e);
    const speed = Math.hypot(p.x - last.x, p.y - last.y) / Math.max(1, p.t - last.t);
    const m = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
    ctx.strokeStyle = ink(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(2.2, Math.min(5.5, 6 - speed * 1.6)); // trazo más fino cuanto más rápido, como una pluma
    ctx.beginPath(); ctx.moveTo(mid.x, mid.y); ctx.quadraticCurveTo(last.x, last.y, m.x, m.y); ctx.stroke();
    last = p; mid = m;
  });
  const end = () => { drawing = false; };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  set.querySelector('[data-pad-clear]').addEventListener('click', () => { ctx.clearRect(0, 0, canvas.width, canvas.height); inked = false; pad.classList.remove('has-ink'); hidden.value = ''; });
  // Al guardar: se recorta al trazo y se envía como PNG transparente
  set.closest('form').addEventListener('submit', (e) => {
    if (!set.querySelector('[value=draw]:checked')) return;
    if (!inked) { if (!set.querySelector('.sig-current')) { e.preventDefault(); alert('Dibuja la firma antes de guardar.'); } return; }
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let x0 = width, y0 = height, x1 = 0, y1 = 0;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    const m = 8, w = Math.min(width, x1 - x0 + m * 2), h = Math.min(height, y1 - y0 + m * 2);
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    out.getContext('2d').drawImage(canvas, Math.max(0, x0 - m), Math.max(0, y0 - m), w, h, 0, 0, w, h);
    hidden.value = out.toDataURL('image/png');
  });
});

// Descarga masiva: selección de documentos y aviso mientras se genera el archivo
(() => {
  const bar = document.querySelector('[data-bulk]');
  if (bar) {
    const items = () => [...document.querySelectorAll('[data-bulk-item]')];
    const all = document.querySelector('[data-bulk-all]');
    const scope = bar.querySelector('[data-bulk-scope]');
    const title = bar.querySelector('[data-bulk-title]');
    const text = bar.querySelector('[data-bulk-text]');
    const clear = bar.querySelector('[data-bulk-clear]');
    const total = Number(bar.dataset.total);
    const defaultText = text.textContent;
    const update = () => {
      const n = items().filter((i) => i.checked).length;
      scope.value = n ? 'ids' : 'busqueda';
      bar.classList.toggle('has-sel', n > 0);
      title.textContent = n ? `${n} seleccionado${n === 1 ? '' : 's'}` : 'Descarga masiva';
      text.textContent = n ? 'Se descargarán solo los documentos marcados.' : defaultText;
      clear.hidden = !n;
      if (all) { all.checked = n > 0 && n === items().length; all.indeterminate = n > 0 && n < items().length; }
      items().forEach((i) => i.closest('tr')?.classList.toggle('sel', i.checked));
    };
    all?.addEventListener('change', () => { items().forEach((i) => { i.checked = all.checked; }); update(); });
    document.addEventListener('change', (e) => { if (e.target.matches('[data-bulk-item]')) update(); });
    clear.addEventListener('click', () => { items().forEach((i) => { i.checked = false; }); update(); });
    update();
    if (!total) bar.hidden = true;
  }

  document.querySelectorAll('[data-bulk], [data-bulk-simple]').forEach((form) => {
    const status = form.querySelector('[data-bulk-status]');
    const buttons = [...form.querySelectorAll('button[name=formato]')];
    form.addEventListener('submit', (e) => {
      const isPdf = e.submitter?.value === 'pdf';
      const n = form.matches('[data-bulk]') && form.querySelector('[data-bulk-scope]').value === 'ids'
        ? document.querySelectorAll('[data-bulk-item]:checked').length
        : (form.matches('[data-bulk]') ? Number(form.dataset.total) : form.querySelectorAll('input[name=ids]').length);
      const token = Math.random().toString(36).slice(2, 12);
      form.querySelector('[data-bulk-token]').value = token;
      status.hidden = false; status.className = 'bulk-status tiny busy';
      status.textContent = `Generando ${n} documento${n === 1 ? '' : 's'} ${isPdf ? 'en un solo PDF' : 'en un ZIP'}… ${n > 30 ? 'Puede tardar un poco; ' : ''}la descarga empezará sola.`;
      setTimeout(() => buttons.forEach((b) => { b.disabled = true; }), 0);
      const started = Date.now();
      const done = (msg, ok = true) => {
        clearInterval(timer); buttons.forEach((b) => { b.disabled = false; });
        status.className = `bulk-status tiny ${ok ? 'ok' : ''}`; status.textContent = msg;
        setTimeout(() => { status.hidden = true; }, 8000);
      };
      const timer = setInterval(() => {
        if (document.cookie.split('; ').includes(`dl_token=${token}`)) {
          document.cookie = 'dl_token=; Path=/; Max-Age=0';
          done('Descarga en curso. Revisa la carpeta de descargas de tu navegador.');
        } else if (Date.now() - started > 120000) done('Esto está tardando más de lo normal. Si no se descargó, intenta con menos documentos.', false);
      }, 500);
    });
  });
})();

// Mantiene la línea base del nombre sobre la línea de acento aunque la letra se reduzca
function seatName(el, px) {
  const by = Number(el.dataset.by), k = Number(el.dataset.k);
  if (by && k) el.style.top = `calc(var(--u) * ${by} - ${k * px}px)`;
}
// Letra del nombre: aplica la letra elegida a la vista previa del diploma (Emitir y Corregir)
const applyNameFont = (root, input) => {
  if (!root) return;
  root.querySelectorAll('[data-f="name"]').forEach((el) => {
    if (el.dataset.orig === undefined) el.dataset.orig = el.getAttribute('style') || '';
    el.setAttribute('style', el.dataset.orig);
    if (el.dataset.oby === undefined) { el.dataset.oby = el.dataset.by || ''; el.dataset.ok = el.dataset.k || ''; }
    el.dataset.by = input && input.value ? input.dataset.by : el.dataset.oby;
    el.dataset.k = input && input.value ? input.dataset.k : el.dataset.ok;
    if (input && input.value) {
      Object.assign(el.style, { fontFamily: input.dataset.css, fontStyle: input.dataset.style, fontWeight: input.dataset.weight,
        fontSize: `calc(var(--u) * ${input.dataset.base})`, top: `calc(var(--u) * ${input.dataset.top})` });
    }
    delete el.dataset.fs;
    let px = parseFloat(getComputedStyle(el).fontSize);
    while (el.scrollWidth > el.clientWidth + 1 && px > 8) { px -= 1; el.style.fontSize = `${px}px`; }
    seatName(el, px);
  });
};
document.querySelectorAll('[data-tpl-picker]').forEach((picker) => {
  const form = picker.closest('form');
  const preview = () => picker.querySelector('[data-tpl-preview] .cert');
  const current = () => form.querySelector('input[name=name_font]:checked');
  form.addEventListener('change', (e) => {
    if (e.target.name === 'name_font' || e.target.name === 'template') requestAnimationFrame(() => applyNameFont(preview(), current()));
  });
  form.querySelectorAll('[data-live]').forEach((el) => el.addEventListener('input', () => requestAnimationFrame(() => applyNameFont(preview(), current()))));
  requestAnimationFrame(() => applyNameFont(preview(), current()));
  // El enlace a Firmas sigue a la empresa elegida
  const sel = form.querySelector('[data-entity-select]'), link = form.querySelector('[data-firmas-link]');
  if (sel && link) sel.addEventListener('change', () => { link.href = `/admin/firmas?entidad=${sel.value}`; });
  // Cada empresa propone su propia letra para el nombre
  if (sel) sel.addEventListener('change', () => {
    const introIn = form.querySelector('[name=intro_text]'), opt0 = sel.selectedOptions[0];
    if (introIn && opt0) { introIn.value = opt0.dataset.intro || '{empresa} reconoce a'; introIn.dispatchEvent(new Event('input', { bubbles: true })); }
    const leadIn = form.querySelector('[name=lead_text]'), opt = sel.selectedOptions[0];
    if (leadIn && opt) { leadIn.value = opt.dataset.lead || 'por haber concluido satisfactoriamente'; leadIn.dispatchEvent(new Event('input', { bubbles: true })); }
    const want = sel.selectedOptions[0]?.dataset.nf || '';
    const radio = form.querySelector(`input[name=name_font][value="${want}"]`);
    if (radio) { radio.checked = true; if (want) radio.closest('details')?.setAttribute('open', ''); }
    setTimeout(() => applyNameFont(preview(), current()), 600); // tras cargar la galería de la empresa
  });
});

// Tamaño de la firma: etiqueta del control y escala de las muestras
document.querySelectorAll('[data-sigset]').forEach((set) => {
  const range = set.querySelector('[data-size-in]'), out = set.querySelector('[data-size-out]');
  if (!range) return;
  const show = () => { out.textContent = `${range.value} %`; set.style.setProperty('--sig-k', range.value / 100); };
  range.addEventListener('input', show);
  set.querySelector('[data-size-reset]').addEventListener('click', () => { range.value = 100; show(); range.dispatchEvent(new Event('change', { bubbles: true })); });
});

// Página de Firmas: vista previa del diploma mientras se edita una firma o la letra del nombre
(() => {
  const box = document.querySelector('[data-firmas-preview]');
  if (!box) return;
  let timer = null, seq = 0, active = null;
  const trimPad = (form) => {
    const canvas = form.querySelector('[data-sig-pad]');
    if (!canvas || !form.querySelector('[value=draw]:checked')) return '';
    const ctx = canvas.getContext('2d');
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let x0 = width, y0 = height, x1 = -1, y1 = -1;
    for (let y = 0; y < height; y += 2) for (let x = 0; x < width; x += 2) {
      if (data[(y * width + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return '';
    const m = 8, w = Math.min(width, x1 - x0 + m * 2), h = Math.min(height, y1 - y0 + m * 2);
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    out.getContext('2d').drawImage(canvas, Math.max(0, x0 - m), Math.max(0, y0 - m), w, h, 0, 0, w, h);
    return out.toDataURL('image/png');
  };
  const update = (form) => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const body = new URLSearchParams({ entity_id: box.dataset.entity });
      if (form && form.matches('[data-signer-form]')) {
        for (const [k, v] of new FormData(form)) if (typeof v === 'string' && k !== 'signature_drawn' && k !== 'entity_id') body.append(k, v);
        const drawn = trimPad(form); if (drawn) body.set('signature_drawn', drawn);
      }
      const nf = document.querySelector('[data-namefont-form] input[name=name_font]:checked');
      if (nf) body.set('name_font', nf.value);
      const mine = ++seq;
      box.classList.add('loading');
      try {
        const r = await fetch('/admin/firmas/vista', { method: 'POST', body });
        if (r.ok && mine === seq) box.innerHTML = await r.text();
      } finally { if (mine === seq) box.classList.remove('loading'); }
    }, 220);
  };
  document.querySelectorAll('[data-signer-form]').forEach((form) => {
    const go = () => { active = form; update(form); };
    form.addEventListener('input', go); form.addEventListener('change', go);
    form.querySelector('[data-sig-pad]')?.addEventListener('pointerup', go);
    form.closest('details')?.addEventListener('toggle', (e) => { if (e.target.open) go(); });
  });
  document.querySelector('[data-namefont-form]')?.addEventListener('change', () => update(active));
})();

// Contraseñas: botón de «ojito» para ver lo que se escribió
document.querySelectorAll('input[type=password]').forEach((input) => {
  input.dataset.pw = '';
  const wrap = document.createElement('span');
  wrap.className = 'pw-field';
  input.replaceWith(wrap);
  wrap.appendChild(input);
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'pw-toggle';
  const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  const set = (show) => {
    input.type = show ? 'text' : 'password';
    btn.innerHTML = show ? EYE_OFF : EYE;
    btn.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
    btn.title = btn.getAttribute('aria-label');
    btn.setAttribute('aria-pressed', show ? 'true' : 'false');
  };
  btn.addEventListener('click', () => { const pos = input.selectionStart; set(input.type === 'password'); input.focus(); try { input.setSelectionRange(pos, pos); } catch {} });
  wrap.appendChild(btn);
  set(false);
  // Al enviar vuelve a ocultarse, para que el navegador la guarde como contraseña
  input.form?.addEventListener('submit', () => set(false));
});

// Guardado automático del avance: cada formulario con data-autosave se guarda en este navegador mientras escribes.
// Si sales a otra página (o el envío falla), al volver se recupera. Se borra cuando el envío sale bien.
(() => {
  const PREFIX = 'certiaval-borrador:';
  const SENT = 'certiaval-enviado';
  // Al salir de la sesión se borran todos los borradores (computadoras compartidas)
  document.querySelectorAll('form[action="/salir"]').forEach((f) => f.addEventListener('submit', () => {
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
  }));
  const sent = sessionStorage.getItem(SENT);
  sessionStorage.removeItem(SENT);
  const hhmm = (t) => new Date(t).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  document.querySelectorAll('form[data-autosave]').forEach((form) => {
    const key = PREFIX + form.dataset.autosave;
    // Envío correcto (la página muestra el aviso verde): el borrador ya no hace falta
    if (sent === key && document.querySelector('.alert.ok')) localStorage.removeItem(key);
    const skip = (el) => !el.name || ['file', 'password', 'hidden', 'submit', 'button', 'reset'].includes(el.type) || el.disabled || 'pw' in el.dataset; // contraseñas nunca, aunque estén visibles
    const fields = () => [...form.elements].filter((el) => !skip(el));
    const snapshot = () => {
      const d = {};
      for (const el of fields()) {
        if (el.type === 'checkbox' || el.type === 'radio') { d[el.name] = d[el.name] || []; if (el.checked) d[el.name].push(el.value); }
        else if (el.tagName === 'SELECT' && el.multiple) d[el.name] = [...el.selectedOptions].map((o) => o.value);
        else d[el.name] = el.value;
      }
      return JSON.stringify(d);
    };
    const initial = snapshot(); // lo que trae la página: si no cambia nada, no hay nada que guardar
    const status = document.createElement('p');
    status.className = 'draft-status tiny muted'; status.setAttribute('aria-live', 'polite');
    const submit = form.querySelector('button.primary, button:not([type=button]):not(.link)');
    if (submit) submit.insertAdjacentElement('beforebegin', status);
    let timer = null;
    const save = () => {
      clearTimeout(timer); timer = null;
      const data = snapshot();
      if (data === initial) { localStorage.removeItem(key); status.textContent = ''; return; }
      try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), path: location.pathname, data })); status.textContent = `✓ Avance guardado en este navegador · ${hhmm(Date.now())}`; }
      catch { status.textContent = ''; }
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(save, 500); };
    form.addEventListener('input', later);
    form.addEventListener('change', later);
    window.addEventListener('pagehide', () => { if (timer) save(); });
    form.addEventListener('submit', () => { if (timer) save(); sessionStorage.setItem(SENT, key); });

    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(key) || 'null'); } catch { saved = null; }
    if (!saved || !saved.data || saved.data === initial) return;
    if (Date.now() - saved.at > 30 * 864e5) { localStorage.removeItem(key); return; } // más de 30 días: se descarta
    const data = JSON.parse(saved.data);
    const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));
    const setField = (el) => {
      if (!(el.name in data)) return;
      const v = data[el.name];
      if (el.type === 'checkbox' || el.type === 'radio') {
        const on = Array.isArray(v) && v.includes(el.value);
        if (el.checked !== on) { el.checked = on; if (on || el.type === 'checkbox') fire(el, 'change'); }
      } else if (el.tagName === 'SELECT' && el.multiple) {
        [...el.options].forEach((o) => (o.selected = v.includes(o.value))); fire(el, 'change');
      } else if (el.value !== v) {
        el.value = v; fire(el, 'input'); if (el.tagName === 'SELECT') fire(el, 'change');
      }
    };
    (async () => {
      // Primero la empresa (cambia firmantes, galería y textos por defecto); después todo lo demás
      const ent = form.querySelector('[data-entity-select]');
      if (ent && data.entity_id && ent.value !== data.entity_id && [...ent.options].some((o) => o.value === data.entity_id)) {
        ent.value = data.entity_id; fire(ent, 'change');
        await (form._galleryLoad || Promise.resolve());
      }
      const rest = fields().filter((el) => el !== ent);
      const turnsOff = (el) => (el.type === 'checkbox' || el.type === 'radio') && el.checked && el.name in data && !data[el.name].includes(el.value);
      rest.filter(turnsOff).forEach(setField); // primero se desmarca (evita el aviso de «máximo 2 firmas»)
      rest.forEach(setField);
      if (data.name_font && data.name_font[0]) form.querySelector('.nf-details')?.setAttribute('open', '');
      initialBanner();
      save();
    })();
    function initialBanner() {
      const bar = document.createElement('div');
      bar.className = 'draft-bar';
      bar.innerHTML = `<span>↺ Recuperamos tu avance sin enviar (${hhmm(saved.at)}).</span> <button type="button" class="link">Empezar de cero</button>`;
      bar.querySelector('button').addEventListener('click', () => { localStorage.removeItem(key); location.reload(); });
      form.insertAdjacentElement('afterbegin', bar);
    }
  });
})();

// Tablero de consultas: detalle de cada barra al pasar el cursor (o tocar en el celular)
document.querySelectorAll('[data-vchart]').forEach((wrap) => {
  const tip = wrap.querySelector('.vtip');
  const svg = wrap.querySelector('svg');
  const show = (hit) => {
    wrap.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on'));
    if (!hit) { tip.hidden = true; return; }
    hit.classList.add('on');
    const [title, ...lines] = hit.dataset.tip.split('|');
    tip.innerHTML = '';
    const b = document.createElement('b'); b.textContent = title; tip.appendChild(b);
    lines.forEach((l) => { const s = document.createElement('span'); s.textContent = l; tip.appendChild(s); tip.appendChild(document.createElement('br')); });
    tip.hidden = false;
    const r = hit.getBoundingClientRect(), w = wrap.getBoundingClientRect();
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.min(Math.max(r.left - w.left + r.width / 2, half), w.width - half)}px`;
    tip.style.top = `${Math.max(r.top - w.top, tip.offsetHeight + 8)}px`;
  };
  svg.addEventListener('pointerover', (e) => show(e.target.closest('.hit')));
  svg.addEventListener('pointerleave', () => show(null));
  svg.addEventListener('click', (e) => show(e.target.closest('.hit')));
});

// Pagos: consultar la IP de salida del servidor (para registrarla en dLocal)
document.querySelectorAll('[data-get-ip]').forEach((btn) => btn.addEventListener('click', async () => {
  const out = document.querySelector('[data-server-ip]');
  out.textContent = 'consultando…';
  try { const r = await fetch('/admin/pagos/ip'); out.textContent = r.ok ? await r.text() : 'no se pudo consultar'; } catch { out.textContent = 'no se pudo consultar'; }
}));

// Botón «Insertar {horas}» del párrafo bajo el programa
document.querySelectorAll('[data-insert-hours]').forEach((btn) => btn.addEventListener('click', () => {
  const ta = btn.closest('label').querySelector('textarea');
  const a = ta.selectionStart ?? ta.value.length, z = ta.selectionEnd ?? a;
  ta.value = `${ta.value.slice(0, a)}{horas}${ta.value.slice(z)}`.slice(0, ta.maxLength > 0 ? ta.maxLength : undefined);
  ta.focus(); ta.selectionStart = ta.selectionEnd = a + 7;
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}));
