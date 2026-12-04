export interface SpotifyController {
  addListener(event: 'ready', listener: () => void): void;
  addListener(
    event: 'playback_update',
    listener: (event: { data: { isPaused: boolean; isBuffering?: boolean } }) => void,
  ): void;
  play(): void;
  togglePlay(): void;
  destroy(): void;
}

interface SpotifyApi {
  createController(
    container: HTMLElement,
    options: { url: string; width: string; height: number },
    onCreated: (controller: SpotifyController) => void,
  ): void;
}

const spotifyWindow = window as Window & {
  onSpotifyIframeApiReady?: (api: SpotifyApi) => void;
};
let apiRequest: Promise<SpotifyApi> | undefined;

export function loadSpotifyApi(): Promise<SpotifyApi> {
  apiRequest ??= new Promise<SpotifyApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://open.spotify.com/embed/iframe-api/v1';
    script.async = true;

    const timeout = window.setTimeout(fail, 10000);
    function fail() {
      window.clearTimeout(timeout);
      delete spotifyWindow.onSpotifyIframeApiReady;
      script.remove();
      reject(new Error('Spotify player could not load'));
    }

    script.addEventListener('error', fail, { once: true });
    spotifyWindow.onSpotifyIframeApiReady = (api) => {
      window.clearTimeout(timeout);
      delete spotifyWindow.onSpotifyIframeApiReady;
      resolve(api);
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    apiRequest = undefined;
    throw error;
  });
  return apiRequest;
}
