import type { ClassId, PowerDef } from '../types';
import { CLASSES, CLASS_IDS } from './classes';

export interface PoderInfo extends PowerDef {
  id: string;
  /** vai no slot 3 (Superpoder) */
  super: boolean;
  /** poder inicial de uma classe */
  classe?: ClassId;
  descricao: string;
}

/** Poderes que podem ser encontrados nas fases (Tomos de Poder). */
const EXTRAS: PoderInfo[] = [
  { id: 'lanca_gelo', nome: 'Lança de Gelo', icone: '🔱', kind: 'projetil', elemento: 'gelo', cor: 0x81d4fa, recarga: 5, dano: 16, vel: 620, alcance: 520, raio: 12, perfura: true, status: { tipo: 'lento', dur: 1.5 }, super: false, descricao: 'Atravessa todos os inimigos da linha e deixa lentos.' },
  { id: 'bomba', nome: 'Bomba', icone: '💣', kind: 'projetil', elemento: 'fogo', cor: 0xff7043, recarga: 6, dano: 26, vel: 360, alcance: 380, raio: 14, explode: 110, super: false, descricao: 'Explode e acerta tudo em volta.' },
  { id: 'leque_facas', nome: 'Leque de Facas', icone: '🔪', kind: 'projetil', cor: 0xb0bec5, recarga: 4, dano: 9, vel: 650, alcance: 330, raio: 8, qtd: 4, leque: 0.7, super: false, descricao: 'Joga 4 facas em leque.' },
  { id: 'raio_perfurante', nome: 'Raio Perfurante', icone: '⚡', kind: 'projetil', cor: 0xffee58, recarga: 4.5, dano: 14, vel: 820, alcance: 560, raio: 10, perfura: true, super: false, descricao: 'Raio muito rápido que atravessa inimigos.' },
  { id: 'teia', nome: 'Teia Grudenta', icone: '🕸️', kind: 'projetil', cor: 0xeeeeee, recarga: 6, dano: 8, vel: 480, alcance: 420, raio: 14, status: { tipo: 'preso', dur: 1.4 }, super: false, descricao: 'Prende o inimigo no lugar.' },
  { id: 'passo_sombrio', nome: 'Passo Sombrio', icone: '👣', kind: 'dash', cor: 0x7e57c2, recarga: 6, dist: 220, invul: 0.3, teleporte: true, super: false, descricao: 'Teleporte curto que atravessa obstáculos.' },
  { id: 'arrancada', nome: 'Arrancada Explosiva', icone: '💥', kind: 'dash', elemento: 'fogo', cor: 0xff7043, recarga: 6, dist: 220, dano: 20, empurra: 100, invul: 0.25, quebra: true, super: false, descricao: 'Avança empurrando inimigos e quebrando caixotes.' },
  { id: 'bolha', nome: 'Bolha Protetora', icone: '🫧', kind: 'buff', cor: 0x64b5f6, recarga: 10, buff: { tipo: 'escudo', dur: 3 }, super: false, descricao: 'Recebe bem menos dano por 3s.' },
  { id: 'fonte', nome: 'Fonte de Cura', icone: '⛲', kind: 'cura', cor: 0x69f0ae, recarga: 9, cura: 0.25, raio: 150, super: false, descricao: 'Cura você e os amigos por perto.' },
  { id: 'paredao', nome: 'Paredão de Gelo', icone: '🧱', kind: 'muralha', cor: 0xb3e5fc, recarga: 8, duracao: 4, super: false, descricao: 'Levanta uma parede que bloqueia tiros.' },
  { id: 'sumico', nome: 'Sumiço', icone: '🫥', kind: 'buff', cor: 0x9e9e9e, recarga: 10, buff: { tipo: 'invis', dur: 3 }, super: false, descricao: 'Fica invisível por 3s.' },
  // superpoderes
  { id: 'tempestade', nome: 'Tempestade de Raios', icone: '⛈️', kind: 'area', cor: 0xffee58, recarga: 0, dano: 16, raio: 190, distancia: 220, duracao: 3, pulsos: 6, status: { tipo: 'lento', dur: 1.5 }, super: true, descricao: 'Raios caem na área e deixam os inimigos lentos.' },
  { id: 'redemoinho', nome: 'Redemoinho', icone: '🌪️', kind: 'area', cor: 0x80cbc4, recarga: 0, dano: 14, raio: 150, distancia: 0, duracao: 4, pulsos: 8, super: true, descricao: 'Um tornado gira em volta de você.' },
  { id: 'chuva_estrelas', nome: 'Chuva de Estrelas', icone: '🌠', kind: 'area', cor: 0xffd54f, recarga: 0, dano: 20, raio: 170, distancia: 230, duracao: 2.5, pulsos: 5, super: true, descricao: 'Estrelas caem onde você mirar.' },
  { id: 'gigante', nome: 'Fúria do Gigante', icone: '💪', kind: 'buff', cor: 0x8d6e63, recarga: 0, buff: { tipo: 'urso', dur: 8 }, super: true, descricao: 'Fica gigante: mais forte, mais resistente e se cura um pouco.' },
  { id: 'nevasca_super', nome: 'Inverno Eterno', icone: '❄️', kind: 'area', elemento: 'gelo', cor: 0xe1f5fe, recarga: 0, dano: 12, raio: 200, distancia: 200, duracao: 3, pulsos: 6, status: { tipo: 'congelado', dur: 1.2 }, super: true, descricao: 'Congela tudo na área.' },
];

const DESC_KIND: Record<string, string> = {
  projetil: 'Disparo', area: 'Área', dash: 'Movimento', buff: 'Fortalece você', cura: 'Cura', muralha: 'Parede',
};

export const PODERES: Record<string, PoderInfo> = {};
for (const cid of CLASS_IDS) {
  CLASSES[cid].poderes.forEach((p, i) => {
    const id = `${cid}_${i}`;
    PODERES[id] = { ...p, id, super: i === 2, classe: cid, descricao: `${DESC_KIND[p.kind]} do ${CLASSES[cid].nome}` };
  });
}
for (const p of EXTRAS) PODERES[p.id] = p;

export const PODERES_EXTRAS = EXTRAS.map(p => p.id);

export function poderesIniciais(classe: ClassId): [string, string, string] {
  return [`${classe}_0`, `${classe}_1`, `${classe}_2`];
}

/** Distância máxima da mira de um poder (0 = não precisa mirar). */
export function alcanceMira(def: PowerDef): number {
  switch (def.kind) {
    case 'projetil': return def.alcance ?? 400;
    case 'area': return (def.distancia ?? 0) > 0 ? (def.distancia ?? 0) * 1.6 : 0;
    case 'dash': return def.dist ?? 200;
    case 'muralha': return 95;
    default: return 0;
  }
}
