import Phaser from 'phaser';

/** Atlas "16x16 DungeonTileset II" (0x72, CC0) — veja public/sprites/CREDITOS.txt */
export const ATLAS = 'dg';

export function carregarSprites(scene: Phaser.Scene) {
  scene.load.atlas(ATLAS, 'sprites/dungeon.png', 'sprites/dungeon.json');
}

/** Cria as animações a partir dos nomes dos quadros (xxx_idle_anim_f0..3, xxx_anim_f0..3). */
export function criarAnimacoes(scene: Phaser.Scene) {
  const tex = scene.textures.get(ATLAS);
  tex.setFilter(Phaser.Textures.FilterMode.NEAREST);
  const grupos = new Map<string, { n: number; nome: string }[]>();
  for (const nome of tex.getFrameNames()) {
    const m = nome.match(/^(.*)_anim_f(\d+)$/);
    if (!m) continue;
    if (!grupos.has(m[1])) grupos.set(m[1], []);
    grupos.get(m[1])!.push({ n: Number(m[2]), nome });
  }
  for (const [chave, quadros] of grupos) {
    if (scene.anims.exists(chave)) continue;
    quadros.sort((a, b) => a.n - b.n);
    const unica = /chest|open/.test(chave);
    scene.anims.create({
      key: chave,
      frames: quadros.map(q => ({ key: ATLAS, frame: q.nome })),
      frameRate: chave.endsWith('_run') ? 11 : unica ? 12 : 7,
      repeat: unica ? 0 : -1,
    });
  }
}

/** Animação de parado/correndo para um sprite base (alguns monstros só têm uma). */
export function animDe(scene: Phaser.Scene, sprite: string, correndo: boolean): string {
  if (correndo && scene.anims.exists(`${sprite}_run`)) return `${sprite}_run`;
  if (scene.anims.exists(`${sprite}_idle`)) return `${sprite}_idle`;
  return scene.anims.exists(sprite) ? sprite : 'tiny_slug';
}

/** Altura (px) do quadro do sprite, para escalar pelo tamanho desejado. */
export function alturaQuadro(scene: Phaser.Scene, sprite: string): number {
  const tex = scene.textures.get(ATLAS);
  const f = tex.has(`${sprite}_idle_anim_f0`) ? `${sprite}_idle_anim_f0` : `${sprite}_anim_f0`;
  return tex.has(f) ? tex.get(f).height : 16;
}
