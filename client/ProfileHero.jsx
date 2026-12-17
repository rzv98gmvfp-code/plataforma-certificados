// Video del perfil de la entidad, hecho con Remotion. Se reproduce en la página con @remotion/player.
// Regla de Remotion: todo movimiento sale de useCurrentFrame(); nada de transiciones CSS ni Math.random().
import React from 'react';
import {
  AbsoluteFill, Easing, Img, Sequence, interpolate, random, spring, useCurrentFrame, useVideoConfig,
} from 'remotion';

export const HERO = { width: 1600, height: 800, fps: 30, durationInFrames: 300 };

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const font = 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif';
const fmt = (n) => Math.round(n).toLocaleString('es-MX');

// Aparece y desaparece una escena sin cortes: entra en los primeros cuadros y sale en los últimos
function useSceneFade(duration, inF = 12, outF = 12) {
  const f = useCurrentFrame();
  return interpolate(f, [0, inF, duration - outF, duration], [0, 1, 1, 0], clamp);
}

function Background({ color, accent }) {
  const f = useCurrentFrame();
  const drift = interpolate(f, [0, HERO.durationInFrames], [0, 1]);
  return (
    <AbsoluteFill style={{ background: `linear-gradient(135deg, ${color} 0%, #070b1f 100%)`, overflow: 'hidden' }}>
      {/* Cuadrícula de puntos */}
      <AbsoluteFill style={{
        backgroundImage: 'radial-gradient(rgba(255,255,255,.10) 1.6px, transparent 1.6px)',
        backgroundSize: '36px 36px', transform: `translateY(${-drift * 36}px)`,
      }} />
      {/* Halos de color que se desplazan despacio */}
      <div style={{
        position: 'absolute', width: 900, height: 900, borderRadius: '50%', left: 900 - drift * 260, top: -420 + drift * 120,
        background: `radial-gradient(circle, ${accent}55 0%, transparent 62%)`,
      }} />
      <div style={{
        position: 'absolute', width: 700, height: 700, borderRadius: '50%', left: -260 + drift * 200, top: 380,
        background: 'radial-gradient(circle, #2b4bd855 0%, transparent 65%)',
      }} />
    </AbsoluteFill>
  );
}

function Seal({ size = 40 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <path d="M22 40 L16 60 L24 55.5 L28.5 62 L32 44Z" fill="#14b8a6" />
      <path d="M42 40 L48 60 L40 55.5 L35.5 62 L32 44Z" fill="#0d9488" />
      <circle cx="32" cy="28" r="20" fill="#2b4bd8" />
      <path d="M24.5 28.5 L30 34 L40.5 22.5" fill="none" stroke="#fff" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Escena 1: logo, nombre y lema
function Intro({ name, tagline, logoUrl, accent, duration }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = useSceneFade(duration);
  const card = spring({ frame: f, fps, config: { damping: 14, mass: 0.8 } });
  const t = (start) => interpolate(f, [start, start + 0.7 * fps], [0, 1], { ...clamp, easing: ease });
  return (
    <AbsoluteFill style={{ opacity, flexDirection: 'row', alignItems: 'center', padding: '0 120px', gap: 80 }}>
      <div style={{
        width: 460, height: 300, borderRadius: 36, background: '#fff', display: 'flex', alignItems: 'center',
        justifyContent: 'center', padding: 44, boxShadow: '0 40px 90px rgba(0,0,0,.45)',
        transform: `scale(${0.6 + 0.4 * card}) rotate(${(1 - card) * -6}deg)`, opacity: card,
      }}>
        {logoUrl
          ? <Img src={logoUrl} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          : <span style={{ fontFamily: font, fontWeight: 900, fontSize: 64, color: '#0f172a' }}>{name}</span>}
      </div>
      <div style={{ flex: 1, fontFamily: font, color: '#fff' }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 14, padding: '10px 22px 10px 12px', borderRadius: 999,
          background: 'rgba(255,255,255,.12)', fontSize: 26, fontWeight: 600, opacity: t(8),
          transform: `translateY(${(1 - t(8)) * 30}px)`,
        }}>
          <Seal size={40} /> Entidad emisora verificada
        </div>
        <div style={{
          fontSize: name.length > 16 ? 96 : 120, fontWeight: 900, lineHeight: 1, marginTop: 30, letterSpacing: -2,
          opacity: t(14), transform: `translateY(${(1 - t(14)) * 50}px)`,
        }}>{name}</div>
        {tagline ? (
          <div style={{ fontSize: 44, marginTop: 22, color: accent, fontWeight: 700, opacity: t(22), transform: `translateY(${(1 - t(22)) * 40}px)` }}>
            {tagline}
          </div>
        ) : null}
        <div style={{ height: 8, width: 260 * t(30), background: accent, borderRadius: 8, marginTop: 34 }} />
      </div>
    </AbsoluteFill>
  );
}

// Escena 2: cifras reales que cuentan hacia arriba
function Numbers({ stats, accent, duration }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = useSceneFade(duration);
  const items = [
    { value: stats.documents, label: 'documentos emitidos' },
    { value: stats.hours, label: 'horas certificadas' },
    { value: stats.people, label: 'personas certificadas' },
  ];
  return (
    <AbsoluteFill style={{ opacity, fontFamily: font, color: '#fff', padding: '0 120px', justifyContent: 'center' }}>
      <div style={{ fontSize: 40, fontWeight: 600, color: 'rgba(255,255,255,.75)', marginBottom: 50 }}>En cifras</div>
      <div style={{ display: 'flex', gap: 40 }}>
        {items.map((it, i) => {
          const start = 6 + i * 8;
          const p = interpolate(f, [start, start + 1.4 * fps], [0, 1], { ...clamp, easing: ease });
          const pop = spring({ frame: f - start, fps, config: { damping: 16 } });
          return (
            <div key={it.label} style={{
              flex: 1, padding: '44px 40px', borderRadius: 32, background: 'rgba(255,255,255,.08)',
              border: '1px solid rgba(255,255,255,.14)', transform: `translateY(${(1 - pop) * 60}px)`, opacity: pop,
            }}>
              <div style={{ fontSize: 120, fontWeight: 900, letterSpacing: -3, lineHeight: 1, color: i === 1 ? accent : '#fff' }}>
                {fmt(it.value * p)}
              </div>
              <div style={{ fontSize: 34, marginTop: 18, color: 'rgba(255,255,255,.8)' }}>{it.label}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
}

// Escena 3: diploma con QR y sello de validación
function Validation({ name, color, accent, clients, duration }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const opacity = useSceneFade(duration);
  const card = spring({ frame: f, fps, config: { damping: 15 } });
  const stamp = spring({ frame: f - 34, fps, config: { damping: 9, mass: 0.7 } });
  const t = (start) => interpolate(f, [start, start + 0.7 * fps], [0, 1], { ...clamp, easing: ease });
  // QR decorativo determinista (misma imagen en cada cuadro)
  const cells = [];
  for (let y = 0; y < 13; y++) for (let x = 0; x < 13; x++) {
    const finder = (x < 4 && y < 4) || (x > 8 && y < 4) || (x < 4 && y > 8);
    if (!finder && random(`qr-${x}-${y}`) > 0.5) cells.push([x, y]);
  }
  const reveal = interpolate(f, [10, 40], [0, cells.length], clamp);
  const logos = (clients || []).filter((c) => c.logoUrl).slice(0, 5);
  return (
    <AbsoluteFill style={{ opacity, flexDirection: 'row', alignItems: 'center', padding: '0 120px', gap: 90, fontFamily: font }}>
      <div style={{
        width: 560, height: 400, background: '#fffdf8', borderRadius: 18, position: 'relative', padding: 34,
        boxShadow: '0 40px 100px rgba(0,0,0,.5)', transform: `perspective(1200px) rotateY(${(1 - card) * 25 - 8}deg) scale(${0.8 + 0.2 * card})`,
        opacity: card, border: `10px solid ${color}`,
      }}>
        <div style={{ fontSize: 34, letterSpacing: 10, fontWeight: 800, color, textAlign: 'center' }}>DIPLOMA</div>
        <div style={{ height: 14, width: 300, background: '#e5e7eb', borderRadius: 8, margin: '26px auto 0' }} />
        <div style={{ height: 26, width: 380, background: '#cbd5e1', borderRadius: 8, margin: '18px auto 0' }} />
        <div style={{ height: 14, width: 240, background: '#e5e7eb', borderRadius: 8, margin: '18px auto 0' }} />
        <svg width="130" height="130" viewBox="0 0 13 13" style={{ position: 'absolute', right: 34, bottom: 30 }}>
          {[[0, 0], [9, 0], [0, 9]].map(([x, y]) => (
            <g key={`${x}${y}`}>
              <rect x={x} y={y} width="4" height="4" fill="#111" />
              <rect x={x + 0.7} y={y + 0.7} width="2.6" height="2.6" fill="#fffdf8" />
              <rect x={x + 1.3} y={y + 1.3} width="1.4" height="1.4" fill="#111" />
            </g>
          ))}
          {cells.slice(0, Math.floor(reveal)).map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" fill="#111" />)}
        </svg>
        <div style={{ position: 'absolute', left: 40, bottom: 44, width: 200, borderTop: '2px solid #334155' }} />
        <div style={{
          position: 'absolute', left: -40, top: -40, width: 130, height: 130, borderRadius: '50%', background: '#16a34a',
          display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${stamp}) rotate(${(1 - stamp) * -40}deg)`,
          boxShadow: '0 16px 40px rgba(22,163,74,.55)',
        }}>
          <svg width="70" height="70" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </div>
      </div>
      <div style={{ flex: 1, color: '#fff' }}>
        <div style={{ fontSize: 30, color: accent, fontWeight: 700, opacity: t(18) }}>Validación con QR</div>
        <div style={{ fontSize: 66, fontWeight: 900, lineHeight: 1.08, marginTop: 14, letterSpacing: -1, opacity: t(24), transform: `translateY(${(1 - t(24)) * 40}px)` }}>
          Cada documento de {name} se valida al instante
        </div>
        {logos.length ? (
          <div style={{ marginTop: 44, opacity: t(44) }}>
            <div style={{ fontSize: 26, color: 'rgba(255,255,255,.7)', marginBottom: 16 }}>Empresas con las que trabajamos</div>
            <div style={{ display: 'flex', gap: 18 }}>
              {logos.map((c, i) => (
                <div key={c.name} style={{
                  width: 130, height: 70, background: '#fff', borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12,
                  transform: `translateY(${(1 - t(48 + i * 4)) * 30}px)`, opacity: t(48 + i * 4),
                }}>
                  <Img src={c.logoUrl} style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
}

export function ProfileHero(props) {
  const { color = '#1f3a8a', accent = '#14b8a6' } = props;
  return (
    <AbsoluteFill>
      <Background color={color} accent={accent} />
      <Sequence durationInFrames={100}><Intro {...props} accent={accent} duration={100} /></Sequence>
      <Sequence from={90} durationInFrames={110}><Numbers {...props} accent={accent} duration={110} /></Sequence>
      <Sequence from={190} durationInFrames={110}><Validation {...props} accent={accent} duration={110} /></Sequence>
    </AbsoluteFill>
  );
}
