export interface MonsterDef {
  id: string;
  nome: string;
  icone: string;
  /** nome base da animação no atlas de sprites */
  sprite: string;
  /** cor multiplicada no sprite (0xffffff = original) */
  tint: number;
  vida: number;
  dano: number;
  vel: number;
  raio: number;
  /** distância para atacar; > 60 significa que atira projéteis */
  alcance: number;
  recarga: number;
  moedas: number;
  chanceItem: number;
  peso: number;
}

export interface ChefeDef {
  nome: string;
  sprite: string;
  tint: number;
  /** cor dos projéteis e da aura */
  cor: number;
}

export type Elemento = 'fogo' | 'gelo';

export interface ObstaculoDef {
  /** chave da textura desenhada no cliente */
  tipo: string;
  peso: number;
  /** vida na fase 1; sem vida = indestrutível */
  vida?: number;
  /** elemento que causa dano dobrado */
  fraco?: Elemento;
  /** quebrar sempre dá moedas */
  tesouro?: boolean;
  /** objeto alto (copa de árvore etc.) que fica transparente quando alguém passa atrás */
  alto?: boolean;
}

export interface Tema {
  nome: string;
  chao: number;
  chao2: number;
  obstaculos: ObstaculoDef[];
  /** chaves de texturas de decoração do chão */
  decoracao: string[];
  monstros: MonsterDef[];
  chefe: ChefeDef;
}

const m = (d: Partial<MonsterDef> & Pick<MonsterDef, 'id' | 'nome' | 'icone' | 'sprite'>): MonsterDef => ({
  tint: 0xffffff, vida: 30, dano: 6, vel: 80, raio: 20, alcance: 40, recarga: 1.2, moedas: 1, chanceItem: 0.35, peso: 3, ...d,
});

const o = (tipo: string, peso: number, extra: Partial<ObstaculoDef> = {}): ObstaculoDef => ({ tipo, peso, ...extra });

export const TEMAS: Tema[] = [
  {
    nome: 'Floresta Encantada', chao: 0x5fae4e, chao2: 0x6cbf59,
    obstaculos: [o('arvore', 4, { alto: true }), o('pinheiro', 2, { alto: true }), o('pedra', 2), o('arbusto', 3, { vida: 25, fraco: 'fogo' }), o('caixote', 2, { vida: 35, fraco: 'fogo' })],
    decoracao: ['grama', 'grama', 'flor', 'flor', 'pedrinha'],
    monstros: [
      m({ id: 'lesma', nome: 'Lesminha', icone: '🐌', sprite: 'tiny_slug', vida: 28, dano: 5, vel: 60 }),
      m({ id: 'gosma', nome: 'Gosma do Pântano', icone: '🟢', sprite: 'swampy', vida: 45, dano: 7, vel: 75, raio: 24, peso: 2 }),
      m({ id: 'goblin', nome: 'Goblin Atirador', icone: '👺', sprite: 'goblin', vida: 22, dano: 5, vel: 120, raio: 18, alcance: 260, recarga: 1.6, peso: 1 }),
    ],
    chefe: { nome: 'Ogro da Floresta', sprite: 'ogre', tint: 0xffffff, cor: 0x9ccc65 },
  },
  {
    nome: 'Caverna de Cristal', chao: 0x6d6875, chao2: 0x7a7582,
    obstaculos: [o('pedra', 3), o('estalagmite', 3, { alto: true }), o('cristal', 3, { vida: 40, fraco: 'gelo', tesouro: true }), o('caixote', 2, { vida: 35, fraco: 'fogo' })],
    decoracao: ['pedrinha', 'pedrinha', 'brilho', 'cogumelo'],
    monstros: [
      m({ id: 'esqueleto', nome: 'Esqueletinho', icone: '💀', sprite: 'skelet', vida: 30, dano: 6, vel: 130, raio: 18 }),
      m({ id: 'zumbi', nome: 'Zumbizinho', icone: '🧟', sprite: 'tiny_zombie', vida: 50, dano: 8, vel: 90, raio: 22, peso: 2 }),
      m({ id: 'necromante', nome: 'Necromante', icone: '🧙', sprite: 'necromancer', vida: 35, dano: 6, vel: 85, alcance: 280, recarga: 1.6, peso: 1 }),
    ],
    chefe: { nome: 'Zumbi Gigante', sprite: 'big_zombie', tint: 0xffffff, cor: 0xb388ff },
  },
  {
    nome: 'Deserto Dourado', chao: 0xe2c275, chao2: 0xd9b765,
    obstaculos: [o('cacto', 3, { alto: true }), o('pedra_areia', 3), o('vaso', 3, { vida: 20, tesouro: true }), o('caixote', 2, { vida: 35, fraco: 'fogo' })],
    decoracao: ['pedrinha', 'osso', 'grama_seca', 'grama_seca'],
    monstros: [
      m({ id: 'lamacento', nome: 'Lamacento', icone: '🟤', sprite: 'muddy', vida: 45, dano: 8, vel: 95 }),
      m({ id: 'orc', nome: 'Orc Guerreiro', icone: '👹', sprite: 'orc_warrior', vida: 40, dano: 7, vel: 110, peso: 2 }),
      m({ id: 'xama', nome: 'Xamã Orc', icone: '🧌', sprite: 'orc_shaman', vida: 70, dano: 10, vel: 60, raio: 24, alcance: 280, recarga: 1.6, peso: 1, chanceItem: 0.6 }),
    ],
    chefe: { nome: 'Ogro das Areias', sprite: 'ogre', tint: 0xffd59a, cor: 0xffb300 },
  },
  {
    nome: 'Montanha de Gelo', chao: 0xd6eaf8, chao2: 0xc5e1f5,
    obstaculos: [o('pinheiro_neve', 3, { alto: true }), o('pedra_neve', 3), o('bloco_gelo', 4, { vida: 40, fraco: 'fogo' })],
    decoracao: ['floco', 'floco', 'pedrinha', 'brilho'],
    monstros: [
      m({ id: 'zumbi_gelo', nome: 'Zumbi de Gelo', icone: '🧊', sprite: 'ice_zombie', vida: 50, dano: 8, vel: 100 }),
      m({ id: 'wogol', nome: 'Wogol da Neve', icone: '👾', sprite: 'wogol', tint: 0xcfe8ff, vida: 60, dano: 9, vel: 60, raio: 24, alcance: 300, recarga: 1.5, peso: 2 }),
      m({ id: 'lesmao', nome: 'Lesmão Polar', icone: '🐌', sprite: 'slug', tint: 0xbfe3ff, vida: 90, dano: 12, vel: 85, raio: 28, peso: 1, chanceItem: 0.6 }),
    ],
    chefe: { nome: 'Gigante de Gelo', sprite: 'big_zombie', tint: 0xa8d8ff, cor: 0x81d4fa },
  },
  {
    nome: 'Vulcão Flamejante', chao: 0x5a3a33, chao2: 0x6b453c,
    obstaculos: [o('rocha_lava', 4), o('pedra_escura', 3), o('cristal_fogo', 2, { vida: 40, fraco: 'gelo', tesouro: true }), o('caixote', 2, { vida: 35, fraco: 'fogo' })],
    decoracao: ['brasa', 'brasa', 'pedrinha', 'osso'],
    monstros: [
      m({ id: 'chifrudo', nome: 'Chifrudo', icone: '😈', sprite: 'chort', vida: 60, dano: 10, vel: 110 }),
      m({ id: 'diabinho', nome: 'Diabinho', icone: '👿', sprite: 'imp', vida: 70, dano: 11, vel: 95, alcance: 300, recarga: 1.4, peso: 2 }),
      m({ id: 'magma', nome: 'Guerreiro de Magma', icone: '🔥', sprite: 'orc_warrior', tint: 0xff8a65, vida: 130, dano: 14, vel: 80, raio: 30, alcance: 320, recarga: 1.3, peso: 1, chanceItem: 0.8, moedas: 3 }),
    ],
    chefe: { nome: 'Demônio do Vulcão', sprite: 'big_demon', tint: 0xffffff, cor: 0xff5722 },
  },
];

export const TEMA_ARENA = {
  nome: 'Arena dos Campeões', chao: 0x8e7cc3, chao2: 0x9b8bcc,
  obstaculos: [o('coluna', 3, { alto: true }), o('estatua', 2, { alto: true }), o('caixote', 2, { vida: 35, fraco: 'fogo' })] as ObstaculoDef[],
  decoracao: ['brilho', 'flor'],
};

/** Definição de um tipo de obstáculo (procura em todos os temas). */
export function defObstaculo(tipo: string): ObstaculoDef | undefined {
  for (const t of [...TEMAS, TEMA_ARENA]) {
    const d = t.obstaculos.find(x => x.tipo === tipo);
    if (d) return d;
  }
  return undefined;
}
