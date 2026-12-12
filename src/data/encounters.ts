/** A battle: where it's fought and who stands where. */
export interface EncounterDef {
  id: string;
  name: string;
  /** Stage edges in arena pixels; wider than the screen scrolls. */
  stage: { l: number; r: number };
  /** Where the party starts (first member; others spread behind). */
  partyX: number;
  enemies: { char: string; x: number }[];
}

export const ENCOUNTERS: EncounterDef[] = [
  {
    id: 'glade',
    name: 'Mossy Glade',
    stage: { l: 40, r: 1400 },
    partyX: 300,
    enemies: [{ char: 'thornback', x: 900 }, { char: 'skitter', x: 1040 }, { char: 'skitter', x: 1180 }, { char: 'hexmoth', x: 1320 }],
  },
];
