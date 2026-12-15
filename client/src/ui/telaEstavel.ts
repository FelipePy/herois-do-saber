import type Phaser from 'phaser';

/**
 * Celular: mantém o jogo do tamanho certo da tela e impede o zoom do navegador.
 * - Recalcula o tamanho depois de girar o aparelho, entrar/sair da tela cheia e quando a barra do navegador some/aparece.
 * - Bloqueia zoom por toque duplo e por pinça (o iPhone ignora o "user-scalable=no").
 * - Se o navegador já deu zoom, volta para o tamanho normal.
 */
export function manterTelaEstavel(jogo: Phaser.Game) {
  const recalcular = () => {
    for (const ms of [0, 120, 350, 800]) setTimeout(() => jogo.scale.refresh(), ms);
    desfazerZoom();
  };
  window.addEventListener('resize', recalcular);
  window.addEventListener('orientationchange', recalcular);
  document.addEventListener('fullscreenchange', recalcular);
  window.visualViewport?.addEventListener('resize', recalcular);

  const campo = (t: EventTarget | null) => ['INPUT', 'TEXTAREA', 'SELECT'].includes((t as HTMLElement)?.tagName);
  // pinça (iPhone: eventos "gesture"; outros: dois dedos mexendo)
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e as any).scale > 1) e.preventDefault(); }, { passive: false });
  // toque duplo rápido (as crianças apertam os botões sem parar)
  let ultimoToque = 0;
  document.addEventListener('touchend', e => {
    const agora = Date.now();
    if (agora - ultimoToque < 350 && !campo(e.target)) e.preventDefault();
    ultimoToque = agora;
  }, { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });

  // se mesmo assim a página ficou ampliada, força voltar ao normal
  const meta = document.querySelector('meta[name="viewport"]');
  const original = meta?.getAttribute('content') ?? '';
  function desfazerZoom() {
    const vv = window.visualViewport;
    if (!meta || !vv || vv.scale <= 1.01) return;
    meta.setAttribute('content', `${original}, minimum-scale=1`);
    setTimeout(() => meta.setAttribute('content', original), 60);
  }
  window.visualViewport?.addEventListener('scroll', desfazerZoom);
}

/** Garante que a câmera principal tem o tamanho da tela (o Phaser às vezes deixa o tamanho antigo). */
export function corrigirCamera(scene: Phaser.Scene): boolean {
  const cam = scene.cameras.main;
  const w = scene.scale.width, h = scene.scale.height;
  if (cam.width === w && cam.height === h && cam.x === 0 && cam.y === 0) return false;
  cam.setViewport(0, 0, w, h);
  return true;
}
