// Portada de CertiAval: video del producto con Remotion Player y animaciones de página con Motion.
import React, { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Player } from '@remotion/player';
import { animate, stagger } from 'motion';
import { LandingHero, LANDING } from './LandingHero.jsx';
import { setupPageMotion, reduce } from './page-motion.js';
import { setupVerify } from './verify.js';

function Hero() {
  const ref = useRef(null);
  useEffect(() => {
    const player = ref.current;
    const box = document.querySelector('[data-landing-hero]');
    if (!player || !box || reduce) return undefined;
    // Solo se reproduce mientras se ve
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? player.play() : player.pause()), { threshold: 0.2 });
    io.observe(box);
    return () => io.disconnect();
  }, []);
  return (
    <Player
      ref={ref}
      component={LandingHero}
      durationInFrames={LANDING.durationInFrames}
      fps={LANDING.fps}
      compositionWidth={LANDING.width}
      compositionHeight={LANDING.height}
      style={{ width: '100%', aspectRatio: `${LANDING.width} / ${LANDING.height}` }}
      autoPlay={!reduce}
      loop
      controls={false}
      clickToPlay={false}
      initialFrame={reduce ? 200 : 0}
      acknowledgeRemotionLicense
    />
  );
}

const mount = document.querySelector('[data-landing-hero]');
if (mount) {
  mount.querySelector('[data-hero-fallback]')?.remove();
  createRoot(mount.querySelector('[data-hero-player]')).render(<Hero />);
}

// Título de la portada: entra palabra por palabra
const title = document.querySelector('[data-words]');
if (title && !reduce) {
  title.innerHTML = title.textContent.trim().split(/\s+/).map((w) => `<span class="w">${w}</span>`).join(' ');
  animate(title.querySelectorAll('.w'), { opacity: [0, 1], y: [18, 0], filter: ['blur(6px)', 'blur(0px)'] },
    { duration: 0.5, delay: stagger(0.045), ease: [0.16, 1, 0.3, 1] });
}

setupPageMotion();
setupVerify();
