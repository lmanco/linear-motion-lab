/**
 * Who is in the party and what they're called. Names here are the committed
 * defaults; set VITE_PARTY_NAMES in .env.local (gitignored) to rename the
 * slots in order, for example:
 *
 *   VITE_PARTY_NAMES=Aldren,Pell,Ysolde,Wren
 *
 * A blank entry keeps the default. Names are display text only: the game
 * goes by character id and fighter uid.
 */
export interface PartySlot {
  /** Character id from data/roster.ts. */
  char: string;
  name: string;
}

const DEFAULT_PARTY: PartySlot[] = [
  { char: 'sword', name: 'Aldren' },
  { char: 'brawler', name: 'Pell' },
  { char: 'caster', name: 'Ysolde' },
  { char: 'bow', name: 'Wren' },
];

export function partyConfig(): PartySlot[] {
  const names = (import.meta.env.VITE_PARTY_NAMES ?? '').split(',').map((s) => s.trim());
  return DEFAULT_PARTY.map((slot, i) => ({ ...slot, name: names[i] || slot.name }));
}
