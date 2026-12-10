export interface MonsterDef {
  id: string;
  nome: string;
  icone: string;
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

export interface Tema {
  nome: string;
  chao: number;
  chao2: number;
  obstaculos: string[];
  decoracao: string[];
  monstros: MonsterDef[];
}

const m = (d: Partial<MonsterDef> & Pick<MonsterDef, 'id' | 'nome' | 'icone'>): MonsterDef => ({
  vida: 30, dano: 6, vel: 80, raio: 20, alcance: 40, recarga: 1.2, moedas: 1, chanceItem: 0.35, peso: 3, ...d,
});

export const TEMAS: Tema[] = [
  {
    nome: 'Floresta Encantada', chao: 0x5fae4e, chao2: 0x6cbf59, obstaculos: ['🌳', '🌲', '🪨'], decoracao: ['🌼', '🌷', '🍀', '🌾'],
    monstros: [
      m({ id: 'lesma', nome: 'Lesminha', icone: '🐌', vida: 28, dano: 5, vel: 60 }),
      m({ id: 'cogumelo', nome: 'Cogumelo Bravo', icone: '🍄', vida: 45, dano: 7, vel: 75, raio: 24, peso: 2 }),
      m({ id: 'abelha', nome: 'Abelhão', icone: '🐝', vida: 22, dano: 5, vel: 120, raio: 16, alcance: 260, recarga: 1.6, peso: 1 }),
    ],
  },
  {
    nome: 'Caverna de Cristal', chao: 0x6d6875, chao2: 0x7a7582, obstaculos: ['🪨', '💎', '🗿'], decoracao: ['✨', '🔹', '🪙'],
    monstros: [
      m({ id: 'morcego', nome: 'Morceguinho', icone: '🦇', vida: 30, dano: 6, vel: 130, raio: 18 }),
      m({ id: 'aranha', nome: 'Aranha Saltitante', icone: '🕷️', vida: 50, dano: 8, vel: 90, raio: 22, peso: 2 }),
      m({ id: 'fantasminha', nome: 'Assombrinho', icone: '👾', vida: 35, dano: 6, vel: 85, alcance: 280, recarga: 1.6, peso: 1 }),
    ],
  },
  {
    nome: 'Deserto Dourado', chao: 0xe2c275, chao2: 0xd9b765, obstaculos: ['🌵', '🪨', '🏺'], decoracao: ['🐚', '🦴', '🌾'],
    monstros: [
      m({ id: 'escorpiao', nome: 'Escorpião', icone: '🦂', vida: 45, dano: 8, vel: 95 }),
      m({ id: 'cobra', nome: 'Cobrinha', icone: '🐍', vida: 40, dano: 7, vel: 110, peso: 2 }),
      m({ id: 'mumia', nome: 'Múmia Dorminhoca', icone: '🧟', vida: 70, dano: 10, vel: 60, raio: 24, peso: 1, chanceItem: 0.6 }),
    ],
  },
  {
    nome: 'Montanha de Gelo', chao: 0xd6eaf8, chao2: 0xc5e1f5, obstaculos: ['🧊', '🏔️', '🌲'], decoracao: ['❄️', '⛸️', '🐾'],
    monstros: [
      m({ id: 'pinguim', nome: 'Pinguim Zangado', icone: '🐧', vida: 50, dano: 8, vel: 100 }),
      m({ id: 'boneco', nome: 'Boneco de Neve', icone: '⛄', vida: 60, dano: 9, vel: 60, raio: 24, alcance: 300, recarga: 1.5, peso: 2 }),
      m({ id: 'urso', nome: 'Urso Polar', icone: '🐻‍❄️', vida: 90, dano: 12, vel: 85, raio: 28, peso: 1, chanceItem: 0.6 }),
    ],
  },
  {
    nome: 'Vulcão Flamejante', chao: 0x5a3a33, chao2: 0x6b453c, obstaculos: ['🌋', '🪨', '🔥'], decoracao: ['🔸', '♨️', '🪵'],
    monstros: [
      m({ id: 'salamandra', nome: 'Salamandra', icone: '🦎', vida: 60, dano: 10, vel: 110 }),
      m({ id: 'diabinho', nome: 'Diabinho', icone: '👹', vida: 70, dano: 11, vel: 95, alcance: 300, recarga: 1.4, peso: 2 }),
      m({ id: 'dragao', nome: 'Dragãozinho', icone: '🐉', vida: 130, dano: 14, vel: 80, raio: 32, alcance: 320, recarga: 1.3, peso: 1, chanceItem: 0.8, moedas: 3 }),
    ],
  },
];

export const TEMA_ARENA = { nome: 'Arena dos Campeões', chao: 0x8e7cc3, chao2: 0x9b8bcc, obstaculos: ['🏛️', '🗿', '⭐'], decoracao: ['✨', '🌟'] };
