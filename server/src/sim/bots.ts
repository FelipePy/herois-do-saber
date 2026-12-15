import { CINTO_MAX, CLASS_IDS, MAX_JOGADORES, PODERES, PRECO, alcanceMira, type ClassId, type Nivel } from '@rpg/shared';
import type { PlayerData, Sim } from './Sim';
import { dist } from './world';

/**
 * Bots da Arena: jogadores controlados pelo servidor, para jogar sem ninguém por perto.
 *
 * Cada bot, a cada ~0,25s, decide o que fazer:
 *  - responde às perguntas (acerta mais no fácil) depois de "pensar" um pouco;
 *  - nas fases: caça monstros (chefão primeiro), junta itens e abre baús, equipa o que achar de melhor,
 *    guarda distância conforme a classe (corpo a corpo chega perto, quem atira fica longe) e foge com pouca vida;
 *  - usa poderes quando há inimigo no alcance, toma poção e pede perguntas para carregar o Superpoder;
 *  - na loja compra poções e pergaminhos; na arena caça os outros (os mais fracos primeiro), pega orbes e fica dentro da zona;
 *  - se ficar preso num obstáculo, contorna por um tempinho.
 */
export interface EstadoBot {
  proxDecisao: number;
  responderEm: number;
  /** chance de acertar a pergunta */
  acerto: number;
  /** para onde quer ir */
  alvo: { x: number; y: number } | null;
  /** contornando obstáculo até */
  desvioAte: number;
  desvio: { x: number; y: number };
  ultPos: { x: number; y: number; t: number };
  proxEquipar: number;
  proxCompra: number;
  /** passeio quando não há nada por perto */
  passeio: { x: number; y: number; ate: number } | null;
}

const NOMES = ['Robô Ada', 'Bit', 'Pixel', 'Chip', 'Byte', 'Turing', 'Nano', 'Volt', 'Lumi', 'Zeta', 'Faísca', 'Bolota', 'Teco', 'Rubi', 'Giga', 'Kilo'];
const ACERTO: Record<Nivel, number> = { facil: 0.8, medio: 0.7, dificil: 0.6 };
/** classes que lutam de perto */
const DE_PERTO = new Set<string>(['guerreiro', 'ninja']);

let contador = 0;

/** Adiciona um bot (no lobby). Devolve o id ou null se a sala estiver cheia. */
export function adicionarBot(sim: Sim): string | null {
  if (sim.etapa !== 'lobby' || sim.players.size >= MAX_JOGADORES) return null;
  const usados = new Set([...sim.players.values()].map(p => p.s.nome.toLowerCase()));
  const nome = NOMES.find(n => !usados.has(n.toLowerCase())) ?? `Robô ${++contador}`;
  const classe = CLASS_IDS[Math.floor(sim.rng() * CLASS_IDS.length)] as ClassId;
  const nivel = (['facil', 'medio', 'dificil'] as Nivel[])[Math.floor(sim.rng() * 3)];
  const pid = `bot_${Date.now().toString(36)}_${++contador}`;
  const p = sim.adicionarJogador(pid, { nome, classe, nivel });
  p.s.bot = true;
  p.bot = novoEstado(nivel);
  return pid;
}

export function removerBots(sim: Sim) {
  for (const p of [...sim.players.values()]) if (p.bot) sim.removerJogador(p.s.id);
}

function novoEstado(nivel: Nivel): EstadoBot {
  return {
    proxDecisao: 0, responderEm: 0, acerto: ACERTO[nivel], alvo: null, desvioAte: 0, desvio: { x: 0, y: 0 },
    ultPos: { x: 0, y: 0, t: 0 }, proxEquipar: 0, proxCompra: 0, passeio: null,
  };
}

/** Pensa e age por todos os bots (chamado no tick da arena). */
export function atualizarBots(sim: Sim) {
  for (const p of sim.players.values()) if (p.bot) pensar(sim, p, p.bot);
}

function pensar(sim: Sim, p: PlayerData, b: EstadoBot) {
  const a = sim.agora, s = p.s;
  // pergunta aberta: "pensa" um pouco e responde
  if (p.pergunta) {
    if (!b.responderEm) b.responderEm = a + 1.5 + sim.rng() * 3;
    if (a >= b.responderEm) {
      b.responderEm = 0;
      const q = p.pergunta.q;
      const certa = sim.rng() < b.acerto;
      const outra = (q.correta + 1 + Math.floor(sim.rng() * (q.alternativas.length - 1))) % q.alternativas.length;
      sim.responder(s.id, certa ? q.correta : outra);
    }
    return;
  }
  if (a < b.proxDecisao) return;
  b.proxDecisao = a + 0.2 + sim.rng() * 0.1;
  const etapa = sim.etapa;

  if (etapa === 'loja') {
    sim.mover(s.id, 0, 0);
    sim.atacar(s.id, false);
    if (a >= b.proxCompra) {
      b.proxCompra = a + 0.8;
      if (s.pocoes < CINTO_MAX && s.moedas >= PRECO.pocao) sim.comprar(s.id, 'pocao');
      else if (s.moedas >= PRECO.pergaminho + PRECO.pocao) sim.comprar(s.id, 'pergaminho');
      sim.autoEquipar(s.id);
    }
    return;
  }
  if (etapa !== 'fase' && etapa !== 'arena') return;
  if (!s.vivo) { sim.mover(s.id, 0, 0); sim.atacar(s.id, false); return; }

  if (a >= b.proxEquipar) { b.proxEquipar = a + 4; sim.autoEquipar(s.id); }
  const vidaPct = s.vida / Math.max(1, s.vidaMax);
  if (vidaPct < 0.4) sim.usarPocao(s.id);

  // inimigos: monstros nas fases (chefão primeiro); na arena, os outros heróis vivos (mais fracos primeiro) e monstros
  const inimigos: { x: number; y: number; vidaPct: number; chefe: boolean }[] = [];
  if (etapa === 'fase') {
    for (const m of sim.state.monsters.values()) inimigos.push({ x: m.x, y: m.y, vidaPct: m.vida / Math.max(1, m.vidaMax), chefe: !!m.chefe });
  } else {
    for (const q of sim.players.values()) if (q !== p && q.s.vivo) inimigos.push({ x: q.s.x, y: q.s.y, vidaPct: q.s.vida / Math.max(1, q.s.vidaMax), chefe: false });
    for (const m of sim.state.monsters.values()) inimigos.push({ x: m.x, y: m.y, vidaPct: 1, chefe: false });
  }
  const perto = (lista: typeof inimigos, max: number) => lista
    .map(i => ({ i, d: dist(s.x, s.y, i.x, i.y) }))
    .filter(o => o.d < max)
    .sort((x, y) => (x.i.chefe === y.i.chefe ? 0 : x.i.chefe ? -1 : 1) || (x.d * (0.5 + x.i.vidaPct)) - (y.d * (0.5 + y.i.vidaPct)));
  const visiveis = perto(inimigos, 900);
  const alvo = visiveis[0];

  const alcanceBasico = p.classe.basico.alcance ?? 300;
  const dePerto = DE_PERTO.has(s.classe) || alcanceBasico <= 120;
  const distIdeal = dePerto ? Math.max(40, alcanceBasico * 0.6) : Math.min(260, alcanceBasico * 0.75);

  let quer: { x: number; y: number } | null = null;
  let atacar = false;

  // arena: a zona fecha — fica dentro dela
  if (etapa === 'arena' && sim.state.zonaR > 0) {
    const dz = dist(s.x, s.y, sim.state.zonaX, sim.state.zonaY);
    if (dz > sim.state.zonaR * 0.8) quer = { x: sim.state.zonaX, y: sim.state.zonaY };
  }

  if (!quer && alvo) {
    const d = alvo.d;
    atacar = d < alcanceBasico * 1.1;
    if (vidaPct < 0.3 && !alvo.i.chefe && d < 300) {
      // pouca vida: recua
      quer = { x: s.x + (s.x - alvo.i.x), y: s.y + (s.y - alvo.i.y) };
    } else if (d > distIdeal + 20) quer = { x: alvo.i.x, y: alvo.i.y };
    else if (d < distIdeal - 40 && !dePerto) quer = { x: s.x + (s.x - alvo.i.x), y: s.y + (s.y - alvo.i.y) };
    else {
      // na distância certa: anda de lado (fica mais difícil de acertar)
      const ang = Math.atan2(alvo.i.y - s.y, alvo.i.x - s.x) + Math.PI / 2 * (Math.floor(a / 2) % 2 ? 1 : -1);
      quer = { x: s.x + Math.cos(ang) * 80, y: s.y + Math.sin(ang) * 80 };
    }
  }

  // nada para lutar por perto: itens, baús e orbes
  if (!quer) {
    const coisas: { x: number; y: number }[] = [];
    for (const l of sim.state.loots.values()) if (!l.dono || l.dono === s.id) coisas.push(l);
    if (!p.pergunta) for (const c of sim.state.chests.values()) coisas.push(c);
    if (s.superCarga < 3) for (const o of sim.state.orbes.values()) coisas.push(o);
    const c = coisas.map(o => ({ o, d: dist(s.x, s.y, o.x, o.y) })).sort((x, y) => x.d - y.d)[0];
    if (c && c.d < 1400) quer = { x: c.o.x, y: c.o.y };
  }
  // ainda nada: caça o inimigo mais longe ou passeia pelo mapa
  if (!quer) {
    const longe = perto(inimigos, 1e9)[0];
    if (longe) quer = { x: longe.i.x, y: longe.i.y };
    else {
      if (!b.passeio || a > b.passeio.ate || dist(s.x, s.y, b.passeio.x, b.passeio.y) < 60) {
        b.passeio = { x: 200 + sim.rng() * (sim.state.mapaW - 400), y: 200 + sim.rng() * (sim.state.mapaH - 400), ate: a + 6 };
      }
      quer = b.passeio;
    }
    // sem nada por perto: pergunta para carregar o Superpoder
    if (s.superCarga < 3 && a - p.ultimaPergunta > 12 && sim.rng() < 0.15) sim.pedirPergunta(s.id);
  }

  // preso num obstáculo? contorna por um tempinho
  if (a - b.ultPos.t > 1) {
    const andou = dist(s.x, s.y, b.ultPos.x, b.ultPos.y);
    if (andou < 12 && quer && dist(s.x, s.y, quer.x, quer.y) > 60 && a > b.desvioAte) {
      const ang = Math.atan2(quer.y - s.y, quer.x - s.x) + (sim.rng() < 0.5 ? 1 : -1) * (Math.PI / 2 + sim.rng() * 0.6);
      b.desvio = { x: Math.cos(ang), y: Math.sin(ang) };
      b.desvioAte = a + 0.6 + sim.rng() * 0.6;
    }
    b.ultPos = { x: s.x, y: s.y, t: a };
  }
  if (a < b.desvioAte) sim.mover(s.id, b.desvio.x, b.desvio.y);
  else if (quer) {
    const dx = quer.x - s.x, dy = quer.y - s.y, l = Math.hypot(dx, dy);
    sim.mover(s.id, l > 8 ? dx / l : 0, l > 8 ? dy / l : 0);
  } else sim.mover(s.id, 0, 0);

  // ataque básico com mira automática (o servidor mira no inimigo mais perto)
  sim.atacar(s.id, atacar);
  // poderes: usa quando há inimigo no alcance (o Superpoder só com a barra cheia e alvo bem perto)
  if (alvo) {
    for (const slot of [0, 1] as const) {
      const id = slot === 0 ? s.pw0 : s.pw1;
      const def = PODERES[id];
      const pronto = slot === 0 ? s.cd0 <= 0 : s.cd1 <= 0;
      if (!def || !pronto) continue;
      const alc = alcanceMira(def) || 160;
      if (alvo.d <= alc || def.kind === 'buff' || (def.kind === 'cura' && vidaPct < 0.7)) { sim.poder(s.id, slot); break; }
    }
    if (s.superCarga >= 3 && alvo.d < 260) sim.poder(s.id, 2);
  }
}
