import { getRecentTracks } from '../server/spotify.ts';

export function GET() {
  return getRecentTracks(process.env);
}
