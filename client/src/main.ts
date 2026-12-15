import './style.css';
import Phaser from 'phaser';
import type { Room } from 'colyseus.js';
import type { AvisoMsg, InventarioMsg, PerguntaMsg, ResultadoMsg } from '@rpg/shared';
import { WorldScene } from './scenes/WorldScene';
import { PlatScene } from './scenes/PlatScene';
import { montarHudCastelo } from './ui/hudCastelo';
import { manterTelaEstavel } from './ui/telaEstavel';
import { entrar, esquecerSessao, mensagemErro, reconectar } from './net';
import { aviso, h, limpar, ui } from './ui/dom';
import { telaInicio, telaLobby, telaPodio } from './ui/telas';
import { montarHud } from './ui/hud';
import { ModalLoja, ModalMochila, ModalPergunta } from './ui/modais';
import { telaoJogo, telaoLobby } from './ui/telao';
import { telaMapa } from './ui/mapaCastelo';

const params = new URLSearchParams(location.search);
const ehTelao = params.has('telao');

const cena = new WorldScene();
const cenaCastelo = new PlatScene();
const jogo = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'jogo',
  backgroundColor: '#2b1d4e',
  scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
  input: { keyboard: false },
  scene: [cena, cenaCastelo],
});
manterTelaEstavel(jogo);

class App {
  room: Room | null = null;
  private tela = '';
  private atualizarTela: (() => void) | null = null;
  private hud: { atualizar(): void; destruir(): void } | null = null;
  private pergunta: ModalPergunta | null = null;
  private mochila: ModalMochila | null = null;
  private loja: ModalLoja | null = null;
  private loop: ReturnType<typeof setInterval> | null = null;

  async iniciar() {
    if (ehTelao) {
      try {
        this.conectar(await entrar(location.origin, { telao: true, chave: params.get('chave') ?? '' }));
      } catch (e) {
        this.mostrarErroFatal(`Não foi possível abrir o telão: ${mensagemErro(e)}`);
      }
      return;
    }
    const r = await reconectar();
    if (r) this.conectar(r);
    else this.mostrarInicio();
  }

  private mostrarInicio(erro?: string) {
    this.resetarTela();
    telaInicio(ui(), room => { pedirTelaCheia(); this.conectar(room); });
    if (erro) aviso(erro, 'ruim', 5000);
  }

  private mostrarErroFatal(msg: string) {
    this.resetarTela();
    ui().append(h('div', { class: 'tela', style: 'justify-content:center' }, h('div', { class: 'erro', style: 'font-size:20px' }, msg),
      h('button', { class: 'botao', style: 'margin-top:16px', onclick: () => location.reload() }, 'Tentar de novo')));
  }

  conectar(room: Room) {
    this.room = room;
    cena.iniciar(room, room.sessionId, ehTelao ? 'telao' : 'jogador');
    cenaCastelo.iniciar(room, room.sessionId, ehTelao ? 'telao' : 'jogador');
    this.pergunta = new ModalPergunta(room);
    this.mochila = new ModalMochila(room);
    this.loja = new ModalLoja(room, () => this.mochila?.abrir());
    room.onMessage('pergunta', (q: PerguntaMsg) => this.pergunta?.mostrar(q));
    room.onMessage('resultado', (r: ResultadoMsg) => this.pergunta?.resultado(r));
    room.onMessage('inventario', (inv: InventarioMsg) => this.mochila?.atualizar(inv));
    room.onMessage('aviso', (a: AvisoMsg) => aviso(a.texto, a.tipo));
    room.onLeave(code => this.aoSair(code));
    this.tela = '';
    if (this.loop) clearInterval(this.loop);
    this.loop = setInterval(() => this.render(), 100);
  }

  private async aoSair(code: number) {
    if (this.loop) clearInterval(this.loop);
    this.loop = null;
    this.room = null;
    if (code === 4001) {
      esquecerSessao();
      return this.mostrarInicio('Você foi removido da partida.');
    }
    if (code === 1000 || ehTelao) {
      if (ehTelao) return this.mostrarErroFatal('O telão perdeu a conexão com o servidor.');
      return this.mostrarInicio();
    }
    this.resetarTela();
    const status = h('div', { class: 'aguarde' }, '📡 Conexão perdida. Reconectando…');
    ui().append(h('div', { class: 'tela', style: 'justify-content:center' }, status));
    const fim = Date.now() + 120_000;
    while (Date.now() < fim) {
      const r = await reconectar();
      if (r) return this.conectar(r);
      await new Promise(res => setTimeout(res, 2000));
    }
    esquecerSessao();
    this.mostrarInicio('Não consegui reconectar ao jogo.');
  }

  private resetarTela() {
    this.hud?.destruir();
    this.hud = null;
    this.atualizarTela = null;
    this.pergunta?.fechar(false);
    this.mochila?.fechar();
    this.loja?.fechar();
    limpar(ui());
  }

  private render() {
    const room = this.room;
    if (!room?.state?.players) return;
    const etapa: string = room.state.etapa;
    const chave = etapa === 'lobby' ? 'lobby' : etapa === 'podio' ? 'podio' : etapa === 'castelo' ? (room.state.mapaAberto ? 'mapa' : 'castelo') : 'jogo';
    if (chave !== this.tela) {
      const perguntaAberta = this.pergunta?.aberta && (chave === 'jogo' || chave === 'castelo');
      if (!perguntaAberta) this.resetarTela();
      else { this.hud?.destruir(); this.hud = null; [...ui().children].forEach(c => { if (!c.classList.contains('fundo-modal')) c.remove(); }); }
      this.tela = chave;
      if (ehTelao) {
        if (chave === 'lobby') this.atualizarTela = telaoLobby(ui(), room);
        else if (chave === 'podio') this.atualizarTela = telaPodio(ui(), room, true);
        else if (chave === 'mapa') this.atualizarTela = telaMapa(ui(), room, true);
        else this.atualizarTela = telaoJogo(ui(), room);
      } else {
        if (chave === 'lobby') this.atualizarTela = telaLobby(ui(), room);
        else if (chave === 'podio') this.atualizarTela = telaPodio(ui(), room);
        else if (chave === 'mapa') this.atualizarTela = telaMapa(ui(), room, false);
        else if (chave === 'castelo') {
          this.hud = montarHudCastelo(ui(), room, cenaCastelo);
          this.atualizarTela = this.hud.atualizar;
        } else {
          this.hud = montarHud(ui(), room, cena, { abrirMochila: () => this.mochila?.abrir(), melhores: () => this.mochila?.melhores() ?? 0 });
          this.atualizarTela = this.hud.atualizar;
        }
      }
    }
    this.atualizarTela?.();
    if (!ehTelao && chave === 'jogo') {
      if (etapa === 'loja') { this.loja?.abrir(); this.loja?.atualizar(); }
      else if (this.loja?.aberta) this.loja.fechar();
    }
  }
}

function pedirTelaCheia() {
  if (!matchMedia('(pointer: coarse)').matches) return;
  const el = document.documentElement as any;
  Promise.resolve(el.requestFullscreen?.())
    .then(() => (screen.orientation as any)?.lock?.('landscape'))
    .catch(() => {});
}

new App().iniciar();
