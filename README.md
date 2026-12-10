# 🏰 Heróis do Saber

RPG 2D educativo para crianças de 9 a 14 anos, para até **12 jogadores na mesma rede Wi-Fi**.
Cada criança escolhe um herói, explora **5 fases** derrotando monstros e abrindo baús com perguntas,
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

Uma partida dura cerca de 20 minutos: 5 fases de 2min30 → loja (30s) → arena.

### Controles

| | Celular | Computador |
|---|---|---|
| Andar | arrastar o dedo no lado esquerdo | WASD ou setas |
| Poderes | botões grandes à direita | 1, 2, 3 |
| Pergunta (carrega o Superpoder) | ❓ | Q |
| Poção | 🧪 | E |
| Mochila | 🎒 | I |

O ataque básico é automático: o herói mira sozinho no inimigo mais próximo.

### Regras principais

- **Classes:** Mago, Guerreiro, Arqueiro, Druida, Ninja e Elementalista. Cada um tem 2 poderes com recarga e 1 **Superpoder**.
- **Superpoder:** só carrega acertando perguntas (3 acertos = carga cheia). A carga é levada para a arena.
- **Baús dourados 🎁:** abrem uma pergunta. Acertou = item **Épico/Lendário**; errou = item comum e mostra a resposta certa.
- **Itens:** Arma, Armadura, Amuleto e Botas. Itens que combinam com a sua classe dão **+30%**. Uma seta ⬆ mostra os itens melhores que o seu.
- **Nas fases ninguém ataca ninguém**: quem cai volta em 3 segundos.
- **Na arena** vale tudo. Quem é derrotado vira um fantasminha 👻 e assiste. Depois de um tempo, a zona segura começa a fechar.
- Errar pergunta **nunca** tira vida nem itens.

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

A arte usa emojis do sistema e formas desenhadas no código, então a aparência dos personagens varia um pouco entre Android, iOS e Windows.
