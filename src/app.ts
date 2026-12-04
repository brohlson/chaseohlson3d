import { Effect, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { CourtSettings, FactCue, Figurine, factText, isSongFact } from './facts.ts';
import { MovePanel } from './controls/panel.ts';
import { Music } from './spotify/music-panel.ts';

const Model = Schema.Struct({
  status: Schema.Literals(['loading', 'ready', 'failed']),
  paused: Schema.Boolean,
  cue: Schema.NullOr(FactCue),
  revision: Schema.Number,
  musicRevision: Schema.NullOr(Schema.Number),
  chaseFacts: Schema.Number,
  beanFacts: Schema.Number,
  announcement: Schema.String,
});

export const Message = UiSchema.TaggedEnum({
  Opened: { reducedMotion: Schema.Boolean },
  Loaded: {},
  Failed: {},
  PausedForMotionPreference: {},
  ToggledPause: {},
  Picked: { figurine: Figurine },
  FactCleared: { revision: Schema.Number },
});

const LoadCourt = Command.make('LoadCourt', {}, () =>
  Effect.tryPromise(() => import('./scene/court.ts')).pipe(
    Effect.match({
      onSuccess: () => Component.noop,
      onFailure: () => Message.Failed(),
    }),
  ),
);

const Court = Html.customElement({
  tag: 'figurine-court',
  properties: { settings: CourtSettings },
  events: {
    loaded: Schema.Null,
    failed: Schema.Null,
    picked: Schema.Struct({ figurine: Figurine }),
    'fact-cleared': Schema.Struct({ revision: Schema.Number }),
  },
});

export const App = Html.component({ name: 'Playroom', model: Model, message: Message }).make({
  init: () => ({
    status: 'loading',
    paused: true,
    cue: null,
    revision: 0,
    musicRevision: null,
    chaseFacts: 0,
    beanFacts: 0,
    announcement: '',
  }),
  update: {
    Opened: ($, { reducedMotion }) => $.evolve({ paused: reducedMotion }).run(LoadCourt.make()),
    Loaded: ($) => $.evolve({ status: 'ready' }),
    Failed: ($) => $.evolve({ status: 'failed', paused: true }),
    PausedForMotionPreference: ($) =>
      $.evolve({ paused: true, announcement: 'Movement is paused.' }),
    ToggledPause: ($) =>
      $.evolve({
        paused: !$.model.paused,
        announcement: $.model.paused ? 'Movement is playing.' : 'Movement is paused.',
      }),
    Picked: ($, { figurine }) => {
      const cue = {
        figurine,
        index: figurine === 'bean' ? $.model.beanFacts : $.model.chaseFacts,
        revision: $.model.revision + 1,
      };
      return $.evolve({
        cue,
        revision: cue.revision,
        musicRevision: isSongFact(cue) ? cue.revision : $.model.musicRevision,
        beanFacts: $.model.beanFacts + Number(figurine === 'bean'),
        chaseFacts: $.model.chaseFacts + Number(figurine === 'chase'),
        announcement: factText(cue),
      });
    },
    FactCleared: ($, { revision }) =>
      $.model.cue?.revision === revision
        ? $.evolve({ cue: null, announcement: 'The fact has broken apart.' })
        : $.model,
  },
  view: (h, model) => {
    const factButton = (figurine: typeof Figurine.Type, label: string) =>
      h.button
        .class('glass-control fact')
        .on('click', Message.Picked({ figurine }))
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
        .on('picked', (detail) => Message.Picked(detail))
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
      model.musicRevision !== null && Music(h, { key: String(model.musicRevision) }),
      h.p.class('sr-only').attr('role', 'status').children(model.announcement),
    );
  },
});
