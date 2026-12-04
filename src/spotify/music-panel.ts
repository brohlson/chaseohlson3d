import { Effect, Random, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import shuffleIcon from '../../assets/icons/shuffle.svg?url';
import { MovePanel } from '../controls/panel.ts';
import { RecentTracks, type Track } from './recent-tracks.ts';

const Model = Schema.Struct({
  playbackReady: Schema.Boolean,
  selectedSong: Schema.NullOr(Schema.String),
  played: Schema.Array(Schema.String),
});

const Message = UiSchema.TaggedEnum({
  PlaybackLoaded: {},
  Retried: {},
  Shuffle: {},
  Shuffled: { roll: Schema.Number },
});

const LoadPlayback = Command.make('LoadPlayback', {}, () =>
  Effect.tryPromise(() => import('./spotify-playback.ts')).pipe(
    Effect.match({
      onSuccess: () => Message.PlaybackLoaded(),
      onFailure: () => Component.noop,
    }),
  ),
);

const RefreshTracks = Command.make('RefreshTracks', {}, () =>
  RecentTracks.invalidate({}).pipe(Effect.as(Component.noop)),
);

const ShuffleRecent = Command.make('ShuffleRecent', {}, () =>
  Random.next.pipe(Effect.map((roll) => Message.Shuffled({ roll }))),
);

const Playback = Html.customElement({
  tag: 'spotify-playback',
  properties: { songUrl: Schema.String },
});

function currentTrack(tracks: readonly Track[], selectedSong: string | null) {
  return tracks.find((track) => track.songUrl === selectedSong) ?? tracks[0];
}

const MusicPanel = Html.component({
  name: 'Music',
  model: Model,
  message: Message,
  queries: { history: { query: RecentTracks, args: () => ({}) } },
}).make({
  init: ($) =>
    $.set({ playbackReady: false, selectedSong: null, played: [] }).run(LoadPlayback.make()),
  update: {
    PlaybackLoaded: ($) => $.evolve({ playbackReady: true }),
    Retried: ($) => $.evolve({}).run(RefreshTracks.make()),
    Shuffle: ($) => $.evolve({}).run(ShuffleRecent.make()),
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
    const history = h.queries.history;
    const tracks = AsyncResult.getOrElse(history, () => []);
    const track = currentTrack(tracks, model.selectedSong);
    const loading = AsyncResult.isWaiting(history) || AsyncResult.isInitial(history);
    const status = loading
      ? 'Loading Spotify…'
      : AsyncResult.isFailure(history)
        ? 'Couldn’t load Spotify'
        : 'No recent Spotify tracks';

    return h.aside
      .class('tray music-tray')
      .attr('aria-label', 'Spotify controls')
      .onMount(MovePanel())
      .children(
        h.div.class(track ? 'music-row has-track' : 'music-row').children(
          h.span
            .class('tray-grip')
            .attr('tabindex', '0')
            .attr('role', 'group')
            .attr('aria-label', 'Move Spotify controls with arrow keys'),
          track
            ? h.div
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
                )
            : h.p.class('music-message').attr('role', 'status').children(status),
          track &&
            h.a
              .class('glass-control icon-button')
              .attr('href', track.songUrl)
              .attr('target', '_blank')
              .attr('rel', 'noopener noreferrer')
              .attr('title', 'Open in Spotify')
              .attr('aria-label', 'Open in Spotify')
              .children(h.span.class('spotify-mark').attr('aria-hidden', 'true')),
          track && model.playbackReady && Playback(h).songUrl(track.songUrl),
          track &&
            h.button
              .class('glass-control icon-button shuffle')
              .attr('aria-label', 'Shuffle recent tracks')
              .disabled(tracks.length < 2)
              .on('click', Message.Shuffle())
              .children(h.img.attr('src', shuffleIcon).attr('alt', '')),
          !track &&
            !loading &&
            h.button.class('glass-control retry').on('click', Message.Retried()).children('Retry'),
        ),
      );
  },
});

export const Music = Component.provide(MusicPanel, RecentTracks.layer);
