import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BAUS_POR_FASE, BAU_RESPAWN_S, NUM_FASES, RAIO_JOGADOR, type Question } from '@rpg/shared';
import { Sim } from '../src/sim/Sim';
import { vidaChefe } from '../src/sim/chefe';
import { causarDano, danificarObstaculo, usarPoder } from '../src/sim/combate';
import { criarObstaculo } from '../src/sim/world';

const banco: Question[] = JSON.parse(readFileSync(new URL('../../content/perguntas.json', import.meta.url), 'utf8'));

function novaPartida(jogadores: { classe: 'mago' | 'guerreiro' | 'druida' }[]) {
  const msgs: { pid: string; tipo: string; msg: any }[] = [];
  const sim = new Sim(banco, { enviar: (pid, tipo, msg) => msgs.push({ pid, tipo, msg }) }, { seed: 42, rapido: true });
  const ps = jogadores.map((j, i) => sim.adicionarJogador(`p${i}`, { nome: `J${i}`, classe: j.classe }));
  expect(sim.iniciarPartida()).toBeNull();
  return { sim, ps, msgs };
}

const avancar = (sim: Sim, segundos: number) => { for (let t = 0; t < segundos; t += 0.05) sim.tick(0.05); };
const terminarFase = (sim: Sim) => { (sim as any).fimEtapa = sim.agora; sim.tick(0.05); };
const qtdItens = (p: { mochila: unknown[]; equip: Record<string, unknown> }) => p.mochila.length + Object.values(p.equip).filter(Boolean).length;

describe('teleporte do mago', () => {
  it('atravessa um obstáculo no caminho', () => {
    const { sim, ps: [mago] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    sim.state.obstaculos.clear();
    sim.monsters.clear(); sim.state.monsters.clear();
    mago.s.x = 600; mago.s.y = 600; mago.s.dirX = 1; mago.s.dirY = 0;
    sim.state.obstaculos.push(criarObstaculo(700, 600, 44, 'pedra'));
    usarPoder(sim, mago, 1);
    expect(mago.s.x).toBeGreaterThan(700 + 44 + RAIO_JOGADOR);
    expect(mago.s.y).toBe(600);
  });

  it('recua quando o destino cai dentro de um obstáculo', () => {
    const { sim, ps: [mago] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    sim.state.obstaculos.clear();
    mago.s.x = 600; mago.s.y = 600; mago.s.dirX = 1; mago.s.dirY = 0;
    sim.state.obstaculos.push(criarObstaculo(860, 600, 40, 'pedra'));
    usarPoder(sim, mago, 1);
    expect(mago.s.x).toBeLessThanOrEqual(860 - 40 - RAIO_JOGADOR);
    expect(mago.s.x).toBeGreaterThan(700);
  });
});

describe('fases', () => {
  it(`a partida tem ${NUM_FASES} fases com temas diferentes`, () => {
    const { sim } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    expect(sim.temasPartida).toHaveLength(NUM_FASES);
    expect(new Set(sim.temasPartida).size).toBe(NUM_FASES);
  });

  it('baús abertos reaparecem', () => {
    const { sim, ps: [a] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    expect(sim.state.chests.size).toBe(BAUS_POR_FASE);
    for (let i = 0; i < BAUS_POR_FASE; i++) {
      const bau = [...sim.state.chests.values()][0];
      a.s.x = bau.x; a.s.y = bau.y;
      sim.tick(0.05);
      sim.responder(a.s.id, 0);
      (a.t as any).protegido = 0;
    }
    expect(sim.state.chests.size).toBe(0);
    a.s.x = 50; a.s.y = 50;
    avancar(sim, BAU_RESPAWN_S + 0.5);
    expect(sim.state.chests.size).toBe(BAUS_POR_FASE);
  });
});

describe('chefão', () => {
  it('tem mais vida quando há mais jogadores', () => {
    expect(vidaChefe(1, 6)).toBeGreaterThan(vidaChefe(1, 2));
    expect(vidaChefe(NUM_FASES, 2)).toBeGreaterThan(vidaChefe(1, 2));
  });

  it('aparece no fim da fase e dá item só para quem ajudou', () => {
    const { sim, ps: [a, b], msgs } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    terminarFase(sim);
    expect(sim.state.emChefe).toBe(true);
    const chefe = sim.monsters.get(sim.state.chefe)!;
    expect(chefe).toBeTruthy();
    expect(chefe.s.vidaMax).toBe(vidaChefe(1, 2));
    expect(sim.monsters.size).toBe(1); // monstros comuns somem

    const antesA = qtdItens(a), antesB = qtdItens(b);
    const alvo = { kind: 'm' as const, id: chefe.s.id, x: chefe.s.x, y: chefe.s.y, raio: chefe.s.raio, m: chefe };
    causarDano(sim, alvo, chefe.s.vida + 10, a.s.id);
    expect(sim.state.chefe).toBe('');
    expect(qtdItens(a)).toBe(antesA + 1);
    expect(qtdItens(b)).toBe(antesB);
    const itemA = [...a.mochila, ...Object.values(a.equip)].at(-1);
    expect(['epico', 'lendario']).toContain(itemA?.raridade);
    expect(msgs.some(m => m.pid === b.s.id && m.tipo === 'aviso' && /não ajudou/.test(m.msg.texto))).toBe(true);

    // depois da comemoração vai para a próxima fase
    avancar(sim, 6);
    expect(sim.fase).toBe(2);
    expect(sim.state.emChefe).toBe(false);
  });

  it('foge se o tempo acabar', () => {
    const { sim, ps: [a] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    terminarFase(sim);
    const antes = qtdItens(a);
    terminarFase(sim);
    expect(sim.state.chefe).toBe('');
    expect(qtdItens(a)).toBe(antes);
  });
});

describe('superpoder e obstáculos', () => {
  it('causar dano enche a barra do Superpoder', () => {
    const { sim, ps: [a] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    const m = [...sim.monsters.values()][0];
    m.s.vida = m.s.vidaMax = 10_000;
    causarDano(sim, { kind: 'm', id: m.s.id, x: m.s.x, y: m.s.y, raio: m.s.raio, m }, 300, a.s.id);
    expect(a.s.superCarga).toBe(2);
    causarDano(sim, { kind: 'm', id: m.s.id, x: m.s.x, y: m.s.y, raio: m.s.raio, m }, 3000, a.s.id);
    expect(a.s.superCarga).toBe(3);
  });

  it('caixote quebra e some do mapa; pedra não quebra', () => {
    const { sim, ps: [a] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    const caixote = criarObstaculo(500, 500, 28, 'caixote', false, 30);
    const pedra = criarObstaculo(700, 500, 40, 'pedra');
    sim.state.obstaculos.push(caixote, pedra);
    expect(danificarObstaculo(sim, pedra, 999, a.s.id)).toBe(false);
    expect(danificarObstaculo(sim, caixote, 10, a.s.id, 'fogo')).toBe(false); // fogo: 25 de dano
    expect(caixote.vida).toBe(5);
    expect(danificarObstaculo(sim, caixote, 10, a.s.id)).toBe(true);
    expect([...sim.state.obstaculos].includes(caixote)).toBe(false);
    expect([...sim.state.obstaculos].includes(pedra)).toBe(true);
  });
});

describe('mira', () => {
  it('teleporte vai até onde o jogador mirou', () => {
    const { sim, ps: [mago] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    sim.state.obstaculos.clear();
    mago.s.x = 600; mago.s.y = 600;
    sim.poder(mago.s.id, 1, { dx: 0, dy: 1, dist: 0.5 });
    expect(mago.s.x).toBe(600);
    expect(mago.s.y).toBeCloseTo(600 + 130, 0);
  });

  it('ataque básico só sai segurando e vai na direção mirada', () => {
    const { sim, ps: [a] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    sim.monsters.clear(); sim.state.monsters.clear();
    sim.tick(0.05);
    expect(sim.projs.size).toBe(0);
    sim.atacar(a.s.id, true, 0, -1);
    sim.tick(0.05);
    const tiro = [...sim.projs.values()][0];
    expect(tiro).toBeTruthy();
    expect(tiro.vx).toBeCloseTo(0, 5);
    expect(tiro.vy).toBeLessThan(0);
    sim.atacar(a.s.id, false);
    sim.projs.clear(); sim.state.projs.clear();
    avancar(sim, 2);
    expect(sim.projs.size).toBe(0);
  });

  it('área cai no ponto mirado', () => {
    const { sim, ps: [a] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    a.s.superCarga = 3; a.s.x = 1000; a.s.y = 800;
    sim.poder(a.s.id, 2, { dx: 1, dy: 0, dist: 0.5 });
    const area = [...sim.areas.values()][0];
    expect(area.s.x).toBe(Math.round(1000 + 220 * 1.6 * 0.5));
    expect(area.s.y).toBe(800);
  });
});

describe('poderes encontrados', () => {
  it('tomo de poder ensina e pode ser equipado no slot certo', () => {
    const { sim, ps: [a] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    expect([...sim.state.loots.values()].filter(l => l.raridade === 'poder').length).toBe(2);
    sim.darPoder(a, 'bomba');
    sim.darPoder(a, 'tempestade');
    expect(a.grimorio).toContain('bomba');
    sim.equiparPoder(a.s.id, 'bomba', 2); // comum não vai no super
    expect(a.s.pw2).toBe('mago_2');
    sim.equiparPoder(a.s.id, 'bomba', 1);
    expect(a.s.pw1).toBe('bomba');
    sim.equiparPoder(a.s.id, 'bomba', 0); // troca de lugar com o do slot 1
    expect([a.s.pw0, a.s.pw1]).toEqual(['bomba', 'mago_0']);
    sim.equiparPoder(a.s.id, 'tempestade', 2);
    expect(a.s.pw2).toBe('tempestade');
    a.s.superCarga = 3;
    sim.poder(a.s.id, 2, { dx: 1, dy: 0, dist: 1 });
    expect([...sim.areas.values()][0].s.icone).toBe('⛈️');
  });
});

describe('mochila', () => {
  const item = (id: string, slot: 'arma' | 'botas', forca: number, tag?: 'mago' | 'guerreiro') =>
    ({ id, nome: id, slot, raridade: 'comum' as const, icone: '?', tag, bonus: slot === 'arma' ? { magia: forca } : { velocidade: forca } });

  it('equipar melhores e esvaziar mochila', () => {
    const { sim, ps: [a] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    a.equip = { arma: item('fraca', 'arma', 5, 'mago') };
    a.mochila = [item('forte', 'arma', 20, 'mago'), item('outra', 'arma', 50, 'guerreiro'), item('bota', 'botas', 10), item('lixo', 'arma', 1, 'mago')];
    sim.autoEquipar(a.s.id);
    expect(a.equip.arma?.id).toBe('outra'); // pontuação decide
    expect(a.equip.botas?.id).toBe('bota');
    a.equip.arma = item('forte2', 'arma', 20, 'mago');
    a.mochila = [item('fraca', 'arma', 5, 'mago'), item('outra', 'arma', 50, 'guerreiro'), item('melhor', 'arma', 40, 'mago')];
    sim.esvaziar(a.s.id);
    expect(a.mochila.map(i => i.id)).toEqual(['melhor']);
  });
});

describe('opções da partida', () => {
  it('muda número de fases e tempos, com limites', () => {
    const msgs: unknown[] = [];
    const sim = new Sim(banco, { enviar: (...m) => msgs.push(m) }, { seed: 1 });
    sim.configurar({ fases: 9, tempoFase: 60, tempoChefe: 5, chanceDrop: 2, raridade: [0, 0, 0, 100] });
    expect(sim.numFases).toBe(5);
    expect(sim.tempos.fase).toBe(60);
    expect(sim.tempos.chefe).toBe(20);
    expect(sim.state.numFases).toBe(5);
    expect(JSON.parse(sim.state.config).raridade).toEqual([0, 0, 0, 100]);
    expect(sim.novoItem().raridade).toBe('lendario');
    sim.adicionarJogador('a', { nome: 'A' }); sim.adicionarJogador('b', { nome: 'B' });
    sim.iniciarPartida();
    expect(sim.temasPartida).toHaveLength(5);
    sim.configurar({ fases: 1 }); // não muda no meio da partida
    expect(sim.numFases).toBe(5);
  });

  it('pódio volta para a sala quando todos pedem', () => {
    const { sim, ps: [a, b] } = novaPartida([{ classe: 'mago' }, { classe: 'guerreiro' }]);
    sim.iniciarPodio(a.s.id);
    sim.voltarMenu(a.s.id);
    expect(sim.etapa).toBe('podio');
    sim.voltarMenu(b.s.id);
    expect(sim.etapa).toBe('lobby');
  });
});
