import { Effect, Schema } from 'effect';
import { Command, Component, Mount, UiSchema } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';
import { FactSource, TrackInteraction } from './analytics.ts';
import { CourtSettings, FactCue, Figurine, factText, isSongFact } from './facts.ts';
import { MovePanel } from './controls/panel.ts';

const Model = Schema.Struct({
  status: Schema.Literals(['idle', 'loading', 'ready', 'failed']),
  paused: Schema.Boolean,
  cue: Schema.NullOr(FactCue),
  revision: Schema.Natural,
  musicRevision: Schema.NullOr(Schema.Natural),
  pendingMusic: Schema.NullOr(FactCue),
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

const Music = Component.lazy('Music', () =>
  import('./spotify/music-panel.ts').then(({ Music }) => Music),
);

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

export const App = Html.component({ name: 'Playroom', model: Model, message: Message }).make({
  init: () => ({
    status: 'idle',
    paused: true,
    cue: null,
    revision: 0,
    musicRevision: null,
    pendingMusic: null,
    chaseFacts: 0,
    beanFacts: 0,
    announcement: '',
  }),
  update: {
    MotionPreferenceChanged: ($, { reduced }) => {
      if ($.model.status === 'idle') {
        return $.evolve({ status: 'loading', paused: reduced }).run(LoadCourt.make());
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
          musicRevision: cue.revision,
          pendingMusic: cue,
        }).run(track);
      }
      return $.evolve({
        cue,
        revision: cue.revision,
        musicRevision: $.model.pendingMusic ? null : $.model.musicRevision,
        pendingMusic: null,
        beanFacts: $.model.beanFacts + Number(figurine === 'bean'),
        chaseFacts: $.model.chaseFacts + Number(figurine === 'chase'),
        announcement: factText(cue),
      }).run(track);
    },
    MusicAvailabilityChanged: ($, { revision, available }) => {
      if ($.model.musicRevision !== revision) return $.model;
      const pending = $.model.pendingMusic;
      if (available) {
        return pending
          ? $.evolve({ cue: pending, pendingMusic: null, announcement: factText(pending) })
          : $.model;
      }
      if (!pending && $.model.cue?.revision !== revision) {
        return $.evolve({ musicRevision: null });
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
        pendingMusic: null,
        musicRevision: null,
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
    const { musicRevision } = model;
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
      musicRevision !== null &&
        Music(h, {
          key: String(musicRevision),
          props: { revision: musicRevision },
          fallback: (result) =>
            result._tag === 'Failure'
              ? h.span
                  .attr('hidden', '')
                  .onMount(ReportMusicUnavailable({ revision: musicRevision }))
              : h.text(''),
          onEmit: {
            AvailabilityChanged: ({ available }) =>
              Message.MusicAvailabilityChanged({ revision: musicRevision, available }),
          },
        }),
      h.p.class('sr-only').attr('role', 'status').children(model.announcement),
    );
  },
});
