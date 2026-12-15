/**
 * Modo Castelo (plataforma / metroidvania): física, colisão com o mapa de blocos e o mapa do castelo.
 * Coordenadas em pixels; corpos usam (x = centro, y = pés).
 */

export const TILE = 32;
export const SALA_W = 40;
export const SALA_H = 22;

export const FIS = {
  gravidade: 2100,
  quedaMax: 900,
  correr: 250,
  acelChao: 2600,
  acelAr: 1700,
  pulo: 760,
  puloDuplo: 690,
  /** soltar o pulo cedo corta a subida (pulo de altura variável) */
  cortePulo: 0.45,
  /** o corte só vale depois deste tempo de subida (um toque rápido ainda dá um pulinho) */
  puloMinimo: 0.08,
  coyote: 0.1,
  buffer: 0.12,
  dashVel: 900,
  dashTempo: 0.17,
  /** espera entre um dash e o próximo (no ar continua valendo só 1 até encostar no chão) */
  dashRecarga: 0.45,
  deslizeParede: 140,
  paredePuloVx: 330,
  paredePuloVy: 700,
  travaParede: 0.16,
  quique: 560,
  /** mola: lança bem alto */
  mola: 1150,
  /** pisão: desce reto e rápido */
  pisao: 1150,
  /** no gelo o herói demora para acelerar e para frear */
  acelGelo: 520,
  corpoW: 20,
  corpoH: 40,
} as const;

export type Habilidade = 'pulo' | 'dash' | 'parede' | 'pisao';
export const HABILIDADES: Record<Habilidade, { nome: string; icone: string; dica: string; tile: string }> = {
  pulo: { nome: 'Pulo Duplo', icone: '🪽', dica: 'Aperte pular de novo no ar!', tile: 'A' },
  dash: { nome: 'Dash', icone: '💨', dica: 'Aperte dash + uma direção (funciona no ar e quebra cristais 💎)', tile: 'B' },
  parede: { nome: 'Escalar Parede', icone: '🧗', dica: 'Encoste na parede no ar e aperte pular para saltar dela', tile: 'C' },
  pisao: { nome: 'Pisão', icone: '💥', dica: 'No ar, aperte ⬇ para baixo: desce com tudo e quebra chão rachado', tile: 'D' },
};
export const HAB_DO_TILE: Record<string, Habilidade> = { A: 'pulo', B: 'dash', C: 'parede', D: 'pisao' };
export const NUM_HABILIDADES = Object.keys(HABILIDADES).length;

/**
 * Legenda do mapa:
 *  # pedra   = plataforma de madeira (sólida)   - plataforma vazada (só por cima)   ^ espinhos
 *  x parede que quebra (qualquer ataque)   o moeda   H coração extra   c lanterna (checkpoint)
 *  S início   A B C D altares de habilidade   w andarilho   f voador   t atirador   K chefão
 *  ~ lava (cai = perde uma vida)   q tábua que desmorona   V vida extra do time   z serra (vai e volta)   Z serra (sobe e desce)
 *  m mola   g gelo (escorrega)   k cristal (só o Dash quebra)   r chão rachado (só o Pisão quebra)
 *  G portão   u botão (abre os portões da sala)   Y N blocos que piscam (alternam a cada 2s)
 *  P plataforma móvel (vai e volta)   L plataforma móvel (sobe e desce)   E baú secreto (pergunta → 💎)
 *  j saltador (pula atrás do herói)   e espinhento (não dá para pisar em cima)
 *  F parede/chão falso (parece pedra, mas dá para atravessar)   O portal (descobre uma fase secreta / sai dela)
 */
export const SOLIDOS = new Set(['#', '=', 'x', 'q', 'm', 'g', 'k', 'r', 'G']);
/** Tiles que machucam: espinhos tiram 1 coração; lava derruba na hora (custa uma vida do time). */
export const PERIGOSOS = new Set(['^', '~']);
/** Blocos que piscam: Y fica firme nos 2s pares do relógio, N nos ímpares (funcionam como plataforma vazada). */
export const PISCA_S = 2;
export function piscaAtivo(ch: string, relogio: number): boolean {
  const par = Math.floor(relogio / PISCA_S) % 2 === 0;
  return ch === 'Y' ? par : ch === 'N' ? !par : false;
}
/** Plataformas móveis: 3 blocos de largura, vão e voltam 3 blocos para cada lado. */
export const MOVEL = { largura: 3 * 32, amplitude: 96, velAng: 0.8, espessura: 12 } as const;
/** Canto de cima/esquerda da plataforma móvel no instante `relogio` (todos os aparelhos calculam igual). */
export function posMovel(c: { tipo: string; tx: number; ty: number }, relogio: number) {
  const d = Math.sin(relogio * MOVEL.velAng + c.tx * 0.37 + c.ty * 0.11) * MOVEL.amplitude;
  const x = c.tx * 32 + 16 - MOVEL.largura / 2, y = c.ty * 32;
  return c.tipo === 'L' ? { x, y: y + d } : { x: x + d, y };
}
/** Centro da serra no instante `relogio`. */
export function posSerra(c: { tipo: string; tx: number; ty: number }, relogio: number) {
  const d = Math.sin(relogio * 1.3 + c.tx * 0.7) * 96;
  const x = c.tx * 32 + 16, y = c.ty * 32 + 16;
  return c.tipo === 'Z' ? { x, y: y + d } : { x: x + d, y };
}
/** Loja do mapa de fases: cada herói gasta as próprias moedas. */
export const LOJA_CASTELO = {
  coracao: { nome: 'Coração extra', icone: '❤️', preco: 30, max: 3, descricao: '+1 coração para você, até o fim da aventura' },
  vida: { nome: 'Vida do time', icone: '💖', preco: 40, max: 99, descricao: '+1 vida para o time inteiro' },
  ultimate: { nome: 'Ultimate pronta', icone: '⚡', preco: 25, max: 99, descricao: 'Enche a sua ultimate agora' },
  coroa: { nome: 'Coroa de herói', icone: '👑', preco: 60, max: 1, descricao: 'Uma coroa dourada na cabeça do seu herói' },
} as const;
export type ItemLoja = keyof typeof LOJA_CASTELO;
/** Moedas que cada herói ganha quando alguém abre um baú secreto. */
export const MOEDAS_TESOURO = 15;

/** Segundos que o portão fica aberto depois que soltam o botão. */
export const PORTAO_ABERTO_S = 4;
/** Sala (cx,cy) de um bloco. */
export const salaDoTile = (tx: number, ty: number) => `${Math.floor(tx / SALA_W)},${Math.floor(ty / SALA_H)}`;

type Sala = string[][];

function novaSala(): Sala {
  return Array.from({ length: SALA_H }, () => Array.from({ length: SALA_W }, () => ' '));
}
function r(s: Sala, x1: number, y1: number, x2: number, y2: number, c: string) {
  for (let y = y1; y <= y2; y++) for (let x = x1; x <= x2; x++) s[y][x] = c;
}
function p(s: Sala, x: number, y: number, c: string) { s[y][x] = c; }
function linha(s: Sala, y: number, xs: number[], c: string) { for (const x of xs) s[y][x] = c; }
/** Paredes de 2 blocos em volta da sala, com aberturas. */
function bordas(s: Sala, abre: { esq?: [number, number]; dir?: [number, number]; cima?: [number, number]; baixo?: [number, number] }) {
  r(s, 0, 0, 1, SALA_H - 1, '#'); r(s, SALA_W - 2, 0, SALA_W - 1, SALA_H - 1, '#');
  r(s, 0, 0, SALA_W - 1, 1, '#'); r(s, 0, SALA_H - 2, SALA_W - 1, SALA_H - 1, '#');
  if (abre.esq) r(s, 0, abre.esq[0], 1, abre.esq[1], ' ');
  if (abre.dir) r(s, SALA_W - 2, abre.dir[0], SALA_W - 1, abre.dir[1], ' ');
  if (abre.cima) r(s, abre.cima[0], 0, abre.cima[1], 1, ' ');
  if (abre.baixo) r(s, abre.baixo[0], SALA_H - 2, abre.baixo[1], SALA_H - 1, ' ');
}

// ------------------------------------------------------------------ salas
/** Entrada: aprender a andar, pular e pegar moedas. */
function entrada() {
  const s = novaSala();
  bordas(s, { dir: [16, 19], baixo: [2, 2] });
  // chão falso no cantinho da esquerda: quem explorar cai na passagem secreta
  r(s, 2, 20, 2, 21, 'F');
  p(s, 4, 19, 'S'); p(s, 7, 19, 'c'); p(s, 17, 19, 'j');
  r(s, 10, 16, 14, 16, '-'); linha(s, 15, [10, 12, 14], 'o');
  linha(s, 13, [17, 18, 19], 'o');
  r(s, 22, 20, 24, 20, '^'); linha(s, 16, [22, 23, 24], 'o');
  r(s, 27, 15, 31, 15, '='); linha(s, 14, [28, 29, 30], 'o');
  p(s, 33, 19, 'w');
  return s;
}

/** Salão: plataformas, inimigos, uma vida extra lá no alto (Pulo Duplo, na volta) e um cofre que só o Pisão abre. */
function salao() {
  const s = novaSala();
  bordas(s, { esq: [16, 19], dir: [16, 19] });
  p(s, 4, 19, 'c');
  r(s, 6, 17, 11, 17, '-'); r(s, 10, 14, 14, 14, 'q');
  r(s, 17, 9, 24, 9, '='); p(s, 21, 8, 'V'); linha(s, 7, [18, 19, 23, 24], 'o');
  r(s, 27, 16, 29, 16, '='); linha(s, 15, [27, 28, 29], 'o');
  p(s, 15, 19, 'w'); p(s, 24, 19, 'w'); p(s, 31, 10, 'f'); p(s, 9, 19, 'e');
  // cofre secreto: o teto rachado só cede com o Pisão (fase 4)
  r(s, 31, 17, 36, 19, '#'); r(s, 32, 18, 35, 19, ' '); r(s, 33, 17, 34, 17, 'r'); p(s, 32, 19, 'E');
  linha(s, 14, [33, 34], 'o');
  return s;
}

/** Poço: cruzamento. Buraco para a cripta, saída alta para a ponte (só com Pulo Duplo) e uma chaminé secreta (Escalar Parede). */
function poco() {
  const s = novaSala();
  bordas(s, { esq: [16, 19], dir: [8, 11], baixo: [18, 21] });
  r(s, 2, 0, 3, 11, '#'); r(s, 8, 0, 9, 11, '#'); linha(s, 9, [5, 6], 'o');
  // tesouro no alto da chaminé: só subindo pelas paredes (fase 3)
  r(s, 4, 4, 5, 4, '='); p(s, 4, 3, 'E');
  r(s, 10, 17, 14, 17, '-'); r(s, 2, 14, 9, 14, '-');
  r(s, 26, 17, 31, 17, '-'); r(s, 32, 12, 37, 12, '='); linha(s, 11, [33, 35], 'o');
  p(s, 13, 19, 'c'); p(s, 21, 8, 'f'); linha(s, 15, [19, 20], 'o');
  return s;
}

/** Cripta: lá embaixo. Altar do Pulo Duplo, espinhos, uma parede secreta com coração e uma câmara de cristal (Dash). */
function cripta() {
  const s = novaSala();
  bordas(s, { cima: [18, 21] });
  r(s, 16, 3, 23, 3, '-'); r(s, 20, 5, 25, 5, '-'); r(s, 15, 8, 20, 8, '-');
  r(s, 22, 11, 27, 11, '-'); r(s, 15, 14, 20, 14, '-'); r(s, 22, 17, 27, 17, '-');
  r(s, 10, 19, 12, 19, '^'); linha(s, 16, [10, 12], 'o');
  p(s, 34, 19, 'A'); p(s, 30, 19, 'c'); p(s, 25, 19, 'w'); p(s, 20, 19, 'j');
  r(s, 2, 14, 6, 19, '#'); r(s, 2, 15, 5, 18, ' '); p(s, 6, 17, 'x'); p(s, 6, 18, 'x'); p(s, 3, 18, 'H');
  r(s, 33, 11, 36, 11, '='); p(s, 35, 10, 't'); p(s, 29, 14, 'Z');
  // câmara de cristal: só o Dash (fase 2) quebra a entrada
  r(s, 2, 2, 9, 8, '#'); r(s, 3, 4, 8, 7, ' '); r(s, 9, 6, 9, 7, 'k'); p(s, 4, 7, 'E');
  r(s, 10, 8, 11, 8, '=');
  return s;
}

/** Ponte: buraco largo de espinhos com uma tábua que desmorona no meio e uma serra passando por cima. */
function ponte() {
  const s = novaSala();
  bordas(s, { esq: [8, 11], dir: [8, 11] });
  r(s, 2, 0, 37, 3, '#'); r(s, 2, 12, 37, 21, '#');
  r(s, 12, 12, 23, 13, ' '); r(s, 12, 14, 23, 14, '^');
  r(s, 16, 11, 18, 11, 'q'); p(s, 17, 6, 'z');
  p(s, 4, 11, 'c'); linha(s, 9, [14, 20, 21], 'o'); p(s, 29, 11, 'w');
  linha(s, 10, [31, 32, 33], 'o'); p(s, 35, 5, 'f');
  return s;
}

/**
 * Escadaria: subida até o chefão por cima de um mar de espinhos.
 * Degraus largos, vãos de no máximo 2 blocos e subidas curtas; a entrada do chefão é uma escadinha de tábuas vazadas.
 */
function escadaria() {
  const s = novaSala();
  bordas(s, { esq: [8, 11], cima: [30, 35] });
  r(s, 2, 12, 6, 12, '='); p(s, 4, 11, 'c');
  r(s, 2, 19, 37, 19, '^');
  r(s, 9, 11, 13, 11, '='); r(s, 16, 9, 20, 9, '='); r(s, 23, 7, 27, 7, '='); r(s, 29, 5, 36, 5, '=');
  r(s, 30, 2, 35, 2, '-');
  p(s, 19, 3, 'f'); linha(s, 8, [17, 18, 19], 'o'); linha(s, 6, [24, 25, 26], 'o'); linha(s, 4, [31, 34], 'o');
  return s;
}

/** Passagem secreta embaixo da entrada: cai pelo chão falso, junta moedas e acha o portal da fase secreta. */
function passagemSecreta() {
  const s = novaSala();
  bordas(s, { cima: [2, 2] });
  for (let y = 4; y <= 16; y += 3) p(s, 2, y, 'o');
  r(s, 2, 20, 37, 20, '#');
  linha(s, 18, [8, 11, 14, 17, 20, 23, 26, 29], 'o');
  r(s, 12, 16, 16, 16, '-'); r(s, 22, 14, 26, 14, '-'); linha(s, 13, [23, 24, 25], 'o');
  p(s, 36, 19, 'O'); p(s, 30, 19, 'j');
  return s;
}

/** Sala do chefão (entra por baixo, vindo da escadaria). */
function salaChefe() {
  const s = novaSala();
  bordas(s, { baixo: [30, 35] });
  r(s, 30, 21, 35, 21, '-'); p(s, 33, 20, 'c');
  r(s, 9, 15, 14, 15, '-'); r(s, 25, 15, 30, 15, '-'); r(s, 17, 11, 22, 11, '-');
  p(s, 10, 19, 'K');
  return s;
}

// ------------------------------------------------------------------ fase 2: Minas de Cristal (5 salas em linha)
function minaEntrada() {
  const s = novaSala();
  bordas(s, { dir: [16, 19] });
  p(s, 4, 19, 'S'); p(s, 6, 19, 'c');
  r(s, 14, 20, 18, 20, '^'); linha(s, 15, [14, 16, 18], 'o');
  r(s, 22, 16, 26, 16, '-'); linha(s, 12, [23, 24, 25], 'o'); linha(s, 15, [23, 25], 'o');
  p(s, 29, 19, 'w'); p(s, 20, 10, 'f'); p(s, 10, 19, 'j');
  // cofre secreto: só o Pisão (fase 4) quebra o teto rachado
  r(s, 32, 17, 36, 19, '#'); r(s, 33, 18, 35, 19, ' '); r(s, 34, 17, 35, 17, 'r'); p(s, 33, 19, 'E');
  return s;
}
/** Fenda: subida por tábuas (algumas desmoronam) até o altar do Dash. */
function minaFenda() {
  const s = novaSala();
  bordas(s, { esq: [16, 19], dir: [4, 7] });
  r(s, 29, 17, 33, 17, '-'); r(s, 34, 14, 37, 14, 'q'); r(s, 29, 11, 33, 11, '-'); r(s, 34, 8, 37, 8, '=');
  p(s, 35, 7, 'B'); linha(s, 13, [35, 36], 'o'); linha(s, 10, [30, 31], 'o'); p(s, 31, 14, 'z');
  r(s, 8, 16, 12, 16, '='); r(s, 16, 13, 20, 13, '='); p(s, 18, 12, 't');
  p(s, 25, 19, 'w'); p(s, 4, 19, 'c'); p(s, 14, 8, 'H'); p(s, 14, 19, 'e');
  r(s, 12, 9, 15, 9, '-');
  return s;
}
/** Lago de lava: plataformas soltas e um vão que pede Dash. */
function minaLago() {
  const s = novaSala();
  bordas(s, { esq: [4, 7], dir: [4, 7] });
  r(s, 2, 19, 37, 19, '~');
  // túnel de teto baixo sobre o vão: o pulo duplo bate no teto, só o Dash atravessa
  r(s, 13, 2, 19, 7, '#');
  r(s, 2, 8, 6, 8, '='); r(s, 9, 10, 12, 10, '='); r(s, 20, 10, 22, 10, '='); r(s, 28, 11, 30, 11, '='); r(s, 34, 8, 37, 8, '=');
  p(s, 3, 7, 'c'); linha(s, 9, [15, 16, 17], 'o'); p(s, 25, 5, 'f'); p(s, 8, 4, 'f'); p(s, 29, 10, 't');
  return s;
}
/** Galeria: descida com paredes para quebrar e uma chaminé alta (Escalar Parede, fase 3) com um tesouro. */
function minaGaleria() {
  const s = novaSala();
  bordas(s, { esq: [4, 7], dir: [16, 19] });
  r(s, 2, 8, 9, 8, '='); r(s, 12, 11, 17, 11, '-'); r(s, 20, 14, 25, 14, '-'); r(s, 8, 15, 12, 15, 'q');
  p(s, 5, 4, 'V'); p(s, 19, 16, 'Z');
  r(s, 28, 16, 28, 19, 'x'); r(s, 28, 2, 28, 15, '#');
  p(s, 3, 7, 'c'); p(s, 18, 19, 'w'); p(s, 22, 13, 'w'); linha(s, 10, [10, 11], 'o'); p(s, 24, 19, 'j');
  linha(s, 18, [31, 33, 35], 'o'); p(s, 35, 19, 'c');
  r(s, 32, 4, 32, 15, '#'); r(s, 29, 6, 31, 6, '-'); p(s, 30, 5, 'E');
  return s;
}
function minaChefe() {
  const s = novaSala();
  bordas(s, { esq: [16, 19] });
  r(s, 8, 15, 13, 15, '-'); r(s, 26, 15, 31, 15, '-'); r(s, 16, 11, 23, 11, '-');
  p(s, 4, 19, 'c'); p(s, 30, 19, 'K');
  return s;
}

// ------------------------------------------------------------------ fase 3: Torre das Nuvens (4 salas empilhadas)
function torreBase() {
  const s = novaSala();
  bordas(s, { cima: [30, 35] });
  p(s, 4, 19, 'S'); p(s, 6, 19, 'c');
  r(s, 8, 17, 12, 17, '-'); r(s, 15, 14, 19, 14, 'q'); r(s, 22, 11, 26, 11, '-'); r(s, 29, 7, 33, 7, 'q'); r(s, 29, 3, 36, 3, '-');
  p(s, 20, 17, 'z');
  linha(s, 13, [16, 18], 'o'); linha(s, 10, [23, 25], 'o'); p(s, 29, 19, 'w'); p(s, 20, 6, 'f'); p(s, 17, 19, 'j');
  // parede falsa no canto da direita: atrás dela, o portal da fase secreta
  r(s, 33, 15, 37, 19, '#'); r(s, 34, 16, 37, 19, ' '); r(s, 33, 18, 33, 19, 'F'); p(s, 36, 19, 'O'); linha(s, 17, [35], 'o');
  // cofre secreto: só o Pisão (fase 4) quebra o teto rachado
  r(s, 24, 17, 28, 19, '#'); r(s, 25, 18, 27, 19, ' '); r(s, 26, 17, 27, 17, 'r'); p(s, 25, 19, 'E');
  // molas: atalho divertido até as tábuas do alto
  p(s, 13, 19, 'm');
  return s;
}
function torreParede() {
  const s = novaSala();
  bordas(s, { cima: [2, 5], baixo: [30, 35] });
  r(s, 30, 21, 35, 21, '-');
  r(s, 24, 18, 28, 18, '-'); r(s, 17, 15, 21, 15, '-'); r(s, 2, 13, 14, 13, '-');
  r(s, 6, 0, 7, 10, '#'); // pilar: a chaminé fica entre ele e a parede da esquerda
  r(s, 8, 19, 22, 19, '^');
  p(s, 26, 17, 'c'); p(s, 9, 12, 'w'); p(s, 25, 8, 'f'); p(s, 24, 17, 'e'); p(s, 19, 14, 't'); p(s, 12, 12, 'C'); linha(s, 9, [3, 4], 'o'); linha(s, 5, [3, 4], 'o');
  return s;
}
function torreVento() {
  const s = novaSala();
  bordas(s, { baixo: [2, 5], cima: [34, 37] });
  r(s, 6, 13, 7, 21, '#');
  r(s, 2, 11, 9, 11, '-'); p(s, 4, 10, 'c');
  r(s, 8, 19, 37, 19, '~');
  r(s, 13, 10, 15, 10, '='); r(s, 22, 9, 24, 9, '='); r(s, 30, 7, 32, 7, '=');
  p(s, 27, 11, 'Z'); r(s, 34, 4, 37, 4, '-');
  linha(s, 7, [18, 19, 20], 'o'); p(s, 19, 4, 'f'); p(s, 27, 4, 'f'); p(s, 31, 6, 't'); p(s, 23, 4, 'H');
  return s;
}
function torreTopo() {
  const s = novaSala();
  bordas(s, { baixo: [34, 37] });
  r(s, 34, 20, 37, 20, '-');
  r(s, 8, 15, 13, 15, '-'); r(s, 24, 15, 29, 15, '-'); r(s, 15, 11, 22, 11, '-');
  p(s, 36, 19, 'c'); p(s, 12, 19, 'K');
  return s;
}

// ------------------------------------------------------------------ fase 4: Picos Gelados (gelo, molas, plataformas que se mexem, botões e o Pisão)
/** Entrada: chão de gelo e a primeira mola. */
function geloEntrada() {
  const s = novaSala();
  bordas(s, { dir: [16, 19] });
  p(s, 4, 19, 'S'); p(s, 6, 19, 'c');
  r(s, 10, 20, 30, 20, 'g');
  p(s, 20, 19, 'm'); linha(s, 9, [19, 20, 21], 'o'); linha(s, 6, [20], 'o');
  r(s, 25, 15, 29, 15, '-'); linha(s, 14, [26, 28], 'o');
  p(s, 33, 19, 'w'); p(s, 14, 10, 'f'); p(s, 28, 19, 'j');
  return s;
}
/** Escorregador: gelo, um buraco de espinhos e uma mola que leva até a saída do alto. */
function geloEscorrega() {
  const s = novaSala();
  bordas(s, { esq: [16, 19], dir: [4, 7] });
  r(s, 2, 20, 37, 20, 'g'); r(s, 15, 20, 18, 20, '^');
  p(s, 24, 19, 'm'); linha(s, 15, [24], 'o'); linha(s, 12, [24], 'o');
  r(s, 26, 11, 31, 11, '='); r(s, 33, 8, 37, 8, '='); linha(s, 10, [27, 29], 'o');
  p(s, 8, 19, 'w'); p(s, 31, 19, 'w'); p(s, 20, 9, 'f'); p(s, 4, 19, 'c'); p(s, 11, 19, 'e');
  return s;
}
/** Ponte de gelo: plataformas que se mexem e blocos que piscam por cima dos espinhos. */
function geloPonte() {
  const s = novaSala();
  bordas(s, { esq: [4, 7], dir: [4, 7] });
  r(s, 2, 8, 6, 8, '='); p(s, 4, 7, 'c');
  r(s, 2, 19, 37, 19, '^');
  p(s, 10, 9, 'P');
  r(s, 16, 9, 17, 9, 'Y'); r(s, 20, 8, 21, 8, 'N');
  p(s, 26, 9, 'P');
  r(s, 31, 8, 37, 8, '='); p(s, 34, 7, 'c');
  linha(s, 6, [16, 17], 'o'); linha(s, 5, [20, 21], 'o'); p(s, 18, 3, 'f');
  return s;
}
/** Salão do altar: um botão abre o portão do Pisão; o chão rachado leva para baixo. */
function geloAltar() {
  const s = novaSala();
  bordas(s, { esq: [4, 7], baixo: [18, 21] });
  r(s, 2, 8, 8, 8, '='); p(s, 4, 7, 'c');
  r(s, 18, 20, 21, 20, 'r');
  p(s, 12, 19, 'u');
  r(s, 28, 2, 28, 15, '#'); r(s, 28, 16, 28, 19, 'G');
  p(s, 31, 19, 'u'); p(s, 34, 19, 'D'); linha(s, 16, [33, 35], 'o');
  r(s, 22, 13, 26, 13, '='); p(s, 24, 12, 't'); p(s, 23, 19, 'w');
  linha(s, 18, [19, 20], 'o');
  return s;
}
/** Queda gelada: cai pelo chão quebrado, escorrega e cruza os blocos que piscam. Uma mola leva a um tesouro (com Dash). */
function geloQueda() {
  const s = novaSala();
  bordas(s, { cima: [18, 21], dir: [16, 19] });
  r(s, 15, 12, 23, 12, 'g'); p(s, 14, 12, 'm');
  r(s, 2, 19, 33, 19, '^');
  r(s, 26, 13, 27, 13, 'N'); r(s, 30, 14, 31, 14, 'Y');
  r(s, 3, 5, 6, 5, '='); p(s, 4, 4, 'E');
  p(s, 36, 19, 'c'); p(s, 20, 11, 'w'); p(s, 28, 6, 'f'); p(s, 17, 11, 'j');
  linha(s, 10, [26, 27], 'o'); linha(s, 11, [30, 31], 'o');
  return s;
}
function geloChefe() {
  const s = novaSala();
  bordas(s, { esq: [16, 19] });
  r(s, 8, 15, 13, 15, '-'); r(s, 26, 15, 31, 15, '-'); r(s, 16, 11, 23, 11, '-');
  p(s, 4, 19, 'c'); p(s, 30, 19, 'K');
  return s;
}

// ------------------------------------------------------------------ fases secretas
/** Cofre do Rei (achada na passagem secreta da fase 1): sem habilidades, cheia de moedas. */
function cofreEntrada() {
  const s = novaSala();
  bordas(s, { dir: [16, 19] });
  p(s, 4, 19, 'S'); p(s, 6, 19, 'c');
  r(s, 10, 20, 12, 20, '^'); linha(s, 16, [10, 11, 12], 'o');
  r(s, 15, 16, 19, 16, 'q'); linha(s, 15, [15, 16, 17, 18, 19], 'o');
  r(s, 22, 13, 26, 13, '='); linha(s, 12, [22, 23, 24, 25, 26], 'o'); p(s, 24, 17, 'z');
  r(s, 28, 20, 29, 20, '^'); linha(s, 17, [28, 29], 'o');
  p(s, 34, 19, 'e'); p(s, 18, 8, 'f'); linha(s, 18, [33, 35], 'o');
  return s;
}
function cofreTesouro() {
  const s = novaSala();
  bordas(s, { esq: [16, 19] });
  p(s, 4, 19, 'c');
  r(s, 7, 17, 11, 17, '-'); r(s, 13, 14, 17, 14, '-'); r(s, 19, 11, 23, 11, '-'); r(s, 25, 8, 33, 8, '=');
  for (const [x, y] of [[8, 16], [10, 16], [14, 13], [16, 13], [20, 10], [22, 10]]) p(s, x, y, 'o');
  linha(s, 7, [26, 27, 28], 'o'); p(s, 31, 7, 'O');
  p(s, 35, 19, 'E'); linha(s, 18, [14, 17, 20, 23, 26, 29, 32], 'o'); p(s, 21, 19, 'j'); p(s, 28, 19, 'w');
  return s;
}
/** Jardim nas Nuvens (achada atrás da parede falsa da fase 3): molas, plataformas que se mexem e blocos que piscam. */
function nuvemEntrada() {
  const s = novaSala();
  bordas(s, { dir: [4, 7] });
  p(s, 4, 19, 'S'); p(s, 6, 19, 'c');
  r(s, 11, 20, 33, 20, '^');
  p(s, 9, 19, 'm'); linha(s, 12, [9], 'o'); linha(s, 9, [10], 'o');
  r(s, 12, 10, 16, 10, '='); linha(s, 9, [13, 14, 15], 'o');
  p(s, 21, 10, 'P'); linha(s, 7, [20, 21, 22], 'o');
  r(s, 27, 9, 28, 9, 'Y'); r(s, 30, 8, 31, 8, 'N');
  // quem cair no cantinho depois dos espinhos sobe pelas tábuas até a saída
  r(s, 34, 8, 37, 8, '-'); r(s, 34, 14, 37, 14, '-');
  p(s, 18, 5, 'f'); p(s, 14, 9, 'j');
  return s;
}
function nuvemJardim() {
  const s = novaSala();
  bordas(s, { esq: [4, 7] });
  r(s, 2, 8, 6, 8, '='); p(s, 4, 7, 'c');
  r(s, 9, 11, 14, 11, '-'); r(s, 17, 14, 22, 14, '-'); r(s, 25, 17, 30, 17, '-');
  linha(s, 10, [10, 12, 14], 'o'); linha(s, 13, [18, 20, 22], 'o'); linha(s, 16, [26, 28, 30], 'o');
  p(s, 20, 13, 'E'); p(s, 35, 19, 'O'); p(s, 12, 4, 'f'); p(s, 28, 6, 'f'); p(s, 33, 19, 't'); p(s, 22, 19, 'j');
  return s;
}

type DefSala = { cx: number; cy: number; f: () => Sala };
/** Um tipo de monstro numa fase (visual e nome). */
export interface MonstroFase { sprite: string; tint?: number; nome: string }
export type TipoMonstro = 'w' | 'f' | 't' | 'j' | 'e';
/** Jeito de lutar de cada chefão (ataques próprios). */
export type PadraoChefe = 'guardiao' | 'golem' | 'ventos' | 'sombras';
export interface FaseCastelo {
  nome: string;
  tema: 'castelo' | 'mina' | 'torre' | 'gelo';
  /** ícone e posição no mapa de fases (em % da tela) */
  icone: string; mapa: { x: number; y: number };
  /** tamanho em salas */
  w: number; h: number;
  salas: DefSala[];
  salaChefe: { cx: number; cy: number };
  chefe: { nome: string; sprite: string; tint: number; vidaMult: number; padrao: PadraoChefe; descricao: string };
  /** monstros desta fase (cada tipo pode ter variações; a sala escolhe uma) */
  monstros: Partial<Record<TipoMonstro, MonstroFase[]>>;
  /** fase secreta: aparece no mapa só depois que alguém acha o portal dela na fase `de` */
  secreta?: { de: number; dica: string };
}

export const FASES_CASTELO: FaseCastelo[] = [
  {
    nome: 'Castelo do Saber', tema: 'castelo', icone: '🏰', mapa: { x: 14, y: 70 }, w: 5, h: 3,
    salas: [
      { cx: 0, cy: 1, f: entrada }, { cx: 0, cy: 2, f: passagemSecreta }, { cx: 1, cy: 1, f: salao }, { cx: 2, cy: 1, f: poco }, { cx: 2, cy: 2, f: cripta },
      { cx: 3, cy: 1, f: ponte }, { cx: 4, cy: 1, f: escadaria }, { cx: 4, cy: 0, f: salaChefe },
    ],
    salaChefe: { cx: 4, cy: 0 },
    chefe: { nome: 'Guardião do Portão', sprite: 'ogre', tint: 0xffffff, vidaMult: 1, padrao: 'guardiao', descricao: 'Dá investidas e faz o chão tremer' },
    monstros: {
      w: [{ sprite: 'goblin', nome: 'Goblin' }, { sprite: 'skelet', nome: 'Esqueleto' }],
      f: [{ sprite: 'imp', nome: 'Diabinho' }],
      t: [{ sprite: 'orc_shaman', nome: 'Xamã Orc' }],
      j: [{ sprite: 'pumpkin_dude', nome: 'Abóbora Saltitante' }],
      e: [{ sprite: 'masked_orc', nome: 'Orc de Espinhos' }],
    },
  },
  {
    nome: 'Minas de Cristal', tema: 'mina', icone: '⛏️', mapa: { x: 38, y: 40 }, w: 5, h: 1,
    salas: [{ cx: 0, cy: 0, f: minaEntrada }, { cx: 1, cy: 0, f: minaFenda }, { cx: 2, cy: 0, f: minaLago }, { cx: 3, cy: 0, f: minaGaleria }, { cx: 4, cy: 0, f: minaChefe }],
    salaChefe: { cx: 4, cy: 0 },
    chefe: { nome: 'Golem de Cristal', sprite: 'big_zombie', tint: 0x9be7ff, vidaMult: 1.35, padrao: 'golem', descricao: 'Joga cristais e faz chover estalactites' },
    monstros: {
      w: [{ sprite: 'muddy', nome: 'Lama Viva' }, { sprite: 'swampy', nome: 'Gosma do Pântano' }],
      f: [{ sprite: 'imp', tint: 0x80deea, nome: 'Morcego de Cristal' }],
      t: [{ sprite: 'dwarf_m', tint: 0xb0bec5, nome: 'Anão Minerador' }],
      j: [{ sprite: 'tiny_slug', tint: 0x80deea, nome: 'Lesma Pulante' }],
      e: [{ sprite: 'slug', tint: 0xce93d8, nome: 'Lesma de Cristal' }],
    },
  },
  {
    nome: 'Torre das Nuvens', tema: 'torre', icone: '🗼', mapa: { x: 62, y: 66 }, w: 1, h: 4,
    salas: [{ cx: 0, cy: 3, f: torreBase }, { cx: 0, cy: 2, f: torreParede }, { cx: 0, cy: 1, f: torreVento }, { cx: 0, cy: 0, f: torreTopo }],
    salaChefe: { cx: 0, cy: 0 },
    chefe: { nome: 'Senhor dos Ventos', sprite: 'angel', tint: 0xd6f4ff, vidaMult: 1.6, padrao: 'ventos', descricao: 'Voa, sopra ventania e dá rasantes' },
    monstros: {
      w: [{ sprite: 'chort', nome: 'Chifrudo' }, { sprite: 'wogol', nome: 'Wogol' }],
      f: [{ sprite: 'imp', tint: 0xb3e5fc, nome: 'Diabinho do Vento' }],
      t: [{ sprite: 'doc', nome: 'Doutor Corvo' }],
      j: [{ sprite: 'tiny_zombie', nome: 'Zumbi Saltador' }],
      e: [{ sprite: 'orc_warrior', nome: 'Guerreiro Blindado' }],
    },
  },
  {
    nome: 'Picos Gelados', tema: 'gelo', icone: '🏔️', mapa: { x: 86, y: 34 }, w: 5, h: 2,
    salas: [
      { cx: 0, cy: 0, f: geloEntrada }, { cx: 1, cy: 0, f: geloEscorrega }, { cx: 2, cy: 0, f: geloPonte }, { cx: 3, cy: 0, f: geloAltar },
      { cx: 3, cy: 1, f: geloQueda }, { cx: 4, cy: 1, f: geloChefe },
    ],
    salaChefe: { cx: 4, cy: 1 },
    chefe: { nome: 'Lorde das Sombras', sprite: 'necromancer', tint: 0xffffff, vidaMult: 1.9, padrao: 'sombras', descricao: 'Some e aparece, solta anéis de sombra e orbes que perseguem' },
    monstros: {
      w: [{ sprite: 'ice_zombie', nome: 'Zumbi de Gelo' }, { sprite: 'skelet', tint: 0x9be7ff, nome: 'Esqueleto Gelado' }],
      f: [{ sprite: 'imp', tint: 0xb39ddb, nome: 'Diabinho Sombrio' }],
      t: [{ sprite: 'orc_shaman', tint: 0x80deea, nome: 'Xamã do Gelo' }],
      j: [{ sprite: 'zombie', tint: 0xb3e5fc, nome: 'Zumbi das Neves' }],
      e: [{ sprite: 'masked_orc', tint: 0x90caf9, nome: 'Orc Congelado' }],
    },
  },
  {
    nome: 'Cofre do Rei', tema: 'castelo', icone: '👑', mapa: { x: 12, y: 24 }, w: 2, h: 1,
    salas: [{ cx: 0, cy: 0, f: cofreEntrada }, { cx: 1, cy: 0, f: cofreTesouro }],
    salaChefe: { cx: -1, cy: -1 },
    chefe: { nome: '', sprite: '', tint: 0xffffff, vidaMult: 1, padrao: 'guardiao', descricao: '' },
    monstros: {
      w: [{ sprite: 'goblin', tint: 0xffd54f, nome: 'Goblin Dourado' }],
      f: [{ sprite: 'imp', tint: 0xffe082, nome: 'Diabinho Dourado' }],
      j: [{ sprite: 'pumpkin_dude', tint: 0xffd54f, nome: 'Abóbora de Ouro' }],
      e: [{ sprite: 'masked_orc', tint: 0xffd54f, nome: 'Guarda do Cofre' }],
    },
    secreta: { de: 1, dica: 'Uma passagem escondida no Castelo do Saber leva até aqui' },
  },
  {
    nome: 'Jardim nas Nuvens', tema: 'torre', icone: '🌈', mapa: { x: 78, y: 86 }, w: 2, h: 1,
    salas: [{ cx: 0, cy: 0, f: nuvemEntrada }, { cx: 1, cy: 0, f: nuvemJardim }],
    salaChefe: { cx: -1, cy: -1 },
    chefe: { nome: '', sprite: '', tint: 0xffffff, vidaMult: 1, padrao: 'ventos', descricao: '' },
    monstros: {
      w: [{ sprite: 'wogol', tint: 0xf8bbd0, nome: 'Wogol Rosado' }],
      f: [{ sprite: 'imp', tint: 0xf8bbd0, nome: 'Diabinho Algodão-Doce' }],
      t: [{ sprite: 'doc', tint: 0xb3e5fc, nome: 'Corvo das Nuvens' }],
      j: [{ sprite: 'tiny_slug', tint: 0xf8bbd0, nome: 'Lesma Saltitante' }],
    },
    secreta: { de: 3, dica: 'Uma parede da Torre das Nuvens não é o que parece…' },
  },
];
/** Fases da aventura (as secretas ficam depois delas na lista e não contam aqui). */
export const NUM_FASES_CASTELO = FASES_CASTELO.filter(f => !f.secreta).length;
export const NUM_FASES_TOTAL = FASES_CASTELO.length;
/** Número da fase secreta achada a partir da fase `n` (ou 0). */
export const faseSecretaDe = (n: number) => FASES_CASTELO.findIndex(f => f.secreta?.de === n) + 1;
/** Monstro (visual e nome) do tipo `tipo` na fase, para o bloco (tx, ty). */
export function monstroDa(fase: FaseCastelo, tipo: TipoMonstro, tx: number, ty: number): MonstroFase {
  const lista = fase.monstros[tipo] ?? fase.monstros.w ?? [{ sprite: 'goblin', nome: 'Goblin' }];
  return lista[Math.abs(Math.floor(tx / SALA_W) * 3 + Math.floor(ty / SALA_H) + tx * 7) % lista.length];
}

export interface NivelCastelo {
  /** 1..NUM_FASES_TOTAL (as secretas vêm depois das normais) */
  numero: number;
  fase: FaseCastelo;
  /** largura/altura em blocos */
  w: number;
  h: number;
  grade: string[];
  inicio: { x: number; y: number };
  /** inimigos e objetos especiais (em blocos) */
  coisas: { tipo: string; tx: number; ty: number }[];
  /** quantos baús secretos (💎) a fase tem */
  segredos: number;
}

const cache = new Map<number, NivelCastelo>();
export function montarCastelo(numero = 1): NivelCastelo {
  const n = Math.max(1, Math.min(FASES_CASTELO.length, Math.floor(numero) || 1));
  const pronto = cache.get(n);
  if (pronto) return pronto;
  const fase = FASES_CASTELO[n - 1];
  const w = fase.w * SALA_W, h = fase.h * SALA_H;
  const g = Array.from({ length: h }, () => Array.from({ length: w }, () => '#'));
  for (const sala of fase.salas) {
    const s = sala.f();
    for (let y = 0; y < SALA_H; y++) for (let x = 0; x < SALA_W; x++) g[sala.cy * SALA_H + y][sala.cx * SALA_W + x] = s[y][x];
  }
  const coisas: NivelCastelo['coisas'] = [];
  let inicio = { x: TILE * 2, y: TILE * 2 };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = g[y][x];
      if (c === 'S') { inicio = { x: x * TILE + TILE / 2, y: (y + 1) * TILE }; g[y][x] = ' '; }
      else if ('wftjeKzZPL'.includes(c)) { coisas.push({ tipo: c, tx: x, ty: y }); g[y][x] = ' '; }
    }
  }
  let segredos = 0;
  for (const l of g) for (const c of l) if (c === 'E') segredos++;
  const nivel: NivelCastelo = { numero: n, fase, w, h, grade: g.map(l => l.join('')), inicio, coisas, segredos };
  cache.set(n, nivel);
  return nivel;
}

export const chaveTile = (tx: number, ty: number) => `${tx},${ty}`;
/** Baú secreto já aberto nesta aventura (vale para sempre, mesmo jogando a fase de novo). */
export const chaveSegredo = (fase: number, tx: number, ty: number) => `${fase}:${tx},${ty}`;

export function tileEm(n: NivelCastelo, tx: number, ty: number): string {
  if (ty < 0 || ty >= n.h || tx < 0 || tx >= n.w) return '#';
  return n.grade[ty][tx];
}

/** Tile efetivo considerando o que já foi pego/quebrado. */
export function tileAtual(n: NivelCastelo, removidos: { has(k: string): boolean }, tx: number, ty: number): string {
  const c = tileEm(n, tx, ty);
  if ((c === 'o' || c === 'H' || c === 'x' || c === 'V' || c === 'k' || c === 'r') && removidos.has(chaveTile(tx, ty))) return ' ';
  return c;
}

export interface Corpo { x: number; y: number; w: number; h: number; vx: number; vy: number }
export interface Contatos { chao: boolean; teto: boolean; parede: -1 | 0 | 1 }

/**
 * Move um corpo com colisão contra os blocos (eixo X e depois Y, em passos pequenos).
 * `vazada` = plataformas que só seguram por cima; `atravessarVazada` = descendo por elas.
 */
export function moverCorpo(c: Corpo, dt: number, solido: (tx: number, ty: number) => boolean, vazada: (tx: number, ty: number) => boolean, atravessarVazada = false): Contatos {
  const ct: Contatos = { chao: false, teto: false, parede: 0 };
  const passos = Math.max(1, Math.ceil((Math.max(Math.abs(c.vx), Math.abs(c.vy)) * dt) / 10));
  const h = dt / passos;
  for (let i = 0; i < passos; i++) {
    // X
    let nx = c.x + c.vx * h;
    const topo = c.y - c.h, base = c.y - 0.01;
    const ty1 = Math.floor(topo / TILE), ty2 = Math.floor(base / TILE);
    if (c.vx > 0) {
      const tx = Math.floor((nx + c.w / 2) / TILE);
      for (let ty = ty1; ty <= ty2; ty++) if (solido(tx, ty)) { nx = tx * TILE - c.w / 2 - 0.01; c.vx = 0; ct.parede = 1; break; }
    } else if (c.vx < 0) {
      const tx = Math.floor((nx - c.w / 2) / TILE);
      for (let ty = ty1; ty <= ty2; ty++) if (solido(tx, ty)) { nx = (tx + 1) * TILE + c.w / 2 + 0.01; c.vx = 0; ct.parede = -1; break; }
    }
    c.x = nx;
    // Y
    let ny = c.y + c.vy * h;
    const tx1 = Math.floor((c.x - c.w / 2 + 0.01) / TILE), tx2 = Math.floor((c.x + c.w / 2 - 0.01) / TILE);
    if (c.vy > 0) {
      const ty = Math.floor(ny / TILE);
      const antes = c.y;
      for (let tx = tx1; tx <= tx2; tx++) {
        const umaVia = !atravessarVazada && vazada(tx, ty) && antes <= ty * TILE + 0.5;
        if (solido(tx, ty) || umaVia) { ny = ty * TILE; c.vy = 0; ct.chao = true; break; }
      }
    } else if (c.vy < 0) {
      const ty = Math.floor((ny - c.h) / TILE);
      for (let tx = tx1; tx <= tx2; tx++) if (solido(tx, ty)) { ny = (ty + 1) * TILE + c.h + 0.01; c.vy = 0; ct.teto = true; break; }
    }
    c.y = ny;
  }
  return ct;
}

/** Está encostado numa parede do lado `dir`? */
export function encostado(c: Corpo, dir: -1 | 1, solido: (tx: number, ty: number) => boolean): boolean {
  const tx = Math.floor((c.x + dir * (c.w / 2 + 2)) / TILE);
  const ty1 = Math.floor((c.y - c.h + 4) / TILE), ty2 = Math.floor((c.y - 4) / TILE);
  for (let ty = ty1; ty <= ty2; ty++) if (solido(tx, ty)) return true;
  return false;
}

export interface ControleHeroi { x: number; y: number; segurandoPulo: boolean }
/** Plataforma móvel no passo atual: canto de cima/esquerda, largura e quanto andou desde o passo anterior. */
export interface PlataformaMovel { x: number; y: number; w: number; dx: number; dy: number }
/** Coisas do mapa que mudam a física (opcional): tipo do bloco (mola, gelo) e plataformas móveis. */
export interface ExtrasFisica { tile?(tx: number, ty: number): string; moveis?: PlataformaMovel[] }

/**
 * Física do herói no modo Castelo (usada pelo cliente e pelos testes).
 * Pulo com "buffer" e "tempo de coiote", altura variável, pulo duplo, dash em 8 direções, deslizar e pular na parede.
 */
export class FisicaHeroi {
  c: Corpo;
  chao = false;
  olhando: 1 | -1 = 1;
  deslizando = false;
  agora = 0;
  pulosAr = 0;
  dashPronto = true;
  dashAte = 0;
  travaAte = 0;
  /** multiplica a corrida (ex.: Passo das Sombras do ninja) */
  velMult = 1;
  /** descendo com o Pisão */
  pisando = false;
  /** quando o próximo dash fica pronto (recarga) */
  dashLivreEm = 0;
  /** estava segurando para baixo no passo anterior (o Pisão sai no toque, não em quem já vinha segurando) */
  private baixoAntes = false;
  /** vento do chefão empurrando (px/s) até `ventoAte` */
  ventoVx = 0;
  ventoAte = 0;
  /** índice da plataforma móvel onde está em pé (-1 = nenhuma) */
  sobre = -1;
  /** coisas que aconteceram no último passo (para efeitos visuais) */
  eventos: ('pulo' | 'pulo2' | 'parede' | 'pouso' | 'dash' | 'teto' | 'mola' | 'pisao' | 'impacto')[] = [];
  private coyoteAte = 0;
  private cortou = false;
  private puloEm = -9;
  private bufPulo = -9;
  private bufDash = -9;
  private dashDir = { x: 1, y: 0 };

  constructor(x: number, y: number) { this.c = { x, y, w: FIS.corpoW, h: FIS.corpoH, vx: 0, vy: 0 }; }

  apertar(a: 'pular' | 'dash') { if (a === 'pular') this.bufPulo = this.agora; else this.bufDash = this.agora; }
  get dashando() { return this.agora < this.dashAte; }
  /** Quique (golpe para baixo ou pisão): renova o pulo duplo e o dash. */
  quicar(segurandoPulo: boolean) { this.c.vy = -FIS.quique; this.pulosAr = 1; this.dashPronto = true; this.cortou = !segurandoPulo; this.pisando = false; }
  empurrar(vx: number, vy: number, trava: number) { this.c.vx = vx; this.c.vy = vy; this.travaAte = this.agora + trava; this.dashAte = 0; this.pisando = false; }
  ir(x: number, y: number) { this.c.x = x; this.c.y = y; this.c.vx = this.c.vy = 0; this.dashAte = 0; this.pisando = false; this.sobre = -1; }
  ventar(vx: number, dur: number) { this.ventoVx = vx; this.ventoAte = this.agora + dur; }

  /** Tipo do bloco embaixo dos pés (o primeiro que não for vazio). */
  private debaixo(ex: ExtrasFisica | undefined): string {
    if (!ex?.tile) return '';
    const c = this.c, ty = Math.round(c.y / TILE);
    if (Math.abs(c.y - ty * TILE) > 1) return '';
    const a = ex.tile(Math.floor((c.x - c.w / 2 + 1) / TILE), ty), b = ex.tile(Math.floor((c.x + c.w / 2 - 1) / TILE), ty);
    if (a === 'm' || b === 'm') return 'm';
    if (a === 'g' || b === 'g') return 'g';
    return a !== ' ' ? a : b;
  }

  passo(dt: number, ctrl: ControleHeroi, hab: { has(h: string): boolean }, solido: (tx: number, ty: number) => boolean, vazada: (tx: number, ty: number) => boolean, ex?: ExtrasFisica): Contatos {
    this.agora += dt;
    this.eventos = [];
    const a = this.agora, c = this.c;
    if (ctrl.x > 0.2) this.olhando = 1; else if (ctrl.x < -0.2) this.olhando = -1;
    // em pé numa plataforma móvel: vai junto com ela
    const moveis = ex?.moveis ?? [];
    const pm = this.sobre >= 0 ? moveis[this.sobre] : undefined;
    if (pm && c.x + c.w / 2 > pm.x && c.x - c.w / 2 < pm.x + pm.w) { c.x += pm.dx; c.y = pm.y; }
    else this.sobre = -1;
    const piso = this.chao ? this.debaixo(ex) : '';

    if (a - this.bufDash < FIS.buffer && hab.has('dash') && this.dashPronto && !this.dashando && a >= this.dashLivreEm) {
      this.bufDash = -9;
      this.pisando = false;
      this.dashLivreEm = a + FIS.dashTempo + FIS.dashRecarga;
      let dx = Math.abs(ctrl.x) > 0.3 ? Math.sign(ctrl.x) : 0;
      const dy = Math.abs(ctrl.y) > 0.4 ? Math.sign(ctrl.y) : 0;
      if (!dx && !dy) dx = this.olhando;
      const l = Math.hypot(dx, dy);
      this.dashDir = { x: dx / l, y: dy / l };
      this.dashAte = a + FIS.dashTempo;
      this.dashPronto = false;
      this.eventos.push('dash');
    }
    // Pisão: no ar, um toque para baixo (ou segurar para baixo e apertar pular)
    const baixo = ctrl.y > 0.6;
    const tocouBaixo = baixo && !this.baixoAntes && Math.abs(ctrl.x) < 0.5;
    const baixoPulo = baixo && a - this.bufPulo < FIS.buffer;
    this.baixoAntes = baixo;
    if (!this.pisando && !this.chao && hab.has('pisao') && (tocouBaixo || baixoPulo) && !this.dashando) {
      if (baixoPulo) this.bufPulo = -9;
      this.pisando = true; this.dashAte = 0;
      this.eventos.push('pisao');
    }
    const dashando = this.dashando;
    if (this.pisando) {
      c.vx = 0; c.vy = FIS.pisao;
    } else if (dashando) {
      c.vx = this.dashDir.x * FIS.dashVel;
      c.vy = this.dashDir.y * FIS.dashVel;
    } else {
      if (this.dashAte && a - this.dashAte < dt * 1.5) {
        // fim do dash: volta para a velocidade de corrida (dá para controlar o pouso)
        if (c.vy < 0) c.vy *= 0.5;
        const max = FIS.correr * this.velMult * 1.1;
        c.vx = Math.max(-max, Math.min(max, c.vx));
      }
      const vento = a < this.ventoAte ? this.ventoVx : 0;
      const alvo = ctrl.x * FIS.correr * this.velMult + vento;
      if (a >= this.travaAte) {
        const acel = (this.chao ? (piso === 'g' ? FIS.acelGelo : FIS.acelChao) : FIS.acelAr) * dt;
        c.vx = c.vx < alvo ? Math.min(alvo, c.vx + acel) : Math.max(alvo, c.vx - acel);
      }
      c.vy += FIS.gravidade * dt;
      const encEsq = encostado(c, -1, solido), encDir = encostado(c, 1, solido);
      this.deslizando = hab.has('parede') && !this.chao && c.vy > 0 && ((ctrl.x < -0.2 && encEsq) || (ctrl.x > 0.2 && encDir));
      if (this.deslizando) c.vy = Math.min(c.vy, FIS.deslizeParede);
      c.vy = Math.min(c.vy, FIS.quedaMax);

      if (a - this.bufPulo < FIS.buffer) {
        if (this.chao || a < this.coyoteAte) {
          c.vy = -FIS.pulo; this.bufPulo = -9; this.coyoteAte = 0; this.cortou = false; this.chao = false; this.puloEm = a;
          this.eventos.push('pulo');
        } else if (hab.has('parede') && (encEsq || encDir)) {
          const dir = encDir ? -1 : 1;
          c.vx = dir * FIS.paredePuloVx; c.vy = -FIS.paredePuloVy; this.travaAte = a + FIS.travaParede;
          this.olhando = dir; this.bufPulo = -9; this.cortou = false; this.puloEm = a;
          this.eventos.push('parede');
        } else if (hab.has('pulo') && this.pulosAr > 0) {
          c.vy = -FIS.puloDuplo; this.pulosAr--; this.bufPulo = -9; this.cortou = false; this.puloEm = a;
          this.eventos.push('pulo2');
        }
      }
      if (!ctrl.segurandoPulo && c.vy < 0 && !this.cortou && a - this.puloEm >= FIS.puloMinimo) { c.vy *= FIS.cortePulo; this.cortou = true; }
    }

    const yAntes = c.y;
    const descer = ctrl.y > 0.6 && !dashando && !this.pisando;
    const ct = moverCorpo(c, dt, solido, vazada, descer);
    // pousar numa plataforma móvel (só por cima, como as vazadas)
    this.sobre = -1;
    if (!ct.chao && c.vy >= 0 && !descer) {
      for (let i = 0; i < moveis.length; i++) {
        const m = moveis[i];
        if (c.x + c.w / 2 <= m.x || c.x - c.w / 2 >= m.x + m.w) continue;
        if (yAntes <= m.y + 1 + Math.max(0, m.dy) && c.y >= m.y - 0.5) { c.y = m.y; c.vy = 0; ct.chao = true; this.sobre = i; break; }
      }
    }
    if (ct.chao) {
      if (!this.chao) this.eventos.push('pouso');
      if (this.pisando) { this.pisando = false; this.eventos.push('impacto'); }
      this.chao = true; this.pulosAr = 1; this.coyoteAte = a + FIS.coyote;
      if (!dashando) this.dashPronto = true;
      // mola: lança para o alto (e recarrega o pulo duplo e o dash)
      if (this.debaixo(ex) === 'm') {
        c.vy = -FIS.mola; this.chao = false; this.coyoteAte = 0; this.cortou = true; this.dashPronto = true; this.sobre = -1;
        this.eventos.push('mola');
      }
    } else this.chao = false;
    if (ct.teto) this.eventos.push('teto');
    return ct;
  }
}

// ------------------------------------------------------------------ heróis no modo Castelo
export type EspecialCastelo = 'escudo' | 'explosao' | 'chuvaFlechas' | 'cura' | 'sombra' | 'nevasca';
export type UltimateCastelo = 'terremoto' | 'meteoros' | 'flechaGigante' | 'floresta' | 'laminas' | 'eraGelo';
export interface TiroCastelo {
  nome: string; icone: string; cor: number; dano: number; vel: number; alcance: number; recarga: number; raio: number;
  qtd?: number; leque?: number; perfura?: boolean; explode?: number; congela?: number;
}
export interface ClasseCastelo {
  papel: string;
  coracoes: number;
  /** ataque básico: de perto (espada) ou à distância (tiro fraco e rápido) */
  basico: { tipo: 'perto'; dano: number; recarga: number } | ({ tipo: 'tiro' } & TiroCastelo);
  /** habilidade do clique direito (recarga curta) */
  magia: TiroCastelo;
  especial: { id: EspecialCastelo; nome: string; icone: string; recarga: number; descricao: string };
  ultimate: { id: UltimateCastelo; nome: string; icone: string; descricao: string };
}

/** Carga da ultimate: ganha por dano causado e por inimigo derrotado (cheia = 3). */
export const ULTIMATE = { porDano: 0.1, porAbate: 0.25, porAcerto: 1, cheia: 3 } as const;

/** Vidas do time no começo da aventura: 4 + 1 por jogador a mais (no máximo 8). */
export function vidasIniciais(jogadores: number) { return Math.min(8, 3 + Math.max(1, jogadores)); }

export const CLASSE_CASTELO: Record<'mago' | 'guerreiro' | 'arqueiro' | 'druida' | 'ninja' | 'elementalista', ClasseCastelo> = {
  guerreiro: {
    papel: '🛡️ Defesa', coracoes: 7,
    basico: { tipo: 'perto', dano: 2, recarga: 0.32 },
    magia: { nome: 'Machado', icone: '🪓', cor: 0xcfd8dc, dano: 2, vel: 520, alcance: 400, recarga: 3, raio: 12, perfura: true },
    especial: { id: 'escudo', nome: 'Escudo', icone: '🛡️', recarga: 18, descricao: 'Ninguém perto dele leva dano por 3s' },
    ultimate: { id: 'terremoto', nome: 'Terremoto', icone: '🌋', descricao: 'Tudo em volta leva 4 de dano e fica tonto' },
  },
  mago: {
    papel: '🔥 Dano em área', coracoes: 5,
    basico: { tipo: 'tiro', nome: 'Faísca', icone: '✨', cor: 0xb388ff, dano: 1, vel: 620, alcance: 460, recarga: 0.38, raio: 9 },
    magia: { nome: 'Bola de Fogo', icone: '🔥', cor: 0xff7a1a, dano: 2, vel: 520, alcance: 520, recarga: 2.5, raio: 12, explode: 75 },
    especial: { id: 'explosao', nome: 'Explosão Arcana', icone: '💥', recarga: 16, descricao: 'Explode tudo em volta (3 de dano)' },
    ultimate: { id: 'meteoros', nome: 'Chuva de Meteoros', icone: '☄️', descricao: 'Meteoros caem do céu na sua frente' },
  },
  arqueiro: {
    papel: '🏹 Longo alcance', coracoes: 5,
    basico: { tipo: 'tiro', nome: 'Flecha', icone: '➶', cor: 0xc8a165, dano: 1, vel: 950, alcance: 720, recarga: 0.3, raio: 8 },
    magia: { nome: 'Flecha Tripla', icone: '🎯', cor: 0xffd54f, dano: 2, vel: 950, alcance: 700, recarga: 2.5, raio: 9, qtd: 3, leque: 0.3 },
    especial: { id: 'chuvaFlechas', nome: 'Chuva de Flechas', icone: '🏹', recarga: 15, descricao: 'Flechas caem do céu na sua frente' },
    ultimate: { id: 'flechaGigante', nome: 'Flechas Gigantes', icone: '🎯', descricao: 'Três flechas enormes que atravessam tudo' },
  },
  druida: {
    papel: '💚 Cura', coracoes: 6,
    basico: { tipo: 'tiro', nome: 'Espinho', icone: '🌱', cor: 0x66bb6a, dano: 1, vel: 580, alcance: 440, recarga: 0.42, raio: 9 },
    magia: { nome: 'Raízes', icone: '🌿', cor: 0x2e7d32, dano: 1, vel: 520, alcance: 480, recarga: 3, raio: 13, congela: 2 },
    especial: { id: 'cura', nome: 'Cura da Natureza', icone: '💚', recarga: 20, descricao: 'Cura 2 corações seus e dos amigos perto' },
    ultimate: { id: 'floresta', nome: 'Floresta Viva', icone: '🌳', descricao: 'Cura o time todo e prende os inimigos em volta' },
  },
  ninja: {
    papel: '💨 Agilidade', coracoes: 5,
    basico: { tipo: 'perto', dano: 1, recarga: 0.18 },
    magia: { nome: 'Estrelas Ninja', icone: '✴️', cor: 0xb0bec5, dano: 1, vel: 700, alcance: 440, recarga: 2, raio: 9, qtd: 3, leque: 0.35 },
    especial: { id: 'sombra', nome: 'Passo das Sombras', icone: '🌑', recarga: 15, descricao: 'Fica intocável e 50% mais rápido por 2,5s' },
    ultimate: { id: 'laminas', nome: 'Tempestade de Lâminas', icone: '🌀', descricao: 'Estrelas para todos os lados, atravessando os inimigos' },
  },
  elementalista: {
    papel: '❄️ Controle', coracoes: 5,
    basico: { tipo: 'tiro', nome: 'Raio', icone: '⚡', cor: 0x4fc3f7, dano: 1, vel: 820, alcance: 480, recarga: 0.4, raio: 9 },
    magia: { nome: 'Raio de Gelo', icone: '🧊', cor: 0x81d4fa, dano: 1, vel: 600, alcance: 520, recarga: 3, raio: 11, congela: 2.5 },
    especial: { id: 'nevasca', nome: 'Nevasca', icone: '🌨️', recarga: 16, descricao: 'Congela os inimigos em volta por 3s' },
    ultimate: { id: 'eraGelo', nome: 'Era do Gelo', icone: '🧊', descricao: 'Congela todos os inimigos por perto por 5s' },
  },
};
