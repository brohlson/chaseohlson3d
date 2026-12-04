import { Effect, Random, Schema } from 'effect';
import { Command, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import shuffleIcon from '../../assets/icons/shuffle.svg?url';
import { MovePanel } from '../controls/panel.ts';
import { fetchRecentTracks, Track } from './recent-tracks.ts';

const Model = Schema.Struct({
  status: Schema.Literals(['loading', 'ready', 'empty', 'failed']),
  tracks: Schema.Array(Track),
  index: Schema.Number,
  remaining: Schema.Array(Schema.Number),
});

const Message = UiSchema.TaggedEnum({
  Loaded: { tracks: Schema.Array(Track) },
  Failed: {},
  Retried: {},
  Shuffle: {},
  Shuffled: { roll: Schema.Number },
});

const LoadTracks = Command.make('LoadTracks', {}, () =>
  Effect.tryPromise(async (signal) => {
    const tracks = await fetchRecentTracks(signal);
    if (tracks.length) await import('./spotify-playback.ts');
    return tracks;
  }).pipe(
    Effect.match({
      onSuccess: (tracks) => Message.Loaded({ tracks }),
      onFailure: () => Message.Failed(),
    }),
  ),
);

const ShuffleRecent = Command.make('ShuffleRecent', {}, () =>
  Random.next.pipe(Effect.map((roll) => Message.Shuffled({ roll }))),
);

const Playback = Html.customElement({
  tag: 'spotify-playback',
  properties: { songUrl: Schema.String },
});

export const Music = Html.component({ name: 'Music', model: Model, message: Message }).make({
  init: ($) =>
    $.set({ status: 'loading', tracks: [], index: 0, remaining: [] }).run(LoadTracks.make()),
  update: {
    Loaded: ($, { tracks }) =>
      $.evolve({
        status: tracks.length ? 'ready' : 'empty',
        tracks,
        index: 0,
        remaining: tracks.map((_, index) => index).slice(1),
      }),
    Failed: ($) => $.evolve({ status: 'failed' }),
    Retried: ($) => $.evolve({ status: 'loading' }).run(LoadTracks.make()),
    Shuffle: ($) =>
      $.model.tracks.length < 2 ? $.evolve({}) : $.evolve({}).run(ShuffleRecent.make()),
    Shuffled: ($, { roll }) => {
      const { tracks, index, remaining } = $.model;
      const round = remaining.length ? remaining : tracks.map((_, index) => index);
      const choices = round.filter((candidate) => candidate !== index);
      const next = choices[Math.floor(roll * choices.length)];
      if (next === undefined) return $.evolve({});
      return $.evolve({ index: next, remaining: round.filter((candidate) => candidate !== next) });
    },
  },
  view: (h, model) => {
    const track = model.tracks[model.index];
    const status =
      model.status === 'loading'
        ? 'Loading Spotify…'
        : model.status === 'empty'
          ? 'No recent Spotify tracks'
          : 'Couldn’t load Spotify';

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
          track && Playback(h).songUrl(track.songUrl),
          track &&
            h.button
              .class('glass-control icon-button shuffle')
              .attr('aria-label', 'Shuffle recent tracks')
              .disabled(model.tracks.length < 2)
              .on('click', Message.Shuffle())
              .children(h.img.attr('src', shuffleIcon).attr('alt', '')),
          !track &&
            model.status !== 'loading' &&
            h.button.class('glass-control retry').on('click', Message.Retried()).children('Retry'),
        ),
      );
  },
});
