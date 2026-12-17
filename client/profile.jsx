// Interacción del perfil público de una entidad:
// - Video de portada con Remotion Player (datos reales de la entidad, en vivo en el navegador).
// - Animaciones de la página con Motion: entradas al hacer scroll, contadores y carrusel de clientes.
import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Player } from '@remotion/player';
import { animate, inView, stagger } from 'motion';
import { ProfileHero, HERO } from './ProfileHero.jsx';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function Hero({ props }) {
  const ref = useRef(null);
  useEffect(() => {
    const player = ref.current;
    const box = document.querySelector('[data-hero]');
    if (!player || !box || reduce) return undefined;
    // Solo se reproduce mientras se ve, para no gastar batería
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? player.play() : player.pause()), { threshold: 0.2 });
    io.observe(box);
    return () => io.disconnect();
  }, []);
  return (
    <Player
      ref={ref}
      component={ProfileHero}
      inputProps={props}
      durationInFrames={HERO.durationInFrames}
      fps={HERO.fps}
      compositionWidth={HERO.width}
      compositionHeight={HERO.height}
      style={{ width: '100%', aspectRatio: `${HERO.width} / ${HERO.height}` }}
      autoPlay={!reduce}
      loop
      controls={false}
      clickToPlay={false}
      initialFrame={reduce ? 60 : 0}
      acknowledgeRemotionLicense
    />
  );
}

const mount = document.querySelector('[data-hero]');
if (mount) {
  const props = JSON.parse(mount.dataset.props);
  mount.querySelector('[data-hero-fallback]')?.remove();
  createRoot(mount.querySelector('[data-hero-player]')).render(<Hero props={props} />);
}

if (!reduce) {
  // Entradas suaves al aparecer cada bloque
  inView('[data-reveal]', (el) => {
    animate(el, { opacity: [0, 1], y: [28, 0] }, { duration: 0.55, ease: [0.16, 1, 0.3, 1] });
  }, { amount: 0.2 });
  inView('[data-stagger]', (el) => {
    animate(el.children, { opacity: [0, 1], y: [24, 0], scale: [0.97, 1] },
      { duration: 0.45, delay: stagger(0.07), ease: [0.16, 1, 0.3, 1] });
  }, { amount: 0.2 });
}

// Contadores que suben hasta la cifra real
inView('[data-count]', (el) => {
  const target = Number(el.dataset.count) || 0;
  if (reduce) { el.textContent = target.toLocaleString('es-MX'); return; }
  animate(0, target, {
    duration: Math.min(1.6, 0.6 + target / 400),
    ease: [0.16, 1, 0.3, 1],
    onUpdate: (v) => { el.textContent = Math.round(v).toLocaleString('es-MX'); },
  });
});

// Carrusel infinito de empresas: se pausa al pasar el puntero o enfocar un logo
const track = document.querySelector('[data-marquee]');
if (track && track.children.length) {
  const wrap = track.parentElement;
  const originals = Array.from(track.children);
  if (reduce || track.scrollWidth <= wrap.clientWidth) {
    wrap.classList.add('static'); // caben todas: se muestran fijas y centradas
  } else {
    // Se repite el conjunto hasta cubrir el ancho y luego se duplica para un bucle sin huecos.
    const reps = Math.ceil(wrap.clientWidth / track.scrollWidth);
    const addCopy = () => originals.forEach((c) => {
      const k = c.cloneNode(true);
      k.setAttribute('aria-hidden', 'true');
      k.querySelectorAll('a').forEach((a) => a.setAttribute('tabindex', '-1'));
      track.appendChild(k);
    });
    for (let i = 1; i < reps; i++) addCopy();
    const setSize = track.children.length;
    for (let i = 0; i < setSize / originals.length; i++) addCopy();
    const anim = animate(track, { x: ['0%', '-50%'] }, { duration: Math.max(18, setSize * 4), repeat: Infinity, ease: 'linear' });
    wrap.addEventListener('mouseenter', () => anim.pause());
    wrap.addEventListener('mouseleave', () => anim.play());
    wrap.addEventListener('focusin', () => anim.pause());
    wrap.addEventListener('focusout', () => anim.play());
  }
}
