import { Effect, Random, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import shuffleIcon from '../../assets/icons/shuffle.svg?url';
import { TrackInteraction } from '../analytics.ts';
import { MovePanel } from '../controls/panel.ts';
import { RecentTracks, type Track } from './recent-tracks.ts';

const Model = Schema.Struct({
  playbackReady: Schema.Boolean,
  selectedSong: Schema.NullOr(Schema.String),
  played: Schema.Array(Schema.String),
});

const SpotifyAction = Schema.Struct({ action: Schema.Literals(['play', 'pause', 'open']) });

const Message = UiSchema.TaggedEnum({
  PlaybackLoaded: {},
  HistorySettled: { available: Schema.Boolean },
  Shuffle: {},
  SpotifyAction: SpotifyAction.fields,
  Shuffled: { roll: Schema.Number },
});

const Events = UiSchema.TaggedEnum({
  AvailabilityChanged: { available: Schema.Boolean },
});

const LoadPlayback = Command.make('LoadPlayback', {}, () =>
  Effect.tryPromise(() => import('./spotify-playback.ts')).pipe(
    Effect.match({
      onSuccess: () => Message.PlaybackLoaded(),
      onFailure: () => Component.noop,
    }),
  ),
);

const ShuffleRecent = Command.make('ShuffleRecent', {}, () =>
  Random.next.pipe(Effect.map((roll) => Message.Shuffled({ roll }))),
);

const Playback = Html.customElement({
  tag: 'spotify-playback',
  properties: { songUrl: Schema.String },
  events: { 'spotify-action': SpotifyAction },
});

function currentTrack(tracks: readonly Track[], selectedSong: string | null) {
  return tracks.find((track) => track.songUrl === selectedSong) ?? tracks[0];
}

const MusicPanel = Html.component({
  name: 'Music',
  props: Schema.Struct({ revision: Schema.Natural }),
  model: Model,
  message: Message,
  events: Events,
  queries: {
    history: {
      query: RecentTracks,
      args: ({ props }) => ({ revision: props.revision }),
      onChange: (history) => {
        if (AsyncResult.isWaiting(history) || AsyncResult.isInitial(history)) return;
        return Message.HistorySettled({
          available: AsyncResult.isSuccess(history) && history.value.length > 0,
        });
      },
    },
  },
}).make({
  init: ($) =>
    $.set({ playbackReady: false, selectedSong: null, played: [] }).run(LoadPlayback.make()),
  update: {
    PlaybackLoaded: ($) => $.evolve({ playbackReady: true }),
    HistorySettled: ($, { available }) => $.emit(Events.AvailabilityChanged({ available })),
    Shuffle: ($) => $.run(ShuffleRecent.make(), TrackInteraction.make({ name: 'spotify_shuffle' })),
    SpotifyAction: ($, { action }) => $.run(TrackInteraction.make({ name: `spotify_${action}` })),
    Shuffled: ($, { roll }) => {
      const tracks = AsyncResult.getOrElse($.queries.history, () => []);
      const current = currentTrack(tracks, $.model.selectedSong);
      const alternatives = tracks.filter((track) => track.songUrl !== current?.songUrl);
      const unplayed = alternatives.filter((track) => !$.model.played.includes(track.songUrl));
      const choices = unplayed.length ? unplayed : alternatives;
      const next = choices[Math.floor(roll * choices.length)];
      if (!current || !next) return $.model;
      return $.evolve({
        selectedSong: next.songUrl,
        played: [...(unplayed.length ? $.model.played : []), current.songUrl],
      });
    },
  },
  view: (h, model) => {
    const tracks = AsyncResult.getOrElse(h.queries.history, () => []);
    const track = currentTrack(tracks, model.selectedSong);
    if (!track) return h.text('');

    return h.aside
      .class('tray music-tray')
      .attr('aria-label', 'Spotify controls')
      .onMount(MovePanel())
      .children(
        h.div.class('music-row').children(
          h.span
            .class('tray-grip')
            .attr('tabindex', '0')
            .attr('role', 'group')
            .attr('aria-label', 'Move Spotify controls with arrow keys'),
          h.div
            .class('track-info')
            .attr('title', track.artist ? track.title + ' — ' + track.artist : track.title)
            .children(
              track.albumImageUrl
                ? h.img.class('track-art').attr('src', track.albumImageUrl).attr('alt', '')
                : h.span.class('track-art').attr('aria-hidden', 'true'),
              h.span
                .class('track-text')
                .attr('aria-live', 'polite')
                .children(
                  h.span.class('track-title').children(track.title),
                  track.artist && h.span.class('track-artist').children(track.artist),
                ),
            ),
          h.a
            .class('glass-control icon-button')
            .attr('href', track.songUrl)
            .attr('target', '_blank')
            .attr('rel', 'noopener noreferrer')
            .attr('title', 'Open in Spotify')
            .attr('aria-label', 'Open in Spotify')
            .on('click', Message.SpotifyAction({ action: 'open' }))
            .children(h.span.class('spotify-mark').attr('aria-hidden', 'true')),
          model.playbackReady &&
            Playback(h)
              .songUrl(track.songUrl)
              .on('spotify-action', (detail) => Message.SpotifyAction(detail)),
          h.button
            .class('glass-control icon-button shuffle')
            .attr('aria-label', 'Shuffle recent tracks')
            .disabled(tracks.length < 2)
            .on('click', Message.Shuffle())
            .children(h.img.attr('src', shuffleIcon).attr('alt', '')),
        ),
      );
  },
});

export const Music = Component.provide(MusicPanel, RecentTracks.layer);
