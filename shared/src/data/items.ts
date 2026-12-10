import type { ClassId, EspecialId, ItemData, Rarity, Slot, Stats } from '../types';

interface ItemBase { nome: string; slot: Slot; icone: string; tag?: ClassId; bonus: Partial<Stats> }

export const ITEM_BASES: ItemBase[] = [
  { nome: 'Espada', slot: 'arma', icone: '🗡️', tag: 'guerreiro', bonus: { forca: 8 } },
  { nome: 'Arco', slot: 'arma', icone: '🏹', tag: 'arqueiro', bonus: { forca: 8 } },
  { nome: 'Adagas', slot: 'arma', icone: '🔪', tag: 'ninja', bonus: { forca: 8 } },
  { nome: 'Cajado', slot: 'arma', icone: '🪄', tag: 'mago', bonus: { magia: 8 } },
  { nome: 'Galho Mágico', slot: 'arma', icone: '🌿', tag: 'druida', bonus: { magia: 8 } },
  { nome: 'Orbe', slot: 'arma', icone: '🔮', tag: 'elementalista', bonus: { magia: 8 } },
  { nome: 'Armadura de Placas', slot: 'armadura', icone: '🛡️', tag: 'guerreiro', bonus: { vida: 22 } },
  { nome: 'Manto Estrelado', slot: 'armadura', icone: '🧥', tag: 'mago', bonus: { vida: 16, magia: 2 } },
  { nome: 'Colete de Couro', slot: 'armadura', icone: '🦺', tag: 'arqueiro', bonus: { vida: 16, velocidade: 5 } },
  { nome: 'Roupa de Folhas', slot: 'armadura', icone: '🍃', tag: 'druida', bonus: { vida: 20 } },
  { nome: 'Traje Sombrio', slot: 'armadura', icone: '🥋', tag: 'ninja', bonus: { vida: 14, forca: 2 } },
  { nome: 'Capa da Tempestade', slot: 'armadura', icone: '🧣', tag: 'elementalista', bonus: { vida: 16, magia: 2 } },
  { nome: 'Amuleto da Força', slot: 'amuleto', icone: '📿', bonus: { forca: 5, recarga: 0.03 } },
  { nome: 'Colar Arcano', slot: 'amuleto', icone: '💎', bonus: { magia: 5, recarga: 0.03 } },
  { nome: 'Anel do Tempo', slot: 'amuleto', icone: '💍', bonus: { recarga: 0.06, vida: 5 } },
  { nome: 'Botas Velozes', slot: 'botas', icone: '👟', bonus: { velocidade: 14, vida: 4 } },
  { nome: 'Botas de Ferro', slot: 'botas', icone: '🥾', bonus: { velocidade: 8, vida: 12 } },
];

export const MULT_RARIDADE: Record<Rarity, number> = { comum: 1, raro: 1.6, epico: 2.4, lendario: 3.5 };
export const SUFIXO_RARIDADE: Record<Rarity, string> = { comum: '', raro: ' Brilhante', epico: ' Encantado', lendario: ' Lendário' };

export const ESPECIAIS: Record<EspecialId, string> = {
  multi: 'Poder 1 solta 2 disparos extras',
  refletir: 'Devolve 30% do dano recebido',
  perfura: 'Ataque básico atravessa inimigos',
  roubaVida: 'Cura 10% do dano que você causa',
  rapidez: 'Fica 30% mais rápido por 3s ao usar o Poder 2',
  superForte: 'Superpoder causa +40% de dano',
};
export const ESPECIAL_IDS = Object.keys(ESPECIAIS) as EspecialId[];
