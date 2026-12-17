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
    const n = area.value.split(/\n/).filter((l) => l.trim()).length;
    count.textContent = n ? `(${n})` : '';
    btn.textContent = n > 1 ? `Emitir ${n} documentos` : 'Emitir';
  };
  area.addEventListener('input', recount); recount();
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
        area.value = (existing ? existing + '\n' : '') + people.map((p) => `${p.name}, ${p.email}`).join('\n');
        recount();
      }
      out.innerHTML = `<b>${people.length} titular(es) listos</b> de ${esc(f.name)}${errors.length ? ` · <span class="bad-text">${errors.length} fila(s) con problemas</span>` : ''}.
        ${people.length ? 'Se agregaron a la lista de abajo; revísala antes de emitir.' : ''}
        ${people.length ? `<table><thead><tr><th>Nombre</th><th>Correo</th></tr></thead><tbody>${people.slice(0, 8).map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(p.email)}</td></tr>`).join('')}${people.length > 8 ? `<tr><td colspan=2 class="muted">… y ${people.length - 8} más</td></tr>` : ''}</tbody></table>` : ''}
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
