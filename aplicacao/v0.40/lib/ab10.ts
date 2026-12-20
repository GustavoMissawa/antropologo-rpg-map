export const AB10_RULEBOOK_ID = 'ab10';
export type AB10Edition = '2.0' | 'legacy';

export const ab10Editions = {
  '2.0': 'AB10 2.0 — Oficial',
  legacy: 'AB10 — Legado',
} as const;

export type AB10LegacyMaximum = { constitution: string; attribute: string; level: string };

export function remapAB10Maximum(refs: AB10LegacyMaximum, ids: ReadonlyMap<string, string>): AB10LegacyMaximum {
  return {
    constitution: ids.get(refs.constitution) ?? refs.constitution,
    attribute: ids.get(refs.attribute) ?? refs.attribute,
    level: ids.get(refs.level) ?? refs.level,
  };
}

export function ab10LegacyReserve(constitution: number, attribute: number, level: number) {
  return constitution + attribute * level;
}

export function ab10SpellDifficulty(core: number, runes: readonly number[]) {
  const total = runes.reduce((sum, rune) => sum + rune, core);
  if (!Number.isFinite(core) || !runes.every(Number.isFinite) || !Number.isFinite(total)) {
    throw new Error('Informe a dificuldade do núcleo e de cada runa.');
  }
  return total;
}
