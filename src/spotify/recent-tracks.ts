import { Effect, Schema } from 'effect';
import { Query } from 'effect/ui';

export const Track = Schema.Struct({
  title: Schema.String,
  artist: Schema.String,
  albumImageUrl: Schema.NullOr(Schema.String),
  songUrl: Schema.String,
});
export type Track = typeof Track.Type;

const SpotifyResponse = Schema.fromJsonString(Schema.Struct({ recent: Schema.Array(Track) }));
const decodeSpotifyResponse = Schema.decodeUnknownEffect(SpotifyResponse);

export class RecentTracks extends Query.Service<RecentTracks>()('Spotify/RecentTracks', {
  args: { index: Schema.Natural },
  success: Schema.Array(Track),
  staleTime: '1 minute',
  idleTimeToLive: '1 minute',
}) {
  static readonly layer = this.toLayer(() =>
    Effect.tryPromise(async (signal) => {
      const response = await fetch('/api/spotify', { cache: 'no-store', signal });
      if (!response.ok) throw new Error('Spotify request failed');
      return response.text();
    }).pipe(
      Effect.flatMap(decodeSpotifyResponse),
      Effect.map(({ recent }) => recent),
      Effect.tap(([track]) =>
        Effect.sync(() => {
          if (track?.albumImageUrl && typeof Image !== 'undefined') {
            const artwork = new Image();
            artwork.src = track.albumImageUrl;
          }
        }),
      ),
      Effect.timeout('5 seconds'),
      // A failed preload should skip the music fact just like an empty history.
      Effect.orElseSucceed(() => []),
    ),
  );
}
