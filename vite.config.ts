import { plugin } from 'effect/ui/html/HtmlServerVite';
import { defineConfig, loadEnv, type Connect } from 'vite';
import { getRecentTracks } from './server/spotify.ts';

export default defineConfig(({ mode }) => {
  const spotifyEnv = loadEnv(mode, '.', 'SPOTIFY_');

  const spotify: Connect.NextHandleFunction = (request, response, next) => {
    if (request.url?.split('?')[0] !== '/api/spotify') return next();

    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' }).end();
      return;
    }

    void getRecentTracks(spotifyEnv)
      .then(async (result) => {
        const body = await result.text();
        response.writeHead(result.status, Object.fromEntries(result.headers)).end(body);
      })
      .catch(next);
  };

  return {
    plugins: [
      {
        name: 'spotify-api',
        configureServer: ({ middlewares }) => {
          middlewares.use(spotify);
        },
        configurePreviewServer: ({ middlewares }) => {
          middlewares.use(spotify);
        },
      },
      plugin({ entry: '/src/entry.server.ts' }),
    ],
  };
});
