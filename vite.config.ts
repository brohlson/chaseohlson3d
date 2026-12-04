import { plugin } from 'effect/ui/html/HtmlServerVite';
import { defineConfig, loadEnv, type Connect } from 'vite';
import { getRecentTracks } from './server/spotify.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', ['SPOTIFY_', 'GOOGLE_ANALYTICS_ID']);
  const analyticsId = env.GOOGLE_ANALYTICS_ID?.trim() ?? '';

  const spotify: Connect.NextHandleFunction = (request, response, next) => {
    if (request.url?.split('?')[0] !== '/api/spotify') return next();

    if (request.method !== 'GET') {
      response.writeHead(405, { Allow: 'GET' }).end();
      return;
    }

    void getRecentTracks(env)
      .then(async (result) => {
        const body = await result.text();
        response.writeHead(result.status, Object.fromEntries(result.headers)).end(body);
      })
      .catch(next);
  };

  return {
    plugins: [
      /^G-[A-Z0-9]+$/.test(analyticsId) && {
        name: 'google-analytics',
        transformIndexHtml: () => [
          {
            tag: 'script',
            attrs: {
              async: true,
              src: 'https://www.googletagmanager.com/gtm.js?id=' + analyticsId,
            },
            injectTo: 'head-prepend',
          },
          {
            tag: 'script',
            children: [
              'window.dataLayer = window.dataLayer || [];',
              'function gtag() { window.dataLayer.push(arguments); }',
              "gtag('js', new Date());",
            ].join('\n'),
            injectTo: 'head-prepend',
          },
        ],
      },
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
