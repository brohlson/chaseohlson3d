import { Effect, Layer, Schema } from 'effect';
import { Command, Component, Mount, UiSchema } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';
import { FactSource, TrackInteraction } from './analytics.ts';
import {
  CourtSettings,
  FactCue,
  Figurine,
  factText,
  firstSongFactIndex,
  isSongFact,
} from './facts.ts';
import { MovePanel } from './controls/panel.ts';
import { RecentTracks } from './spotify/recent-tracks.ts';

const Model = Schema.Struct({
  status: Schema.Literals(['idle', 'loading', 'ready', 'failed']),
  paused: Schema.Boolean,
  cue: Schema.NullOr(FactCue),
  revision: Schema.Natural,
  musicCue: Schema.NullOr(FactCue),
  pendingMusic: Schema.Boolean,
  chaseFacts: Schema.Natural,
  beanFacts: Schema.Natural,
  announcement: Schema.String,
});

const Message = UiSchema.TaggedEnum({
  MotionPreferenceChanged: { reduced: Schema.Boolean },
  Loaded: {},
  Failed: {},
  ToggledPause: {},
  Picked: { figurine: Figurine, source: FactSource },
  MusicAvailabilityChanged: { revision: Schema.Natural, available: Schema.Boolean },
  FactCleared: { revision: Schema.Natural },
});

const LoadCourt = Command.make('LoadCourt', {}, () =>
  Effect.tryPromise(() => import('./scene/court.ts')).pipe(
    Effect.match({
      onSuccess: () => Component.noop,
      onFailure: () => Message.Failed(),
    }),
  ),
);

const ReportMusicUnavailable = Mount.make(
  'ReportMusicUnavailable',
  { args: { revision: Schema.Natural } },
  (_, { revision }) =>
    Effect.succeed(Message.MusicAvailabilityChanged({ revision, available: false })),
);

const loadMusic = () => import('./spotify/music-panel.ts').then(({ Music }) => Music);
const Music = Component.lazy('Music', loadMusic);

class PreloadMusic extends Command.Service<PreloadMusic>()('PreloadMusic', {
  args: { index: Schema.Natural },
}) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const fetchTracks = yield* RecentTracks;
      return ({ index }) =>
        RecentTracks.prefetch({ index }).pipe(
          Effect.provideService(RecentTracks, fetchTracks),
          Effect.andThen(
            Effect.tryPromise(() =>
              Promise.all([loadMusic(), import('./spotify/spotify-playback.ts')]),
            ).pipe(Effect.ignore),
          ),
        );
    }),
  );
}

const Court = Html.customElement({
  tag: 'figurine-court',
  properties: { settings: CourtSettings },
  events: {
    loaded: Schema.Null,
    failed: Schema.Null,
    picked: Schema.Struct({ figurine: Figurine }),
    'fact-cleared': Schema.Struct({ revision: Schema.Natural }),
  },
});

const Playroom = Html.component({ name: 'Playroom', model: Model, message: Message }).make({
  init: () => ({
    status: 'idle',
    paused: true,
    cue: null,
    revision: 0,
    musicCue: null,
    pendingMusic: false,
    chaseFacts: 0,
    beanFacts: 0,
    announcement: '',
  }),
  update: {
    MotionPreferenceChanged: ($, { reduced }) => {
      if ($.model.status === 'idle') {
        return $.evolve({ status: 'loading', paused: reduced }).run(
          LoadCourt.make(),
          PreloadMusic.make({ index: firstSongFactIndex }),
        );
      }
      return reduced && !$.model.paused
        ? $.evolve({ paused: true, announcement: 'Movement is paused.' })
        : $.model;
    },
    Loaded: ($) => $.evolve({ status: 'ready' }),
    Failed: ($) => $.evolve({ status: 'failed', paused: true }),
    ToggledPause: ($) =>
      $.evolve({
        paused: !$.model.paused,
        announcement: $.model.paused ? 'Movement is playing.' : 'Movement is paused.',
      }).run(TrackInteraction.make({ name: $.model.paused ? 'movement_play' : 'movement_pause' })),
    Picked: ($, { figurine, source }) => {
      const track = TrackInteraction.make({
        name: `${figurine}_fact_click`,
        interactionSource: source,
      });
      const cue = {
        figurine,
        index: figurine === 'bean' ? $.model.beanFacts : $.model.chaseFacts,
        revision: $.model.revision + 1,
      };
      if (isSongFact(cue)) {
        return $.evolve({
          revision: cue.revision,
          chaseFacts: $.model.chaseFacts + 1,
          musicCue: cue,
          pendingMusic: true,
        }).run(track);
      }
      const update = $.evolve({
        cue,
        revision: cue.revision,
        musicCue: $.model.pendingMusic ? null : $.model.musicCue,
        pendingMusic: false,
        beanFacts: $.model.beanFacts + Number(figurine === 'bean'),
        chaseFacts: $.model.chaseFacts + Number(figurine === 'chase'),
        announcement: factText(cue),
      }).run(track);
      const next = { ...cue, index: cue.index + 1 };
      return isSongFact(next) ? update.run(PreloadMusic.make({ index: next.index })) : update;
    },
    MusicAvailabilityChanged: ($, { revision, available }) => {
      const { musicCue, pendingMusic } = $.model;
      if (musicCue?.revision !== revision) return $.model;
      if (available) {
        return pendingMusic
          ? $.evolve({ cue: musicCue, pendingMusic: false, announcement: factText(musicCue) })
          : $.model;
      }
      if (!pendingMusic && $.model.cue?.revision !== revision) {
        return $.evolve({ musicCue: null });
      }
      const cue = {
        figurine: 'chase' as const,
        index: $.model.chaseFacts,
        revision: $.model.revision + 1,
      };
      return $.evolve({
        cue,
        revision: cue.revision,
        chaseFacts: cue.index + 1,
        pendingMusic: false,
        musicCue: null,
        announcement: factText(cue),
      });
    },
    FactCleared: ($, { revision }) =>
      $.model.cue?.revision === revision
        ? $.evolve({ cue: null, announcement: 'The fact has broken apart.' })
        : $.model,
  },
  subscriptions: () => [
    HtmlSubscription.onMediaQuery('(prefers-reduced-motion: reduce)', (reduced) =>
      Message.MotionPreferenceChanged({ reduced }),
    ),
  ],
  view: (h, model) => {
    const { musicCue } = model;
    const factButton = (figurine: typeof Figurine.Type, label: string) =>
      h.button
        .class('glass-control fact')
        .on('click', Message.Picked({ figurine, source: 'control_panel' }))
        .children(label);

    return h.main(
      h.h1.class('sr-only').children('Chase Ohlson, software engineer in San Diego'),
      Court(h)
        .settings({
          paused: model.paused,
          cue: model.cue,
        })
        .on('loaded', Message.Loaded())
        .on('failed', Message.Failed())
        .on('picked', ({ figurine }) => Message.Picked({ figurine, source: 'figurine' }))
        .on('fact-cleared', (detail) => Message.FactCleared(detail)),
      model.status === 'failed' &&
        h.p.class('issue').children(model.cue ? factText(model.cue) : 'The 3D view couldn’t load.'),
      h.nav
        .class('tray facts-tray')
        .attr('aria-label', 'Figurine controls')
        .onMount(MovePanel())
        .children(
          h.span
            .class('tray-grip')
            .attr('tabindex', '0')
            .attr('role', 'group')
            .attr('aria-label', 'Move controls with arrow keys'),
          factButton('chase', 'Chase fact'),
          factButton('bean', 'Bean fact'),
          h.button
            .class('glass-control icon-button player')
            .disabled(model.status !== 'ready')
            .attr('aria-label', model.paused ? 'Play movement' : 'Pause movement')
            .on('click', Message.ToggledPause())
            .children(h.span.attr('aria-hidden', 'true').children(model.paused ? '▶' : 'Ⅱ')),
        ),
      musicCue !== null &&
        Music(h, {
          key: String(musicCue.revision),
          props: { factIndex: musicCue.index },
          fallback: (result) =>
            result._tag === 'Failure'
              ? h.span
                  .attr('hidden', '')
                  .onMount(ReportMusicUnavailable({ revision: musicCue.revision }))
              : h.text(''),
          onEmit: {
            AvailabilityChanged: ({ available }) =>
              Message.MusicAvailabilityChanged({ revision: musicCue.revision, available }),
          },
        }),
      h.p.class('sr-only').attr('role', 'status').children(model.announcement),
    );
  },
});

export const App = Component.provide(
  Playroom,
  PreloadMusic.layer.pipe(Layer.provideMerge(RecentTracks.layer)),
);
