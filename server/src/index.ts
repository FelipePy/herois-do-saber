import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { exec } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import QRCode from 'qrcode';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { PORTA, type Tempos } from '@rpg/shared';
import { GameRoom } from './room/GameRoom';
import { carregarPerguntas } from './questions/bank';
import { ipLocal } from './net';

export async function iniciarServidor(opts: { porta?: number; rapido?: boolean; abrir?: boolean; silencioso?: boolean; seed?: number; tempos?: Partial<Tempos>; urlPublica?: string } = {}) {
  const porta = opts.porta ?? PORTA;
  const banco = carregarPerguntas();
  const chave = randomBytes(4).toString('hex');
  const ip = ipLocal();
  const urlJogo = opts.urlPublica?.replace(/\/+$/, '') || `http://${ip}:${porta}`;

  const app = express();
  app.use(compression());
  app.use('/api', (_req, res, next) => { res.setHeader('Access-Control-Allow-Origin', '*'); next(); });
  app.get('/api/info', (_req, res) => {
    const sala = salaAtual;
    res.json({ jogo: 'rpg-educativo', versao: 1, url: urlJogo, online: !!opts.urlPublica, jogadores: sala?.sim.players.size ?? 0, etapa: sala?.state.etapa ?? 'lobby' });
  });
  app.get('/api/qr.svg', async (_req, res) => {
    res.type('image/svg+xml').send(await QRCode.toString(urlJogo, { type: 'svg', margin: 1 }));
  });
  const dist = fileURLToPath(new URL('../../client/dist', import.meta.url));
  if (existsSync(dist)) app.use(express.static(dist));
  else app.get('/', (_req, res) => res.send('Cliente não buildado. Rode: npm run build'));

  const http = createServer(app);
  const gameServer = new Server({ transport: new WebSocketTransport({ server: http }), greet: false });
  gameServer.define('jogo', GameRoom);
  await gameServer.listen(porta, '0.0.0.0');
  const ref = await matchMaker.createRoom('jogo', { banco, rapido: opts.rapido, chave, seed: opts.seed, tempos: opts.tempos });
  const salaAtual = matchMaker.getLocalRoomById(ref.roomId) as GameRoom;

  const urlTelao = `http://localhost:${porta}/?telao=1&chave=${chave}`;
  if (!opts.silencioso) {
    console.log('\n  🏰 Heróis do Saber pronto!\n');
    console.log(`  Jogadores ${opts.urlPublica ? '(link público)  ' : '(mesmo Wi-Fi)'}: ${urlJogo}`);
    console.log(`  Telão (abra neste PC):   ${urlTelao}`);
    console.log(`  ${banco.length} perguntas carregadas${opts.rapido ? ' · MODO RÁPIDO' : ''}\n`);
    if (!opts.urlPublica && rodandoNoWsl() && !/^(192\.168\.|10\.)/.test(ip)) {
      console.log('  ⚠️  O servidor está no WSL com rede interna (NAT): os celulares NÃO conseguem');
      console.log('     acessar esse endereço. Ative a rede espelhada do WSL (seção "WSL" do README).\n');
    }
  }
  if (opts.abrir) {
    const cmd = process.platform === 'win32' ? `start "" "${urlTelao}"` : process.platform === 'darwin' ? `open "${urlTelao}"` : `xdg-open "${urlTelao}"`;
    exec(cmd, () => {});
  }
  return { gameServer, sala: salaAtual, chave, porta, urlJogo, urlTelao, fechar: () => gameServer.gracefullyShutdown(false) };
}

function rodandoNoWsl() {
  try { return /microsoft/i.test(readFileSync('/proc/version', 'utf8')); } catch { return false; }
}

const ehPrincipal = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (ehPrincipal) {
  const args = process.argv.slice(2);
  iniciarServidor({
    rapido: args.includes('--rapido'),
    urlPublica: args.find(a => a.startsWith('--url='))?.slice(6),
    abrir: !args.includes('--sem-abrir'),
  }).catch(e => {
    console.error('\n  ❌ Não foi possível iniciar o servidor:\n  ' + (e as Error).message + '\n');
    process.exit(1);
  });
}
