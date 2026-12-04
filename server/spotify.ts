import type { Track } from '../src/spotify/recent-tracks.ts';

type SpotifyEnv = Record<string, string | undefined>;

interface SpotifyTrack {
  id?: string;
  name?: string;
  artists?: { name: string }[];
  album?: { images?: { url: string }[] };
  external_urls?: { spotify?: string };
}

const historyLimit = 50;
const fetchTimeout = 5000;
const noCache = { 'Cache-Control': 'no-store' };

export async function getRecentTracks(env: SpotifyEnv): Promise<Response> {
  const {
    SPOTIFY_CLIENT_ID: clientId,
    SPOTIFY_CLIENT_SECRET: clientSecret,
    SPOTIFY_REFRESH_TOKEN: refreshToken,
  } = env;

  if (!clientId || !clientSecret || !refreshToken) {
    return Response.json({ error: 'Spotify is not configured' }, { status: 503, headers: noCache });
  }

  try {
    const tokenResponse = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: 'Basic ' + Buffer.from(clientId + ':' + clientSecret).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
      signal: AbortSignal.timeout(fetchTimeout),
    });

    if (!tokenResponse.ok) return upstreamError(tokenResponse);

    const token: { access_token?: string } = await tokenResponse.json();
    if (!token.access_token) return upstreamError();

    const historyResponse = await fetch(
      'https://api.spotify.com/v1/me/player/recently-played?limit=' + historyLimit,
      {
        headers: { Authorization: 'Bearer ' + token.access_token },
        signal: AbortSignal.timeout(fetchTimeout),
      },
    );

    if (!historyResponse.ok) return upstreamError(historyResponse);

    const history: { items?: { track?: SpotifyTrack }[] } = await historyResponse.json();
    if (!Array.isArray(history.items)) return upstreamError();

    const recent = new Map<string, Track>();
    for (const { track } of history.items) {
      const id = track?.id;
      const title = track?.name?.trim();
      const song = URL.parse(track?.external_urls?.spotify ?? '');
      if (
        !id ||
        !title ||
        song?.origin !== 'https://open.spotify.com' ||
        !/^\/track\/[A-Za-z0-9]{22}$/.test(song.pathname) ||
        recent.has(id)
      ) {
        continue;
      }

      const art = URL.parse(track?.album?.images?.[0]?.url ?? '');
      recent.set(id, {
        title,
        artist: track?.artists?.map(({ name }) => name).join(', ') ?? '',
        songUrl: song.origin + song.pathname,
        albumImageUrl: art?.protocol === 'https:' ? art.href : null,
      });
      if (recent.size === historyLimit) break;
    }

    return Response.json(
      { recent: [...recent.values()] },
      { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' } },
    );
  } catch {
    return upstreamError();
  }
}

function upstreamError(response?: Response) {
  const headers = new Headers(noCache);
  const retryAfter = response?.headers.get('Retry-After');
  if (retryAfter) headers.set('Retry-After', retryAfter);
  return Response.json(
    { error: 'Spotify is temporarily unavailable' },
    { status: response?.status === 429 ? 503 : 502, headers },
  );
}
