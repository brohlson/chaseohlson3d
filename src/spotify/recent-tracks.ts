import { Schema } from 'effect';

export const Track = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  albumImageUrl: Schema.NullOr(Schema.String),
  songUrl: Schema.String,
});
export type Track = typeof Track.Type;

const decodeSpotifyResponse = Schema.decodeUnknownSync(
  Schema.Struct({ recent: Schema.Array(Track) }),
);

export async function fetchRecentTracks(signal: AbortSignal) {
  const response = await fetch('/api/spotify', { signal });
  if (!response.ok) throw new Error('Spotify request failed');

  return decodeSpotifyResponse(await response.json()).recent;
}
