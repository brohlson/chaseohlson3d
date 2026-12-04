# chaseohlson3d

[![Animated demo of Chase and Bean bouncing around while a fact breaks into pixelated fire](docs/homepage-demo.gif)](https://www.chaseohlson.com/)

A full-page playroom for Bean and Chase. Effect UI owns the controls and facts. Three.js renders the figurines, and the court runs the bounces and letter particles.

Run `npm ci` and `npm run dev`. Use `npm run build` for the prerendered site or `npm run preview` to open that build locally. The Effect UI inspector is included in development.

Edit the fact text in `src/facts.ts`.

- `src/scene/` holds the Three.js court, figurine input, physics, and letter effects.
- `src/controls/` holds the draggable panels and shared button styles.
- `src/spotify/` holds the music panel, recent-track loading, and Spotify embed.
- `assets/models/` holds the runtime GLB files. Run `npm run generate-models` to regenerate them from `scripts/models/`.

Run `npm run fmt` to format and `npm run lint` to lint. `npm run check` checks formatting, lint, and TypeScript.

## Effect UI in this app

Follow a fact button from a schema-backed message in `src/app.ts` to a setting on the Three.js custom element. The scene owns its per-frame physics and emits a typed event when it clears a fact. The cue revision lets the component ignore an event for a sentence that has already been replaced.

A browser subscription starts the scene and reacts to reduced-motion preferences. Element mounts own the lifetime of the drag listeners. The playroom preloads the Spotify Query and music panel on arrival. The music panel reads the same Query and owns shuffle state.

## Spotify

The music panel calls the app’s own `/api/spotify` endpoint. The browser starts the history request on arrival and warms the next result as the Chase fact rotation approaches Spotify again. The panel can reuse results for up to one minute. Each request gets the last 50 plays from Spotify and keeps the most recent occurrence of each track.

For local development, copy `.env.example` to `.env.local` and fill in the Spotify client ID, client secret, and refresh token. Use a refresh token authorized with the `user-read-recently-played` scope. The same endpoint runs under both `npm run dev` and `npm run preview`.

On Vercel, import the repository with the Vite preset and set `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and `SPOTIFY_REFRESH_TOKEN` as server-side environment variables. Add them to the Preview environment as well if preview deployments should load Spotify. The `/api/spotify` route is a Vercel Function and the frontend is served from `dist`.

The Chase fact rotation shows the Spotify fact once recent tracks load. If the request fails or returns no tracks, the rotation moves to the next fact.

The server exchanges `SPOTIFY_REFRESH_TOKEN` for a short-lived access token automatically. When Spotify rejects the refresh token with `invalid_grant`, authorize the same Spotify app again using the [Authorization Code flow](https://developer.spotify.com/documentation/web-api/tutorials/code-flow), an exact registered redirect URI, and the `user-read-recently-played` scope. Exchange the authorization code for a new refresh token, replace `SPOTIFY_REFRESH_TOKEN` in Vercel Production and Preview, then redeploy. Update the ignored `.env.local` and restart Vite if you use Spotify locally.

## Google Analytics

Set `GOOGLE_ANALYTICS_ID` to the GA4 measurement ID before building the site. On Vercel, set it for Production and redeploy. Builds without a measurement ID omit the Google tag.

The [GA4 Realtime report](https://support.google.com/analytics/answer/9271392) shows these under **Event count by event name**:

- `bean_fact_click` and `chase_fact_click` include `interaction_source` (`control_panel` or `figurine`).
- `movement_play` and `movement_pause` measure presses on the scene controls.
- `spotify_play`, `spotify_pause`, `spotify_shuffle`, and `spotify_open` measure presses on the music controls.
