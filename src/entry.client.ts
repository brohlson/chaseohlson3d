import { Effect, Layer } from 'effect';
import type { Renderer } from 'effect/ui';
import { HtmlHydrate } from 'effect/ui/html';
import { App } from './app.ts';

const container = document.getElementById('app');
const state = document.getElementById('state')?.textContent;
if (!container || !state) throw new Error('Missing prerendered playroom state.');

const devtools = import.meta.env.DEV
  ? (await import('@effect/ui-devtools')).DevTools.layer()
  : Layer.empty;

const app = HtmlHydrate.hydrate(App, {}, container, JSON.parse(state) as Renderer.State);

Effect.runFork(Layer.launch(app.pipe(Layer.provide(devtools))));
