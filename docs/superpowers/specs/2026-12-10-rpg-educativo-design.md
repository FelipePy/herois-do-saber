# RPG Educativo Multiplayer — Especificação de Design

**Data:** 2026-12-10
**Status:** aprovado em conversa, aguardando revisão final da spec

## 1. Visão geral

Jogo 2D de ação (visão de cima) para crianças de **9 a 14 anos**, jogado em **rede local (Wi-Fi)** por **até 12 jogadores**. Cada criança escolhe uma classe, explora **5 fases** junto com as outras coletando itens e respondendo perguntas educativas para ganhar poderes, e no fim todos se enfrentam numa **arena** até sobrar um campeão.

Roda no **navegador** (desktop e celular) e como **APK Android**. Um **PC/notebook** é o servidor da partida e funciona como telão.

### Princípios
- Interface simples: poucos botões, botões grandes, pouco texto.
- Sem sangue: impactos com estrelinhas, números e piscadas; derrotado vira **fantasminha espectador**.
- Muitos poderes visualmente legais.
- Aprender dá vantagem, errar nunca pune com perda de vida ou itens.

## 2. Fluxo da partida (~20 min)

| Etapa | Duração | Descrição |
|---|---|---|
| Lobby | livre | Telão do PC mostra QR code + endereço. Jogador entra, digita apelido (único, até 12 caracteres), escolhe classe, cor e nível de perguntas (Fácil/Médio/Difícil). Adulto inicia a partida no telão (mínimo 2 jogadores). |
| Fases 1–5 | 2min30s cada | Todos no mesmo mapa. Temas: Floresta, Caverna, Deserto, Gelo, Vulcão. Monstros e itens escalam por fase. **Sem dano entre jogadores.** |
| Loja/preparação | 30s | Equipar itens; trocar moedas por poções e pergaminhos. |
| Arena final | até ~4 min | Todos contra todos (PvP ligado). Zona segura encolhe gradualmente a partir de 60s. Último vivo vence. |
| Pódio | 30s+ | Campeão + prêmios: Mais Acertos, Caçador de Monstros, Colecionador (maior raridade total). |

**Regras de queda:**
- Nas fases: "cair" (vida zero) = reaparece em 3s no ponto inicial da fase, mantém itens e moedas.
- Na arena: vida zero = vira fantasminha (câmera livre, não interage). Fora da zona segura: perde 5% da vida máxima por segundo.
- Empate (últimos caem no mesmo tick): vence quem tiver mais vida percentual no tick anterior; persistindo, mais acertos.

**Modo rápido (testes):** fases de 20s, loja 10s, arena encolhe a partir de 10s. Ativado por flag do servidor (`--rapido`).

## 3. Classes

Cada classe: atributos base, **ataque básico automático** (mira no alvo válido mais próximo no alcance) e **3 poderes**. Poderes 1 e 2 têm recarga por tempo; o **Superpoder (3)** só é usado com a barra de Superpoder cheia (ver §5).

| Classe | Vida | Vel. | Ataque básico | Poder 1 | Poder 2 | Superpoder |
|---|---|---|---|---|---|---|
| Mago | 80 | média | projétil mágico, longo alcance | Bola de Fogo (área pequena) | Teleporte curto | Chuva de Meteoros (área grande) |
| Guerreiro | 150 | média | golpe corpo a corpo em arco | Investida (avança + empurra) | Escudo (reduz 70% dano, 3s) | Giro Tornado (dano em volta, 3s) |
| Arqueiro | 90 | alta | flecha, alcance longo | Flecha Tripla (leque) | Rolamento (esquiva + invulnerável 0,4s) | Chuva de Flechas (área) |
| Druida | 110 | média | espinho, alcance médio | Raízes (prende alvo 1,5s) | Cura (área, cura aliados — só a si mesmo na arena) | Forma de Urso (vida e dano +50%, 8s) |
| Ninja | 85 | muito alta | estrela, alcance curto/médio | Rajada de Estrelas | Invisibilidade (3s, quebra ao atacar) | Clones de Sombra (3 clones que atacam, 6s) |
| Elementalista | 95 | média | raio, alcance médio | Raio de Gelo (lentidão 50%, 2s) | Muralha de Pedra (bloqueia passagem, 4s) | Nevasca (área, congela 1,5s) |

Valores exatos de dano, alcance e recarga ficam em `shared/data/classes.ts` e serão balanceados nos testes. Poderes são mirados na **direção do último movimento** (sem mira manual).

## 4. Itens e builds

- **4 espaços:** Arma, Armadura, Amuleto, Botas.
- **Raridades:** Comum (branco), Raro (azul), Épico (roxo), Lendário (dourado).
- **Atributos:** Vida, Força (dano físico), Poder Mágico (dano mágico), Velocidade, Recarga (% de redução).
- Classes de dano: Guerreiro/Arqueiro/Ninja usam Força; Mago/Druida/Elementalista usam Poder Mágico.
- **Afinidade:** item com tag de uma classe (ex.: Cajado → Mago) dá +30% nos atributos quando usado por ela. Qualquer classe pode usar qualquer item.
- **Efeitos especiais** (só Épico/Lendário), exemplos: "Bola de Fogo vira 3", "Cura também acelera 30%", "Escudo reflete 30% do dano", "Ataque básico perfura 1 alvo".
- **Drops:** monstros derrubam item com chance por tipo de monstro; raridade sorteada com pesos que melhoram a cada fase. Moedas sempre.
- **Coleta automática** ao encostar. Inventário (mochila) com até 12 itens; cheio = item não é coletado e mostra aviso. Itens melhores que o equipado aparecem com seta verde ↑ e botão "Equipar". Equipar é permitido a qualquer momento fora da arena; na arena, desabilitado.
- **Loja:** Poção de Vida (cura 50%, até 3 no cinto), Pergaminho de Pergunta (abre uma pergunta valendo item Raro+).

## 5. Perguntas educativas

**Momentos:**
1. **Baú dourado** (2–4 por fase): ao encostar, abre pergunta; o jogador fica **protegido e imóvel** enquanto responde. Acerto = item Épico ou Lendário; erro = item Comum + mostra a resposta correta por 2s. Baú é consumido por quem abriu.
2. **Botão ❓ (Superpoder):** disponível sempre nas fases, com intervalo mínimo de 5s entre perguntas. Acerto = +1/3 da barra de Superpoder (máx. 3/3). A carga **persiste até a arena**. Usar o Superpoder zera a barra.
3. **Na arena:** botão ❓ continua ativo, mas **sem proteção** (o jogador pode ser atacado enquanto responde, e pode fechar a pergunta).

**Formato:** 15s para responder, 3–4 alternativas em botões grandes. Tempo esgotado = erro. Erro nunca tira vida, itens ou carga.

**Níveis** (escolhido por jogador no lobby):
- Fácil (9–10): tabuada, frações simples, ortografia, sistema solar, capitais do Brasil.
- Médio (11–12): porcentagem, expressões, classes gramaticais, corpo humano, vocabulário básico de inglês.
- Difícil (13–14): equações de 1º grau, potências, sintaxe, química básica, tempos verbais em inglês.

**Matérias:** Matemática, Português, Ciências, Geografia/História, Inglês.

**Banco:** `content/perguntas.json`, editável sem programar. Formato:
```json
{ "id": "mat-f-001", "materia": "matematica", "nivel": "facil",
  "enunciado": "Quanto é 7 x 8?", "alternativas": ["54", "56", "64", "48"], "correta": 1 }
```
Meta inicial: ~300 perguntas (~20 por matéria por nível). Servidor valida o arquivo ao iniciar (campos obrigatórios, `correta` dentro do intervalo, ids únicos) e recusa iniciar com mensagem clara se inválido. Sorteio sem repetição por jogador na partida; se esgotar o nível, reinicia o ciclo. Sorteio de matéria alternado para variar. **A resposta correta nunca é enviada ao cliente** antes da resposta do jogador.

## 6. Controles e interface

- **Celular:** joystick virtual à esquerda; à direita 3 botões grandes de poder com anel de recarga, botão ❓ e botão de poção; mochila no canto superior. Orientação paisagem.
- **PC:** WASD/setas, 1/2/3 poderes, Q pergunta, E poção, I inventário.
- **HUD:** vida, barra de Superpoder (3 segmentos), moedas, fase e cronômetro, minimapa simples.
- **Telão (PC servidor):** lobby com QR code e lista de jogadores; durante a partida, câmera do mapa inteiro, ranking de acertos e placar; controles do adulto: Iniciar, Pausar/Continuar, Expulsar jogador.
- Textos em português do Brasil.

## 7. Arquitetura técnica

**Stack:** TypeScript em todo o projeto; **Phaser 3** + **Vite** no cliente; **Node.js** + **Colyseus** no servidor; **Capacitor** para o APK; **Vitest** para testes.

```
novo-jogo/
  package.json        (npm workspaces)
  shared/             regras e dados puros: classes, poderes, itens, monstros, fórmulas de dano,
                      tabelas de drop, sorteio de perguntas. Sem dependência de Phaser/Colyseus.
  server/             Colyseus: GameRoom (máquina de estados Lobby→Fase1..5→Loja→Arena→Pódio),
                      simulação a 20 ticks/s, IA simples dos monstros, banco de perguntas,
                      servidor estático do cliente buildado, geração do QR code.
  client/             Phaser: cenas Menu/Conexão, Lobby, Jogo (fases e arena), Loja, Pódio, Telão.
                      Entrada (joystick/teclado), HUD, interpolação.
  android/            projeto Capacitor gerado.
  content/            perguntas.json, mapas (Tiled JSON), arte e sons CC0 (ex.: Kenney).
  scripts/            iniciar.bat / iniciar.sh, build-apk.sh.
```

### Autoridade e rede
- **Servidor autoritativo:** decide posição final, colisão, dano, drops, correção de respostas, eliminação e transições de etapa.
- Cliente envia apenas comandos: `mover {dx,dy}`, `poder {slot}`, `pocao`, `pedirPergunta`, `responder {id, alternativa}`, `equipar {itemId}`, `comprar {produto}`.
- Estado sincronizado via schema do Colyseus (jogadores, monstros, projéteis, itens no chão, baús, zona da arena, etapa e cronômetro). Inventário e pergunta atual são enviados por mensagem só ao dono.
- Cliente faz predição do próprio movimento com reconciliação, e interpolação das demais entidades.
- Limites: no máximo 12 jogadores; ~100 monstros por fase; projéteis com tempo de vida curto.

### Conexão
- `npm start` (ou `iniciar.bat`) builda se necessário, sobe servidor na porta **2567**, detecta o IP local e abre o telão no navegador do PC.
- Navegador: QR code aponta para `http://<ip>:2567`.
- APK: o cliente é embarcado no app; tela de conexão com leitor de QR (câmera) ou IP digitado. `http` em texto claro liberado (network security config) para a rede local.

### Erros e casos de borda
- Reconexão: token salvo no dispositivo; jogador desconectado mantém personagem por **60s** (parado e protegido nas fases; vulnerável na arena). Após isso, é removido.
- 13º jogador, apelido repetido ou entrada com partida em andamento: recusa com mensagem amigável.
- Servidor fora do ar / IP errado: tela de conexão mostra "Não achei o jogo. Confira se está no mesmo Wi-Fi" e botão Tentar de novo.
- `perguntas.json` inválido: servidor não inicia e mostra o erro com o id da pergunta.
- Todos desconectam: partida volta ao lobby.

## 8. APK

- Capacitor, orientação paisagem, permissões: Internet, Câmera (QR).
- Pré-requisitos na máquina de build: **JDK 17** e **Android SDK** (command-line tools). Script `scripts/build-apk.sh` gera APK de debug assinado para instalação direta (sideload).

## 9. Testes

- **Unitários (Vitest) em `shared/`:** cálculo de dano, bônus de afinidade, efeitos especiais, pesos de raridade por fase, sorteio de perguntas sem repetição, validação do banco de perguntas.
- **Integração do servidor:** 12 bots via cliente Colyseus jogam partida em modo rápido do lobby ao pódio; validam transições, encolhimento da zona, eliminação e vencedor único; validam que a resposta correta não trafega para o cliente.
- **Manual:** navegador desktop, navegador de celular e APK na mesma rede; checklist de controles por toque.

## 10. Fora do escopo (v1)

Contas/login, jogo pela internet, iOS, música licenciada, editor visual de perguntas, times, persistência de progresso entre partidas.
