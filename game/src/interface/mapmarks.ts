/**
 * The map's marks, said on the map panel (the master review of round 3, finding 4): one line in the footer that
 * says a click marks a spot and a click on a mark takes it down, and a legend row for each mark standing, with
 * its player's name and the glint in that player's colour, as the chart paints it (`chart.ts`).
 *
 * Pure, like `views.ts`: the words and the colours come from the model. Nothing here moves.
 */
import './mapmarks.css';
import type { PanelModel } from '../client/contracts.ts';
import { h } from './dom.ts';
import type { ViewNode } from './dom.ts';
import { mapTools, safeColour, shorePack } from './mapicons.ts';
import { marginDrawing } from './map-sketch.ts';

type MapModel = Extract<PanelModel, { id: 'map' }>;

/** The same four-point compass star as the canvas, with a brass centre. */
export const glintIcon = (color: string): string =>
  `<svg class="iw-ico iw-glint" viewBox="-10 -12 20 24" aria-hidden="true">`
  + `<path d="M0 -10.5 3 -3 8 0 3 3 0 10.5 -3 3 -8 0 -3 -3Z" fill="${safeColour(color)}" stroke="#2a2b33" stroke-width="1.5" stroke-linejoin="round"/>`
  + `<circle r="2.3" fill="#ffdc84" stroke="#2a2b33" stroke-width="1.4"/></svg>`;

/** The legend rows of the marks standing: the glint in its player's colour, and whose it is. */
export function markLegendRows(panel: MapModel): ViewNode[] {
  return (panel.marks ?? []).map((mark) => h('li.iw-legend-mark', { key: `mark-${mark.playerId}`, 'data-player': mark.playerId },
    h('i.iw-i', { html: glintIcon(mark.color), 'aria-hidden': 'true' }), h('span', null, mark.label)));
}

/** The same ochre flag is sewn onto the sheet and its entry in the margin.
 * Every number belongs to one island, regardless of crew size. */
function campFlag(number: number): ViewNode {
  return h('i.iw-camp-flag', { 'aria-hidden': 'true' }, number);
}

const at = (point: { left: number; top: number }) => `left:${point.left * 100}%;top:${point.top * 100}%`;
const coordinates = (point: { left: number; top: number }) => ({ 'data-left': point.left, 'data-top': point.top });

export function campPins(panel: Pick<MapModel, 'markers' | 'camps'>): ViewNode[] {
  // Keep a point on the paper at the full precision of the zoom control.
  // Two walkers can cover one another even when their positions differ.
  const points: ViewNode[] = [];
  panel.markers.forEach((marker, index) => {
    if (!marker.bearingText && marker.kind !== 'crew') return;
    points.push(h('span.iw-map-point', {
      key: 'point-' + index, 'data-marker': index, 'data-kind': marker.kind, 'aria-hidden': 'true',
      style: at(marker), ...coordinates(marker),
    }, h('i.iw-map-leader'), h('i.iw-map-dot')));
  });
  const flags = (panel.camps ?? []).map((camp, index) => h('span.iw-site-group', { key: 'site-' + camp.islandId },
    camp.pieces.map((piece, i) => h('span.iw-site-piece', {
      key: i, title: piece.label, style: at(piece),
    })),
    h('span.iw-site-pin', {
      'data-site': camp.islandId, 'aria-hidden': 'true', ...coordinates(camp),
      title: 'Zoom to ' + camp.name + ' · ' + camp.bearingText, style: at(camp),
    }, campFlag(index + 1))));
  return [...flags, ...points];
}

export function mapReference(marker: MapModel['markers'][number], icon: ViewNode, index: number): ViewNode {
  if (!marker.bearingText) {
    return h('li', { key: index, class: marker.kind === 'crew' ? 'iw-legend-crew' : '' }, icon, h('span', null, marker.label));
  }
  const label = marker.kind === 'player' ? 'your position' : marker.label.toLowerCase();
  return h('li.iw-reference', { key: index },
    h('button.iw-site-line.iw-reference-line', {
      type: 'button', 'data-map-zoom': marker.kind, ...coordinates(marker),
      'aria-label': `Zoom to ${label}, ${marker.bearingText}`,
    }, icon, h('span', null, marker.label), h('span.iw-reference-bearing', null, marker.bearingText),
      h('i.iw-site-lens', { html: mapTools.in, 'aria-hidden': 'true' })));
}

/** Leave the whole margin available for the crew and its gear on a busy map. */
export function mapMargin({ margin }: Pick<MapModel, 'margin'>): ViewNode | null {
  if (!margin) return null;
  return h('div.iw-map-sketch', { key: 'sketch' },
    h('div.iw-chart-wash', { html: marginDrawing(margin.weather, margin.night), 'aria-hidden': 'true' }),
    h('p', null, margin.place), h('span', null, margin.conditions));
}

export function campLegend(panel: MapModel): ViewNode[] {
  if (!panel.camps?.length) return [];
  return [
    h('li.iw-site-heading', { key: 'sites' }, h('i.iw-i', { html: shorePack, 'aria-hidden': 'true' }),
      panel.camps.length === 1 ? 'Shore camp' : 'Shore camps (' + panel.camps.length + ')'),
    ...panel.camps.map((camp, index) => h('li.iw-site-row', { key: 'site-' + camp.islandId },
      h('button.iw-site-line', {
        type: 'button', 'data-camp-zoom': camp.islandId, ...coordinates(camp),
        'aria-label': ['Zoom to camp ' + (index + 1), camp.name, camp.bearingText,
          ...camp.owners.map((owner) => owner.name + ' · ' + owner.stations)].join(', '),
        title: 'Zoom to ' + camp.name + '. Press again for the whole map.',
      }, campFlag(index + 1),
      h('span.iw-site-detail', null,
        h('span.iw-site-name', null, h('strong', null, camp.name), h('span', null, camp.bearingText)),
        camp.owners.map((owner) => h('span.iw-site-owner', { key: owner.id },
          h('b', null, owner.name), ' · ', owner.stations))),
      h('i.iw-site-lens', { html: mapTools.in, 'aria-hidden': 'true' })))),
  ];
}

/** The zoom's keys, said under the marks' line (chart.ts, `MapChart`; the keys are the interface's). */
export const MAP_ZOOM_HINT = 'Wheel or + and \u2212 to zoom. Drag to move. 0 shows it all.';

/** The lines in the map's footer, beside the way out: how to mark a spot, and how to zoom. */
export const mapHintView = (panel: MapModel): ViewNode | null =>
  h('span.iw-map-hints', { key: 'hints' },
    panel.markHint ? h('small.iw-map-hint', { key: 'hint' }, panel.markHint) : null,
    h('small.iw-map-keys', { key: 'keys' }, MAP_ZOOM_HINT));
