import { TILE, moverCorpo, type PadraoChefe } from '@rpg/shared';
import type { Castelo, Inimigo } from './castelo';

/**
 * Chefões do modo Castelo. Cada um tem o seu jeito de lutar:
 *  - Guardião do Portão: investida (bate na parede e fica tonto), onda de choque pelo chão e pedras caindo do teto;
 *  - Golem de Cristal: leque de cristais, estalactites caindo em sequência e um escudo de cristais que gira e explode;
 *  - Senhor dos Ventos: voa; espiral de orbes, ventania que empurra os heróis e rasante (fica tonto no chão);
 *  - Lorde das Sombras: some e aparece longe, anel de sombras com uma brecha, orbes que perseguem e chuva sombria.
 * Todo ataque é avisado antes (o chefão pisca e aparece um alerta no lugar) e ele só ataca quem ele consegue VER.
 */

type Ataque =
  | 'investida' | 'onda' | 'pedras'
  | 'leque' | 'estalactites' | 'orbita'
  | 'espiral' | 'ventania' | 'rasante'
  | 'teleporte' | 'anel' | 'teleguiados' | 'chuva';

const SEQUENCIA: Record<PadraoChefe, Ataque[]> = {
  guardiao: ['investida', 'onda', 'investida', 'pedras'],
  golem: ['leque', 'estalactites', 'leque', 'orbita'],
  ventos: ['espiral', 'rasante', 'ventania', 'rasante'],
  sombras: ['teleporte', 'anel', 'teleguiados', 'teleporte', 'anel', 'chuva'],
};
/** Tempo de aviso antes de cada ataque (s). */
const PREPARO: Record<Ataque, number> = {
  investida: 0.8, onda: 0.45, pedras: 0.6, leque: 0.55, estalactites: 0.5, orbita: 0.5,
  espiral: 0.5, ventania: 0.9, rasante: 0.8, teleporte: 0.7, anel: 0.55, teleguiados: 0.6, chuva: 0.6,
};
const COR: Record<PadraoChefe, number> = { guardiao: 0xff8a3d, golem: 0x7fe7ff, ventos: 0xb3e5fc, sombras: 0xb04dff };

export interface EstadoChefe {
  padrao: PadraoChefe;
  etapa: 'livre' | 'prep' | 'acao' | 'tonto';
  ataque: Ataque | '';
  ate: number;
  seq: number;
  proxAtaque: number;
  proxInvocar: number;
  /** última vez que viu um herói e onde */
  vistoEm: number;
  alvoX: number; alvoY: number; alvoId: string;
  dir: 1 | -1;
  /** contadores do ataque atual */
  n: number; prox: number; ang: number; saiu: boolean; inicio: number;
}

export function novoEstadoChefe(padrao: PadraoChefe, agora: number): EstadoChefe {
  return {
    padrao, etapa: 'livre', ataque: '', ate: 0, seq: 0, proxAtaque: agora + 1.5, proxInvocar: agora + 10,
    vistoEm: -99, alvoX: 0, alvoY: 0, alvoId: '', dir: 1, n: 0, prox: 0, ang: 0, saiu: false, inicio: 0,
  };
}

const CORPO = { w: 56, h: 80 };

export function atualizarChefeCastelo(c: Castelo, ini: Inimigo, dt: number) {
  const e = ini.chefe!;
  const s = ini.s, agora = c.sim.agora;
  const sala = c.salaChefe();
  const furioso = s.vida < s.vidaMax / 2;
  const forca = 1 + 0.12 * (c.nivel.numero - 1);
  const voa = e.padrao === 'ventos';

  // enxerga? (paredes tapam a vista; tábuas vazadas não)
  const alvo = c.maisPerto(s.x, s.y - 50, 1800);
  if (alvo) { e.vistoEm = agora; e.alvoX = alvo.s.x; e.alvoY = alvo.s.y; e.alvoId = alvo.s.id; }
  const vendo = agora - e.vistoEm < 1.2;

  const efeito = e.etapa === 'prep' ? (e.ataque === 'teleporte' ? 'sumindo' : 'prep') : e.etapa === 'tonto' ? 'tonto' : '';
  if (s.efeitos !== efeito) s.efeitos = efeito;

  // ------------------------------------------------ máquina de estados
  if (e.etapa === 'livre') {
    andar(c, ini, dt, furioso);
    if (vendo && agora >= e.proxAtaque) {
      e.ataque = SEQUENCIA[e.padrao][e.seq++ % SEQUENCIA[e.padrao].length];
      e.etapa = 'prep';
      e.ate = agora + PREPARO[e.ataque] * (furioso ? 0.8 : 1);
      e.dir = e.alvoX < s.x ? -1 : 1;
      avisar(c, ini, e);
    }
  } else if (e.etapa === 'prep') {
    ini.vx = 0;
    if (!voa) fisica(c, ini, dt);
    if (agora >= e.ate) { e.etapa = 'acao'; e.n = 0; e.prox = agora; e.inicio = agora; e.saiu = false; comecar(c, ini, e, furioso); }
  } else if (e.etapa === 'acao') {
    if (agir(c, ini, e, dt, furioso, forca)) terminar(c, e, furioso);
  } else if (e.etapa === 'tonto') {
    ini.vx = 0;
    fisica(c, ini, dt);
    if (agora >= e.ate) { e.etapa = 'livre'; e.proxAtaque = agora + 0.8; }
  }

  // o Lorde das Sombras chama morcegos de vez em quando
  if (e.padrao === 'sombras' && agora >= e.proxInvocar) {
    e.proxInvocar = agora + (furioso ? 9 : 12);
    const voadores = [...c.inimigos.values()].filter(i => i.tipo === 'f' && i.s.x > sala.x && i.s.x < sala.x + sala.w && i.s.y > sala.y && i.s.y < sala.y + sala.h).length;
    if (voadores < 3) c.criarInimigo('f', Math.floor(s.x / TILE), Math.floor((s.y - 120) / TILE));
  }
  s.x = Math.round(s.x * 10) / 10; s.y = Math.round(s.y * 10) / 10;
}

// ------------------------------------------------ movimento
/** Mantém o chefão dentro da sala dele (as aberturas de entrada não deixam ele sair). Devolve se bateu no limite. */
function prender(c: Castelo, s: { x: number; y: number }) {
  const sala = c.salaChefe(), m = TILE * 2 + CORPO.w / 2;
  const x = Math.max(sala.x + m, Math.min(sala.x + sala.w - m, s.x));
  const y = Math.max(sala.y + TILE * 2 + CORPO.h, Math.min(sala.y + sala.h - TILE * 2, s.y));
  const bateu = x !== s.x;
  s.x = x; s.y = y;
  return bateu;
}

function fisica(c: Castelo, ini: Inimigo, dt: number, gravidade = 2100) {
  const s = ini.s;
  ini.vy = Math.min(900, ini.vy + gravidade * dt);
  const corpo = { x: s.x, y: s.y, w: CORPO.w, h: CORPO.h, vx: ini.vx, vy: ini.vy };
  // pisa nas tábuas vazadas também (senão cairia pelo buraco da entrada)
  const ct = moverCorpo(corpo, dt, c.solido, c.vazada);
  if (prender(c, corpo)) ct.parede = corpo.x < s.x ? -1 : 1;
  if (corpo.y >= c.salaChefe().y + c.salaChefe().h - TILE * 2) { ct.chao = true; corpo.vy = Math.min(corpo.vy, 0); }
  ini.chao = ct.chao; ini.vy = corpo.vy;
  s.x = corpo.x; s.y = corpo.y;
  return ct;
}

/** Voa até (x, y) sem atravessar paredes. */
function voar(c: Castelo, ini: Inimigo, dt: number, x: number, y: number, vel: number) {
  const s = ini.s;
  const dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy);
  const v = d < 4 ? 0 : Math.min(vel, d / Math.max(dt, 1e-3));
  const corpo = { x: s.x, y: s.y, w: CORPO.w, h: CORPO.h, vx: d ? (dx / d) * v : 0, vy: d ? (dy / d) * v : 0 };
  const ct = moverCorpo(corpo, dt, c.solido, () => false);
  if (prender(c, corpo)) ct.parede = 1;
  if (corpo.y >= c.salaChefe().y + c.salaChefe().h - TILE * 2) ct.chao = true;
  s.x = corpo.x; s.y = corpo.y;
  return ct;
}

function alturaVoo(c: Castelo) { return c.salaChefe().y + TILE * 8; }

function andar(c: Castelo, ini: Inimigo, dt: number, furioso: boolean) {
  const e = ini.chefe!, s = ini.s, agora = c.sim.agora;
  const lembra = agora - e.vistoEm < 4;
  if (e.padrao === 'ventos') {
    const sala = c.salaChefe();
    const x = lembra ? e.alvoX : sala.x + sala.w / 2;
    voar(c, ini, dt, x + Math.sin(agora * 0.9) * 120, alturaVoo(c) + Math.sin(agora * 2.2) * 26, furioso ? 170 : 120);
    return;
  }
  const vel = e.padrao === 'golem' ? (furioso ? 75 : 50) : e.padrao === 'sombras' ? (furioso ? 90 : 60) : (furioso ? 130 : 90);
  ini.vx = lembra && Math.abs(e.alvoX - s.x) > 30 ? Math.sign(e.alvoX - s.x) * vel : 0;
  fisica(c, ini, dt);
}

// ------------------------------------------------ avisos (para dar tempo de desviar)
function alerta(c: Castelo, x: number, y: number, r: number, cor: number, dur: number, h?: number) {
  c.sim.fx.push({ t: 'alerta', x: Math.round(x), y: Math.round(y), r, cor, dur, ...(h ? { h } : {}) });
}

function avisar(c: Castelo, ini: Inimigo, e: EstadoChefe) {
  const s = ini.s, cor = COR[e.padrao], dur = PREPARO[e.ataque as Ataque];
  switch (e.ataque) {
    case 'investida': alerta(c, s.x + e.dir * 120, s.y - 40, 46, cor, dur); break;
    case 'rasante': alerta(c, e.alvoX, e.alvoY - 20, 60, cor, dur); break;
    default: alerta(c, s.x, s.y - 50, 70, cor, dur);
  }
}

/** Teto acima de x (para coisas que caem). */
function teto(c: Castelo, x: number) {
  const sala = c.salaChefe();
  const tx = Math.floor(x / TILE);
  let y = sala.y + TILE * 2;
  while (y < sala.y + sala.h - TILE * 3 && c.solido(tx, Math.floor(y / TILE))) y += TILE;
  return y + 8;
}

/** Algo cai do teto em x depois de `atraso` segundos (com aviso em coluna). */
function cairDoTeto(c: Castelo, x: number, atraso: number, cor: number, raio: number, gravidade: number) {
  const sala = c.salaChefe();
  const y = teto(c, x);
  alerta(c, x, y, raio + 4, cor, atraso, sala.y + sala.h - TILE * 2 - y);
  c.agendados.push({ em: c.sim.agora + atraso, f: () => { c.atirarInimigo(x, y, 0, 1, 60, cor, { raio, gravidade, alcance: 900 }); } });
}

// ------------------------------------------------ ataques
function comecar(c: Castelo, ini: Inimigo, e: EstadoChefe, furioso: boolean) {
  const s = ini.s, cor = COR[e.padrao], sala = c.salaChefe();
  switch (e.ataque) {
    case 'onda':
      ini.vy = -820; ini.vx = e.dir * 120; ini.chao = false;
      break;
    case 'pedras': {
      const xs = [e.alvoX, e.alvoX - 110, e.alvoX + 110];
      for (let i = 0; i < (furioso ? 5 : 3); i++) xs.push(sala.x + TILE * 3 + Math.random() * (sala.w - TILE * 6));
      xs.forEach((x, i) => cairDoTeto(c, Math.max(sala.x + TILE * 2.5, Math.min(sala.x + sala.w - TILE * 2.5, x)), 0.8 + i * 0.12, 0xa1887f, 15, 1500));
      break;
    }
    case 'estalactites': {
      // varre a sala de um lado para o outro: dá para fugir correndo na direção contrária
      const daEsq = s.x > sala.x + sala.w / 2;
      for (let i = 0; i < 12; i++) {
        const x = daEsq ? sala.x + TILE * 3 + i * TILE * 2.9 : sala.x + sala.w - TILE * 3 - i * TILE * 2.9;
        cairDoTeto(c, x, 0.75 + i * (furioso ? 0.16 : 0.22), cor, 13, 1700);
      }
      break;
    }
    case 'orbita':
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        c.atirarInimigo(s.x + Math.cos(ang) * 90, s.y - 50 + Math.sin(ang) * 90, 1, 0, 1, cor, {
          raio: 12, alcance: 1100, orbita: { centro: s, ang, r: 90, vang: furioso ? 3.2 : 2.4, solta: c.sim.agora + 2.2, vel: 270 },
        });
      }
      break;
    case 'ventania': {
      const vx = e.dir * -260; // empurra para longe dele
      for (const p of c.naSalaDoChefe()) c.enviar(p.s.id, { t: 'vento', vx, dur: 2.4 });
      c.sim.fx.push({ t: 'banner', texto: '🌬️ Ventania!', sub: 'Segurem firme!' });
      break;
    }
    case 'teleporte': {
      // reaparece no ponto mais longe do herói (em cima das tábuas ou nos cantos)
      const pontos = [
        { x: sala.x + TILE * 8, y: sala.y + TILE * 20 }, { x: sala.x + sala.w - TILE * 8, y: sala.y + TILE * 20 },
        { x: sala.x + TILE * 11, y: sala.y + TILE * 15 }, { x: sala.x + sala.w - TILE * 11, y: sala.y + TILE * 15 },
        { x: sala.x + sala.w / 2, y: sala.y + TILE * 11 },
      ];
      pontos.sort((a, b) => Math.hypot(b.x - e.alvoX, b.y - e.alvoY) - Math.hypot(a.x - e.alvoX, a.y - e.alvoY));
      const p = pontos[Math.floor(Math.random() * 2)];
      c.sim.fx.push({ t: 'explosao', x: s.x, y: s.y - 40, r: 60, cor });
      s.x = p.x; s.y = p.y; ini.vy = 0;
      c.sim.fx.push({ t: 'explosao', x: s.x, y: s.y - 40, r: 60, cor });
      break;
    }
    case 'chuva':
      for (let i = 0; i < (furioso ? 10 : 7); i++) cairDoTeto(c, sala.x + TILE * 3 + Math.random() * (sala.w - TILE * 6), 0.7 + i * 0.15, cor, 12, 1900);
      break;
  }
}

/** Executa o ataque; devolve true quando acabou. */
function agir(c: Castelo, ini: Inimigo, e: EstadoChefe, dt: number, furioso: boolean, forca: number): boolean {
  const s = ini.s, agora = c.sim.agora, cor = COR[e.padrao];
  const mirar = (vel: number, desvio = 0) => {
    const base = Math.atan2(e.alvoY - 20 - (s.y - 50), e.alvoX - s.x) + desvio;
    return { dx: Math.cos(base), dy: Math.sin(base), vel };
  };
  switch (e.ataque) {
    case 'investida': {
      ini.vx = e.dir * (furioso ? 560 : 470) * forca;
      const ct = fisica(c, ini, dt);
      if (ct.parede) {
        c.sim.fx.push({ t: 'pancada', x: s.x + e.dir * 30, y: s.y - 40, r: 90, cor });
        tonto(e, agora, 1.6);
        return false;
      }
      return agora >= e.prox + 1.8;
    }
    case 'onda': {
      const ct = fisica(c, ini, dt);
      if (!ct.chao) { e.saiu = true; return false; }
      if (!e.saiu) return agora >= e.prox + 1;
      // aterrissou: ondas de choque pelo chão para os dois lados
      const ondas = furioso ? 2 : 1;
      for (let k = 0; k < ondas; k++) {
        c.agendados.push({ em: agora + k * 0.5, f: () => {
          for (const d of [-1, 1]) c.atirarInimigo(s.x + d * 36, s.y - 14, d, 0, 300 * forca, cor, { raio: 14, alcance: 1000 });
        } });
      }
      c.sim.fx.push({ t: 'pancada', x: s.x, y: s.y - 10, r: 110, cor });
      ini.vx = 0;
      return true;
    }
    case 'leque': {
      if (agora < e.prox) { fisica(c, ini, dt); return false; }
      const qtd = 5, abre = 0.9;
      for (let i = 0; i < qtd; i++) {
        const m = mirar(330 * forca, -abre / 2 + (abre * i) / (qtd - 1) + (e.n % 2 ? abre / 8 : 0));
        c.atirarInimigo(s.x, s.y - 50, m.dx, m.dy, m.vel, cor, { raio: 11 });
      }
      e.n++; e.prox = agora + 0.4;
      fisica(c, ini, dt);
      return e.n >= (furioso ? 3 : 2);
    }
    case 'estalactites': case 'pedras': case 'chuva':
      ini.vx = 0; fisica(c, ini, dt);
      return agora >= e.prox + (e.ataque === 'estalactites' ? 2.2 : 1.4);
    case 'orbita':
      ini.vx = 0; fisica(c, ini, dt);
      return agora >= e.prox + 2.4;
    case 'espiral': {
      voar(c, ini, dt, s.x, alturaVoo(c), 60);
      if (agora >= e.prox) {
        const bracos = furioso ? 3 : 2;
        for (let b = 0; b < bracos; b++) {
          const a = e.ang + (b / bracos) * Math.PI * 2;
          c.atirarInimigo(s.x, s.y - 50, Math.cos(a), Math.sin(a), 200 * forca, cor, { raio: 10, alcance: 900 });
        }
        e.ang += 0.38; e.prox = agora + 0.13;
      }
      return agora >= e.inicio + 2.4;
    }
    case 'ventania': {
      voar(c, ini, dt, s.x, alturaVoo(c), 60);
      if (agora >= e.prox) {
        // folhas/orbes lentos levados pelo vento, em alturas diferentes
        const vx = e.dir * -170;
        c.atirarInimigo(s.x, s.y - 30 - Math.random() * 120, vx, 0, Math.abs(vx), cor, { raio: 10, alcance: 1300 });
        e.prox = agora + 0.45;
      }
      return agora >= e.inicio + 2.4;
    }
    case 'rasante': {
      // mergulha onde o herói estava; se bater no chão fica tonto (hora de atacar!)
      const ct = voar(c, ini, dt, e.alvoX, e.alvoY + 4, (furioso ? 720 : 620) * forca);
      if (ct.chao || Math.hypot(e.alvoX - s.x, e.alvoY + 4 - s.y) < 8) {
        c.sim.fx.push({ t: 'pancada', x: s.x, y: s.y - 10, r: 100, cor });
        tonto(e, agora, 1.4);
        ini.vy = 0;
        return false;
      }
      return agora >= e.prox + 1.6;
    }
    case 'teleporte':
      // logo depois de aparecer, já solta um anel (veja terminar)
      return true;
    case 'anel': {
      if (agora < e.prox) { fisica(c, ini, dt); return false; }
      const n = 18, buraco = Math.atan2(e.alvoY - 20 - (s.y - 50), e.alvoX - s.x);
      const passo = (Math.PI * 2) / n, giro = e.n % 2 ? passo / 2 : 0;
      for (let i = 0; i < n; i++) {
        const a = buraco + giro + i * passo;
        // brecha de 3 orbes do lado do herói: quem ficar nela escapa
        const dif = Math.abs(Math.atan2(Math.sin(a - buraco), Math.cos(a - buraco)));
        if (dif < passo * 1.6) continue;
        c.atirarInimigo(s.x, s.y - 50, Math.cos(a), Math.sin(a), 210 * forca, cor, { raio: 11, alcance: 900 });
      }
      e.n++; e.prox = agora + 0.7;
      fisica(c, ini, dt);
      return e.n >= (furioso ? 2 : 1);
    }
    case 'teleguiados': {
      if (e.n === 0) {
        for (let i = 0; i < (furioso ? 4 : 3); i++) {
          const a = -Math.PI / 2 + (i - 1) * 0.9;
          c.atirarInimigo(s.x, s.y - 60, Math.cos(a), Math.sin(a), 175 * forca, cor, {
            raio: 13, alcance: 1100, segue: { pid: e.alvoId, ate: agora + 3.2, giro: 2.1 },
          });
        }
        e.n = 1;
      }
      fisica(c, ini, dt);
      return agora >= e.prox + 1.2;
    }
  }
  return true;
}

function tonto(e: EstadoChefe, agora: number, dur: number) {
  e.etapa = 'tonto'; e.ate = agora + dur; e.ataque = '';
}

function terminar(c: Castelo, e: EstadoChefe, furioso: boolean) {
  const agora = c.sim.agora;
  e.etapa = 'livre'; e.ataque = '';
  // o teleporte já marcou o próximo ataque para logo em seguida
  e.proxAtaque = Math.max(e.proxAtaque, agora + (furioso ? 1.1 : 1.7));
  if (SEQUENCIA[e.padrao][(e.seq - 1) % SEQUENCIA[e.padrao].length] === 'teleporte') e.proxAtaque = agora + 0.25;
}
