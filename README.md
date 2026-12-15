# 🏰 Heróis do Saber

RPG 2D educativo para crianças de 9 a 14 anos, para até **12 jogadores na mesma rede Wi-Fi**.
Cada criança escolhe um herói, explora **3 fases** (sorteadas entre 5 mundos) derrotando monstros, abrindo baús com perguntas
e enfrentando juntos um **chefão** no fim de cada fase,
monta sua build com os itens que achar e, no fim, todos se enfrentam na **Arena** até sobrar um campeão.

Funciona no **navegador** (computador, tablet e celular) e como **app Android (APK)**.

## Como jogar (para o adulto)

1. No computador que vai ser o "servidor" (e de preferência ligado a um projetor ou TV):
   - **Windows:** instale o [Node.js 20+](https://nodejs.org) e dê dois cliques em `scripts\iniciar.bat`.
   - **Linux/macOS:** `scripts/iniciar.sh`
   - Se o Windows perguntar sobre o Firewall, marque **Redes privadas** e clique em **Permitir**.
2. O **telão** abre sozinho no navegador com um **QR code** e o endereço (ex.: `192.168.0.10:2567`).
3. As crianças, no mesmo Wi-Fi, apontam a câmera para o QR code (ou digitam o endereço no navegador).
   No APK, tocam em **Procurar jogo na rede** ou digitam o endereço.
4. Cada um escolhe herói, cor e nível das perguntas. Quando todos estiverem prontos, clique em **▶ Começar partida** no telão.
5. No telão você pode **Pausar**, **Encerrar** e remover jogadores (✕ no lobby).
6. Antes de começar, em **⚙️ Opções da partida** no telão, escolha o número de fases (1 a 5), o tempo de cada fase,
   o tempo do chefão, quantos itens os monstros soltam e a raridade dos itens (com atalhos: Padrão, Generosa, Difícil, Só lendários).
7. No pódio, cada jogador toca em **🏠 Voltar ao menu**; quando todos tocarem, volta para a sala. O telão tem **Voltar à sala agora**.

Uma partida dura cerca de 12 minutos: 3 fases de 1min40 + chefão (até 75s cada) → loja (30s) → arena.

### Controles

| | Celular | Computador |
|---|---|---|
| Andar | arrastar o dedo no lado esquerdo | WASD ou setas |
| Ataque básico | segurar ⚔️ (arraste para mirar) | segurar o clique (mira no mouse) |
| Poderes | segurar o botão, arrastar para mirar e soltar | segurar 1 e 2 (mira no mouse) e soltar |
| Superpoder (especial) | botão ⚡ | botão auxiliar (lateral) do mouse ou 3 |
| Pergunta (carrega o Superpoder) | ❓ | Q |
| Poção | 🧪 | E |
| Mochila | 🎒 | I |

No computador, todos os comandos podem ser trocados no botão **⌨️** (na sala de espera e durante o jogo):
clique no comando e aperte a tecla ou o botão do mouse desejado. Fica salvo no próprio computador.

Enquanto mira, aparece no chão para onde o ataque vai. Soltar um botão **sem arrastar** usa a mira automática (inimigo mais perto).

### Regras principais

- **Classes:** Mago, Guerreiro, Arqueiro, Druida, Ninja e Elementalista. Cada um tem 2 poderes com recarga e 1 **Superpoder**.
- **Superpoder:** a barra (3 cargas) enche causando dano em monstros e rivais, acertando perguntas (+1), ajudando a derrotar um chefão (+1)
  e, na arena, pegando os **orbes de energia ⚡** que aparecem dentro da zona. A carga é levada para a arena.
- **Chefão 👑:** quando o tempo da fase acaba, todos são levados até o chefão. A vida dele aumenta com o número de jogadores.
  Quem ajudar (dano ou cura em aliados) ganha um item **Épico ou Lendário**, moedas e +1 carga de Superpoder; quem não ajudar não ganha nada.
  Se o tempo acabar, o chefão foge e ninguém ganha o prêmio.
- **Obstáculos:** caixotes, arbustos, vasos, cristais e blocos de gelo podem ser quebrados (dão moedas ou poções). Fogo derrete gelo e queima
  madeira; gelo racha cristais. A **Investida** do Guerreiro arrebenta o que estiver no caminho e o **Teleporte** do Mago atravessa obstáculos.
- **Baús dourados 🎁:** abrem uma pergunta. Acertou = item **Épico/Lendário**; errou = item comum e mostra a resposta certa. Baús abertos reaparecem em outro lugar depois de alguns segundos.
- **Tomos de Poder 📖:** aparecem nas fases, às vezes em baús e como prêmio do chefão. Ensinam poderes novos; na mochila você escolhe
  qual poder vai em cada botão (1 e 2 = poderes comuns, 3 = Superpoder) e monta sua build.
- **Mochila:** **✨ Equipar melhores** veste o melhor item de cada parte; **🧹 Esvaziar** tira itens piores que os seus e de outras classes;
  o selo **🏆 Melhor** mostra o melhor item de cada parte.
- **Itens:** Arma, Armadura, Amuleto e Botas. Itens que combinam com a sua classe dão **+30%**. Uma seta ⬆ mostra os itens melhores que o seu.
- **Nas fases ninguém ataca ninguém**: quem cai volta em 3 segundos.
- **Na arena** vale tudo. Quem é derrotado vira um fantasminha 👻 e assiste. Depois de um tempo, a zona segura começa a fechar.
- Errar pergunta **nunca** tira vida nem itens.

## 🤖 Jogar sozinho na Arena (bots)

No telão, com **Modo de jogo: Arena**, use **🤖 + 1 bot** ou **🤖 Completar até 12** (e **🧹 Tirar os bots** para remover).
Os bots jogam como gente: caçam monstros (o chefão primeiro), juntam itens e baús, equipam o que acham de melhor,
usam poderes e poções, fogem com pouca vida, respondem perguntas (acertam mais no fácil), compram na loja e, na arena final,
caçam os rivais mais fracos, pegam orbes e ficam dentro da zona. Entre você mesmo pelo celular ou por outra aba do navegador.

## 🏠 Jogar só no seu computador / Wi-Fi (sem túnel)

O túnel (`npm run online`) só é preciso para jogar **pela internet**. Para jogar em casa:

- **Só neste computador:** `npm start` (ou `scripts\iniciar.bat` no Windows). Abra o endereço do **telão** que aparece no terminal
  e, para jogar, abra `http://localhost:2567` em outra aba ou janela. Com os bots dá para jogar a Arena sozinho.
- **Celulares no mesmo Wi-Fi:** também `npm start`. Os celulares abrem o endereço `192.168.x.x:2567` mostrado no telão (ou leem o QR code).
  No WSL é preciso ligar a **rede espelhada** (seção WSL abaixo) ou rodar `scripts\iniciar.bat` direto no Windows.

## 🏰 Modo Castelo (plataforma)

Aventura de plataforma no estilo "metroidvania" para **jogar sozinho ou em grupo** (recomendado de 1 a 4).
No telão, em **⚙️ Opções da partida**, escolha **Modo de jogo: Castelo**. Qualquer jogador pode tocar em **▶ Começar aventura** na sala.

- São **4 fases**: **Castelo do Saber**, **Minas de Cristal**, **Torre das Nuvens** e **Picos Gelados**, cada uma com seu chefão.
  Moedas, corações e habilidades continuam de uma fase para a outra.
- **🗺️ Mapa das fases:** depois de cada chefão abre o mapa. **Quem escolhe a fase é o telão** (sem telão conectado, qualquer
  jogador escolhe). Dá para **voltar e jogar de novo** qualquer fase já liberada; no meio de uma fase, o botão **🗺️ Mapa** do telão
  (ou do celular, sem telão) volta para o mapa sem perder nada. **Até depois do chefão final** o time continua no mapa para
  buscar os baús 💎 que faltaram; o telão termina com **🏆 Terminar aventura (pódio)**.
- **🎛️ Telão manda:** nas **Opções da partida** (modo Castelo) dá para marcar as **habilidades que o time já tem desde o começo**
  e **quantas fases começam liberadas** no mapa (com mais de uma, a aventura começa no mapa). No mapa, o painel do telão
  liga/desliga habilidades e libera fases no meio da aventura.
- **🛒 Loja (no mapa):** cada herói gasta as próprias moedas em **❤️ coração extra** (até 3), **💖 vida do time**,
  **⚡ ultimate pronta** ou **👑 coroa** (enfeite). Moedas vêm do chão, dos inimigos, dos chefões e dos baús secretos.
- Cada herói tem sua **especialidade**:

  | Herói | Papel | Ataque normal | Magia (recarga curta) | Especial (recarga longa) | Ultimate |
  |---|---|---|---|---|---|
  | Guerreiro | 🛡️ Defesa, 7 ❤️ | espada (de perto, forte) | 🪓 Machado que atravessa | 🛡️ Escudo para quem está perto | 🌋 Terremoto |
  | Mago | 🔥 Dano em área | ✨ Faísca (de longe) | 🔥 Bola de fogo que explode | 💥 Explosão Arcana | ☄️ Chuva de Meteoros |
  | Arqueiro | 🏹 Longo alcance | ➶ Flecha (de longe) | 🎯 Flecha Tripla | 🏹 Chuva de Flechas | 🎯 Flechas Gigantes |
  | Druida | 💚 Cura, 6 ❤️ | 🌱 Espinho (de longe) | 🌿 Raízes que prendem | 💚 Cura do time | 🌳 Floresta Viva |
  | Ninja | 💨 Agilidade | corte rápido (de perto) | ✴️ 3 estrelas | 🌑 Passo das Sombras | 🌀 Tempestade de Lâminas |
  | Elementalista | ❄️ Controle | ⚡ Raio (de longe) | 🧊 Raio de Gelo | 🌨️ Nevasca | 🧊 Era do Gelo |

  Heróis de longe atiram sem parar enquanto o ataque estiver apertado. A **ultimate** enche causando dano,
  derrotando inimigos e acertando perguntas.

- **Uma habilidade nova por fase**, num **altar ✨** (acertar a pergunta libera para o time todo):
  **🪽 Pulo Duplo** na fase 1, **💨 Dash** na fase 2 (também quebra **cristais**), **🧗 Escalar Parede** na fase 3 e
  **💥 Pisão** na fase 4 (no ar, aperte ⬇: desce com tudo e quebra **chão rachado**). O dash tem uma recarga curta e só vale 1 por pulo.
  Cada fase tem uma parte que só se passa com a habilidade que ela ensina.
- **💎 Baús secretos:** as fases antigas escondem baús que só dá para alcançar **voltando com habilidades das fases seguintes**
  (uma câmara de cristal na cripta pede Dash, a chaminé do poço pede Escalar Parede, cofres de chão rachado pedem o Pisão…).
  Acertar a pergunta do baú dá moedas para o time todo. O mapa mostra quantos baús cada fase ainda tem.
- **Vidas do time 💖:** o time começa com 4 vidas (+1 por jogador a mais, até 8). Cada vez que alguém cai, o time perde
  uma. Quando acabam, é **fim de jogo**. Vidas extras ficam escondidas em lugares difíceis.
- **Perigos:** espinhos (tiram 1 coração e devolvem ao último chão seguro), **🔥 lava** (derruba na hora),
  **tábuas que desmoronam** logo depois de pisar e **serras giratórias** que vão e voltam.
- **Mecânicas:** **molas** (lançam bem alto), **gelo** (escorrega), **plataformas que se mexem**, **blocos que piscam**
  (alternam a cada 2 s; piscam antes de sumir) e **botões que abrem portões** por alguns segundos — em grupo, um segura o
  botão enquanto os outros passam.
- **Lanternas 🏮** são checkpoints: enchem a vida e é onde você volta se cair. Espinhos tiram 1 coração e devolvem você ao último chão seguro.
- Pule em cima dos inimigos, ataque com a espada (também para cima e para baixo; o golpe para baixo quica no inimigo) ou use a magia.
- Paredes rachadas escondem segredos. **Corações ❤️** extras aumentam a vida de todo o time.
- **Chefões**, cada um com ataques próprios (todo ataque é avisado antes: o chefão pisca e aparece um alerta no chão/teto).
  Eles só atacam quem conseguem **ver** (paredes tapam a vista). A vida deles aumenta com o número de jogadores.
  - **Guardião do Portão:** investida (se bater na parede fica tonto 💫 e leva mais dano), onda de choque pelo chão, pedras do teto.
  - **Golem de Cristal:** leque de cristais, estalactites que caem em sequência, escudo de cristais que gira e explode.
  - **Senhor dos Ventos** (anjo gigante com vento em volta): voa, solta espirais de orbes, ventania que empurra os heróis e rasantes (fica tonto no chão).
  - **Lorde das Sombras** (encapuzado envolto em fumaça escura): some e reaparece, anel de sombras com uma brecha, orbes que perseguem e chuva sombria.
- **🌀 Fases secretas:** duas fases escondidas atrás de **paredes e chãos falsos** (parecem pedra, mas dá para atravessar).
  Quem achar o **portal 🌀** faz a fase aparecer no mapa; ela termina num portal de saída que dá moedas para o time.
- **Monstros de cada fase:** cada fase tem os seus (o mapa mostra todos). Além de andarilhos, voadores e atiradores há o
  **saltador** (pula atrás de você) e o **espinhento** (pisar em cima machuca: só batendo).
- **Golpes com impacto:** o monstro pisca branco, a barra de vida cai deixando um rastro laranja, o dano aparece em laranja,
  sai faísca e anel de impacto, o monstro é empurrado e a tela congela um instante quando o **seu** golpe acerta.
- **Fases justas:** `shared/test/alcance.test.ts` joga cada fase com a física real e só aprova pulos que funcionam
  com folga de posição (±6 px) **e de tempo** (±3 quadros no segundo pulo/dash).

| | Celular | Computador |
|---|---|---|
| Andar / mirar para cima ou baixo | arrastar no lado esquerdo | A D ou ← →, ↑ e S |
| Pular (segure para pular mais alto) | ⤴️ | Espaço ou W |
| Atacar | ⚔️ | clique esquerdo (golpeia para onde o mouse aponta) ou J |
| Magia | ✨ | clique direito (atira no ponteiro) ou K |
| Especial do herói | ⭐ | botão auxiliar (lateral) do mouse ou E |
| Ultimate | 🌟 | segundo botão lateral do mouse ou Q |
| Dash | 💨 (depois de liberado) | L ou Shift |
| Descer de uma tábua | arrastar para baixo | S |

## Perguntas

Ficam em [`content/perguntas.json`](content/perguntas.json) (209 perguntas: Matemática, Português, Ciências,
Geografia/História e Inglês, nos níveis fácil, médio e difícil). Para adicionar uma pergunta, copie um bloco e mude:

```json
{
  "id": "minha-001",
  "materia": "ciencias",
  "nivel": "facil",
  "enunciado": "Qual é o maior animal do planeta?",
  "alternativas": ["Baleia-azul", "Elefante", "Girafa", "Tubarão"],
  "correta": 0
}
```

- `materia`: `matematica`, `portugues`, `ciencias`, `geohist` ou `ingles`
- `nivel`: `facil` (9–10 anos), `medio` (11–12) ou `dificil` (13–14)
- `alternativas`: 3 ou 4 opções. `correta` é a posição da certa, **começando do 0**.
- O `id` não pode repetir. Se houver erro no arquivo, o servidor avisa qual pergunta corrigir.

> `scripts/gerar-perguntas.ts` foi usado para criar o banco inicial. **Não** rode de novo depois de editar o JSON: ele sobrescreve o arquivo.

## APK Android

No Linux ou WSL, um comando faz tudo:

```bash
scripts/criar-apk.sh     # ou: npm run apk  →  gera ./herois-do-saber.apk
```

Na primeira vez, o script baixa o Java (JDK 21) e o Android SDK (cerca de 1 GB) para `~/.herois-do-saber-tools`,
sem precisar de sudo nem de Android Studio. Nas próximas vezes, reaproveita tudo e leva menos de um minuto.
Se você já tiver JDK 21 e Android SDK instalados, use `scripts/build-apk.sh`.

Copie o APK para os celulares e instale (permita "instalar apps de fontes desconhecidas").
O app já leva o jogo dentro dele; só precisa da rede para encontrar o computador servidor.

## Jogar pelo link público (sem configurar rede)

```bash
npm run online            # ou: scripts/online.sh --rapido
```

Cria um link temporário `https://….trycloudflare.com` (túnel gratuito da Cloudflare) e o telão mostra o QR code dele.
Os celulares entram de **qualquer rede com internet**, e não é preciso configurar Wi-Fi, Firewall nem WSL.
No APK, cole o link no campo de endereço.

Cuidados: precisa de internet durante a partida; os dados passam pela Cloudflare; o link muda a cada vez e
quem tiver o link consegue entrar enquanto o jogo estiver aberto (o limite de 12 jogadores e o botão ✕ do telão continuam valendo).

**Espere o "✅ Link pronto"** antes de passar o link ou mostrar o QR code. A Cloudflare mostra o link alguns
segundos antes de ele existir na internet; se alguém abrir cedo demais, o roteador guarda a resposta
"site não existe" por alguns minutos e o link parece quebrado para todos daquela rede. O script já espera
sozinho. Se mesmo assim algum celular disser que o site não existe: espere 1 a 2 minutos, ou desligue e ligue
o Wi-Fi/dados do celular, ou feche e rode `npm run online` de novo (gera um link novo).

## WSL (Windows Subsystem for Linux)

Por padrão o WSL fica numa rede interna (172.x) que os celulares não enxergam. Para rodar o servidor
direto do WSL, ative a **rede espelhada** (Windows 11 22H2 ou mais novo):

1. No Windows, crie/edite o arquivo `%UserProfile%\.wslconfig` com:
   ```ini
   [wsl2]
   networkingMode=mirrored
   ```
2. No **PowerShell como Administrador**, libere a porta do jogo:
   ```powershell
   New-NetFirewallHyperVRule -Name HeroisDoSaber -DisplayName "Herois do Saber" -Direction Inbound -VMCreatorId '{40E0AC32-46A5-438A-A0B2-2B479E8F2E90}' -Protocol TCP -LocalPorts 2567
   New-NetFirewallRule -DisplayName "Herois do Saber" -Direction Inbound -Protocol TCP -LocalPort 2567 -Action Allow -Profile Private
   wsl --shutdown
   ```
3. Abra o WSL de novo e rode `npm start`. O endereço mostrado deve ser `192.168.x.x` (o IP do seu Wi-Fi).

A rede do Windows precisa estar como **Privada** (Configurações → Rede e Internet → Wi-Fi → propriedades da rede).

## Desenvolvimento

```bash
npm install
npm test                 # testes de regras + partida com 12 bots
npm run dev:server       # servidor em modo rápido (fases de 20s) com recarga automática
npm run dev:client       # cliente com Vite em http://localhost:5173
npm run start:rapido     # build + servidor em modo rápido
```

Estrutura:

- `shared/` — regras e dados (classes, itens, monstros, dano, perguntas). Sem dependências.
- `server/` — Colyseus (servidor autoritativo, 20 ticks/s), simulação em `server/src/sim/`.
- `client/` — Phaser 3 (mundo) + interface em HTML/CSS (menus, perguntas, mochila, telão). `client/android/` é o projeto Capacitor.
- `docs/superpowers/` — especificação e plano de implementação.
- `client/public/sprites/` — sprites "16x16 DungeonTileset II" de 0x72 (CC0, veja `CREDITOS.txt`).

A arte usa emojis do sistema e formas desenhadas no código, então a aparência dos personagens varia um pouco entre Android, iOS e Windows.

## Licença

O código está sob a [licença MIT](LICENSE). Os sprites em `client/public/sprites/` são do pacote "16x16 DungeonTileset II", de 0x72, em domínio público (CC0 1.0). Os créditos estão em [`client/public/sprites/CREDITOS.txt`](client/public/sprites/CREDITOS.txt).
