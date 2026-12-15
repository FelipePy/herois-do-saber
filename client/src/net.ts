import { Client, type Room } from 'colyseus.js';
import { PORTA, type JoinOptions } from '@rpg/shared';

export const ehApp = () => !!(window as any).Capacitor?.isNativePlatform?.();

const LS_SERVIDOR = 'rpg.servidor';
const SS_TOKEN = 'rpg.token';

export function servidorSalvo(): string {
  try { return localStorage.getItem(LS_SERVIDOR) ?? ''; } catch { return ''; }
}
export function salvarServidor(host: string) {
  try { localStorage.setItem(LS_SERVIDOR, host); } catch { /* sem armazenamento */ }
}

/** Endereço do servidor de jogo (para o navegador, a própria página). */
export function hostPadrao(): string {
  if (ehApp()) return servidorSalvo();
  if (location.port === '5173') return `http://${location.hostname}:${PORTA}`; // vite dev
  return location.origin;
}

/**
 * Converte o que a pessoa digitou em um endereço WebSocket.
 * - "https://xyz.trycloudflare.com" ou "xyz.trycloudflare.com" → wss://xyz.trycloudflare.com
 * - "192.168.0.10" → ws://192.168.0.10:2567
 */
export function endpointWs(entrada: string): string {
  const t = entrada.trim().replace(/\/+$/, '');
  const seguro = /^(https|wss):\/\//i.test(t) || (!/^[a-z]+:\/\//i.test(t) && /\.trycloudflare\.com$/i.test(t.split('/')[0]));
  const host = t.replace(/^[a-z]+:\/\//i, '').replace(/\/.*$/, '');
  if (seguro) return `wss://${host}`;
  return `ws://${host.includes(':') ? host : `${host}:${PORTA}`}`;
}

export async function entrar(host: string, opts: JoinOptions): Promise<Room> {
  const h = endpointWs(host);
  const client = new Client(h);
  // pelo túnel (wss) a conexão é mais lenta: espera mais antes de desistir
  const room = await comPrazo(client.join('jogo', opts), h.startsWith('wss') ? 30000 : 10000);
  if (!opts.telao) {
    try { sessionStorage.setItem(SS_TOKEN, JSON.stringify({ host: h, token: room.reconnectionToken })); } catch { /* ok */ }
  }
  if (ehApp()) salvarServidor(host.trim());
  return room;
}

function comPrazo<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('network timeout')), ms);
    p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); falha(e); });
  });
}

/**
 * Tentativa de reconexão em andamento. Nunca começamos outra enquanto ela não termina:
 * pelo túnel, uma tentativa "atrasada" ainda pode dar certo e gastar o token — uma segunda tentativa
 * com o mesmo token daria "reconnection token invalid".
 */
let tentativa: Promise<Room | null> | null = null;
/** Sala que reconectou depois que a espera da chamada anterior já tinha acabado (não pode se perder). */
let pronta: Room | null = null;

export async function reconectar(): Promise<Room | null> {
  let dados: { host: string; token: string } | null = null;
  try { dados = JSON.parse(sessionStorage.getItem(SS_TOKEN) ?? 'null'); } catch { /* ok */ }
  if (!dados) return null;
  const { host, token } = dados;
  if (pronta) { const r = pronta; pronta = null; return r; }
  if (!tentativa) {
    tentativa = new Client(host).reconnect(token).then(room => {
      try { sessionStorage.setItem(SS_TOKEN, JSON.stringify({ host, token: room.reconnectionToken })); } catch { /* ok */ }
      pronta = room;
      return room;
    }, () => null).finally(() => { tentativa = null; });
  }
  // espera um pouco; se ainda não respondeu, a mesma tentativa continua valendo na próxima chamada
  const atual = tentativa;
  const r = await comPrazo(atual, host.startsWith('wss') ? 15000 : 6000).catch(() => null);
  if (r && pronta === r) pronta = null;
  return r;
}

export function esquecerSessao() {
  try { sessionStorage.removeItem(SS_TOKEN); } catch { /* ok */ }
}

export function mensagemErro(e: unknown): string {
  const msg = (e as any)?.message ?? String(e);
  if (/ECONNREFUSED|Failed to fetch|NetworkError|network|timeout|connect|ws:|WebSocket|1006|Load failed/i.test(msg) || !msg) {
    return 'Não achei o jogo. Confira se você está no mesmo Wi-Fi do computador.';
  }
  return msg;
}

/** Procura o servidor na rede local (usado no APK). */
export async function procurarNaRede(progresso: (feitos: number, total: number) => void, sinal: AbortSignal): Promise<string | null> {
  const ultimo = servidorSalvo().replace(/^[a-z]+:\/\//i, '').split(':')[0];
  const prefixos = new Set<string>();
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ultimo)) prefixos.add(ultimo.split('.').slice(0, 3).join('.'));
  ['192.168.0', '192.168.1', '192.168.15', '192.168.100', '192.168.2', '10.0.0', '192.168.43', '172.20.10'].forEach(p => prefixos.add(p));
  const alvos = [...prefixos].flatMap(p => Array.from({ length: 254 }, (_, i) => `${p}.${i + 1}`));
  let feitos = 0;
  let achado: string | null = null;
  const fila = [...alvos];
  const testar = async (ip: string) => {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 1200);
    sinal.addEventListener('abort', () => ctl.abort());
    try {
      const r = await fetch(`http://${ip}:${PORTA}/api/info`, { signal: ctl.signal });
      const j = await r.json();
      if (j?.jogo === 'rpg-educativo') achado = `${ip}:${PORTA}`;
    } catch { /* nada */ } finally {
      clearTimeout(t);
      progresso(++feitos, alvos.length);
    }
  };
  const trabalhadores = Array.from({ length: 48 }, async () => {
    while (fila.length && !achado && !sinal.aborted) await testar(fila.shift()!);
  });
  await Promise.all(trabalhadores);
  return achado;
}
