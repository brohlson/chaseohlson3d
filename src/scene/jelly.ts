import type { Group } from 'three';
import { clamp } from './physics.ts';

export function spring(frequency: number, decay: number) {
  let position = 0;
  let velocity = 0;
  let since = 0;

  function sample(time: number) {
    const elapsed = Math.max(0, (time - since) / 1000);
    const sine = Math.sin(frequency * elapsed);
    const cosine = Math.cos(frequency * elapsed);
    const envelope = Math.exp(-decay * elapsed);
    const coefficient = (velocity + decay * position) / frequency;
    const displacement = position * cosine + coefficient * sine;
    const speed = frequency * (-position * sine + coefficient * cosine) - decay * displacement;
    return { position: envelope * displacement, velocity: envelope * speed };
  }

  return {
    kick(time: number, force: number) {
      const current = sample(time);
      position = current.position;
      velocity = clamp(current.velocity + force, -4, 4);
      since = time;
    },
    at(time: number) {
      return sample(time).position;
    },
  };
}

export function deform(group: Group, sway: number, squish: number) {
  const height = 1 + squish;
  const radius = 1 / Math.sqrt(height);
  // Height-dependent shear keeps the base planted as the upper part bends.
  group.matrix.set(radius, sway, 0, 0, 0, height, 0, 0, 0, sway * 0.22, radius, 0, 0, 0, 0, 1);
  group.matrixWorldNeedsUpdate = true;
}
