import { ArraySchema, MapSchema, Schema, type } from '@colyseus/schema';

export class PlayerState extends Schema {
  @type('string') id = '';
  @type('string') nome = '';
  @type('string') classe = 'mago';
  @type('string') cor = '#e74c3c';
  @type('string') nivel = 'facil';
  @type('number') x = 0;
  @type('number') y = 0;
  @type('number') dirX = 1;
  @type('number') dirY = 0;
  @type('number') vida = 100;
  @type('number') vidaMax = 100;
  @type('number') vel = 200;
  @type('boolean') vivo = true;
  @type('boolean') fantasma = false;
  @type('boolean') conectado = true;
  @type('number') moedas = 0;
  @type('number') pocoes = 1;
  @type('number') superCarga = 0;
  @type('number') acertos = 0;
  @type('number') monstros = 0;
  @type('number') colecao = 0;
  @type('number') pvp = 0;
  /** modo Castelo: comprou a coroa na loja (só enfeite) */
  @type('boolean') coroa = false;
  /** jogador controlado pelo servidor (bot da Arena) */
  @type('boolean') bot = false;
  /** 0..3 (pode ser fracionário: a barra enche aos poucos) */
  /** segundos restantes de recarga dos poderes 1 e 2 */
  @type('number') cd0 = 0;
  @type('number') cd1 = 0;
  @type('number') cdMax0 = 1;
  @type('number') cdMax1 = 1;
  /** lista separada por vírgula: escudo,invis,urso,clones,lento,congelado,preso,protegido,invul */
  @type('string') efeitos = '';
  @type('number') respawn = 0;
  /** poderes equipados nos slots 1, 2 e 3 (ids de PODERES) */
  @type('string') pw0 = '';
  @type('string') pw1 = '';
  @type('string') pw2 = '';
  /** animação no modo Castelo (parado, correndo, pulo, queda, dash, parede, golpe) */
  @type('string') anim = 'parado';
  /** pediu para voltar ao menu no pódio */
  @type('boolean') pronto = false;
}

export class MonsterState extends Schema {
  @type('string') id = '';
  @type('string') tipo = '';
  @type('string') icone = '';
  @type('string') sprite = '';
  @type('number') tint = 0xffffff;
  @type('boolean') chefe = false;
  @type('number') x = 0;
  @type('number') y = 0;
  @type('number') raio = 20;
  @type('number') vida = 10;
  @type('number') vidaMax = 10;
  @type('string') efeitos = '';
}

export class ProjState extends Schema {
  @type('string') id = '';
  @type('number') x = 0;
  @type('number') y = 0;
  @type('number') vx = 0;
  @type('number') vy = 0;
  @type('number') raio = 8;
  @type('number') cor = 0xffffff;
  @type('string') icone = '';
  @type('boolean') inimigo = false;
}

export class LootState extends Schema {
  @type('string') id = '';
  @type('number') x = 0;
  @type('number') y = 0;
  @type('string') icone = '';
  @type('string') raridade = 'comum';
  @type('string') dono = '';
}

export class ChestState extends Schema {
  @type('string') id = '';
  @type('number') x = 0;
  @type('number') y = 0;
}

export class ObstacleState extends Schema {
  @type('string') id = '';
  @type('number') x = 0;
  @type('number') y = 0;
  @type('number') r = 30;
  /** chave da textura (arvore, pedra, caixote…) */
  @type('string') tipo = '';
  /** 0 = indestrutível */
  @type('number') vida = 0;
  @type('number') vidaMax = 0;
  @type('boolean') temp = false;
}

export class OrbState extends Schema {
  @type('string') id = '';
  @type('number') x = 0;
  @type('number') y = 0;
}

export class AreaState extends Schema {
  @type('string') id = '';
  @type('number') x = 0;
  @type('number') y = 0;
  @type('number') raio = 100;
  @type('string') icone = '';
  @type('number') cor = 0xffffff;
  @type('string') dono = '';
}

export class GameState extends Schema {
  @type('string') etapa = 'lobby';
  @type('number') fase = 0;
  @type('number') tempo = 0;
  @type('boolean') pausado = false;
  @type('boolean') rapido = false;
  @type('number') mapaW = 2400;
  @type('number') mapaH = 1600;
  @type('number') mapaSeed = 1;
  /** 0..4 = fases, 5 = arena */
  @type('number') tema = 0;
  @type('number') zonaX = 0;
  @type('number') zonaY = 0;
  @type('number') zonaR = 0;
  /** luta contra o chefão no fim da fase */
  @type('boolean') emChefe = false;
  /** id do chefão vivo ('' se não há) */
  @type('string') chefe = '';
  @type('string') chefeNome = '';
  @type('number') numFases = 3;
  /** modo da partida: arena | castelo */
  @type('string') modo = 'arena';
  /** modo Castelo: moedas/corações pegos, paredes quebradas e blocos ❓ usados */
  @type(['string']) removidos = new ArraySchema<string>();
  /** modo Castelo: habilidades liberadas para o time (lista com vírgula) */
  @type('string') habilidades = '';
  /** modo Castelo: vidas que o time ainda tem (acabou = fim de jogo) */
  @type('number') vidasTime = 0;
  /** modo Castelo: relógio da fase (s) — plataformas móveis, serras e blocos que piscam andam por ele */
  @type('number') relogio = 0;
  /** modo Castelo: mapa de fases aberto (entre uma fase e outra) */
  @type('boolean') mapaAberto = false;
  /** modo Castelo: tem um telão conectado (então é ele quem escolhe a fase) */
  @type('boolean') temTelao = false;
  /** modo Castelo: maior fase liberada no mapa */
  @type('number') faseMax = 1;
  /** modo Castelo: fases com o chefão derrotado (lista com vírgula) */
  @type('string') concluidas = '';
  /** modo Castelo: fases secretas já descobertas (lista com vírgula) */
  @type('string') secretas = '';
  /** modo Castelo: baús secretos abertos nesta aventura ("fase:tx,ty" com vírgula entre eles… separados por ';') */
  @type('string') segredos = '';
  /** modo Castelo: até quando (relógio) os portões de cada sala "cx,cy" ficam abertos */
  @type({ map: 'number' }) portoes = new MapSchema<number>();
  /** JSON da ConfigPartida escolhida no telão */
  @type('string') config = '';
  @type('string') vencedor = '';
  /** JSON com os prêmios do pódio */
  @type('string') podio = '';
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: MonsterState }) monsters = new MapSchema<MonsterState>();
  @type({ map: ProjState }) projs = new MapSchema<ProjState>();
  @type({ map: LootState }) loots = new MapSchema<LootState>();
  @type({ map: ChestState }) chests = new MapSchema<ChestState>();
  @type({ map: AreaState }) areas = new MapSchema<AreaState>();
  @type({ map: OrbState }) orbes = new MapSchema<OrbState>();
  @type([ObstacleState]) obstaculos = new ArraySchema<ObstacleState>();
}
