import type { Figurine } from '../facts.ts';
import type { Body, Impact, Physics } from './physics.ts';

interface PointerSample {
  readonly x: number;
  readonly y: number;
  readonly time: number;
}

interface Grab {
  readonly pointerId: number;
  readonly body: Body;
  readonly start: PointerSample;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly priorDx: number;
  readonly priorDy: number;
  readonly samples: PointerSample[];
  dragging: boolean;
}

const throwWindow = 120;
const dragThreshold = 7;

function throwVelocity(grab: Grab, end: PointerSample) {
  // A stopped pointer settles before release, even after a very fast drag.
  const recent = grab.samples.find((sample) => sample.time >= end.time - throwWindow);
  if (!recent || end.time - recent.time < 8) return { dx: 0, dy: 0 };
  const factor = 1150 / (end.time - recent.time);
  return { dx: (end.x - recent.x) * factor, dy: (end.y - recent.y) * factor };
}

interface FigurineInput {
  impact: (event: Impact) => void;
  pick: (figurine: Figurine) => void;
  markThrow: () => void;
  redraw: () => void;
}

export function attachFigurineInput(
  viewport: HTMLElement,
  physics: Physics,
  { impact, pick, markThrow, redraw }: FigurineInput,
) {
  const point = (event: PointerEvent): PointerSample => {
    const rect = viewport.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top, time: event.timeStamp };
  };
  const pointed = ({ x, y }: PointerSample) =>
    physics.bodies.find(
      (body) =>
        ((x - body.x) / (body.halfWidth + 8)) ** 2 + ((y - body.y) / (body.halfHeight + 7)) ** 2 <=
        1,
    );

  let grab: Grab | undefined;
  const input = new AbortController();
  const options = { signal: input.signal };
  viewport.addEventListener(
    'pointerdown',
    (event) => {
      if (grab || event.button !== 0) return;
      const start = point(event);
      const body = pointed(start);
      if (!body) return;
      grab = {
        pointerId: event.pointerId,
        body,
        start,
        offsetX: body.x - start.x,
        offsetY: body.y - start.y,
        priorDx: body.dx,
        priorDy: body.dy,
        samples: [start],
        dragging: false,
      };
      viewport.setPointerCapture(event.pointerId);
      viewport.style.cursor = 'grabbing';
    },
    options,
  );

  viewport.addEventListener(
    'pointermove',
    (event) => {
      const sample = point(event);
      if (!grab || grab.pointerId !== event.pointerId) {
        if (!grab) viewport.style.cursor = pointed(sample) ? 'grab' : 'default';
        return;
      }
      if (!grab.dragging) {
        if (Math.hypot(sample.x - grab.start.x, sample.y - grab.start.y) < dragThreshold) return;
        grab.dragging = true;
        impact({
          body: grab.body,
          direction: Math.sign(sample.x - grab.start.x) || 1,
          force: 1.25,
        });
      }
      grab.samples.push(sample);
      while (grab.samples.length > 1 && grab.samples[0]!.time < sample.time - throwWindow)
        grab.samples.shift();
      physics.grab(grab.body, sample.x + grab.offsetX, sample.y + grab.offsetY);
      redraw();
    },
    options,
  );

  const endGrab = (event: PointerEvent, released: boolean) => {
    if (grab?.pointerId !== event.pointerId) return;
    const held = grab;
    grab = undefined;
    if (viewport.hasPointerCapture(event.pointerId))
      viewport.releasePointerCapture(event.pointerId);
    const end = point(event);
    viewport.style.cursor = pointed(end) ? 'grab' : 'default';
    if (!held.dragging) {
      if (released) pick(held.body.name);
      return;
    }
    const velocity = released ? throwVelocity(held, end) : { dx: 0, dy: 0 };
    const speed = Math.hypot(velocity.dx, velocity.dy);
    const dx = speed >= 55 ? velocity.dx : held.priorDx;
    const dy = speed >= 55 ? velocity.dy : held.priorDy;
    physics.release(held.body, dx, dy);
    if (released && speed >= 55) markThrow();
    if (speed >= 55) {
      impact({
        body: held.body,
        direction: Math.sign(dx) || 1,
        force: Math.min(2.7, 1.1 + speed / 760),
      });
    }
    redraw();
  };
  viewport.addEventListener('pointerup', (event) => endGrab(event, true), options);
  viewport.addEventListener('pointercancel', (event) => endGrab(event, false), options);
  viewport.addEventListener('lostpointercapture', (event) => endGrab(event, false), options);
  return () => input.abort();
}
