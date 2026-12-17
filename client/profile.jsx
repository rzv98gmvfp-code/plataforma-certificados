// Interacción del perfil público de una entidad:
// - Video de portada con Remotion Player (datos reales de la entidad, en vivo en el navegador).
// - Animaciones de la página con Motion: entradas al hacer scroll, contadores y carrusel de clientes.
import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Player } from '@remotion/player';
import { setupPageMotion } from './page-motion.js';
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

setupPageMotion();
