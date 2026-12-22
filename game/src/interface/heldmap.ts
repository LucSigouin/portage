import type { PanelModel } from '../client/contracts.ts';
import { LAKE_BOX } from '../data/lakes.ts';
import { h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { keyFace } from './keycaps.ts';
import { mapTools } from './mapicons.ts';
import './heldmap.css';

type MapPanel = Extract<PanelModel, { id: 'map' }>;
const aspect = (LAKE_BOX.eastX - LAKE_BOX.westX) / (LAKE_BOX.southZ - LAKE_BOX.northZ);
const turn = <T extends { left: number; top: number }>(p: T): T => ({ ...p, left: 1 - p.top, top: p.left });

/** North points right on the paper. The model and the crew still use world coordinates. */
export function landscapePanel(panel: MapPanel): MapPanel {
  return {
    ...panel,
    islands: panel.islands.map(place => ({ ...turn(place), nameLeft: 1 - place.nameTop, nameTop: place.nameLeft })),
    markers: panel.markers.map(turn),
    camps: panel.camps?.map(camp => ({ ...turn(camp), pieces: camp.pieces.map(turn) })),
    areas: panel.areas.map(area => ({ ...turn(area), width: area.width * aspect })),
  };
}

const pictures = ['First Fire', 'Chopping Block', 'Birch Point', 'Odile’s Clearing', 'Pointer Landing',
  'Supper Rock', 'Trout Dam', 'Gull Rock', 'Bell Dock'];

const toolIcon = (name: keyof typeof mapTools) => h('i.iw-i', { html: mapTools[name], 'aria-hidden': 'true' });

function tool(action: keyof typeof mapTools, title: string, style = ''): ViewNode {
  return h('button', {
    type: 'button', 'data-chart-tool': action === 'hide' ? 'book' : action, class: style, title, 'aria-label': title,
  }, toolIcon(action), action === 'book' ? 'Notebook' : null);
}

export function heldMap(panel: MapPanel, chart: ViewNode, sketch: ViewNode | null, legend: ViewNode,
  hints: ViewNode | null, cut: ViewNode, close: ViewNode): ViewNode {
  close.children.push(toolIcon('close'));
  const actor = panel.paddler ?? 'voyageur';
  const src = new URL(`./held/${actor}-hands.webp`, import.meta.url).href;
  const picture = pictures.indexOf(panel.margin?.place ?? '');
  const grip = (side: string) => h('img.iw-grip', { class: side, src, alt: '', draggable: 'false' });
  return h('section.iw-panel.iw-panel-map', { key: panel.id, role: 'dialog', 'aria-label': panel.title },
    h('div.iw-body.iw-map-body', { key: 'body' },
      h('div.iw-map-paper', null, chart,
        h('header', null, h('h2', null, 'Lake ', panel.title.toLowerCase()), h('span', null, panel.summary)),
        panel.paddling ? h('p.iw-map-paddling', { key: 'paddling', role: 'status' },
          panel.paddling.keyLabel ? h('kbd', null, keyFace(panel.paddling.keyLabel)) : null, 'Still paddling') : null,
        h('i.iw-brass', { role: 'img', 'aria-label': 'North points right' }),
        h('nav.iw-chart-tools', { 'aria-label': 'Map controls' },
          tool('locate', 'Find my position'), tool('out', 'Zoom out'),
          tool('in', 'Zoom in'), tool('whole', 'Whole map')),
        tool('book', 'Show notebook', 'iw-book-open')),
      h('i.iw-turn', { 'aria-hidden': 'true' }, h('canvas')),
      h('div.iw-map-margin', null,
        h('i.iw-rings', { 'aria-hidden': 'true' }, Array.from({ length: 13 }, (_, key) => h('i', { key }))),
        h('div.iw-book-actions', null, tool('hide', 'Hide notebook', 'iw-book-hide'), close),
        sketch,
        picture < 0 ? null : h('div.iw-postcard', { 'aria-hidden': 'true' },
          h('img', { src: new URL(`./held/place-${picture}.webp`, import.meta.url).href, alt: '', draggable: 'false' })),
        legend, h('footer', null, hints))),
    grip('iw-left-grip'), grip('iw-right-grip'), cut);
}

/**
 * Lift the actual panel and turn the paper back over its centre crease.
 * Only the outer back of the paper is extra. The ink beneath it stays live.
 * On close, keep the detached panel for the downstroke, outside input routing.
 */
export class MapMotion {
  private active: HTMLElement | null = null;
  private leaving: HTMLElement | null = null;
  private tracks: Animation[] = [];

  follow(root: HTMLElement, panel: HTMLElement | null, skip: boolean): void {
    if (panel === this.active && !skip) return;
    const prior = this.active;
    const progress = this.tracks[0]?.effect?.getComputedTiming().progress ?? (panel ? 0 : 1);
    this.dispose();
    this.active = panel;
    const paper = panel ?? prior;
    if (!paper || skip || !paper.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const opening = !!panel;
    if (!opening) {
      this.leaving = paper;
      paper.inert = true;
      paper.setAttribute('aria-hidden', 'true');
      root.append(paper);
    }
    const duration = opening ? 620 : 430;
    const run = (target: Element, frames: Keyframe[]) => {
      const animation = target.animate(frames, {
        duration, direction: opening ? 'normal' : 'reverse', fill: 'both',
      });
      animation.currentTime = (opening ? progress : 1 - progress) * duration;
      this.tracks.push(animation);
    };
    paper.dataset.turning = '';
    run(paper, [
      { transform: 'translate3d(3%,105%,0)', easing: 'cubic-bezier(.26,.04,.25,1)' },
      { transform: 'translate3d(0,-1.2%,0)', offset: .78, easing: 'ease-in-out' },
      { transform: 'none' },
    ]);
    const page = paper.querySelector<HTMLElement>('.iw-map-paper')!;
    const reach = page.offsetWidth / 2;
    // The underside of the moving leaf is the left half of this very chart,
    // including the current zoom, pan and crew marks. Only copy it while turning.
    const leaf = paper.querySelector<HTMLElement>('.iw-turn')!;
    const face = leaf.querySelector('canvas')!;
    const ink = page.querySelector<HTMLCanvasElement>('.iw-chart-canvas')!;
    const print = () => {
      if (!paper.hasAttribute('data-turning') || !ink.width || !ink.height) return;
      face.width = Math.round(ink.width / 2);
      face.height = ink.height;
      face.getContext('2d')?.drawImage(ink, 0, 0);
    };
    if (opening) requestAnimationFrame(() => requestAnimationFrame(print));
    else print();
    run(page, [
      { clipPath: 'inset(-20% -20% -20% 50%)' },
      { clipPath: 'inset(-20% -20% -20% 50%)', offset: .58, easing: 'ease-out' },
      { clipPath: 'inset(-20% -20% -20% -12%)', offset: .84 },
      { clipPath: 'inset(-20% -20% -20% -12%)' },
    ]);
    run(leaf, [
      { transform: 'rotateY(0deg)' },
      { transform: 'rotateY(0deg)', offset: .14, easing: 'ease-in' },
      { transform: 'rotateY(-90deg)', offset: .46, easing: 'cubic-bezier(.21,.67,.32,1)' },
      { transform: 'rotateY(-180deg)', offset: .84 },
      { transform: 'rotateY(-180deg)' },
    ]);
    run(face, [
      { opacity: 1 }, { opacity: 1, offset: .83 }, { opacity: 0, offset: .96 }, { opacity: 0 },
    ]);
    run(paper.querySelector('.iw-left-grip')!, [
      { transform: `translateX(${reach * 1.8}px) rotate(-12deg)` },
      { transform: `translateX(${reach * 1.8}px) rotate(-12deg)`, offset: .14, easing: 'ease-in' },
      { transform: `translateX(${reach}px) rotate(-5deg)`, offset: .46, easing: 'cubic-bezier(.21,.67,.32,1)' },
      { transform: 'none', offset: .91 },
    ]);
    this.tracks[0].onfinish = () => {
      face.width = face.height = 0;
      this.stop();
      if (!opening) this.dispose();
    };
  }

  private stop(): void {
    for (const animation of this.tracks) {
      animation.onfinish = null;
      animation.cancel();
    }
    this.tracks = [];
    this.active?.removeAttribute('data-turning');
  }

  dispose(): void {
    this.stop();
    this.leaving?.remove();
    this.leaving = this.active = null;
  }
}
