import { animateSkeletons, asciiSkeletonHTML, createAsciiReveal, type AsciiRevealController, type AsciiRevealOptions } from 'ascii-reveal/core';
import './animations/ascii.css';

type EventBanner = { bannerUrl?: string; title?: string };
declare global {
  interface Window { EventHubAscii?: { ready: (event: EventBanner) => void; destroy: () => void } }
}

const header = document.getElementById('event-header-container');
const banner = document.getElementById('evt-banner');
if (header && banner) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const controllers: AsciiRevealController[] = [];
  let destroyed = false;
  let revealed = false;
  const skeleton = (id: string, lines: number) => {
    const element = document.getElementById(id);
    if (element) element.innerHTML = asciiSkeletonHTML({ variant: 'scan', lines, animate: !motion.matches });
  };
  header.setAttribute('aria-busy', 'true');
  skeleton('evt-title', 2);
  for (const id of ['evt-location', 'evt-time', 'evt-organizer', 'evt-desc']) skeleton(id, 1);
  banner.innerHTML = asciiSkeletonHTML({ variant: 'dither', rows: 8, animate: !motion.matches });
  const stopSkeletons = animateSkeletons(document.querySelector('.gs-container') ?? document);
  const destroy = () => {
    destroyed = true;
    stopSkeletons();
    controllers.splice(0).forEach(controller => controller.destroy());
  };
  const stopMotion = () => {
    if (motion.matches) {
      stopSkeletons();
      controllers.splice(0).forEach(controller => controller.destroy());
    }
  };
  motion.addEventListener('change', stopMotion);
  window.addEventListener('pagehide', () => { destroy(); motion.removeEventListener('change', stopMotion); }, { once: true });
  window.EventHubAscii = {
    destroy,
    ready(event) {
      header.setAttribute('aria-busy', 'false');
      stopSkeletons();
      // Data refreshes (registration/reviews) update the existing DOM without replaying entrance effects.
      if (revealed || destroyed) return;
      revealed = true;
      let source: URL | undefined;
      try {
        const value = event.bannerUrl ? new URL(event.bannerUrl, location.origin) : undefined;
        if (value && ['http:', 'https:'].includes(value.protocol)) source = value;
      } catch { /* Keep the same reserved banner area for missing or invalid URLs. */ }
      const fallback = () => {
        const text = document.createElement('div');
        text.className = 'banner-fallback';
        text.textContent = 'EVENTHUB / EXPERIENCE';
        banner.replaceChildren(text);
      };
      let imageReady: Promise<unknown> = Promise.resolve();
      let bannerImage: HTMLImageElement | undefined;
      if (source) {
        const image = new Image(1200, 400);
        image.alt = 'Banner: ' + (event.title || 'Sự kiện');
        image.decoding = 'async';
        image.fetchPriority = 'high';
        image.addEventListener('error', fallback, { once: true });
        if (!motion.matches) image.style.opacity = '0';
        image.src = source.href;
        banner.replaceChildren(image);
        bannerImage = image;
        imageReady = image.decode().catch(() => undefined);
      } else fallback();
      if (motion.matches) return;
      const revealTarget = (element: HTMLElement, options: AsciiRevealOptions) => {
        const controller = createAsciiReveal(element, { ...options, duration: 'fast', origin: 'top-left', fallback: true, lazy: true });
        controllers.push(controller);
        void controller.hide({ instant: true });
        void document.fonts.ready.then(() => {
          if (!destroyed && !motion.matches) void controller.reveal();
        });
      };
      const targets = [
        { element: document.getElementById('evt-title'), preset: 'decode' as const },
        { element: document.querySelector<HTMLElement>('.event-info-col'), preset: 'decode' as const, selector: '#evt-category, .meta-item' },
        { element: document.getElementById('evt-desc'), preset: 'decode' as const }
      ];
      for (const { element, ...options } of targets) {
        if (!element) continue;
        revealTarget(element, options);
      }
      // v0.3 can retain an image hold if destroyed during decode. Start the image
      // controller only after decode, and always restore our temporary opacity.
      void imageReady.then(() => {
        bannerImage?.style.removeProperty('opacity');
        if (!destroyed && !motion.matches) revealTarget(banner, { preset: 'dither' });
      });
    }
  };
}
