import type { Figurine } from '../facts.ts';

export function clamp(value: number, lower: number, upper: number) {
  return Math.min(upper, Math.max(lower, value));
}

const spawns = {
  bean: { position: 0.31, direction: 1, drift: 0.39 },
  chase: { position: 0.69, direction: -1, drift: -0.32 },
} satisfies Record<Figurine, { position: number; direction: number; drift: number }>;

export interface Body {
  readonly name: Figurine;
  readonly aspect: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  size: number;
  halfWidth: number;
  halfHeight: number;
  entered: boolean;
  held: boolean;
}

export interface Impact {
  readonly body: Body;
  readonly direction: number;
  readonly force: number;
}

function body(name: Figurine, aspect: number): Body {
  return {
    name,
    aspect,
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    size: 0,
    halfWidth: 0,
    halfHeight: 0,
    entered: false,
    held: false,
  };
}

export class Physics {
  readonly bodies: readonly [Body, Body];
  width = 0;
  height = 0;

  constructor(beanAspect: number, chaseAspect: number) {
    this.bodies = [body('bean', beanAspect), body('chase', chaseAspect)];
  }

  resize(width: number, height: number, enter: boolean) {
    const previousWidth = this.width;
    const previousHeight = this.height;
    this.width = width;
    this.height = height;
    const size = Math.min(245, width * 0.38, height * 0.32);
    for (const figure of this.bodies) {
      figure.size = size;
      figure.halfWidth = size * figure.aspect * 0.47;
      figure.halfHeight = size * 0.47;
      if (previousWidth && previousHeight) {
        figure.x *= width / previousWidth;
        figure.y *= height / previousHeight;
      } else {
        const spawn = spawns[figure.name];
        const edge = figure.halfHeight + 16;
        const velocity = clamp(height * 0.34, 145, 255);
        figure.x = width * spawn.position;
        figure.y = enter
          ? spawn.direction > 0
            ? -edge
            : height + edge
          : height * (spawn.direction > 0 ? 0.34 : 0.66);
        figure.dx = velocity * spawn.drift;
        figure.dy = velocity * spawn.direction;
        figure.entered = !enter;
      }
      this.#contain(figure);
    }
  }

  step(dt: number, impact: (event: Impact) => void) {
    for (const figure of this.bodies) {
      if (figure.held) continue;
      figure.x += figure.dx * dt;
      figure.y += figure.dy * dt;
      const padY = figure.halfHeight;
      if (!figure.entered) {
        const direction = spawns[figure.name].direction;
        figure.entered = direction > 0 ? figure.y >= padY : figure.y <= this.height - padY;
      }
      const { x, y } = figure;
      this.#contain(figure);
      if (x !== figure.x) {
        figure.dx = Math.abs(figure.dx) * (x < figure.x ? 1 : -1);
        impact({ body: figure, direction: Math.sign(figure.dx), force: 2.05 });
      }
      if (y !== figure.y) {
        figure.dy = Math.abs(figure.dy) * (y < figure.y ? 1 : -1);
        impact({ body: figure, direction: Math.sign(figure.dx) || 1, force: 1.65 });
      }
    }
    this.#bounceTogether(impact);
  }

  grab(figure: Body, x: number, y: number) {
    figure.entered = true;
    figure.held = true;
    figure.x = x;
    figure.y = y;
    figure.dx = 0;
    figure.dy = 0;
    this.#contain(figure);
  }

  release(figure: Body, dx: number, dy: number) {
    const speed = Math.hypot(dx, dy);
    const cap = speed > 1350 ? 1350 / speed : 1;
    figure.held = false;
    figure.dx = dx * cap;
    figure.dy = dy * cap;
  }

  steer(figure: Body, x: number, y: number) {
    if (!figure.entered || figure.held) return;
    const angle = Math.atan2(y - figure.y, x - figure.x);
    const speed = clamp(this.width * 0.4, 200, 380);
    figure.dx = Math.cos(angle) * speed;
    figure.dy = Math.sin(angle) * speed;
  }

  #contain(figure: Body) {
    figure.x = clamp(figure.x, figure.halfWidth, this.width - figure.halfWidth);
    if (figure.entered) {
      figure.y = clamp(figure.y, figure.halfHeight, this.height - figure.halfHeight);
    }
  }

  #bounceTogether(impact: (event: Impact) => void) {
    const [first, second] = this.bodies;
    if (!first.entered || !second.entered) return;

    const dx = second.x - first.x;
    const dy = second.y - first.y;
    const distance = Math.hypot(dx, dy);
    const spanX = first.halfWidth + second.halfWidth;
    const spanY = first.halfHeight + second.halfHeight;
    if (Math.hypot(dx / spanX, dy / spanY) >= 1) return;
    const nx = distance ? dx / distance : 1;
    const ny = distance ? dy / distance : 0;
    const target = 1 / Math.hypot(nx / spanX, ny / spanY);
    const firstWeight = first.held ? 0 : 1;
    const secondWeight = second.held ? 0 : 1;
    const movable = firstWeight + secondWeight;
    if (!movable) return;

    const overlap = (target - distance) / movable;
    first.x -= nx * overlap * firstWeight;
    first.y -= ny * overlap * firstWeight;
    second.x += nx * overlap * secondWeight;
    second.y += ny * overlap * secondWeight;
    this.#contain(first);
    this.#contain(second);

    const approach = (first.dx - second.dx) * nx + (first.dy - second.dy) * ny;
    if (approach <= 0) return;
    const momentum = (2 * approach) / movable;
    first.dx -= momentum * nx * firstWeight;
    first.dy -= momentum * ny * firstWeight;
    second.dx += momentum * nx * secondWeight;
    second.dy += momentum * ny * secondWeight;
    if (!first.held) impact({ body: first, direction: -Math.sign(nx) || -1, force: 2.3 });
    if (!second.held) impact({ body: second, direction: Math.sign(nx) || 1, force: 2.3 });
  }
}
