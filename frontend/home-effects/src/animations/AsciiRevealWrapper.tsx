import { createElement, useEffect, useRef, useState } from 'react';
import { AsciiReveal, type AsciiRevealHandle, type AsciiRevealProps } from 'ascii-reveal';
import './ascii.css';

type Props = Omit<AsciiRevealProps, 'revealOnMount' | 'revealOnHydrate' | 'shimmer'> & { reduced?: boolean; delay?: number };

/** One reveal per mount, after fonts and viewport entry. Ordinary rerenders never replay it. */
export function AsciiRevealWrapper({
  children, reduced = false, delay = 0, lazy = true, loading = false,
  as = 'div', preset = 'decode', duration = 'fast', origin = 'top-left', speed = 1,
  selector, fallback = true, mascot, onRevealComplete, ...props
}: Props) {
  const ref = useRef<AsciiRevealHandle>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (reduced) return;
    const element = ref.current?.element;
    if (!element) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const start = () => {
      observer?.disconnect();
      void (document.fonts?.ready ?? Promise.resolve()).then(() => {
        if (!cancelled) timer = setTimeout(() => setReady(true), delay);
      });
    };
    const observer = lazy && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver(entries => {
        if (entries.some(entry => entry.isIntersecting)) start();
      }, { threshold: 0.03 }) : null;
    if (observer) observer.observe(element);
    else start();
    return () => { cancelled = true; clearTimeout(timer); observer?.disconnect(); };
  }, [reduced, lazy, delay]);

  // Unmount the controller immediately if motion preferences change during a reveal.
  if (reduced) return createElement(as, { ...props, 'aria-busy': loading || undefined }, children);
  return <AsciiReveal {...props} ref={ref} as={as} preset={preset} duration={duration}
    origin={origin} speed={speed} selector={selector} mascot={mascot} onRevealComplete={onRevealComplete}
    revealOnMount={false} loading={loading || !ready} shimmer={loading && ready} lazy={false} fallback={fallback}>
    {children}
  </AsciiReveal>;
}
