// Páginas públicas sin video (verificar, planes, folio no encontrado): animaciones con Motion,
// verificación en vivo y el recomendador de planes.
import { animate } from 'motion';
import { setupPageMotion, reduce } from './page-motion.js';
import { setupVerify } from './verify.js';

setupPageMotion();
setupVerify();

// ¿Cuál plan te conviene? Elige el plan con precio más bajo cuyos límites cubren lo indicado
const finder = document.querySelector('[data-plan-finder]');
if (finder) {
  const cards = [...document.querySelectorAll('[data-plan]')].map((el) => ({
    el, name: el.dataset.name, docs: Number(el.dataset.docs) || Infinity, users: Number(el.dataset.users) || Infinity,
    price: el.dataset.price === '' ? null : Number(el.dataset.price),
  }));
  const docsIn = finder.querySelector('[data-docs-in]');
  const usersIn = finder.querySelector('[data-users-in]');
  const answer = finder.querySelector('[data-finder-answer]');
  const fmt = (n) => n.toLocaleString('es-MX');
  let current = null;

  const update = () => {
    const docs = Number(docsIn.value); const users = Number(usersIn.value);
    finder.querySelector('[data-docs-out]').textContent = docs >= 1000 ? 'más de 1,000' : fmt(docs);
    finder.querySelector('[data-users-out]').textContent = users >= 10 ? '10 o más' : users;
    docsIn.style.setProperty('--p', `${((docs - docsIn.min) / (docsIn.max - docsIn.min)) * 100}%`);
    usersIn.style.setProperty('--p', `${((users - usersIn.min) / (usersIn.max - usersIn.min)) * 100}%`);
    const fits = cards.filter((c) => c.docs >= docs && c.users >= users && !(docs >= 1000 && c.docs !== Infinity));
    const priced = fits.filter((c) => c.price != null).sort((a, b) => a.price - b.price);
    const pick = priced[0] || fits[0];
    if (!pick) { answer.innerHTML = '<p>Ningún plan cubre eso todavía. <a href="/contratar">Escríbenos</a> y lo armamos a la medida.</p>'; return; }
    const perDoc = pick.price != null && docs ? pick.price / docs : null;
    answer.innerHTML = `<p class="fa-k">Te recomendamos</p><p class="fa-name">${pick.name}</p>
      <p class="fa-why">${pick.price != null
        ? `Cubre ${pick.docs === Infinity ? 'documentos ilimitados' : `hasta ${fmt(pick.docs)} documentos al mes`} y ${pick.users === Infinity ? 'usuarios ilimitados' : `${pick.users} ${pick.users === 1 ? 'usuario' : 'usuarios'}`}. Con ${fmt(docs)} documentos, cada uno te cuesta ≈ <b>$${perDoc.toLocaleString('es-MX', { maximumFractionDigits: 2 })}</b>.`
        : 'Por tu volumen conviene un plan a la medida, con precio por volumen.'}</p>
      <a class="btn mint" href="#plan-${pick.name}" data-go>Ver plan ${pick.name}</a>`;
    cards.forEach((c) => {
      c.el.classList.toggle('recommended', c === pick);
      c.el.querySelector('.plan-badge.rec').hidden = c !== pick;
      c.el.id = `plan-${c.name}`;
    });
    if (current !== pick && !reduce) {
      animate(pick.el, { scale: [1, 1.03, 1] }, { duration: 0.45, ease: [0.16, 1, 0.3, 1] });
      animate(answer.querySelector('.fa-name'), { opacity: [0, 1], y: [6, 0] }, { duration: 0.3 });
    }
    current = pick;
  };
  docsIn.addEventListener('input', update); usersIn.addEventListener('input', update);
  answer.addEventListener('click', (e) => {
    if (!e.target.closest('[data-go]')) return;
    e.preventDefault();
    current?.el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    current?.el.querySelector('.btn')?.focus({ preventScroll: true });
  });
  update();
}
