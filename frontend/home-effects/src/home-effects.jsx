import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import Aurora from '../react-bits/Aurora/Aurora.jsx';
import BlurText from '../react-bits/BlurText/BlurText.jsx';
import StarBorder from '../react-bits/StarBorder/StarBorder.jsx';

const title = document.getElementById('hero-title');
const titleHost = document.getElementById('hero-title-effects');
const button = document.querySelector('[data-react-bits-cta]');
const buttonHost = document.getElementById('hero-cta-effects');
const host = document.getElementById('home-effects-root');

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(preference.matches);
    preference.addEventListener('change', update);
    update();
    return () => preference.removeEventListener('change', update);
  }, []);
  return reduced;
}

function Title({ reduced }) {
  useLayoutEffect(() => {
    title.classList.toggle('has-react-title', !reduced);
    window.HomeMotion?.refresh();
    return () => title.classList.remove('has-react-title');
  }, [reduced]);
  if (reduced) return null;
  return createPortal(<>
    <BlurText text="Khám phá sự kiện." className="rb-title-line" trigger="load" delay={55} blur={5} distance={12} stepDuration={0.22} />
    <BlurText text="Kết nối trải nghiệm." className="rb-title-line rb-title-accent" trigger="load" delay={65} blur={5} distance={12} stepDuration={0.22} />
  </>, titleHost);
}

function DiscoveryBorder({ reduced }) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    let pointer = false;
    const update = () => setActive(pointer || button.matches(':focus-visible'));
    const enter = event => { if (event.pointerType !== 'touch') { pointer = true; update(); } };
    const leave = () => { pointer = false; update(); };
    button.addEventListener('pointerenter', enter);
    button.addEventListener('pointerleave', leave);
    button.addEventListener('focus', update);
    button.addEventListener('blur', update);
    return () => {
      button.removeEventListener('pointerenter', enter);
      button.removeEventListener('pointerleave', leave);
      button.removeEventListener('focus', update);
      button.removeEventListener('blur', update);
    };
  }, []);
  return createPortal(
    <StarBorder key={String(reduced)} as="span" className="rb-cta-surface" active={active}
      color="#c4b5fd" trailColor="#67e8f9" backgroundColor="transparent" borderColor="transparent"
      hover="reveal" clickPulse={false} duration={4.5} radius={9} thickness={1.4} glow={0.45} />,
    buttonHost
  );
}

function HomeEffects() {
  const reduced = useReducedMotion();
  return <>
    {!reduced && <Aurora colorStops={['#67e8f9', '#a78bfa', '#6366f1']} lightMode opacity={0.55}
      speed={0.3} amplitude={0.65} height={0.48} blend={0.7} layers={1} dpr={1} intro={false} mouseInteraction={false} />}
    <Title reduced={reduced} />
    <DiscoveryBorder reduced={reduced} />
  </>;
}

if (host && title && titleHost && button && buttonHost) {
  const root = createRoot(host, {
    onUncaughtError: () => {
      // The server-rendered heading, link and search remain usable after an optional-effect failure.
      title.classList.remove('has-react-title');
      queueMicrotask(() => root.unmount());
    }
  });
  root.render(<HomeEffects />);
}
