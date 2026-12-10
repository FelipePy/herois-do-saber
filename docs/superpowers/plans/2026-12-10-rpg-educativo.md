# RPG Educativo Multiplayer — Plano de Implementação

> Execução: inline nesta sessão (pedido do usuário: "escreve o plano e já siga para o desenvolvimento"). Passos usam checkbox (`- [ ]`).

**Objetivo:** jogo 2D top-down educativo para até 12 crianças na mesma rede, com 5 fases cooperativas-competitivas, perguntas valendo poderes e arena final, rodando em navegador e APK.

**Arquitetura:** monorepo npm workspaces. `shared/` tem regras e dados puros (testados com Vitest); `server/` roda Colyseus autoritativo a 20 ticks/s e serve o cliente buildado; `client/` é Phaser 3 + Vite, com UI de menus/perguntas/mochila em DOM sobre o canvas; Capacitor empacota o cliente como APK.

**Stack (versões fixadas):** TypeScript 5.9.3, Phaser 3.90.0, Colyseus 0.16.x (`colyseus.js` 0.16.22, `@colyseus/schema` 3.0.76), Vite 6.4.6, Vitest 3.2.7, tsx, express 4, qrcode 1.5.4, Capacitor 7.

## Restrições globais (da spec)
- Até 12 jogadores; porta 2567; textos em pt-BR.
- Etapas: Lobby → Fase 1..5 (150s) → Loja (30s) → Arena (encolhe após 60s) → Pódio (30s). Modo rápido `--rapido`: fases 20s, loja 10s, encolhe após 10s.
- Sem PvP nas fases; queda nas fases = reaparece em 3s; na arena = fantasminha.
- Pergunta: 15s, 3–4 alternativas; correta nunca enviada ao cliente antes de responder; sem repetição por jogador.
- Afinidade de item = +30%. Mochila máx. 12. Cinto máx. 3 poções (cura 50%). Zona: 5% vida máx./s.
- Reconexão por 60s. Recusar 13º jogador, apelido repetido, entrada com partida em andamento.
- Sem sangue: impactos com estrelas/números.

## Decisões de implementação (ajustes à spec, justificados)
- **Arte:** personagens, monstros e cenário desenhados com formas + emoji renderizados pelo Phaser (sem baixar pacotes externos). Mantém licença limpa e zero assets. Pode ser trocado por sprites CC0 depois.
- **Mapas:** gerados proceduralmente por tema (semente fixa por fase) em vez de Tiled — evita editor externo.
- **APK sem leitor de QR nativo:** o APK tem botão "Procurar jogo" que varre a sub-rede local por `/api/info` na porta 2567, mais IP digitado e último IP lembrado. Evita plugin nativo de câmera. No navegador, o QR do telão continua.
- **Admin do telão:** URL do telão leva uma chave aleatória gerada no boot (`/?telao=1&chave=...`); só quem tem a chave inicia/pausa/expulsa.
- **Predição:** o próprio jogador é previsto localmente e corrigido suavemente para a posição do servidor; demais entidades interpoladas.

## Estrutura de arquivos

```
shared/src/
  index.ts          reexporta tudo
  types.ts          ClassId, Slot, Rarity, Stats, ItemData, PowerDef, Question, Etapa
  constants.ts      TICK_MS, tempos (normal/rápido), tamanhos de mapa, limites
  rng.ts            mulberry32(seed) → () => number; pick, chance
  data/classes.ts   CLASSES: Record<ClassId, ClassDef>
  data/items.ts     ITEM_BASES, ESPECIAIS, gerarItem(fase, rng, minRarity?)
  data/monsters.ts  MONSTROS por fase, TEMAS
  combat.ts         calcularStats(classId, equip), danoDe(...), raridadeSorteada(fase, rng)
  questions.ts      validarBanco(qs), BaralhoPerguntas (sem repetição, alterna matéria)
  protocol.ts       nomes e payloads de mensagens cliente↔servidor
shared/test/*.test.ts
server/src/
  index.ts          express + Colyseus, estático client/dist, /api/info, QR, abre telão
  net.ts            ipLocal()
  schema.ts         GameState, PlayerState, MonsterState, ProjState, LootState, ChestState, EffectState
  room/GameRoom.ts  ciclo de vida, mensagens, máquina de etapas
  sim/world.ts      geração de mapa/obstáculos, colisão círculo
  sim/monsters.ts   spawn, IA, drops
  sim/powers.ts     execução de ataque básico e poderes, status
  sim/projectiles.ts movimento, acerto
  sim/arena.ts      zona, eliminação, vencedor
  questions/bank.ts carrega content/perguntas.json e valida
server/test/match.test.ts   12 bots, modo rápido, lobby → pódio
client/
  index.html, vite.config.ts
  src/main.ts       boot: telão ou jogador
  src/net.ts        conexão, reconexão, descoberta na rede
  src/ui/*.ts       DOM: conexão, lobby, HUD, pergunta, mochila, loja, pódio, telão
  src/scenes/WorldScene.ts  render do mundo (jogador, monstros, projéteis, loot, zona)
  src/input.ts      joystick virtual + teclado
  src/style.css
content/perguntas.json
scripts/iniciar.sh, iniciar.bat, build-apk.sh, gerar-perguntas-mat.ts
capacitor.config.json, android/ (gerado)
```

## Tarefas

### Tarefa 1: Fundação + dados e regras em `shared/` (TDD)
**Produz:** `calcularStats(classId: ClassId, equip: Partial<Record<Slot, ItemData>>): Stats`; `gerarItem(fase: number, rng: Rng, minRarity?: Rarity): ItemData`; `raridadeSorteada(fase, rng): Rarity`; `danoFinal(base: number, atacante: Stats, tipo: 'fisico'|'magico', alvoReducao: number): number`; `validarBanco(qs: unknown): Question[]` (lança `Error` com id); `class BaralhoPerguntas { constructor(banco: Question[], nivel: Nivel, rng: Rng); proxima(): Question }`.
- [ ] Testes: afinidade aplica +30% só na classe da tag; stats somam itens; raridade média sobe com a fase (1000 sorteios fase 1 vs 5); baralho não repete até esgotar e alterna matérias; validarBanco rejeita `correta` fora do intervalo e ids duplicados; danoFinal nunca < 1.
- [ ] Rodar `npx vitest run shared` → FAIL; implementar; → PASS. Commit.

### Tarefa 2: Banco de perguntas
- [ ] `scripts/gerar-perguntas-mat.ts` gera matemática para 3 níveis; perguntas de Português, Ciências, Geografia/História e Inglês escritas à mão.
- [ ] Teste: `content/perguntas.json` passa em `validarBanco` e tem ≥ 8 perguntas por matéria por nível. Commit.

### Tarefa 3: Servidor — sala, lobby e etapas
**Consome:** Tarefa 1. **Produz:** sala `jogo`; mensagens de `protocol.ts`; estado `GameState { etapa, fase, tempoRestante, pausado, zonaRaio, zonaX, zonaY, players, monsters, projs, loots, chests, obstacles, vencedor }`.
- [ ] onJoin valida apelido/limite/etapa; telão entra com `{telao:true, chave}`.
- [ ] Máquina de etapas com tempos de `constants.ts`; reconexão 60s; volta ao lobby se todos saírem.
- [ ] Commit.

### Tarefa 4: Simulação — movimento, monstros, poderes, loot, baús, perguntas, arena
- [ ] Movimento com colisão contra obstáculos e limites; IA de monstros (vagar/perseguir/atacar), respawn até o limite.
- [ ] Ataque básico automático; 3 poderes por classe (projétil, área, investida, buff, cura, muralha, clones); status (lento, congelado, preso, escudo, invisível, urso, invulnerável, protegido).
- [ ] Drops e coleta automática; mochila/equipar; baús dourados com pergunta; botão ❓ carrega superpoder; loja (poção, pergaminho).
- [ ] Arena: PvP, zona encolhendo, fantasminha, vencedor com desempate; pódio com prêmios.
- [ ] Commit.

### Tarefa 5: Teste de integração com 12 bots
- [ ] `server/test/match.test.ts`: sobe servidor em porta aleatória com modo rápido, 12 bots entram, telão inicia, bots se movem/usam poderes/respondem; espera `etapa === 'podio'`; verifica exatamente 1 vencedor; verifica que nenhuma mensagem de pergunta contém `correta`; 13º jogador é recusado.
- [ ] Commit.

### Tarefa 6: Cliente — conexão, lobby, mundo, HUD, controles
- [ ] Tela de conexão (navegador conecta direto ao host da página; APK procura na rede / IP digitado).
- [ ] Lobby: apelido, classe, cor, nível; lista de jogadores.
- [ ] WorldScene: câmera segue jogador, mapa por tema, sprites emoji, barras de vida, números de dano com estrelas, efeitos dos poderes, zona da arena, fantasminha.
- [ ] Controles: joystick virtual + botões (celular), teclado (PC). HUD: vida, superpoder, moedas, cronômetro, fase.
- [ ] Pergunta (modal 15s), mochila (equipar com seta ↑), loja, pódio. Commit.

### Tarefa 7: Telão
- [ ] Lobby com QR + endereço + jogadores + botão Iniciar; partida com mapa inteiro, ranking; Pausar/Expulsar. Commit.

### Tarefa 8: Scripts e APK
- [ ] `scripts/iniciar.sh` / `iniciar.bat` (instala, builda, sobe e abre telão).
- [ ] Capacitor: `capacitor.config.json` (appId `br.rpgeducativo.app`, `androidScheme: http`, cleartext), `npx cap add android`, orientação paisagem; `scripts/build-apk.sh` checa JDK/SDK e roda `./gradlew assembleDebug`.
- [ ] README com instruções. Commit.

### Tarefa 9: Verificação final
- [ ] `npm test` verde; `npm run build` ok; servidor sobe e cliente carrega no navegador (smoke manual com 2 abas).
