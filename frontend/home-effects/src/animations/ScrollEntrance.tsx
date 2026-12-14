import { useLayoutEffect, useRef, type HTMLAttributes } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

type Props = HTMLAttributes<HTMLDivElement> & { reduced?: boolean; selectors?: string };

let layoutUsers = 0;
let layoutObserver: ResizeObserver | undefined;
let refreshFrame = 0;
const refreshLayout = () => {
  if (!refreshFrame) refreshFrame = requestAnimationFrame(() => {
    refreshFrame = 0;
    ScrollTrigger.refresh();
  });
};
function trackLayout() {
  if (layoutUsers++ === 0 && typeof ResizeObserver !== 'undefined') {
    layoutObserver = new ResizeObserver(refreshLayout);
    layoutObserver.observe(document.body);
  }
  refreshLayout();
  return () => {
    if (--layoutUsers === 0) {
      layoutObserver?.disconnect();
      cancelAnimationFrame(refreshFrame);
      refreshFrame = 0;
    }
  };
}

/** Separate text/media targets follow scroll progress, then stay visible. */
export function ScrollEntrance({ children, reduced = false, selectors = '[data-scroll-reveal]', ...props }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = root.current;
    if (!element || reduced) return;
    const tweens: gsap.core.Tween[] = [];
    const context = gsap.context(() => {
      const matches = Array.from(element.querySelectorAll<HTMLElement>(selectors));
      const targets = matches.length ? matches : [element];
      for (const target of targets) {
        tweens.push(gsap.fromTo(target, { opacity: 0, y: 28 }, {
          opacity: 1, y: 0, duration: 1, ease: 'none',
          scrollTrigger: {
            trigger: target, start: 'clamp(top 92%)', end: 'clamp(top 64%)',
            scrub: 0.75, once: true, invalidateOnRefresh: true
          }
        }));
      }
    }, element);
    // Keyboard navigation must never leave a focused link behind a transparent region.
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement) || !event.target.matches(':focus-visible')) return;
      for (const tween of tweens) {
        tween.scrollTrigger?.getTween()?.progress(1);
        tween.progress(1);
        tween.scrollTrigger?.kill(false);
      }
    };
    element.addEventListener('focusin', focus);
    let alive = true;
    const stopLayout = trackLayout();
    void document.fonts.ready.then(() => { if (alive) refreshLayout(); });
    return () => {
      alive = false;
      stopLayout();
      element.removeEventListener('focusin', focus);
      context.revert();
    };
  }, [reduced, selectors]);
  return <div {...props} ref={root} data-scroll-reveal-group="">{children}</div>;
}
