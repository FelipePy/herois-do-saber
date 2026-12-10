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
  /** segundos restantes de recarga dos poderes 1 e 2 */
  @type('number') cd0 = 0;
  @type('number') cd1 = 0;
  @type('number') cdMax0 = 1;
  @type('number') cdMax1 = 1;
  /** lista separada por vírgula: escudo,invis,urso,clones,lento,congelado,preso,protegido,invul */
  @type('string') efeitos = '';
  @type('number') respawn = 0;
}

export class MonsterState extends Schema {
  @type('string') id = '';
  @type('string') tipo = '';
  @type('string') icone = '';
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
  @type('string') icone = '';
  @type('boolean') temp = false;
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
  @type('string') vencedor = '';
  /** JSON com os prêmios do pódio */
  @type('string') podio = '';
  @type({ map: PlayerState }) players = new MapSchema<PlayerState>();
  @type({ map: MonsterState }) monsters = new MapSchema<MonsterState>();
  @type({ map: ProjState }) projs = new MapSchema<ProjState>();
  @type({ map: LootState }) loots = new MapSchema<LootState>();
  @type({ map: ChestState }) chests = new MapSchema<ChestState>();
  @type({ map: AreaState }) areas = new MapSchema<AreaState>();
  @type([ObstacleState]) obstaculos = new ArraySchema<ObstacleState>();
}
