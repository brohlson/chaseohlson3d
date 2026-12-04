import glassControls from '../controls/glass-controls.css?inline';
import playbackStyles from './playback.css?inline';
import { loadSpotifyApi, type SpotifyController } from './spotify-iframe.ts';

class SpotifyPlayback extends HTMLElement {
  #songUrl: string | undefined;
  #controller: SpotifyController | undefined;
  #generation = 0;
  #timeout: number | undefined;
  #button: HTMLButtonElement;
  #embed: HTMLElement;
  #fallback: HTMLAnchorElement;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    root.innerHTML = `
      <style>${glassControls}
${playbackStyles}</style>
      <button class="glass-control" type="button" aria-label="Play track" title="Play track">
        <span class="play" aria-hidden="true"></span>
        <span class="pause" aria-hidden="true"></span>
        <span class="wave" aria-hidden="true"><i></i><i></i><i></i></span>
      </button>
      <section aria-label="Spotify player" hidden></section>
    `;
    this.#button = root.querySelector('button')!;
    this.#embed = root.querySelector('section')!;
    this.#fallback = document.createElement('a');
    this.#fallback.target = '_blank';
    this.#fallback.rel = 'noopener noreferrer';
    this.#fallback.className = 'glass-control';
    this.#fallback.textContent = 'Open player in Spotify';
    this.#fallback.addEventListener('click', () => this.#notifyAction('open'));
    this.#button.addEventListener('click', () => void this.#toggle());
  }

  set songUrl(songUrl: string) {
    if (songUrl === this.#songUrl) return;
    this.#songUrl = songUrl;
    this.#reset();
  }

  disconnectedCallback() {
    this.#reset();
  }

  #setState(paused: boolean, buffering = false) {
    const label = paused ? 'Play track' : 'Pause track';
    this.#button.toggleAttribute('data-active', !paused);
    this.#button.toggleAttribute('data-playing', !paused && !buffering);
    this.#button.setAttribute('aria-label', label);
    this.#button.title = label;
  }

  #reset() {
    this.#generation += 1;
    window.clearTimeout(this.#timeout);
    this.#controller?.destroy();
    this.#controller = undefined;
    this.#embed.replaceChildren();
    this.#embed.hidden = true;
    this.#button.disabled = false;
    this.#setState(true);
  }

  #showFallback(songUrl: string) {
    this.#reset();
    this.#fallback.href = songUrl;
    this.#embed.replaceChildren(this.#fallback);
    this.#embed.hidden = false;
  }

  #notifyAction(action: 'play' | 'pause' | 'open') {
    this.dispatchEvent(new CustomEvent('spotify-action', { detail: { action } }));
  }

  async #toggle() {
    if (!this.#songUrl) return;
    this.#notifyAction(this.#button.hasAttribute('data-active') ? 'pause' : 'play');
    if (this.#controller) {
      this.#controller.togglePlay();
      return;
    }

    const songUrl = this.#songUrl;
    const generation = this.#generation;
    this.#button.disabled = true;
    this.#button.setAttribute('aria-label', 'Loading Spotify player');
    this.#button.title = 'Loading Spotify player';
    try {
      const api = await loadSpotifyApi();
      if (generation !== this.#generation) return;

      const mount = document.createElement('div');
      this.#embed.replaceChildren(mount);
      this.#embed.hidden = false;
      this.#timeout = window.setTimeout(() => this.#showFallback(songUrl), 12000);
      api.createController(mount, { url: songUrl, width: '100%', height: 152 }, (controller) => {
        if (generation !== this.#generation) {
          controller.destroy();
          return;
        }
        this.#controller = controller;
        controller.addListener('ready', () => {
          if (generation !== this.#generation) return;
          window.clearTimeout(this.#timeout);
          this.#button.disabled = false;
          this.#setState(true);
          controller.play();
        });
        controller.addListener('playback_update', ({ data }) => {
          if (generation === this.#generation) this.#setState(data.isPaused, data.isBuffering);
        });
      });
    } catch {
      if (generation === this.#generation) this.#showFallback(songUrl);
    }
  }
}

customElements.define('spotify-playback', SpotifyPlayback);
