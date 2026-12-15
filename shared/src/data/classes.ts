import type { ClassDef, ClassId } from '../types';

export const CLASSES: Record<ClassId, ClassDef> = {
  mago: {
    id: 'mago', nome: 'Mago', icone: '🧙', sprite: 'wizzard_m', tipoDano: 'magico',
    descricao: 'Ataca de longe com magia poderosa, mas tem pouca vida.',
    base: { vida: 80, forca: 0, magia: 0, velocidade: 200, recarga: 0 },
    basico: { nome: 'Faísca', icone: '✨', kind: 'projetil', cor: 0xb388ff, recarga: 0.7, dano: 10, vel: 520, alcance: 420, raio: 10 },
    poderes: [
      { nome: 'Bola de Fogo', icone: '🔥', kind: 'projetil', elemento: 'fogo', cor: 0xff7a1a, recarga: 4, dano: 22, vel: 430, alcance: 500, raio: 16, explode: 75 },
      { nome: 'Teleporte', icone: '🌀', kind: 'dash', cor: 0xb388ff, recarga: 6, dist: 260, invul: 0.3, teleporte: true },
      { nome: 'Chuva de Meteoros', icone: '☄️', kind: 'area', elemento: 'fogo', cor: 0xff5722, recarga: 0, dano: 18, raio: 170, distancia: 220, duracao: 2.5, pulsos: 5 },
    ],
  },
  guerreiro: {
    id: 'guerreiro', nome: 'Guerreiro', icone: '🛡️', sprite: 'knight_m', tipoDano: 'fisico',
    descricao: 'Luta de perto e aguenta muitos golpes.',
    base: { vida: 150, forca: 0, magia: 0, velocidade: 195, recarga: 0 },
    basico: { nome: 'Golpe', icone: '⚔️', kind: 'projetil', cor: 0xdddddd, recarga: 0.6, dano: 14, vel: 900, alcance: 85, raio: 30 },
    poderes: [
      { nome: 'Investida', icone: '💨', kind: 'dash', cor: 0xffffff, recarga: 5, dist: 240, dano: 18, empurra: 120, invul: 0.25, quebra: true },
      { nome: 'Escudo', icone: '🛡️', kind: 'buff', cor: 0x64b5f6, recarga: 9, buff: { tipo: 'escudo', dur: 3 } },
      { nome: 'Giro Tornado', icone: '🌪️', kind: 'area', cor: 0xc0c0c0, recarga: 0, dano: 16, raio: 130, distancia: 0, duracao: 3, pulsos: 6 },
    ],
  },
  arqueiro: {
    id: 'arqueiro', nome: 'Arqueiro', icone: '🏹', sprite: 'elf_m', tipoDano: 'fisico',
    descricao: 'Muito rápido e acerta de bem longe.',
    base: { vida: 90, forca: 0, magia: 0, velocidade: 230, recarga: 0 },
    basico: { nome: 'Flecha', icone: '➶', kind: 'projetil', cor: 0xc8a165, recarga: 0.55, dano: 9, vel: 680, alcance: 480, raio: 8 },
    poderes: [
      { nome: 'Flecha Tripla', icone: '🎯', kind: 'projetil', cor: 0xffd54f, recarga: 3.5, dano: 12, vel: 680, alcance: 480, raio: 9, qtd: 3, leque: 0.5 },
      { nome: 'Rolamento', icone: '🤸', kind: 'dash', cor: 0xffffff, recarga: 4, dist: 180, invul: 0.4 },
      { nome: 'Chuva de Flechas', icone: '🏹', kind: 'area', cor: 0xffd54f, recarga: 0, dano: 14, raio: 180, distancia: 230, duracao: 2.5, pulsos: 6 },
    ],
  },
  druida: {
    id: 'druida', nome: 'Druida', icone: '🌿', sprite: 'elf_f', tipoDano: 'magico',
    descricao: 'Usa a natureza: prende inimigos e cura.',
    base: { vida: 110, forca: 0, magia: 0, velocidade: 200, recarga: 0 },
    basico: { nome: 'Espinho', icone: '🌱', kind: 'projetil', cor: 0x66bb6a, recarga: 0.65, dano: 9, vel: 480, alcance: 360, raio: 10 },
    poderes: [
      { nome: 'Raízes', icone: '🌿', kind: 'projetil', cor: 0x2e7d32, recarga: 6, dano: 10, vel: 460, alcance: 420, raio: 14, status: { tipo: 'preso', dur: 1.5 } },
      { nome: 'Cura', icone: '💚', kind: 'cura', cor: 0x69f0ae, recarga: 8, cura: 0.3, raio: 160 },
      { nome: 'Forma de Urso', icone: '🐻', kind: 'buff', cor: 0x8d6e63, recarga: 0, buff: { tipo: 'urso', dur: 8 } },
    ],
  },
  ninja: {
    id: 'ninja', nome: 'Ninja', icone: '🥷', sprite: 'ninja', tipoDano: 'fisico',
    descricao: 'O mais veloz! Golpes rápidos e truques de sombra.',
    base: { vida: 85, forca: 0, magia: 0, velocidade: 260, recarga: 0 },
    basico: { nome: 'Estrela', icone: '✴️', kind: 'projetil', cor: 0x90a4ae, recarga: 0.4, dano: 8, vel: 620, alcance: 300, raio: 9 },
    poderes: [
      { nome: 'Rajada de Estrelas', icone: '💫', kind: 'projetil', cor: 0xb0bec5, recarga: 4, dano: 9, vel: 620, alcance: 340, raio: 9, qtd: 5, leque: 0.8 },
      { nome: 'Invisibilidade', icone: '🫥', kind: 'buff', cor: 0x9e9e9e, recarga: 9, buff: { tipo: 'invis', dur: 3 } },
      { nome: 'Clones de Sombra', icone: '👥', kind: 'buff', cor: 0x424242, recarga: 0, buff: { tipo: 'clones', dur: 6 } },
    ],
  },
  elementalista: {
    id: 'elementalista', nome: 'Elementalista', icone: '❄️', sprite: 'wizzard_f', tipoDano: 'magico',
    descricao: 'Controla gelo e pedra para segurar os inimigos.',
    base: { vida: 95, forca: 0, magia: 0, velocidade: 200, recarga: 0 },
    basico: { nome: 'Raio', icone: '⚡', kind: 'projetil', cor: 0x4fc3f7, recarga: 0.7, dano: 10, vel: 560, alcance: 380, raio: 10 },
    poderes: [
      { nome: 'Raio de Gelo', icone: '🧊', kind: 'projetil', elemento: 'gelo', cor: 0x81d4fa, recarga: 4, dano: 14, vel: 520, alcance: 440, raio: 14, status: { tipo: 'lento', dur: 2 } },
      { nome: 'Muralha de Pedra', icone: '🪨', kind: 'muralha', cor: 0x8d8d8d, recarga: 8, duracao: 4 },
      { nome: 'Nevasca', icone: '🌨️', kind: 'area', elemento: 'gelo', cor: 0xe1f5fe, recarga: 0, dano: 12, raio: 180, distancia: 180, duracao: 3, pulsos: 6, status: { tipo: 'congelado', dur: 1.5 } },
    ],
  },
};

export const CLASS_IDS = Object.keys(CLASSES) as ClassId[];
