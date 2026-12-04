import { Effect } from 'effect';
import { Component, Mount } from 'effect/ui';

const edge = 8;
const arrowOffset: Record<string, readonly [number, number]> = {
  ArrowLeft: [-24, 0],
  ArrowRight: [24, 0],
  ArrowUp: [0, -24],
  ArrowDown: [0, 24],
};

function attachPanelMovement(panel: HTMLElement) {
  const grip = panel.querySelector<HTMLElement>('.tray-grip');
  if (!grip) return () => {};
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function followPointer(event: PointerEvent) {
    if (reducedMotion.matches || (event.type === 'pointermove' && event.pointerType === 'touch'))
      return;
    const control = event
      .composedPath()
      .find(
        (entry): entry is HTMLElement =>
          entry instanceof HTMLElement && entry.classList.contains('glass-control'),
      );
    if (!control) return;
    const rect = control.getBoundingClientRect();
    const percentage = (offset: number, size: number) =>
      Math.max(0, Math.min(100, (offset / size) * 100)).toFixed(1) + '%';
    control.style.setProperty('--glass-x', percentage(event.clientX - rect.left, rect.width));
    control.style.setProperty('--glass-y', percentage(event.clientY - rect.top, rect.height));
  }

  panel.addEventListener('pointermove', followPointer, options);
  panel.addEventListener('pointerdown', followPointer, options);
  let offsetX = 0;
  let offsetY = 0;
  let drag: { id: number; dx: number; dy: number } | undefined;

  function move(left: number, top: number) {
    const rect = panel.getBoundingClientRect();
    const right = Math.max(edge, document.documentElement.clientWidth - rect.width - edge);
    const bottom = Math.max(edge, document.documentElement.clientHeight - rect.height - edge);
    offsetX += Math.max(edge, Math.min(right, left)) - rect.left;
    offsetY += Math.max(edge, Math.min(bottom, top)) - rect.top;
    panel.style.translate = offsetX + 'px ' + offsetY + 'px';
  }

  grip.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || drag) return;
      const rect = panel.getBoundingClientRect();
      drag = { id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top };
      grip.setPointerCapture(event.pointerId);
      panel.toggleAttribute('data-moving', true);
    },
    options,
  );

  grip.addEventListener(
    'pointermove',
    (event) => {
      if (drag?.id === event.pointerId) move(event.clientX - drag.dx, event.clientY - drag.dy);
    },
    options,
  );

  const finish = (event: PointerEvent) => {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    panel.removeAttribute('data-moving');
  };
  grip.addEventListener('pointerup', finish, options);
  grip.addEventListener('pointercancel', finish, options);
  grip.addEventListener('lostpointercapture', finish, options);

  grip.addEventListener(
    'keydown',
    (event) => {
      const direction = arrowOffset[event.key];
      if (event.key === 'Escape') {
        offsetX = offsetY = 0;
        panel.style.translate = '';
      } else if (direction) {
        const rect = panel.getBoundingClientRect();
        move(rect.left + direction[0], rect.top + direction[1]);
      } else {
        return;
      }
      event.preventDefault();
    },
    options,
  );

  const clampToWindow = () => {
    const rect = panel.getBoundingClientRect();
    move(rect.left, rect.top);
  };
  const observer = new ResizeObserver(clampToWindow);
  observer.observe(panel);
  window.addEventListener('resize', clampToWindow, options);

  return () => {
    observer.disconnect();
    controller.abort();
  };
}

export const MovePanel = Mount.make('MovePanel', {}, (node: HTMLElement) =>
  Effect.acquireRelease(
    Effect.sync(() => attachPanelMovement(node)),
    (dispose) => Effect.sync(dispose),
  ).pipe(Effect.as(Component.noop)),
);
