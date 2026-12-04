import { Effect, Schema } from 'effect';
import { Command, Component } from 'effect/ui';

export const FactSource = Schema.Literals(['control_panel', 'figurine']);

const Event = Schema.Literals([
  'chase_fact_click',
  'bean_fact_click',
  'movement_play',
  'movement_pause',
  'spotify_play',
  'spotify_pause',
  'spotify_shuffle',
  'spotify_open',
]);

type Event = typeof Event.Type;
type FactSource = typeof FactSource.Type;
type GoogleTag = (
  command: 'event',
  name: Event,
  parameters: { interaction_source?: FactSource },
) => void;

export const TrackInteraction = Command.make(
  'TrackInteraction',
  { args: { name: Event, interactionSource: Schema.optionalKey(FactSource) } },
  ({ name, interactionSource }) =>
    Effect.try(() => {
      if (typeof window === 'undefined') return;
      const { gtag } = window as Window & { gtag?: GoogleTag };
      gtag?.('event', name, interactionSource ? { interaction_source: interactionSource } : {});
    }).pipe(Effect.ignore, Effect.as(Component.noop)),
);
