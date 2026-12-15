import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Question } from '@rpg/shared';
import { Sim } from '../src/sim/Sim';
import { adicionarBot, removerBots } from '../src/sim/bots';

const banco: Question[] = JSON.parse(readFileSync(new URL('../../content/perguntas.json', import.meta.url), 'utf8'));

describe('bots da Arena', () => {
  it('dá para encher a sala com 12 bots e eles jogam a partida inteira sozinhos até o pódio', () => {
    const sim = new Sim(banco, { enviar: () => {} }, { seed: 11, tempos: { fase: 25, loja: 3, arenaZonaInicio: 10, arenaZonaDuracao: 30, podio: 2, chefe: 20 } });
    sim.configurar({ modo: 'arena', fases: 2 });
    for (let i = 0; i < 15; i++) adicionarBot(sim);
    expect(sim.players.size).toBe(12); // não passa do máximo
    expect(new Set([...sim.players.values()].map(p => p.s.nome)).size).toBe(12);
    expect(sim.iniciarPartida()).toBeNull();
    const etapas = new Set<string>();
    const x0 = new Map([...sim.players.values()].map(p => [p.s.id, p.s.x]));
    let andaram = 0;
    for (let i = 0; i < 20 * 400 && sim.etapa !== 'podio'; i++) {
      sim.tick(0.05);
      sim.fx = [];
      etapas.add(sim.etapa);
      if (i === 100) andaram = [...sim.players.values()].filter(p => Math.abs(p.s.x - (x0.get(p.s.id) ?? 0)) > 50).length;
    }
    expect(andaram).toBeGreaterThan(6);
    expect(etapas.has('loja')).toBe(true);
    expect(etapas.has('arena')).toBe(true);
    expect(sim.etapa).toBe('podio');
    const ps = [...sim.players.values()];
    expect(ps.reduce((n, p) => n + p.s.monstros, 0)).toBeGreaterThan(10); // caçaram monstros
    expect(ps.reduce((n, p) => n + p.s.acertos, 0)).toBeGreaterThan(0); // responderam perguntas
    expect(ps.reduce((n, p) => n + p.s.pvp, 0)).toBeGreaterThan(0); // lutaram na arena
    expect(sim.state.vencedor).toBeTruthy();
  }, 120_000);

  it('bots saem com "tirar os bots" e não entram no modo Castelo', () => {
    const sim = new Sim(banco, { enviar: () => {} }, { seed: 3 });
    sim.adicionarJogador('humano', { nome: 'Ana' });
    adicionarBot(sim); adicionarBot(sim);
    expect(sim.players.size).toBe(3);
    removerBots(sim);
    expect([...sim.players.keys()]).toEqual(['humano']);
    adicionarBot(sim);
    sim.configurar({ modo: 'castelo' });
    expect(sim.iniciarPartida()).toBeNull();
    expect([...sim.players.values()].some(p => p.bot)).toBe(false);
  });
});
