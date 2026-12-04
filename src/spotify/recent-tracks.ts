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
  args: { revision: Schema.Natural },
  success: Schema.Array(Track),
  error: Schema.Literals(['RequestFailed', 'InvalidResponse']),
  staleTime: 0,
  idleTimeToLive: 0,
}) {
  static readonly layer = this.toLayer(() =>
    Effect.tryPromise({
      try: async (signal) => {
        const response = await fetch('/api/spotify', { cache: 'no-store', signal });
        if (!response.ok) throw new Error('Spotify request failed');
        return response.text();
      },
      catch: () => 'RequestFailed' as const,
    }).pipe(
      Effect.flatMap((body) =>
        decodeSpotifyResponse(body).pipe(Effect.mapError(() => 'InvalidResponse' as const)),
      ),
      Effect.map(({ recent }) => recent),
      Effect.timeoutOrElse({
        duration: '5 seconds',
        orElse: () => Effect.fail('RequestFailed' as const),
      }),
    ),
  );
}
