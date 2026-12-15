import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FIS, LOJA_CASTELO, MOEDAS_TESOURO, NUM_FASES_CASTELO, SOLIDOS, TILE, chaveTile, montarCastelo, moverCorpo, tileEm, type Question } from '@rpg/shared';
import { Sim } from '../src/sim/Sim';
import { vidaChefeCastelo } from '../src/sim/castelo';

const banco: Question[] = JSON.parse(readFileSync(new URL('../../content/perguntas.json', import.meta.url), 'utf8'));

function novoCastelo(n = 1) {
  const msgs: { pid: string; tipo: string; msg: any }[] = [];
  const sim = new Sim(banco, { enviar: (pid, tipo, msg) => msgs.push({ pid, tipo, msg }) }, { seed: 3 });
  sim.configurar({ modo: 'castelo' });
  const ps = Array.from({ length: n }, (_, i) => sim.adicionarJogador(`p${i}`, { nome: `J${i}`, classe: 'guerreiro' }));
  expect(sim.iniciarPartida()).toBeNull();
  return { sim, ps, msgs, c: sim.castelo! };
}
const achar = (ch: string, fase = 1) => {
  const n = montarCastelo(fase);
  for (let ty = 0; ty < n.h; ty++) for (let tx = 0; tx < n.w; tx++) if (n.grade[ty][tx] === ch) return { tx, ty };
  throw new Error(`sem ${ch}`);
};

describe('mapa do castelo', () => {
  it('tem início, altar do Pulo Duplo, chefão, perigos novos e bordas fechadas', () => {
    const n = montarCastelo();
    expect(n.grade).toHaveLength(n.h);
    for (const l of n.grade) expect(l).toHaveLength(n.w);
    for (const ch of ['A', 'c', 'E', 'x', 'H', 'V', 'q', 'k', 'r']) expect(() => achar(ch)).not.toThrow();
    expect(() => achar('?')).toThrow(); // não tem mais bloco de pergunta
    expect(n.coisas.some(c => c.tipo === 'z' || c.tipo === 'Z')).toBe(true);
    expect(n.coisas.filter(c => c.tipo === 'K')).toHaveLength(1);
    for (let x = 0; x < n.w; x++) { expect(SOLIDOS.has(n.grade[0][x])).toBe(true); expect(SOLIDOS.has(n.grade[n.h - 1][x])).toBe(true); }
    for (let y = 0; y < n.h; y++) { expect(SOLIDOS.has(n.grade[y][0])).toBe(true); expect(SOLIDOS.has(n.grade[y][n.w - 1])).toBe(true); }
    // o herói começa em cima de chão
    expect(SOLIDOS.has(tileEm(n, Math.floor(n.inicio.x / TILE), n.inicio.y / TILE))).toBe(true);
  });

  it('corpo cai e para no chão; plataforma vazada segura por cima e deixa descer', () => {
    const solido = (tx: number, ty: number) => ty >= 10;
    const vazada = (tx: number, ty: number) => ty === 5;
    const c = { x: 100, y: 100, w: FIS.corpoW, h: FIS.corpoH, vx: 0, vy: 0 };
    for (let i = 0; i < 60; i++) { c.vy += FIS.gravidade / 60; moverCorpo(c, 1 / 60, solido, vazada); }
    expect(c.y).toBe(5 * TILE);
    for (let i = 0; i < 60; i++) { c.vy += FIS.gravidade / 60; moverCorpo(c, 1 / 60, solido, vazada, true); }
    expect(c.y).toBe(10 * TILE);
    // subir por baixo atravessa a vazada
    c.vy = -900;
    for (let i = 0; i < 20; i++) moverCorpo(c, 1 / 60, solido, vazada);
    expect(c.y).toBeLessThan(5 * TILE);
  });
});

describe('modo castelo', () => {
  it('dá para começar sozinho', () => {
    const { sim, ps: [p] } = novoCastelo(1);
    expect(sim.etapa).toBe('castelo');
    expect(p.s.vida).toBe(7); // guerreiro tem mais corações
    expect(sim.state.monsters.size).toBeGreaterThan(5);
  });

  it('moedas, inimigos, espinhos e morte com volta na lanterna', () => {
    const { sim, ps: [p], c, msgs } = novoCastelo(1);
    const moeda = achar('o');
    p.s.x = moeda.tx * TILE + 16; p.s.y = (moeda.ty + 1) * TILE;
    c.mensagem(p.s.id, { t: 'pegar', tx: moeda.tx, ty: moeda.ty });
    c.mensagem(p.s.id, { t: 'pegar', tx: moeda.tx, ty: moeda.ty });
    expect(p.s.moedas).toBe(1);
    expect([...sim.state.removidos]).toContain(chaveTile(moeda.tx, moeda.ty));

    const ini = [...c.inimigos.values()].find(i => i.tipo === 'w')!;
    p.s.x = ini.s.x + 30; p.s.y = ini.s.y;
    for (let i = 0; i < 3; i++) { c.mensagem(p.s.id, { t: 'golpe', id: ini.s.id }); sim.tick(0.25); }
    expect(c.inimigos.has(ini.s.id)).toBe(false);

    const vida = p.s.vida;
    c.mensagem(p.s.id, { t: 'ferido' });
    c.mensagem(p.s.id, { t: 'ferido' }); // invulnerável logo depois
    expect(p.s.vida).toBe(vida - 1);
    for (let i = 0; i < 10; i++) { sim.tick(1.3); c.mensagem(p.s.id, { t: 'ferido' }); if (!p.s.vivo) break; }
    expect(p.s.vivo).toBe(false);
    for (let i = 0; i < 50; i++) sim.tick(0.05);
    expect(p.s.vivo).toBe(true);
    expect(msgs.some(m => m.tipo === 'plat' && m.msg.t === 'ir')).toBe(true);
  });

  it('vidas do time: cair gasta uma, vida extra dá uma, sem vidas é fim de jogo', () => {
    const { sim, ps: [p], c } = novoCastelo(1);
    const inicio = sim.state.vidasTime;
    expect(inicio).toBe(4);
    c.mensagem(p.s.id, { t: 'lava' });
    expect(p.s.vivo).toBe(false);
    expect(sim.state.vidasTime).toBe(inicio - 1);
    for (let i = 0; i < 50; i++) sim.tick(0.05);
    expect(p.s.vivo).toBe(true);
    // vida extra
    const v = achar('V');
    p.s.x = v.tx * TILE + 16; p.s.y = (v.ty + 1) * TILE;
    c.mensagem(p.s.id, { t: 'pegar', tx: v.tx, ty: v.ty });
    expect(sim.state.vidasTime).toBe(inicio);
    // gasta todas e cai mais uma vez: fim de jogo
    for (let i = 0; i <= inicio; i++) {
      c.mensagem(p.s.id, { t: 'lava' });
      for (let k = 0; k < 50; k++) sim.tick(0.05);
    }
    for (let k = 0; k < 100 && sim.etapa === 'castelo'; k++) sim.tick(0.05);
    expect(sim.etapa).toBe('podio');
    expect(JSON.parse(sim.state.podio)).toMatchObject({ modo: 'castelo', resultado: 'derrota', fase: 1 });
  });

  it('altar libera a habilidade para o time ao acertar a pergunta', () => {
    const { sim, ps: [a, b], c } = novoCastelo(2);
    const altar = achar('A');
    a.s.x = altar.tx * TILE + 16; a.s.y = (altar.ty + 1) * TILE;
    c.mensagem(a.s.id, { t: 'altar', tx: altar.tx, ty: altar.ty });
    expect(a.pergunta?.origem).toBe('altar');
    sim.responder(a.s.id, (a.pergunta!.q.correta + 1) % a.pergunta!.q.alternativas.length);
    expect(sim.state.habilidades).toBe('');
    for (let i = 0; i < 70; i++) sim.tick(0.05);
    c.mensagem(a.s.id, { t: 'altar', tx: altar.tx, ty: altar.ty });
    sim.responder(a.s.id, a.pergunta!.q.correta);
    expect(sim.state.habilidades).toBe('pulo');
    expect(b.s.id).toBeTruthy();
  });

  it('chefões ficam mais fortes; entre as fases abre o mapa; depois do último continua no mapa até o telão encerrar', () => {
    expect(vidaChefeCastelo(4)).toBeGreaterThan(vidaChefeCastelo(1));
    const { sim, ps: [p], c } = novoCastelo(1);
    sim.castelo!.habilidades.add('pulo');
    const vidas: number[] = [];
    for (let fase = 1; fase <= NUM_FASES_CASTELO; fase++) {
      if (fase > 1) {
        // a fase não avança sozinha: o mapa abre e alguém escolhe
        expect(sim.state.mapaAberto).toBe(true);
        expect(sim.state.faseMax).toBe(fase);
        expect(c.escolherFase(fase + 1)).toBe(false); // ainda trancada
        expect(c.escolherFase(fase)).toBe(true);
      }
      expect(sim.state.fase).toBe(fase);
      expect(sim.state.mapaAberto).toBe(false);
      const chefe = [...c.inimigos.values()].find(i => i.tipo === 'K')!;
      vidas.push(chefe.s.vidaMax);
      p.s.x = chefe.s.x - 60; p.s.y = chefe.s.y;
      sim.tick(0.05); // ativa a luta
      expect(c.chefeAtivo).toBe(true);
      for (let i = 0; i < 200 && c.inimigos.has(chefe.s.id); i++) {
        p.s.x = chefe.s.x - 60; p.s.y = chefe.s.y; p.s.vivo = true;
        c.mensagem(p.s.id, { t: 'golpe', id: chefe.s.id }); sim.tick(0.2);
      }
      expect(sim.state.chefe).toBe('');
      for (let i = 0; i < 100; i++) sim.tick(0.05);
    }
    expect(vidas[NUM_FASES_CASTELO - 1]).toBeGreaterThan(vidas[0]);
    expect(sim.state.concluidas).toBe(Array.from({ length: NUM_FASES_CASTELO }, (_, i) => i + 1).join(','));
    expect(sim.castelo!.habilidades.has('pulo')).toBe(true); // habilidades continuam entre as fases
    // depois do chefão final: volta para o mapa (dá para rejogar as fases com as habilidades novas)
    expect(sim.etapa).toBe('castelo');
    expect(sim.state.mapaAberto).toBe(true);
    expect(c.escolherFase(1)).toBe(true);
    c.voltarAoMapa();
    // o telão termina a aventura: pódio de vitória
    c.encerrarAventura();
    expect(sim.etapa).toBe('podio');
    expect(JSON.parse(sim.state.podio)).toMatchObject({ modo: 'castelo', resultado: 'vitoria' });
  });

  it('cada herói tem sua especialidade', () => {
    const msgs: { pid: string; tipo: string; msg: any }[] = [];
    const sim = new Sim(banco, { enviar: (pid, tipo, msg) => msgs.push({ pid, tipo, msg }) }, { seed: 3 });
    sim.configurar({ modo: 'castelo' });
    const classes = ['druida', 'guerreiro', 'elementalista', 'ninja', 'mago', 'arqueiro'] as const;
    const [dru, gue, ele, nin, mag, arq] = classes.map((cl, i) => sim.adicionarJogador(`p${i}`, { nome: cl, classe: cl }));
    sim.iniciarPartida();
    const c = sim.castelo!;
    expect(gue.s.vidaMax).toBeGreaterThan(mag.s.vidaMax); // guerreiro aguenta mais
    for (const q of [dru, gue, ele, nin, mag, arq]) { q.s.x = 600; q.s.y = 1344; }
    // cura: druida cura os amigos perto
    gue.s.vida = 2;
    c.mensagem(dru.s.id, { t: 'especial', d: 1 });
    expect(gue.s.vida).toBe(4);
    c.mensagem(dru.s.id, { t: 'especial', d: 1 }); // recarga
    expect(gue.s.vida).toBe(4);
    // escudo: guerreiro e quem está perto não levam dano
    c.mensagem(gue.s.id, { t: 'especial', d: 1 });
    const vidaMago = mag.s.vida;
    c.mensagem(mag.s.id, { t: 'ferido' });
    expect(mag.s.vida).toBe(vidaMago);
    // nevasca congela os inimigos em volta
    const ini = [...c.inimigos.values()].find(i => i.tipo === 'w')!;
    ele.s.x = ini.s.x; ele.s.y = ini.s.y;
    c.mensagem(ele.s.id, { t: 'especial', d: 1 });
    sim.tick(0.05);
    expect(ini.s.efeitos).toBe('congelado');
    const x0 = ini.s.x;
    for (let i = 0; i < 10; i++) sim.tick(0.05);
    expect(ini.s.x).toBe(x0);
    // ninja: 3 estrelas por vez; arqueiro: chuva de flechas
    const antes = c.tiros.size;
    c.mensagem(nin.s.id, { t: 'tiro', dx: 1, dy: 0, tipo: 'magia' });
    expect(c.tiros.size).toBe(antes + 3);
    c.mensagem(arq.s.id, { t: 'especial', d: 1 });
    for (let i = 0; i < 30; i++) sim.tick(0.05);
    expect(arq.s.cd0).toBeGreaterThan(10); // especial demora para recarregar
  });

  it('heróis de longe atacam à distância; magia tem recarga; ultimate precisa de carga', () => {
    const sim = new Sim(banco, { enviar: () => {} }, { seed: 3 });
    sim.configurar({ modo: 'castelo' });
    const mag = sim.adicionarJogador('m', { nome: 'Mago', classe: 'mago' });
    const gue = sim.adicionarJogador('g', { nome: 'Guerreiro', classe: 'guerreiro' });
    sim.iniciarPartida();
    const c = sim.castelo!;
    const meus = (pid: string) => [...c.tiros.values()].filter(t => t.dono === pid);
    // básico do mago é um tiro de longe
    c.mensagem(mag.s.id, { t: 'tiro', dx: 1, dy: 0, tipo: 'basico' });
    expect(meus(mag.s.id).map(t => t.s.icone)).toEqual(['✨']);
    // guerreiro ataca de perto: o "tiro básico" dele não existe
    c.mensagem(gue.s.id, { t: 'tiro', dx: 1, dy: 0, tipo: 'basico' });
    expect(meus(gue.s.id)).toHaveLength(0);
    // magia: a segunda logo em seguida não sai (recarga)
    c.mensagem(mag.s.id, { t: 'tiro', dx: 1, dy: 0, tipo: 'magia' });
    c.mensagem(mag.s.id, { t: 'tiro', dx: 1, dy: 0, tipo: 'magia' });
    expect(meus(mag.s.id).filter(t => t.s.icone === '🔥')).toHaveLength(1);
    sim.tick(0.05);
    expect(mag.s.cd1).toBeGreaterThan(0);
    // ultimate: sem carga não sai; dano em inimigos enche a barra
    c.mensagem(mag.s.id, { t: 'ultimate', d: 1 });
    expect(mag.s.superCarga).toBe(0);
    const ini = [...c.inimigos.values()].find(i => i.tipo === 'w')!;
    ini.s.vida = ini.s.vidaMax = 1000;
    for (let i = 0; i < 40; i++) { mag.s.x = ini.s.x; mag.s.y = ini.s.y; c.mensagem(mag.s.id, { t: 'golpe', id: ini.s.id }); sim.tick(0.2); }
    expect(mag.s.superCarga).toBe(3);
    c.mensagem(mag.s.id, { t: 'ultimate', d: 1 });
    expect(mag.s.superCarga).toBe(0);
    // meteoros caindo (contados logo que nascem, antes de acertarem algo)
    let meteoros = 0;
    for (let i = 0; i < 40; i++) {
      sim.tick(0.01);
      meteoros = Math.max(meteoros, [...c.tiros.values()].filter(t => t.dono === mag.s.id && t.dano === 3).length);
    }
    expect(meteoros).toBeGreaterThan(0);
  });

  it('mapa: dá para voltar e rejogar uma fase; no meio de uma fase dá para voltar ao mapa', () => {
    const { sim, c } = novoCastelo(1);
    expect(c.voltarAoMapa()).toBe(true);
    expect(sim.state.mapaAberto).toBe(true);
    expect(sim.state.monsters.size).toBe(0);
    expect(c.escolherFase(1)).toBe(true);
    expect(sim.state.mapaAberto).toBe(false);
    expect(sim.state.monsters.size).toBeGreaterThan(5);
  });

  it('com telão conectado, só ele escolhe a fase; sem telão, qualquer jogador escolhe', () => {
    const { sim, ps: [p], c } = novoCastelo(1);
    c.voltarAoMapa();
    sim.telaoConectado = () => true;
    c.mensagem(p.s.id, { t: 'fase', n: 1 });
    expect(sim.state.mapaAberto).toBe(true);
    sim.telaoConectado = () => false;
    c.mensagem(p.s.id, { t: 'fase', n: 1 });
    expect(sim.state.mapaAberto).toBe(false);
  });

  it('loja do mapa: moedas compram coração, vida do time, ultimate e coroa', () => {
    const { sim, ps: [p], c } = novoCastelo(1);
    p.s.moedas = 1000;
    c.mensagem(p.s.id, { t: 'comprar', item: 'coracao' });
    expect(p.s.moedas).toBe(1000); // fora do mapa a loja está fechada
    c.voltarAoMapa();
    const vidaMax = p.s.vidaMax, vidas = sim.state.vidasTime;
    for (let i = 0; i < 5; i++) c.mensagem(p.s.id, { t: 'comprar', item: 'coracao' });
    expect(p.s.vidaMax).toBe(vidaMax + LOJA_CASTELO.coracao.max); // tem limite
    c.mensagem(p.s.id, { t: 'comprar', item: 'vida' });
    expect(sim.state.vidasTime).toBe(vidas + 1);
    c.mensagem(p.s.id, { t: 'comprar', item: 'ultimate' });
    expect(p.s.superCarga).toBe(3);
    c.mensagem(p.s.id, { t: 'comprar', item: 'coroa' });
    expect(p.s.coroa).toBe(true);
    const gasto = LOJA_CASTELO.coracao.preco * 3 + LOJA_CASTELO.vida.preco + LOJA_CASTELO.ultimate.preco + LOJA_CASTELO.coroa.preco;
    expect(p.s.moedas).toBe(1000 - gasto);
    p.s.moedas = 5;
    c.mensagem(p.s.id, { t: 'comprar', item: 'vida' });
    expect(sim.state.vidasTime).toBe(vidas + 1); // sem moedas não compra
  });

  it('baú secreto: pergunta certa dá moedas para o time e fica aberto para sempre', () => {
    const { sim, ps: [a, b], c } = novoCastelo(2);
    const bau = achar('E');
    a.s.x = bau.tx * TILE + 16; a.s.y = (bau.ty + 1) * TILE;
    c.mensagem(a.s.id, { t: 'bau', tx: bau.tx, ty: bau.ty });
    expect(a.pergunta?.origem).toBe('tesouro');
    sim.responder(a.s.id, a.pergunta!.q.correta);
    expect(a.s.moedas).toBe(MOEDAS_TESOURO);
    expect(b.s.moedas).toBe(MOEDAS_TESOURO);
    expect(sim.state.segredos).toBe(`1:${bau.tx},${bau.ty}`);
    // rejogando a fase, o baú continua aberto
    c.voltarAoMapa(); c.escolherFase(1);
    for (let i = 0; i < 70; i++) sim.tick(0.05);
    a.s.x = bau.tx * TILE + 16; a.s.y = (bau.ty + 1) * TILE;
    c.mensagem(a.s.id, { t: 'bau', tx: bau.tx, ty: bau.ty });
    expect(a.pergunta).toBeNull();
  });

  it('cristal só quebra com Dash; chão rachado só com Pisão (e quebra o pedaço todo)', () => {
    const { sim, ps: [p], c } = novoCastelo(1);
    const k = achar('k');
    p.s.x = k.tx * TILE + 40; p.s.y = (k.ty + 1) * TILE;
    c.mensagem(p.s.id, { t: 'quebrar', tx: k.tx, ty: k.ty });
    expect(c.removidos.has(chaveTile(k.tx, k.ty))).toBe(false);
    c.habilidades.add('dash');
    c.mensagem(p.s.id, { t: 'quebrar', tx: k.tx, ty: k.ty });
    expect(c.removidos.has(chaveTile(k.tx, k.ty))).toBe(true);
    const r = achar('r');
    p.s.x = r.tx * TILE + 16; p.s.y = r.ty * TILE;
    c.mensagem(p.s.id, { t: 'quebrar', tx: r.tx, ty: r.ty });
    expect(c.removidos.has(chaveTile(r.tx, r.ty))).toBe(false);
    c.habilidades.add('pisao');
    c.mensagem(p.s.id, { t: 'quebrar', tx: r.tx, ty: r.ty });
    expect(c.removidos.has(chaveTile(r.tx, r.ty))).toBe(true);
    expect(c.removidos.has(chaveTile(r.tx + 1, r.ty))).toBe(true); // o vizinho rachado também
    expect(sim.state.removidos.length).toBeGreaterThan(2);
  });

  it('botão abre os portões da sala por um tempo', () => {
    const { sim, ps: [p], c } = novoCastelo(1);
    c.voltarAoMapa(); sim.state.faseMax = 4; c.escolherFase(4);
    const u = achar('u', 4), g = achar('G', 4);
    expect(c.solido(g.tx, g.ty)).toBe(true);
    p.s.x = u.tx * TILE + 16; p.s.y = (u.ty + 1) * TILE;
    c.mensagem(p.s.id, { t: 'botao', tx: u.tx, ty: u.ty });
    expect(c.solido(g.tx, g.ty)).toBe(false);
    for (let i = 0; i < 100; i++) sim.tick(0.05);
    expect(c.solido(g.tx, g.ty)).toBe(true);
  });

  it('monstros não enxergam através das paredes', () => {
    const { ps: [p], c } = novoCastelo(1);
    // atirador da cripta (em cima da plataforma de madeira); herói do outro lado da parede da câmara secreta
    const t = [...c.inimigos.values()].find(i => i.tipo === 't')!;
    p.s.x = t.s.x - 120; p.s.y = t.s.y;
    expect(c.maisPerto(t.s.x, t.s.y - 20, 600)).toBe(p);
    const k = achar('k');
    p.s.x = (k.tx - 3) * TILE; p.s.y = (k.ty + 1) * TILE; // dentro da câmara de cristal
    expect(c.visivel(t.s.x, t.s.y - 20, p.s.x, p.s.y - 20)).toBe(false);
    expect(c.maisPerto(t.s.x, t.s.y - 20, 2000)).toBeNull();
  });
});

describe('chefões do castelo: cada um luta do seu jeito', () => {
  /** Leva o time até o chefão da fase `n`, deixa o herói parado na frente dele e anota o que acontece. */
  function luta(n: number, segundos = 14) {
    const { sim, ps: [p], c, msgs } = novoCastelo(1);
    c.voltarAoMapa(); sim.state.faseMax = n; c.escolherFase(n);
    for (let i = 0; i < 20; i++) sim.tick(0.05);
    const chefe = [...c.inimigos.values()].find(i => i.tipo === 'K')!;
    chefe.s.vida = chefe.s.vidaMax = 99999;
    const sala = c.salaChefe();
    const fx: any[] = [];
    const tiros = { gravidade: 0, orbita: 0, segue: 0, chao: 0 };
    const vistos = new Set<string>();
    for (let i = 0; i < segundos * 20; i++) {
      p.s.vivo = true; p.s.vida = p.s.vidaMax;
      p.s.x = sala.x + sala.w / 2; p.s.y = sala.y + sala.h - TILE * 2;
      sim.tick(0.05);
      fx.push(...sim.fx); sim.fx = [];
      for (const t of c.tiros.values()) {
        if (vistos.has(t.s.id)) continue;
        vistos.add(t.s.id);
        if (t.gravidade) tiros.gravidade++;
        if (t.orbita) tiros.orbita++;
        if (t.segue) tiros.segue++;
        if (!t.gravidade && !t.orbita && !t.segue && Math.abs(t.vy) < 1 && Math.abs(t.vx) > 100) tiros.chao++;
      }
    }
    return { sim, c, chefe, fx, tiros, msgs, total: vistos.size };
  }

  it('Guardião do Portão: investida, onda de choque pelo chão e pedras do teto (com aviso)', () => {
    const { fx, tiros } = luta(1, 18);
    expect(fx.some(f => f.t === 'alerta')).toBe(true);
    expect(fx.some(f => f.t === 'alerta' && f.h)).toBe(true); // coluna de aviso das pedras
    expect(tiros.chao).toBeGreaterThan(0);
    expect(tiros.gravidade).toBeGreaterThan(0);
    expect(tiros.orbita + tiros.segue).toBe(0);
  });

  it('Golem de Cristal: escudo de cristais girando e estalactites', () => {
    const { tiros } = luta(2, 18);
    expect(tiros.orbita).toBe(8);
    expect(tiros.gravidade).toBeGreaterThanOrEqual(12);
    expect(tiros.segue).toBe(0);
  });

  it('Senhor dos Ventos: voa e manda ventania nos heróis da sala', () => {
    const { msgs, chefe, c } = luta(3, 18);
    expect(msgs.some(m => m.tipo === 'plat' && m.msg.t === 'vento')).toBe(true);
    void chefe; void c;
  });

  it('Lorde das Sombras: some e aparece, e solta orbes que perseguem', () => {
    const { tiros, fx } = luta(4, 18);
    expect(tiros.segue).toBeGreaterThan(0);
    expect(fx.filter(f => f.t === 'explosao').length).toBeGreaterThanOrEqual(2); // sumiu e apareceu
  });

  it('chefão não ataca quem ele não vê', () => {
    const { sim, ps: [p], c } = novoCastelo(1);
    c.voltarAoMapa(); sim.state.faseMax = 2; c.escolherFase(2);
    const chefe = [...c.inimigos.values()].find(i => i.tipo === 'K')!;
    const sala = c.salaChefe();
    p.s.x = sala.x + sala.w / 2; p.s.y = sala.y + sala.h - TILE * 2;
    sim.tick(0.05); // ativa a luta
    expect(c.chefeAtivo).toBe(true);
    // herói sai da sala (do outro lado da parede): nada de tiro
    for (let i = 0; i < 40; i++) sim.tick(0.05);
    c.tiros.clear(); sim.state.projs.clear();
    p.s.x = sala.x - TILE * 6; p.s.y = sala.y + TILE * 8;
    for (let i = 0; i < 160; i++) { p.s.vivo = true; sim.tick(0.05); }
    expect([...c.tiros.values()].filter(t => !t.doJogador).length).toBe(0);
    void chefe;
  });

  it('telão: libera habilidades e fases desde o começo (opções) ou no meio da aventura (mapa)', () => {
    const sim = new Sim(banco, { enviar: () => {} }, { seed: 3 });
    sim.configurar({ modo: 'castelo', habilidadesIniciais: ['dash', 'pisao', 'voar'], fasesLiberadas: 3 });
    expect(sim.config.habilidadesIniciais).toEqual(['dash', 'pisao']); // ignora o que não existe
    sim.adicionarJogador('p0', { nome: 'J0', classe: 'mago' });
    sim.iniciarPartida();
    const c = sim.castelo!;
    expect(sim.state.habilidades).toBe('dash,pisao');
    expect(sim.state.faseMax).toBe(3);
    expect(sim.state.mapaAberto).toBe(true); // com várias fases liberadas, começa no mapa
    expect(c.escolherFase(3)).toBe(true);
    c.voltarAoMapa();
    c.ajustar(['pulo'], 4);
    expect(sim.state.habilidades).toBe('pulo');
    expect(c.habilidades.has('dash')).toBe(false);
    expect(sim.state.faseMax).toBe(4);
    c.ajustar(undefined, 2);
    expect(sim.state.faseMax).toBe(2);
    // encerrar sem ter vencido o chefão final volta para a sala
    c.encerrarAventura();
    expect(sim.etapa).toBe('lobby');
  });

  it('fase secreta: o portal escondido descobre a fase no mapa; o portal de saída dela termina e dá moedas', () => {
    const { sim, ps: [p], c, msgs } = novoCastelo(1);
    const portal = achar('O');
    p.s.x = portal.tx * TILE + 16; p.s.y = (portal.ty + 1) * TILE;
    c.mensagem(p.s.id, { t: 'portal', tx: portal.tx, ty: portal.ty });
    expect(sim.state.secretas).toBe('5');
    expect(msgs.some(m => m.tipo === 'plat' && m.msg.t === 'ir')).toBe(true); // volta para a lanterna
    // antes de descobrir não dava para entrar; agora dá
    c.voltarAoMapa();
    expect(c.escolherFase(6)).toBe(false);
    expect(c.escolherFase(5)).toBe(true);
    expect(sim.state.chefe).toBe(''); // fase secreta não tem chefão
    const saida = achar('O', 5);
    p.s.x = saida.tx * TILE + 16; p.s.y = (saida.ty + 1) * TILE;
    const antes = p.s.moedas;
    for (let i = 0; i < 20; i++) sim.tick(0.05);
    c.mensagem(p.s.id, { t: 'portal', tx: saida.tx, ty: saida.ty });
    expect(p.s.moedas).toBeGreaterThan(antes);
    expect(sim.state.concluidas.split(',')).toContain('5');
    for (let i = 0; i < 80; i++) sim.tick(0.05);
    expect(sim.state.mapaAberto).toBe(true);
    expect(sim.state.faseMax).toBe(1); // fase secreta não libera a próxima fase normal
  });

  it('cada fase tem seus monstros; saltador pula atrás do herói que ele vê', () => {
    const { sim, ps: [p], c } = novoCastelo(1);
    const sprites = (fase: number) => { c.voltarAoMapa(); sim.state.faseMax = fase; c.escolherFase(fase); return new Set([...c.inimigos.values()].filter(i => i.tipo !== "K").map(i => `${i.s.sprite}:${i.s.tint}`)); };
    const f1 = sprites(1), f2 = sprites(2);
    expect([...f1].some(x => f2.has(x))).toBe(false);
    c.voltarAoMapa(); c.escolherFase(1);
    const j = [...c.inimigos.values()].find(i => i.tipo === 'j')!;
    expect(j).toBeTruthy();
    expect([...c.inimigos.values()].some(i => i.tipo === 'e')).toBe(true);
    for (let i = 0; i < 20; i++) sim.tick(0.05); // assenta no chão
    const y0 = j.s.y, x0 = j.s.x;
    p.s.x = j.s.x + 150; p.s.y = j.s.y;
    let subiu = false;
    for (let i = 0; i < 40; i++) { p.s.vivo = true; sim.tick(0.05); if (j.s.y < y0 - 20) subiu = true; }
    expect(subiu).toBe(true);
    expect(j.s.x).toBeGreaterThan(x0);
  });

  it('golpe empurra o monstro para longe de quem bateu e avisa quem bateu (efeitos de impacto)', () => {
    const { sim, ps: [p], c } = novoCastelo(1);
    const ini = [...c.inimigos.values()].find(i => i.tipo === 'w')!;
    ini.s.vida = ini.s.vidaMax = 100;
    p.s.x = ini.s.x - 30; p.s.y = ini.s.y;
    const x0 = ini.s.x;
    c.mensagem(p.s.id, { t: 'golpe', id: ini.s.id });
    expect(ini.s.x).toBeGreaterThan(x0);
    expect(sim.fx.some(f => f.t === 'dano' && f.alvo === ini.s.id && f.por === p.s.id)).toBe(true);
  });
});
