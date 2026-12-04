import { Schema } from 'effect';

export const Figurine = Schema.Literals(['bean', 'chase']);
export type Figurine = typeof Figurine.Type;

export const FactCue = Schema.Struct({
  figurine: Figurine,
  index: Schema.Natural,
  revision: Schema.Natural,
});
export type FactCue = typeof FactCue.Type;

export const CourtSettings = Schema.Struct({
  paused: Schema.Boolean,
  cue: Schema.NullOr(FactCue),
});
export type CourtSettings = typeof CourtSettings.Type;

const latestSongFact = 'These are the latest tracks I played on Spotify';

const facts = {
  bean: [
    'This is my dog, Bean',
    'Bean is a Shiba Inu',
    'Bean loves to eat carrots',
    'Bean hates the rain',
    'Bean is quite chonky',
    'Bean is my best friend',
    'I love her',
  ],
  chase: [
    'I’m Chase Ohlson',
    'I like to build things',
    "I'm from San Diego",
    'I love vintage watches',
    latestSongFact,
    "Hope you're having a nice day",
  ],
} satisfies Record<Figurine, ReadonlyArray<string>>;

export const firstSongFactIndex = facts.chase.indexOf(latestSongFact);

export function factText(cue: FactCue) {
  const entries = facts[cue.figurine];
  return entries[cue.index % entries.length] ?? entries[0];
}

export function isSongFact(cue: FactCue) {
  return factText(cue) === latestSongFact;
}
