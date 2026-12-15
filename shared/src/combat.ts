import { AFINIDADE, RARIDADE_PADRAO } from './constants';
import { CLASSES } from './data/classes';
import { ESPECIAL_IDS, ITEM_BASES, MULT_RARIDADE, SUFIXO_RARIDADE } from './data/items';
import { pick, type Rng } from './rng';
import type { ClassId, ItemData, Rarity, Slot, Stats, TipoDano } from './types';

export type Equipamento = Partial<Record<Slot, ItemData | null>>;

const STAT_KEYS: (keyof Stats)[] = ['vida', 'forca', 'magia', 'velocidade', 'recarga'];

export function calcularStats(classId: ClassId, equip: Equipamento): Stats {
  const s: Stats = { ...CLASSES[classId].base };
  for (const item of Object.values(equip)) {
    if (!item) continue;
    const mult = item.tag === classId ? 1 + AFINIDADE : 1;
    for (const k of STAT_KEYS) s[k] += (item.bonus[k] ?? 0) * mult;
  }
  s.recarga = Math.min(0.5, s.recarga);
  s.vida = Math.round(s.vida);
  return s;
}

export function danoFinal(base: number, atacante: Stats, tipo: TipoDano, reducao: number): number {
  const stat = tipo === 'fisico' ? atacante.forca : atacante.magia;
  return Math.max(1, Math.round(base * (1 + stat / 100) * (1 - reducao)));
}

/** Sorteia a raridade. `fase` é o nível de poder (1..5): quanto maior, mais itens raros.
 *  `base` são os pesos na fase 1 (comum, raro, épico, lendário). */
export function raridadeSorteada(fase: number, rng: Rng, base: readonly number[] = RARIDADE_PADRAO): Rarity {
  const f = Math.max(0, Math.min(4, fase - 1));
  const pesos: [Rarity, number][] = [
    ['comum', Math.max(0, base[0] * (1 - f / 6))],
    ['raro', base[1] * (1 + f * 0.107)],
    ['epico', base[2] * (1 + f * 0.5)],
    ['lendario', base[3] * (1 + f)],
  ];
  const total = pesos.reduce((t, [, p]) => t + p, 0);
  if (total <= 0) return 'comum';
  let r = rng() * total;
  for (const [rar, p] of pesos) {
    if ((r -= p) < 0) return rar;
  }
  return 'comum';
}

const ORDEM: Rarity[] = ['comum', 'raro', 'epico', 'lendario'];
let contadorItens = 0;

export function gerarItem(fase: number, rng: Rng, minRarity: Rarity = 'comum', pesos?: readonly number[]): ItemData {
  let raridade = raridadeSorteada(fase, rng, pesos);
  if (ORDEM.indexOf(raridade) < ORDEM.indexOf(minRarity)) raridade = minRarity;
  const base = pick(rng, ITEM_BASES);
  const mult = MULT_RARIDADE[raridade] * (1 + 0.25 * (Math.max(1, fase) - 1));
  const bonus: Partial<Stats> = {};
  for (const [k, v] of Object.entries(base.bonus) as [keyof Stats, number][]) {
    bonus[k] = k === 'recarga' ? Math.round(v * mult * 100) / 100 : Math.round(v * mult);
  }
  const temEspecial = raridade === 'lendario' || (raridade === 'epico' && rng() < 0.6);
  return {
    id: `i${++contadorItens}_${Math.floor(rng() * 1e6)}`,
    nome: base.nome + SUFIXO_RARIDADE[raridade],
    slot: base.slot,
    raridade,
    icone: base.icone,
    tag: base.tag,
    bonus,
    especial: temEspecial ? pick(rng, ESPECIAL_IDS) : undefined,
  };
}

/** Pontuação simples para comparar itens ("este é melhor?") para uma classe. */
export function pontuacaoItem(item: ItemData, classId: ClassId): number {
  const tipo = CLASSES[classId].tipoDano;
  const b = item.bonus;
  const mult = item.tag === classId ? 1 + AFINIDADE : 1;
  const ataque = tipo === 'fisico' ? (b.forca ?? 0) + (b.magia ?? 0) * 0.2 : (b.magia ?? 0) + (b.forca ?? 0) * 0.2;
  const pontos = ataque * 2 + (b.vida ?? 0) * 0.5 + (b.velocidade ?? 0) * 0.8 + (b.recarga ?? 0) * 150;
  return pontos * mult + (item.especial ? 10 : 0);
}
