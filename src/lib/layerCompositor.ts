import { StudioLayer } from '../types/bitmap';
import { drawTextOverlay } from './bitmapEngine';
import { drawStarterArtwork } from './starterArtworks';

/**
 * Composites a professional multi-layer stack (bottom-to-top) onto targetCanvas,
 * respecting each layer's visibility, opacity, blend mode, position, scale, and rotation.
 * Note: Layers array is stored top-to-bottom like Figma/Photoshop (index 0 = topmost layer).
 */
export function compositeStudioLayers(
  layers: StudioLayer[],
  imageCache: Map<string, HTMLCanvasElement>,
  starterCache: Map<string, HTMLCanvasElement>,
  width: number,
  height: number,
  targetCanvas: HTMLCanvasElement,
  options: { includeDitheredTextOnly?: boolean; skipNonDitheredText?: boolean } = {}
): void {
  targetCanvas.width = width;
  targetCanvas.height = height;
  const ctx = targetCanvas.getContext('2d')!;
  ctx.clearRect(0, 0, width, height);

  // Render from bottom-most layer (last index) to top-most layer (index 0)
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (!layer.visible || layer.opacity <= 0) continue;

    if (layer.kind === 'text') {
      if (!layer.text || !layer.text.enabled) continue;
      if (options.skipNonDitheredText && layer.text.renderMode !== 'dithered') {
        continue;
      }
      if (options.includeDitheredTextOnly && layer.text.renderMode !== 'dithered') {
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
      ctx.globalCompositeOperation = layer.blendMode;
      const cx = width / 2 + (layer.x / 100) * width;
      const cy = height / 2 + (layer.y / 100) * height;
      ctx.translate(cx, cy);
      if (layer.rotation !== 0) {
        ctx.rotate((layer.rotation * Math.PI) / 180);
      }
      const sc = Math.max(0.1, layer.scale / 100);
      if (sc !== 1) ctx.scale(sc, sc);
      ctx.translate(-width / 2, -height / 2);
      drawTextOverlay(ctx, width, height, layer.text);
      ctx.restore();
      continue;
    }

    let sourceEl: HTMLCanvasElement | undefined;
    if (layer.kind === 'image' && layer.imageId) {
      sourceEl = imageCache.get(layer.imageId);
    } else if (layer.kind === 'starter' && layer.starterId) {
      sourceEl = starterCache.get(layer.starterId);
      if (!sourceEl) {
        sourceEl = document.createElement('canvas');
        drawStarterArtwork(sourceEl, layer.starterId);
        starterCache.set(layer.starterId, sourceEl);
      }
    }

    if (!sourceEl || sourceEl.width === 0 || sourceEl.height === 0) continue;

    // Fit layer proportionally inside artboard while preserving aspect ratio
    const fitScale = Math.min(width / sourceEl.width, height / sourceEl.height);
    const drawW = sourceEl.width * fitScale * (layer.scale / 100);
    const drawH = sourceEl.height * fitScale * (layer.scale / 100);
    const cx = width / 2 + (layer.x / 100) * width;
    const cy = height / 2 + (layer.y / 100) * height;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    ctx.globalCompositeOperation = layer.blendMode;
    ctx.translate(cx, cy);
    if (layer.rotation !== 0) {
      ctx.rotate((layer.rotation * Math.PI) / 180);
    }
    ctx.drawImage(sourceEl, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }
}

/**
 * Draws any non-dithered (crisp or rough-ink) visible text layers on top of the final bitmap output.
 */
export function drawTopTextLayers(
  layers: StudioLayer[],
  width: number,
  height: number,
  targetCanvas: HTMLCanvasElement
): void {
  const ctx = targetCanvas.getContext('2d')!;
  for (let i = layers.length - 1; i >= 0; i--) {
    const layer = layers[i];
    if (
      !layer.visible ||
      layer.opacity <= 0 ||
      layer.kind !== 'text' ||
      !layer.text ||
      !layer.text.enabled ||
      layer.text.renderMode === 'dithered'
    ) {
      continue;
    }

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
    ctx.globalCompositeOperation = layer.blendMode;
    const cx = width / 2 + (layer.x / 100) * width;
    const cy = height / 2 + (layer.y / 100) * height;
    ctx.translate(cx, cy);
    if (layer.rotation !== 0) {
      ctx.rotate((layer.rotation * Math.PI) / 180);
    }
    const sc = Math.max(0.1, layer.scale / 100);
    if (sc !== 1) ctx.scale(sc, sc);
    ctx.translate(-width / 2, -height / 2);
    drawTextOverlay(ctx, width, height, layer.text);
    ctx.restore();
  }
}
