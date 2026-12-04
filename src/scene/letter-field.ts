import { factText, type FactCue } from '../facts.ts';
import { clamp, type Body } from './physics.ts';
import { createFireSprites } from './pixel-fire.ts';

const ink = { fill: '#141414', outline: '#080808' };
const maxFragments = 1700;
const settleAt = 1.06;
const readingTime = 1;
const collideAt = settleAt + readingTime;
const landAt = 0.47;
const blendAt = 0.32;

const rebounds = [
  { time: landAt, y: 0, wide: 1, tall: 1, angle: 0 },
  { time: 0.53, y: 13, wide: 1.13, tall: 0.79, angle: 0 },
  { time: 0.68, y: -55, wide: 0.97, tall: 1.05, angle: 1.8 },
  { time: 0.83, y: 0, wide: 1.055, tall: 0.91, angle: 0 },
  { time: 0.93, y: -13, wide: 0.99, tall: 1.02, angle: -0.52 },
  { time: settleAt, y: 0, wide: 1, tall: 1, angle: 0 },
] as const;

interface Glyph {
  readonly element: HTMLSpanElement;
  left: number;
  top: number;
  width: number;
  height: number;
  hit: boolean;
}

interface FactLine {
  readonly element: HTMLDivElement;
  readonly glyphs: Glyph[];
}

interface Fragment {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  readonly spin: number;
  readonly size: number;
  readonly ink: string;
  readonly duration: number;
  readonly ember: boolean;
  life: number;
}

interface Fireball {
  x: number;
  y: number;
  readonly vx: number;
  readonly size: number;
  age: number;
}

function mix(from: number, to: number, fraction: number) {
  return from + (to - from) * fraction;
}

export class LetterField {
  readonly #letters: HTMLElement;
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  readonly #mask = document.createElement('canvas');
  readonly #inkContext: CanvasRenderingContext2D;
  readonly #sprites = createFireSprites();
  #fact: FactLine | undefined;
  #outgoing: FactLine | undefined;
  #fragments: Fragment[] = [];
  #fireballs: Fireball[] = [];
  #hits = 0;
  #width = 0;
  #height = 0;
  #elapsed = collideAt;

  constructor(letters: HTMLElement, canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    const mask = this.#mask.getContext('2d', { willReadFrequently: true });
    if (!context || !mask) throw new Error('Could not create the letter renderer.');
    this.#letters = letters;
    this.#canvas = canvas;
    this.#context = context;
    this.#inkContext = mask;
    void document.fonts
      .load('700 48px Inter')
      .then(() => {
        if (this.#fact && this.#elapsed >= settleAt) this.#measure(this.#fact);
      })
      .catch(() => undefined);
  }

  show(cue: FactCue | null, animate: boolean) {
    if (this.#fact) {
      if (cue && animate && this.#hasVisibleLetters(this.#fact)) {
        this.#shatterOutgoing();
        this.#outgoing = this.#fact;
      } else {
        this.#fact.element.remove();
      }
    }
    if (!cue || !animate) this.#removeOutgoing();

    this.#fact = undefined;
    this.#hits = 0;
    this.#elapsed = cue && animate ? 0 : settleAt;
    if (!cue) return;

    const line = document.createElement('div');
    line.className = 'fact-line';
    const glyphs: Glyph[] = [];
    for (const word of factText(cue).split(' ')) {
      if (!word) continue;
      const group = document.createElement('span');
      group.className = 'word';
      for (const char of word) {
        const element = document.createElement('span');
        element.className = 'glyph';
        element.textContent = char;
        group.append(element);
        glyphs.push({ element, left: 0, top: 0, width: 0, height: 0, hit: false });
      }
      line.append(group);
    }
    this.#fact = { element: line, glyphs };
    this.#letters.append(line);
    if (animate) this.#placeEntrance(line);
    else this.#measure(this.#fact);
  }

  resize(width: number, height: number) {
    this.#width = width;
    this.#height = height;
    const ratio = Math.min(devicePixelRatio, 1.5);
    this.#canvas.width = Math.round(width * ratio);
    this.#canvas.height = Math.round(height * ratio);
    this.#context.setTransform(ratio, 0, 0, ratio, 0, 0);
    this.#context.imageSmoothingEnabled = false;
    if (this.#fact) {
      if (this.#elapsed < settleAt) this.#placeEntrance(this.#fact.element);
      else this.#measure(this.#fact);
    }
    this.draw(0);
  }

  advance(dt: number) {
    if (!this.#fact || this.#elapsed >= collideAt) return;
    const previous = this.#elapsed;
    this.#elapsed = Math.min(collideAt, this.#elapsed + dt);
    if (this.#elapsed < settleAt) this.#placeEntrance(this.#fact.element);
    else if (previous < settleAt) this.#finishEntrance(this.#fact);

    if (!this.#outgoing || this.#elapsed < blendAt) return;
    if (this.#elapsed >= landAt) {
      this.#shatterOutgoing();
      this.#fact.element.style.opacity = '';
    } else {
      const blend = (this.#elapsed - blendAt) / (landAt - blendAt);
      this.#outgoing.element.style.opacity = String(
        Math.min(Number(this.#outgoing.element.style.opacity || 1), mix(1, 0.48, blend)),
      );
      this.#fact.element.style.opacity = String(mix(0.72, 1, blend));
    }
  }

  settle() {
    this.#removeOutgoing();
    if (!this.#fact || this.#elapsed >= settleAt) return;
    this.#elapsed = settleAt;
    this.#finishEntrance(this.#fact);
  }

  get ready() {
    return (
      this.#fact !== undefined &&
      this.#elapsed >= collideAt &&
      this.#hits < this.#fact.glyphs.length
    );
  }

  targetFor(figure: Body) {
    let target: { x: number; y: number } | undefined;
    let nearest = Infinity;
    for (const glyph of this.#fact?.glyphs ?? []) {
      if (glyph.hit) continue;
      const x = glyph.left + glyph.width / 2;
      const y = glyph.top + glyph.height * 0.55;
      const distance = (x - figure.x) ** 2 + (y - figure.y) ** 2;
      if (distance >= nearest) continue;
      nearest = distance;
      target = { x, y };
    }
    return target;
  }

  collide(figure: Body) {
    if (!this.#fact || !this.ready || !figure.entered) return false;
    for (const glyph of this.#fact.glyphs) {
      if (glyph.hit) continue;
      const x = clamp(figure.x, glyph.left, glyph.left + glyph.width);
      const y = clamp(figure.y, glyph.top + glyph.height * 0.1, glyph.top + glyph.height * 0.92);
      if (((x - figure.x) / figure.halfWidth) ** 2 + ((y - figure.y) / figure.halfHeight) ** 2 > 1)
        continue;
      this.#burst(glyph, figure);
      glyph.hit = true;
      glyph.element.classList.add('spent');
      this.#hits++;
    }
    return this.#hits === this.#fact.glyphs.length;
  }

  draw(dt: number) {
    const context = this.#context;
    context.clearRect(0, 0, this.#width, this.#height);
    for (let index = this.#fragments.length - 1; index >= 0; index--) {
      const fragment = this.#fragments[index]!;
      fragment.life -= dt;
      if (fragment.life <= 0) {
        this.#fragments[index] = this.#fragments[this.#fragments.length - 1]!;
        this.#fragments.pop();
        continue;
      }
      fragment.x += fragment.vx * dt;
      fragment.y += fragment.vy * dt;
      fragment.vy += (fragment.ember ? 82 : 225) * dt;
      fragment.angle += fragment.spin * dt;
      context.save();
      const age = 1 - fragment.life / fragment.duration;
      context.globalAlpha = Math.min(1, fragment.life / (fragment.duration * 0.62));
      if (fragment.ember) {
        context.fillStyle =
          age < 0.22 ? '#fff2a0' : age < 0.56 ? '#ffaa39' : age < 0.78 ? '#ef693b' : '#a37861';
        const pixel = Math.max(2, Math.round(fragment.size));
        context.fillRect(
          Math.round(fragment.x / 2) * 2,
          Math.round(fragment.y / 2) * 2,
          pixel,
          pixel,
        );
      } else {
        context.fillStyle = fragment.ink;
        context.translate(fragment.x, fragment.y);
        context.rotate(fragment.angle);
        context.fillRect(
          -fragment.size / 2,
          -fragment.size / 2,
          fragment.size,
          fragment.size * 0.7,
        );
      }
      context.restore();
    }
    this.#drawFire(dt);
  }

  #placeEntrance(line: HTMLElement) {
    const time = this.#elapsed;
    const heightScale = clamp(this.#height / 600, 0.5, 1.3);
    if (time < landAt) {
      const progress = time / landAt;
      const offset = -(this.#height + 30) * (1 - progress ** 2);
      line.style.transform =
        'translateY(' +
        offset +
        'px) rotate(' +
        -5 * (1 - progress) +
        'deg) scale(' +
        mix(0.92, 1, progress) +
        ', ' +
        mix(1.1, 1, progress) +
        ')';
      return;
    }
    const nextIndex = rebounds.findIndex((frame) => frame.time > time);
    if (nextIndex < 1) return;
    const from = rebounds[nextIndex - 1]!;
    const next = rebounds[nextIndex]!;
    const progress = (time - from.time) / (next.time - from.time);
    const eased = progress * progress * (3 - 2 * progress);
    line.style.transform =
      'translateY(' +
      mix(from.y, next.y, eased) * heightScale +
      'px) rotate(' +
      mix(from.angle, next.angle, eased) +
      'deg) scale(' +
      mix(from.wide, next.wide, eased) +
      ', ' +
      mix(from.tall, next.tall, eased) +
      ')';
  }

  #finishEntrance(fact: FactLine) {
    fact.element.style.transform = '';
    fact.element.style.opacity = '';
    this.#measure(fact);
  }

  #measure(fact: FactLine) {
    const origin = this.#canvas.getBoundingClientRect();
    for (const glyph of fact.glyphs) {
      const bounds = glyph.element.getBoundingClientRect();
      glyph.left = bounds.left - origin.left;
      glyph.top = bounds.top - origin.top;
      glyph.width = bounds.width;
      glyph.height = bounds.height;
    }
  }

  #inView(glyph: Glyph) {
    return (
      !glyph.hit &&
      glyph.left < this.#width &&
      glyph.left + glyph.width > 0 &&
      glyph.top < this.#height &&
      glyph.top + glyph.height > 0
    );
  }

  #hasVisibleLetters(fact: FactLine) {
    this.#measure(fact);
    return fact.glyphs.some((glyph) => this.#inView(glyph));
  }

  #removeOutgoing() {
    this.#outgoing?.element.remove();
    this.#outgoing = undefined;
  }

  #shatterOutgoing() {
    if (!this.#outgoing) return;
    this.#measure(this.#outgoing);
    const drop = { x: this.#width / 2, y: this.#height * 0.28, dx: 0, dy: 130 };
    for (const glyph of this.#outgoing.glyphs) {
      if (this.#inView(glyph)) this.#burst(glyph, drop);
    }
    this.#removeOutgoing();
  }

  #drawFire(dt: number) {
    for (let index = this.#fireballs.length - 1; index >= 0; index--) {
      const fire = this.#fireballs[index]!;
      fire.age += dt;
      if (fire.age >= 0.63) {
        this.#fireballs[index] = this.#fireballs[this.#fireballs.length - 1]!;
        this.#fireballs.pop();
        continue;
      }
      fire.x += fire.vx * dt;
      fire.y -= 21 * dt;
      const frame = fire.age < 0.075 ? 0 : fire.age < 0.22 ? 1 : fire.age < 0.38 ? 2 : 3;
      const scale = frame === 0 ? 0.68 : frame === 1 ? 1 : frame === 2 ? 1.13 : 1.33;
      const size = Math.max(13, Math.round((fire.size * scale) / 13) * 13);
      this.#context.globalAlpha = fire.age < 0.44 ? 1 : (0.63 - fire.age) / 0.19;
      this.#context.drawImage(
        this.#sprites[frame]!,
        Math.round(fire.x - size / 2),
        Math.round(fire.y - size / 2),
        size,
        size,
      );
    }
    this.#context.globalAlpha = 1;
  }

  #burst(glyph: Glyph, body: Pick<Body, 'x' | 'y' | 'dx' | 'dy'>) {
    const x = glyph.left + glyph.width * 0.5;
    const y = glyph.top + glyph.height * 0.58;
    const size = clamp(glyph.height * 0.78, 32, 86);
    this.#fireballs.push({ x, y, vx: body.dx * 0.12, size, age: 0 });
    for (let index = 0; index < 10; index++) {
      const angle = (index / 10) * Math.PI * 2 + Math.random() * 0.62;
      const velocity = 65 + Math.random() * 125;
      const duration = 0.43 + Math.random() * 0.43;
      this.#fragments.push({
        x,
        y,
        vx: Math.cos(angle) * velocity + body.dx * 0.1,
        vy: Math.sin(angle) * velocity - 42,
        angle: 0,
        spin: 0,
        ink: ink.fill,
        size: Math.random() * 4 + 2,
        duration,
        life: duration,
        ember: true,
      });
    }

    const font = getComputedStyle(glyph.element);
    const chars = this.#inkContext;
    const mask = this.#mask;
    mask.width = Math.ceil(glyph.width + 12);
    mask.height = Math.ceil(glyph.height + 12);
    chars.font = font.fontWeight + ' ' + font.fontSize + ' ' + font.fontFamily;
    const letter = glyph.element.textContent ?? '';
    const metrics = chars.measureText(letter);
    const baseline =
      6 + (glyph.height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2;
    chars.fillText(letter, 6, baseline);
    const { data } = chars.getImageData(0, 0, mask.width, mask.height);
    const stride = Math.max(3, Math.round(glyph.height / 13));
    for (let y = 3; y < mask.height; y += stride) {
      for (let x = 3; x < mask.width; x += stride) {
        if (data[(y * mask.width + x) * 4 + 3]! < 110) continue;
        const px = glyph.left + x - 6;
        const py = glyph.top + y - 6;
        const angle = Math.atan2(py - body.y, px - body.x) + (Math.random() - 0.5) * 1.85;
        const speed = 40 + Math.random() * 155;
        const duration = 0.4 + Math.random() * 0.43;
        this.#fragments.push({
          x: px,
          y: py,
          vx: Math.cos(angle) * speed + body.dx * 0.18,
          vy: Math.sin(angle) * speed + body.dy * 0.18 - 22,
          angle,
          spin: (Math.random() - 0.5) * 14,
          ink: (x + y) % 3 ? ink.fill : ink.outline,
          size: stride * (0.5 + Math.random() * 0.65),
          duration,
          life: duration,
          ember: false,
        });
      }
    }
    if (this.#fragments.length > maxFragments)
      this.#fragments.splice(0, this.#fragments.length - maxFragments);
  }
}
