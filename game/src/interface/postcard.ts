import type { GameState, PlayerId } from '../sim/index.ts';
import { tripDay, tripLocation } from '../client/expedition.ts';

/** Called synchronously at the end of the requested frame, while WebGL still owns its colour buffer.
 * The interface is a separate sibling of the canvas and the renderer has left out its floating labels.
 */
export function drawPostcard(source: HTMLCanvasElement | null, state: GameState, player: PlayerId): HTMLCanvasElement {
  if (!source?.width || !source.height) throw new Error('The view is not ready');
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 3840 / Math.max(source.width, source.height));
  const w = Math.round(source.width * scale);
  const h = Math.round(source.height * scale);
  const border = Math.round(w * .021);
  const foot = Math.round(w * .082);
  canvas.width = w + 2 * border;
  canvas.height = h + border + foot;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No drawing surface');
  ctx.fillStyle = '#f6efde';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, border, border, w, h);
  const where = tripLocation(state, player);
  const day = tripDay(state);
  const dayText = 'Day ' + day;
  const left = border + .009 * w;
  const right = canvas.width - left;
  const y = h + border + foot * .54;
  ctx.textBaseline = 'middle';
  ctx.font = 'italic ' + w * .039 + 'px "IM Fell English", serif';
  ctx.fillStyle = '#234746';
  ctx.fillText('Portage', left, y);
  ctx.fillStyle = '#9a3926';
  ctx.textAlign = 'right';
  ctx.font = w * .026 + 'px Kalam, cursive';
  ctx.fillText(dayText, right, y);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#303835';
  ctx.font = w * .035 + 'px Kalam, cursive';
  ctx.fillText(where, canvas.width / 2, y, w * .54);
  return canvas;
}

export async function downloadPostcard(source: HTMLCanvasElement | null, state: GameState, player: PlayerId): Promise<void> {
  const canvas = drawPostcard(source, state, player);
  const where = tripLocation(state, player);
  const day = tripDay(state);
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('The postcard could not be encoded');
  const link = document.createElement('a');
  link.download = 'Portage-' + where.replace(/[^a-z0-9]+/gi, '-') + '-day-' + day + '.png';
  link.href = URL.createObjectURL(blob);
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
