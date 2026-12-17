// Video de la portada de CertiAval, hecho con Remotion y reproducido en vivo con @remotion/player.
// Cuenta el producto en tres escenas: emitir → escanear y validar → compartir.
// Regla de Remotion: todo movimiento sale de useCurrentFrame(); nada de transiciones CSS ni Math.random().
import React from 'react';
import { AbsoluteFill, Easing, Sequence, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';

export const LANDING = { width: 1200, height: 900, fps: 30, durationInFrames: 360 };

const ease = Easing.bezier(0.16, 1, 0.3, 1);
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const font = 'Inter, "Segoe UI", system-ui, -apple-system, sans-serif';
const C = { ink: '#0f172a', indigo: '#4f46e5', deep: '#1e1b4b', teal: '#14b8a6', mint: '#2dd4bf', paper: '#fffdf8', ok: '#16a34a', li: '#0a66c2' };

const fade = (f, d, i = 12, o = 12) => interpolate(f, [0, i, d - o, d], [0, 1, 1, 0], clamp);
const rise = (f, from, to, a = 0, b = 20) => interpolate(f, [a, b], [from, to], { ...clamp, easing: ease });

function Mark({ size = 48 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <path d="M47.5 17.5 A21 21 0 1 0 49 44" fill="none" stroke="#a5b4fc" strokeWidth="9" strokeLinecap="round" />
      <path d="M22 33 L30 41 L57 12" fill="none" stroke={C.mint} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Background() {
  const f = useCurrentFrame();
  const t = f / LANDING.durationInFrames;
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(150deg, #1e1b4b 0%, #0b1026 70%)', overflow: 'hidden' }}>
      <AbsoluteFill style={{ backgroundImage: 'radial-gradient(rgba(165,180,252,.14) 1.5px, transparent 1.5px)', backgroundSize: '34px 34px', transform: `translateY(${-t * 34}px)` }} />
      <div style={{ position: 'absolute', width: 760, height: 760, borderRadius: '50%', left: 620 - t * 180, top: -360 + t * 80, background: 'radial-gradient(circle, rgba(45,212,191,.28) 0%, transparent 62%)' }} />
      <div style={{ position: 'absolute', width: 700, height: 700, borderRadius: '50%', left: -260 + t * 160, top: 420, background: 'radial-gradient(circle, rgba(79,70,229,.45) 0%, transparent 64%)' }} />
    </AbsoluteFill>
  );
}

// QR determinista: mismo patrón en cada cuadro
function Qr({ size, reveal = 1, seed = 'certiaval' }) {
  const n = 17, cell = size / n;
  const finder = (x, y) => [[0, 0], [n - 7, 0], [0, n - 7]].some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7);
  const finderOn = (x, y) => {
    for (const [a, b] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
      if (x >= a && x < a + 7 && y >= b && y < b + 7) {
        const dx = x - a, dy = y - b;
        return dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4);
      }
    }
    return false;
  };
  const cells = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const on = finder(x, y) ? finderOn(x, y) : random(`${seed}-${x}-${y}`) > 0.52;
    const order = (x + y) / (2 * n);
    if (on && order <= reveal) cells.push(<rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell + 0.3} height={cell + 0.3} fill={C.ink} />);
  }
  return <svg width={size} height={size}>{cells}</svg>;
}

function Diploma({ name, width = 620, qrReveal = 1, style }) {
  const h = width * 0.7;
  return (
    <div style={{ width, height: h, background: C.paper, borderRadius: 14, boxShadow: '0 40px 80px rgba(0,0,0,.45)', position: 'relative', padding: width * 0.06, fontFamily: font, ...style }}>
      <div style={{ position: 'absolute', inset: 12, border: `2px solid ${C.deep}22`, borderRadius: 8 }} />
      <div style={{ textAlign: 'center', letterSpacing: 10, fontWeight: 800, color: C.deep, fontSize: width * 0.045 }}>DIPLOMA</div>
      <div style={{ textAlign: 'center', color: '#64748b', fontSize: width * 0.022, marginTop: 10 }}>se otorga a</div>
      <div style={{ textAlign: 'center', fontWeight: 800, color: C.ink, fontSize: width * 0.05, marginTop: 6, minHeight: width * 0.065 }}>{name}</div>
      <div style={{ width: '62%', height: width * 0.018, background: '#e2e8f0', borderRadius: 6, margin: `${width * 0.02}px auto 0` }} />
      <div style={{ width: '44%', height: width * 0.018, background: '#e2e8f0', borderRadius: 6, margin: `${width * 0.016}px auto 0` }} />
      <div style={{ position: 'absolute', left: width * 0.08, bottom: width * 0.09, width: width * 0.26, borderTop: `2px solid ${C.ink}` }} />
      <div style={{ position: 'absolute', right: width * 0.07, bottom: width * 0.06, background: '#fff', padding: 6, borderRadius: 6 }}>
        <Qr size={width * 0.2} reveal={qrReveal} />
      </div>
    </div>
  );
}

// Escena 1: se llena el formulario y se emite
function Issue({ duration }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = fade(f, duration);
  const full = 'Ana Sofía Ramírez';
  const typed = full.slice(0, Math.floor(interpolate(f, [14, 56], [0, full.length], clamp)));
  const press = interpolate(f, [62, 66, 72], [1, 0.94, 1], clamp);
  const panelX = rise(f, -40, 0, 0, 22);
  const dip = spring({ frame: f - 72, fps, config: { damping: 15 } });
  const field = (label, value, w = '100%') => (
    <div style={{ width: w }}>
      <div style={{ color: '#94a3b8', fontSize: 20, marginBottom: 8 }}>{label}</div>
      <div style={{ background: 'rgba(255,255,255,.08)', border: '1px solid rgba(255,255,255,.16)', borderRadius: 12, padding: '14px 18px', color: '#fff', fontSize: 26, minHeight: 60 }}>{value}</div>
    </div>
  );
  return (
    <AbsoluteFill style={{ opacity: op, fontFamily: font }}>
      <div style={{ position: 'absolute', left: 90, top: 90, width: 640, opacity: rise(f, 0, 1, 0, 16), transform: `translateX(${panelX}px)`,
        background: 'rgba(15,23,42,.7)', border: '1px solid rgba(255,255,255,.12)', borderRadius: 24, padding: 36, display: 'flex', flexDirection: 'column', gap: 22 }}>
        <div style={{ color: '#fff', fontSize: 34, fontWeight: 800 }}>Emitir diploma</div>
        {field('Titular', <span>{typed}<span style={{ opacity: f % 20 < 10 ? 1 : 0, color: C.mint }}>|</span></span>)}
        {field('Programa', 'Scrum Master · 112 horas')}
        <div style={{ alignSelf: 'flex-start', background: C.mint, color: C.deep, fontWeight: 800, fontSize: 26, borderRadius: 12, padding: '14px 30px', transform: `scale(${press})` }}>Emitir</div>
      </div>
      <div style={{ position: 'absolute', right: 70, top: 300, transform: `translateY(${(1 - dip) * 500}px) rotate(${(1 - dip) * 8 - 3}deg)`, opacity: dip }}>
        <Diploma name={full} width={560} qrReveal={interpolate(f, [80, 110], [0, 1], clamp)} />
      </div>
    </AbsoluteFill>
  );
}

// Escena 2: un celular escanea el QR y confirma
function Scan({ duration }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = fade(f, duration);
  const phone = spring({ frame: f - 10, fps, config: { damping: 16 } });
  const line = interpolate(f, [34, 64], [0, 1], { ...clamp, easing: Easing.inOut(Easing.quad) });
  const ok = spring({ frame: f - 68, fps, config: { damping: 11, mass: 0.7 } });
  return (
    <AbsoluteFill style={{ opacity: op, fontFamily: font }}>
      <div style={{ position: 'absolute', left: 70, top: 170, transform: 'rotate(-4deg)' }}><Diploma name="Ana Sofía Ramírez" width={620} /></div>
      <div style={{ position: 'absolute', right: 90, top: 110 + (1 - phone) * 700, width: 330, height: 660, borderRadius: 50, background: '#0b1020',
        border: '10px solid #1f2937', boxShadow: '0 50px 90px rgba(0,0,0,.55)', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, background: ok > 0.02 ? '#f0fdf4' : '#111827' }} />
        {ok < 0.02 ? (
          <div style={{ position: 'absolute', left: 45, top: 170, width: 220, height: 220, border: `4px solid ${C.mint}`, borderRadius: 18 }}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: `${line * 100}%`, height: 4, background: C.mint, boxShadow: `0 0 24px ${C.mint}` }} />
            <div style={{ position: 'absolute', bottom: -60, width: '100%', textAlign: 'center', color: '#cbd5e1', fontSize: 20 }}>Escaneando…</div>
          </div>
        ) : (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 120, gap: 18 }}>
            <div style={{ width: 130, height: 130, borderRadius: '50%', background: C.ok, display: 'grid', placeItems: 'center', transform: `scale(${ok})` }}>
              <svg width="70" height="70" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </div>
            <div style={{ fontSize: 32, fontWeight: 800, color: '#14532d', opacity: ok }}>Diploma válido</div>
            <div style={{ fontSize: 19, color: '#166534', textAlign: 'center', padding: '0 28px', opacity: ok }}>Emitido por una entidad verificada · firma digital correcta</div>
            <div style={{ marginTop: 8, background: '#fff', borderRadius: 14, padding: '12px 18px', fontSize: 18, color: C.ink, opacity: ok, boxShadow: '0 6px 20px rgba(0,0,0,.08)' }}>Folio ST-2026-7K3QH9XA</div>
          </div>
        )}
      </div>
    </AbsoluteFill>
  );
}

// Escena 3: se comparte y se suma al perfil profesional
function Share({ duration }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const op = fade(f, duration, 12, 18);
  const card = spring({ frame: f - 6, fps, config: { damping: 15 } });
  const chips = ['QR verificable', 'PDF', 'Correo', 'LinkedIn'];
  return (
    <AbsoluteFill style={{ opacity: op, fontFamily: font, alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, position: 'absolute', top: 110, opacity: rise(f, 0, 1, 0, 18) }}>
        <Mark size={70} /><div style={{ color: '#fff', fontSize: 54, fontWeight: 800 }}>Certi<span style={{ color: C.mint }}>Aval</span></div>
      </div>
      <div style={{ width: 760, background: '#fff', borderRadius: 24, padding: 34, transform: `translateY(${(1 - card) * 120}px) scale(${0.9 + card * 0.1})`, opacity: card, boxShadow: '0 40px 90px rgba(0,0,0,.45)' }}>
        <div style={{ display: 'flex', gap: 18, alignItems: 'center' }}>
          <div style={{ width: 74, height: 74, borderRadius: '50%', background: 'linear-gradient(135deg,#c7d2fe,#99f6e4)', display: 'grid', placeItems: 'center', fontSize: 30, fontWeight: 800, color: C.deep }}>AS</div>
          <div><div style={{ fontSize: 28, fontWeight: 800, color: C.ink }}>Ana Sofía Ramírez</div>
            <div style={{ fontSize: 20, color: '#64748b' }}>agregó una nueva certificación</div></div>
          <div style={{ marginLeft: 'auto', background: C.li, color: '#fff', fontWeight: 800, borderRadius: 8, padding: '6px 12px', fontSize: 22 }}>in</div>
        </div>
        <div style={{ marginTop: 22, border: '1px solid #e2e8f0', borderRadius: 16, padding: 22, display: 'flex', gap: 18, alignItems: 'center' }}>
          <div style={{ width: 64, height: 64, borderRadius: 14, background: '#eef2ff', display: 'grid', placeItems: 'center' }}><Mark size={46} /></div>
          <div><div style={{ fontSize: 24, fontWeight: 700, color: C.ink }}>Scrum Master · 112 horas</div>
            <div style={{ fontSize: 19, color: '#16a34a', fontWeight: 600 }}>✓ Verificado con CertiAval</div></div>
        </div>
      </div>
      <div style={{ position: 'absolute', bottom: 120, display: 'flex', gap: 14 }}>
        {chips.map((c, i) => {
          const s = spring({ frame: f - 26 - i * 6, fps, config: { damping: 14 } });
          return <div key={c} style={{ opacity: s, transform: `translateY(${(1 - s) * 30}px)`, color: '#e0e7ff', border: '1px solid rgba(165,180,252,.4)', background: 'rgba(79,70,229,.25)', borderRadius: 999, padding: '10px 22px', fontSize: 22, fontWeight: 600 }}>{c}</div>;
        })}
      </div>
    </AbsoluteFill>
  );
}

export function LandingHero() {
  return (
    <AbsoluteFill>
      <Background />
      <Sequence from={0} durationInFrames={130}><Issue duration={130} /></Sequence>
      <Sequence from={120} durationInFrames={130}><Scan duration={130} /></Sequence>
      <Sequence from={240} durationInFrames={120}><Share duration={120} /></Sequence>
    </AbsoluteFill>
  );
}
