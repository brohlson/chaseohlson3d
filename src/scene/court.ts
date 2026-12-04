import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import beanUrl from '../../assets/models/bean.glb?url';
import chaseUrl from '../../assets/models/chase.glb?url';
import type { CourtSettings } from '../facts.ts';
import { createShadowMap, disposeModel, makeActor } from './actors.ts';
import courtStyles from './court.css?inline';
import { attachFigurineInput } from './figurine-input.ts';
import { deform } from './jelly.ts';
import { LetterField } from './letter-field.ts';
import { Physics, type Impact } from './physics.ts';

const jiggleAmplitude = 1.25;
const blank: CourtSettings = { paused: true, cue: null };
const courtMarkup = `
  <style>${courtStyles}</style>
  <div class="letters" aria-hidden="true"></div>
  <div class="viewport" aria-hidden="true"></div>
  <canvas class="shards" aria-hidden="true"></canvas>
`;

class FigurineCourt extends HTMLElement {
  #settings = blank;
  #refresh: ((previous: CourtSettings) => void) | undefined;
  #shutdown: (() => void) | undefined;
  #generation = 0;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = courtMarkup;
  }

  get settings() {
    return this.#settings;
  }
  set settings(value: CourtSettings) {
    const previous = this.#settings;
    this.#settings = value ?? blank;
    this.#refresh?.(previous);
  }

  connectedCallback() {
    const own = Object.getOwnPropertyDescriptor(this, 'settings');
    if (own && Reflect.deleteProperty(this, 'settings')) this.settings = own.value;
    const generation = ++this.#generation;
    void this.#mount(generation).catch((error) => {
      if (this.#generation !== generation) return;
      this.#unmount();
      this.dispatchEvent(new CustomEvent('failed', { detail: null }));
      console.warn('Could not load the 3D figurines', error);
    });
  }

  disconnectedCallback() {
    this.#generation++;
    this.#unmount();
  }

  #unmount() {
    const shutdown = this.#shutdown;
    this.#shutdown = undefined;
    this.#refresh = undefined;
    shutdown?.();
  }

  async #mount(generation: number) {
    const loader = new GLTFLoader();
    const results = await Promise.allSettled([
      loader.loadAsync(beanUrl),
      loader.loadAsync(chaseUrl),
    ]);
    const [bean, chase] = results;
    if (
      generation !== this.#generation ||
      bean.status === 'rejected' ||
      chase.status === 'rejected'
    ) {
      for (const result of results)
        if (result.status === 'fulfilled') disposeModel(result.value.scene);
      if (generation !== this.#generation) return;
      throw new Error('A figurine could not be downloaded.');
    }
    this.#shutdown = () => {
      disposeModel(bean.value.scene);
      disposeModel(chase.value.scene);
    };

    const shadowRoot = this.shadowRoot!;
    const viewport = shadowRoot.querySelector<HTMLElement>('.viewport')!;
    const letters = new LetterField(
      shadowRoot.querySelector('.letters')!,
      shadowRoot.querySelector('.shards')!,
    );
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    const disposeModels = this.#shutdown;
    this.#shutdown = () => {
      disposeModels();
      renderer.dispose();
      renderer.domElement.remove();
    };
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    viewport.replaceChildren(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1450);
    camera.position.z = 1080;
    scene.add(new THREE.HemisphereLight(0xfff3df, 0x7fa2b4, 1.78));
    const key = new THREE.DirectionalLight(0xffe3bf, 2.7);
    key.position.set(-220, 280, 340);
    const rim = new THREE.DirectionalLight(0xe5ffff, 1.55);
    rim.position.set(280, 150, -170);
    scene.add(key, rim);

    const shadowMap = createShadowMap();
    const actors = {
      bean: makeActor(bean.value.scene, shadowMap),
      chase: makeActor(chase.value.scene, shadowMap),
    };
    for (const { root, shadow } of Object.values(actors)) scene.add(root, shadow);
    const physics = new Physics(actors.bean.aspect, actors.chase.aspect);
    let time = 0;
    let aimAfter = 0;
    let frame = 0;
    let previousFrame: number | undefined;

    const draw = () => {
      for (const figure of physics.bodies) {
        const actor = actors[figure.name];
        const sway = actor.sway.at(time) * jiggleAmplitude;
        deform(actor.jelly, sway, actor.squash.at(time) * jiggleAmplitude);
        actor.root.rotation.y = (figure.name === 'bean' ? 0.2 : -0.2) + sway * 0.54;
        const x = figure.x - physics.width / 2;
        const y = physics.height / 2 - figure.y - figure.size / 2;
        actor.root.position.set(x, y, 0);
        actor.shadow.position.set(x + figure.size * 0.07, y + figure.size * 0.025, -figure.size);
        actor.shadow.material.opacity = figure.entered ? 1 : 0;
      }
      renderer.render(scene, camera);
    };

    const resize = () => {
      const width = this.clientWidth;
      const height = this.clientHeight;
      if (!width || !height) return;
      physics.resize(width, height, !this.#settings.paused);
      camera.left = -width / 2;
      camera.right = width / 2;
      camera.top = height / 2;
      camera.bottom = -height / 2;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height, false);
      letters.resize(width, height);
      for (const body of physics.bodies) {
        const actor = actors[body.name];
        actor.root.scale.setScalar(body.size / actor.height);
        actor.shadow.scale.set(body.halfWidth * 2.85, body.size * 0.24, 1);
      }
      draw();
    };

    const impact = ({ body, direction, force }: Impact) => {
      const actor = actors[body.name];
      actor.sway.kick(time, direction * force);
      actor.squash.kick(time, -force * 0.86);
    };

    const simulate = (dt: number) => {
      const steps = Math.max(1, Math.ceil(dt * 144));
      const cue = this.#settings.cue;
      let cleared = false;
      for (let step = 0; step < steps; step++) {
        time += (dt * 1000) / steps;
        physics.step(dt / steps, impact);
        if (!cue || !letters.ready) continue;

        cleared ||= physics.bodies.some((body) => letters.collide(body));
        if (cleared || time < aimAfter || physics.bodies.some((body) => body.held)) continue;
        aimAfter = time + 1300;
        const figure =
          physics.bodies.find((body) => body.name === cue.figurine && body.entered) ??
          physics.bodies.find((body) => body.entered);
        if (!figure) continue;
        const target = letters.targetFor(figure);
        if (target) physics.steer(figure, target.x, target.y);
      }
      if (cue && cleared) {
        this.dispatchEvent(new CustomEvent('fact-cleared', { detail: { revision: cue.revision } }));
      }
    };

    const tick = (now: number) => {
      const dt = previousFrame === undefined ? 0 : Math.min(32, now - previousFrame) / 1000;
      previousFrame = now;
      letters.advance(dt);
      simulate(dt);
      letters.draw(dt);
      draw();
      frame = requestAnimationFrame(tick);
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(this);
    const detachInput = attachFigurineInput(viewport, physics, {
      impact,
      pick: (figurine) => this.dispatchEvent(new CustomEvent('picked', { detail: { figurine } })),
      markThrow: () => {
        aimAfter = time + 2000;
      },
      redraw: () => {
        if (this.#settings.paused) draw();
      },
    });

    this.#refresh = (previous) => {
      if (previous.cue?.revision !== this.#settings.cue?.revision) {
        letters.show(this.#settings.cue, !this.#settings.paused);
        aimAfter = time;
      }
      if (this.#settings.paused && frame) {
        letters.settle();
        cancelAnimationFrame(frame);
        frame = 0;
      } else if (!this.#settings.paused && !frame) {
        previousFrame = undefined;
        frame = requestAnimationFrame(tick);
      }
    };

    const disposeRenderer = this.#shutdown;
    this.#shutdown = () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      detachInput();
      for (const actor of Object.values(actors)) actor.shadow.material.dispose();
      shadowMap.dispose();
      disposeRenderer();
    };
    resize();
    this.#refresh(blank);
    this.dispatchEvent(new CustomEvent('loaded', { detail: null }));
  }
}

customElements.define('figurine-court', FigurineCourt);
