import { networkInterfaces } from 'node:os';

/** IP da máquina na rede local (prefere Wi-Fi/Ethernet com 192.168/10/172). */
export function ipLocal(): string {
  const candidatos: string[] = [];
  for (const [nome, lista] of Object.entries(networkInterfaces())) {
    for (const i of lista ?? []) {
      if (i.family !== 'IPv4' || i.internal) continue;
      if (/docker|veth|br-|vmnet|vboxnet|virbr/i.test(nome)) continue;
      candidatos.push(i.address);
    }
  }
  return candidatos.find(a => a.startsWith('192.168.')) ?? candidatos.find(a => a.startsWith('10.')) ?? candidatos[0] ?? '127.0.0.1';
}
