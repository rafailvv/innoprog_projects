import { useEffect } from 'react';

// Keep a single line across overlapping reads and consecutive route placeholders.
let users = 0;
let line: HTMLDivElement | undefined;

export default function LoadProgress() {
  useEffect(() => {
    users++;
    if (!line) {
      line = document.createElement('div');
      line.className = 'read-progress';
      line.setAttribute('aria-hidden', 'true');
      document.body.append(line);
    }
    return () => {
      users--;
      queueMicrotask(() => {
        if (users || !line) return;
        const el = line;
        line = undefined;
        if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !el.animate) {
          el.remove();
          return;
        }
        const start = getComputedStyle(el).transform;
        el.animate([
          { transform: start, opacity: 1 },
          { transform: 'scaleX(1)', opacity: 1, offset: .52 },
          { transform: 'scaleX(1)', opacity: 0 },
        ], { duration: 390, easing: 'ease-out', fill: 'forwards' }).finished.then(
          () => el.remove(), () => el.remove()
        );
      });
    };
  }, []);
  return null;
}
