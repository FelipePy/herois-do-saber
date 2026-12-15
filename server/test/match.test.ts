import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, type Room } from 'colyseus.js';
import { iniciarServidor } from '../src/index';
import { CLASS_IDS, NUM_FASES } from '@rpg/shared';

const PORTA = 25000 + Math.floor(Math.random() * 5000);
const URL = `ws://localhost:${PORTA}`;
let srv: Awaited<ReturnType<typeof iniciarServidor>>;

const esperar = (ms: number) => new Promise(r => setTimeout(r, ms));
async function ate(cond: () => boolean, timeoutMs: number, passo = 100) {
  const fim = Date.now() + timeoutMs;
  while (!cond()) {
    if (Date.now() > fim) throw new Error('tempo esgotado esperando condição');
    await esperar(passo);
  }
}

beforeAll(async () => {
  srv = await iniciarServidor({
    porta: PORTA, silencioso: true, seed: 123,
    tempos: { fase: 3, loja: 2, arenaZonaInicio: 2, arenaZonaDuracao: 4, podio: 2, chefe: 2 },
  });
});
afterAll(async () => { await srv.fechar(); });

describe('partida completa com 12 bots', () => {
  it('vai do lobby ao pódio com um único campeão', async () => {
    const bots: Room[] = [];
    const perguntasRecebidas: any[] = [];
    for (let i = 0; i < 12; i++) {
      const room = await new Client(URL).join('jogo', { nome: `Bot${i}`, classe: CLASS_IDS[i % CLASS_IDS.length], nivel: (['facil', 'medio', 'dificil'] as const)[i % 3] });
      room.onMessage('pergunta', (q: any) => {
        perguntasRecebidas.push(q);
        setTimeout(() => room.send('responder', { alternativa: Math.floor(Math.random() * q.alternativas.length) }), 50);
      });
      for (const t of ['resultado', 'inventario', 'aviso', 'fx']) room.onMessage(t, () => {});
      bots.push(room);
    }

    // 13º jogador é recusado
    await expect(new Client(URL).join('jogo', { nome: 'Extra' })).rejects.toThrow(/cheia/);

    const telao = await new Client(URL).join('jogo', { telao: true, chave: srv.chave });
    for (const t of ['fx', 'aviso']) telao.onMessage(t, () => {});
    await expect(new Client(URL).join('jogo', { telao: true, chave: 'errada' })).rejects.toThrow(/Chave/);

    await ate(() => telao.state.players?.size === 12, 3000);
    telao.send('admin', { acao: 'iniciar' });
    await ate(() => telao.state.etapa === 'fase', 3000);
    expect(telao.state.fase).toBe(1);
    expect(telao.state.monsters.size).toBeGreaterThan(10);

    // bots se movem, usam poderes e pedem perguntas
    const etapasVistas = new Set<string>();
    const acao = setInterval(() => {
      etapasVistas.add(`${telao.state.etapa}:${telao.state.fase}`);
      if (telao.state.chefe) etapasVistas.add('chefe');
      for (const b of bots) {
        b.send('mover', { x: Math.random() * 2 - 1, y: Math.random() * 2 - 1 });
        b.send('poder', Math.random() < 0.5 ? { slot: Math.floor(Math.random() * 3) } : { slot: Math.floor(Math.random() * 3), dx: Math.random() - 0.5, dy: Math.random() - 0.5, dist: Math.random() });
        b.send('atacar', Math.random() < 0.5 ? { ativo: true } : { ativo: true, dx: Math.random() - 0.5, dy: Math.random() - 0.5 });
        if (Math.random() < 0.2) b.send('pedirPergunta');
      }
    }, 200);

    await ate(() => telao.state.etapa === 'podio', 150_000); // folga: a suíte roda os testes em paralelo
    clearInterval(acao);

    for (let f = 1; f <= NUM_FASES; f++) expect(etapasVistas.has(`fase:${f}`)).toBe(true);
    expect(etapasVistas.has('chefe')).toBe(true);
    expect([...etapasVistas].some(e => e.startsWith('loja'))).toBe(true);
    expect([...etapasVistas].some(e => e.startsWith('arena'))).toBe(true);

    const vencedor = telao.state.vencedor;
    expect(vencedor).toBeTruthy();
    expect(telao.state.players.get(vencedor)).toBeTruthy();
    const podio = JSON.parse(telao.state.podio);
    expect(podio.campeao.id).toBe(vencedor);

    // perguntas nunca trazem a resposta
    expect(perguntasRecebidas.length).toBeGreaterThan(0);
    for (const q of perguntasRecebidas) expect(q).not.toHaveProperty('correta');

    // pódio volta ao lobby
    await ate(() => telao.state.etapa === 'lobby', 5000);
    for (const b of bots) await b.leave();
    await telao.leave();
  }, 180_000);

  it('recusa apelido repetido e permite reconectar', async () => {
    const a = await new Client(URL).join('jogo', { nome: 'Ana' });
    await expect(new Client(URL).join('jogo', { nome: 'ana' })).rejects.toThrow(/apelido/);
    const b = await new Client(URL).join('jogo', { nome: 'Bia' });
    const telao = await new Client(URL).join('jogo', { telao: true, chave: srv.chave });
    for (const r of [a, b, telao]) for (const t of ['fx', 'aviso', 'inventario']) r.onMessage(t, () => {});
    telao.send('admin', { acao: 'iniciar' });
    await ate(() => telao.state.etapa === 'fase', 3000);

    // entrada com partida em andamento é recusada
    await expect(new Client(URL).join('jogo', { nome: 'Atrasado' })).rejects.toThrow(/começou/);

    const token = a.reconnectionToken;
    const id = a.sessionId;
    (a.connection as any).close(); // queda de conexão (não consentida)
    await ate(() => telao.state.players.get(id)?.conectado === false, 3000);
    const a2 = await new Client(URL).reconnect(token);
    a2.onMessage('inventario', () => {});
    await ate(() => telao.state.players.get(id)?.conectado === true, 3000);
    expect(a2.sessionId).toBe(id);

    telao.send('admin', { acao: 'encerrar' });
    await ate(() => telao.state.etapa === 'lobby', 3000);
    await a2.leave(); await b.leave(); await telao.leave();
  }, 30_000);
});
