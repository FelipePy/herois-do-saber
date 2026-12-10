import { Room, ServerError, type Client } from '@colyseus/core';
import {
  MAX_JOGADORES, MSG, TICK_MS,
  type AdminMsg, type ComprarMsg, type EquiparMsg, type JoinOptions, type MoverMsg, type PerfilMsg, type PoderMsg, type Question, type ResponderMsg, type Tempos,
} from '@rpg/shared';
import { GameState } from '../schema';
import { Sim } from '../sim/Sim';

export interface RoomOptions { banco: Question[]; rapido?: boolean; chave: string; seed?: number; tempos?: Partial<Tempos> }

export class GameRoom extends Room<GameState> {
  maxClients = MAX_JOGADORES + 8; // jogadores + telões
  autoDispose = false;
  sim!: Sim;
  private chave = '';
  private telas = new Set<string>();

  onCreate(opts: RoomOptions) {
    this.chave = opts.chave;
    this.sim = new Sim(opts.banco, {
      enviar: (pid, tipo, msg) => this.clients.getById(pid)?.send(tipo, msg),
    }, { rapido: opts.rapido, seed: opts.seed, tempos: opts.tempos });
    this.setState(this.sim.state);
    this.setPatchRate(TICK_MS);
    this.setSimulationInterval(dt => {
      this.sim.tick(Math.min(dt, 100) / 1000);
      if (this.sim.fx.length) {
        this.broadcast(MSG.fx, this.sim.fx);
        this.sim.fx = [];
      }
    }, TICK_MS);

    const jogador = (c: Client) => (this.telas.has(c.sessionId) ? null : this.sim.players.get(c.sessionId));
    this.onMessage(MSG.perfil, (c, m: PerfilMsg) => jogador(c) && this.sim.atualizarPerfil(c.sessionId, m ?? {}));
    this.onMessage(MSG.mover, (c, m: MoverMsg) => jogador(c) && this.sim.mover(c.sessionId, Number(m?.x) || 0, Number(m?.y) || 0));
    this.onMessage(MSG.poder, (c, m: PoderMsg) => {
      const slot = Number(m?.slot);
      if (jogador(c) && (slot === 0 || slot === 1 || slot === 2)) this.sim.poder(c.sessionId, slot);
    });
    this.onMessage(MSG.pocao, c => jogador(c) && this.sim.usarPocao(c.sessionId));
    this.onMessage(MSG.pedirPergunta, c => jogador(c) && this.sim.pedirPergunta(c.sessionId));
    this.onMessage(MSG.responder, (c, m: ResponderMsg) => jogador(c) && this.sim.responder(c.sessionId, Number.isInteger(m?.alternativa) ? m.alternativa : -1));
    this.onMessage(MSG.fecharPergunta, c => jogador(c) && this.sim.fecharPergunta(c.sessionId));
    this.onMessage(MSG.equipar, (c, m: EquiparMsg) => jogador(c) && this.sim.equipar(c.sessionId, String(m?.itemId)));
    this.onMessage(MSG.descartar, (c, m: EquiparMsg) => jogador(c) && this.sim.descartar(c.sessionId, String(m?.itemId)));
    this.onMessage(MSG.comprar, (c, m: ComprarMsg) => {
      if (jogador(c) && (m?.produto === 'pocao' || m?.produto === 'pergaminho')) this.sim.comprar(c.sessionId, m.produto);
    });
    this.onMessage(MSG.admin, (c, m: AdminMsg) => this.admin(c, m));
  }

  onAuth(_client: Client, options: JoinOptions) {
    if (options?.telao) {
      if (options.chave !== this.chave) throw new ServerError(403, 'Chave do telão inválida.');
      return true;
    }
    if (this.state.etapa !== 'lobby') throw new ServerError(409, 'A partida já começou. Espere a próxima rodada!');
    if (this.sim.players.size >= MAX_JOGADORES) throw new ServerError(409, `A sala está cheia (${MAX_JOGADORES} jogadores).`);
    const nome = (options?.nome ?? '').trim();
    if (!nome) throw new ServerError(400, 'Digite um apelido.');
    if (this.sim.nomeEmUso(nome)) throw new ServerError(409, 'Esse apelido já está em uso. Escolha outro!');
    return true;
  }

  onJoin(client: Client, options: JoinOptions) {
    if (options?.telao) {
      this.telas.add(client.sessionId);
      return;
    }
    if (this.sim.players.size >= MAX_JOGADORES || this.sim.nomeEmUso(options.nome ?? '')) {
      throw new ServerError(409, 'Não foi possível entrar. Tente de novo.');
    }
    const p = this.sim.adicionarJogador(client.sessionId, options);
    this.sim.enviarInventario(p);
  }

  async onLeave(client: Client, consentido: boolean) {
    if (this.telas.delete(client.sessionId)) return;
    const p = this.sim.players.get(client.sessionId);
    if (!p) return;
    if (consentido && this.state.etapa === 'lobby') {
      this.sim.removerJogador(client.sessionId);
      return;
    }
    p.s.conectado = false;
    p.input = { x: 0, y: 0 };
    try {
      await this.allowReconnection(client, 60);
      p.s.conectado = true;
      this.sim.sincronizarPrivado(client.sessionId);
    } catch {
      this.sim.removerJogador(client.sessionId);
    }
  }

  private admin(c: Client, m: AdminMsg) {
    if (!this.telas.has(c.sessionId)) return;
    switch (m?.acao) {
      case 'iniciar': {
        const erro = this.sim.iniciarPartida();
        if (erro) c.send(MSG.aviso, { texto: erro, tipo: 'ruim' });
        break;
      }
      case 'pausar':
        this.sim.pausar();
        break;
      case 'encerrar':
        this.sim.voltarLobby();
        break;
      case 'expulsar': {
        const alvo = m.alvo ? this.clients.getById(m.alvo) : undefined;
        if (alvo) alvo.leave(4001, 'Você foi removido da partida.');
        this.sim.removerJogador(m.alvo ?? '');
        break;
      }
    }
  }
}
