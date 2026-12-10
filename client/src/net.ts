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

/** host:porta do servidor de jogo */
export function hostPadrao(): string {
  if (ehApp()) return servidorSalvo();
  if (location.port === '5173') return `${location.hostname}:${PORTA}`; // vite dev
  return location.host;
}

function normalizarHost(h: string) {
  const limpo = h.trim().replace(/^https?:\/\//, '').replace(/^wss?:\/\//, '').replace(/\/.*$/, '');
  return limpo.includes(':') ? limpo : `${limpo}:${PORTA}`;
}

export async function entrar(host: string, opts: JoinOptions): Promise<Room> {
  const h = normalizarHost(host);
  const client = new Client(`ws://${h}`);
  const room = await comPrazo(client.join('jogo', opts), 8000);
  if (!opts.telao) {
    try { sessionStorage.setItem(SS_TOKEN, JSON.stringify({ host: h, token: room.reconnectionToken })); } catch { /* ok */ }
  }
  if (ehApp()) salvarServidor(h);
  return room;
}

function comPrazo<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, falha) => {
    const t = setTimeout(() => falha(new Error('network timeout')), ms);
    p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); falha(e); });
  });
}

export async function reconectar(): Promise<Room | null> {
  let dados: { host: string; token: string } | null = null;
  try { dados = JSON.parse(sessionStorage.getItem(SS_TOKEN) ?? 'null'); } catch { /* ok */ }
  if (!dados) return null;
  try {
    const room = await comPrazo(new Client(`ws://${dados.host}`).reconnect(dados.token), 6000);
    sessionStorage.setItem(SS_TOKEN, JSON.stringify({ host: dados.host, token: room.reconnectionToken }));
    return room;
  } catch {
    return null;
  }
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
  const ultimo = servidorSalvo().split(':')[0];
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
