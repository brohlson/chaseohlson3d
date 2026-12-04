import { Effect, Layer } from 'effect';
import type { Renderer } from 'effect/ui';
import { HtmlHydrate } from 'effect/ui/html';
import { App, Message } from './app.ts';

const container = document.getElementById('app');
const state = document.getElementById('state')?.textContent;
if (!container || !state) throw new Error('Missing prerendered playroom state.');

const devtools = import.meta.env.DEV
  ? (await import('@effect/ui-devtools')).DevTools.layer()
  : Layer.empty;

const program = Effect.gen(function* () {
  const root = yield* HtmlHydrate.hydrateEffect(
    App,
    {},
    container,
    JSON.parse(state) as Renderer.State,
  );
  yield* root.adopted;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const pauseForPreference = (event: MediaQueryListEvent) => {
    if (event.matches) root.send(Message.PausedForMotionPreference());
  };
  yield* Effect.acquireRelease(
    Effect.sync(() => motion.addEventListener('change', pauseForPreference)),
    () => Effect.sync(() => motion.removeEventListener('change', pauseForPreference)),
  );
  root.send(Message.Opened({ reducedMotion: motion.matches }));
  yield* Effect.never;
});

Effect.runFork(program.pipe(Effect.scoped, Effect.provide(devtools)));
