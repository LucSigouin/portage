/** The backpack has one lash point for each station. All placement, reach and
 * cost decisions come from the same plan the rules validate on the click. */
import { CAMP_NAMES as NAMES } from '../../data/camp.ts';
import { recipeYield } from '../../sim/perks.ts';
import { shownInLog } from '../../sim/tracking.ts';
import { ISLANDS_BY_ID, RECIPES, RECIPE_IDS } from '../../data/index.ts';
import type { ItemAmount } from '../../data/index.ts';
import type { KeyBindings } from '../../settings/index.ts';
import type { PanelState } from '../panels.ts';
import { campTargetClear, plannedSites } from '../../sim/camp.ts';
import { CAMP_PACK_RANGE, CAMP_STATIONS, CAMP_USE_RANGE, bearingBetween, playerOf, selectCamp, unpackStep } from '../../sim/index.ts';
import type { CampStation, GameState, PlayerId } from '../../sim/index.ts';
import { cardinalName, primaryKey } from './format.ts';
import type { ButtonModel, CostRowModel } from './types.ts';

const USES = {
  fire: 'Boil water, cook and render pitch for the hull.',
  bench: 'Make a saw, hammer or pry bar, cut planks and sew sailcloth.',
  smoker: 'Preserve fish and apples for the crossing.',
  forge: 'Turn scrap into sheet metal, hardware or a wrench.',
  bed: 'Sleep here until dawn. Pack it to take it along.',
};

function forgeTip(state: GameState): string {
  if (!shownInLog(state, 'tink_hot_work')) return 'Find Tink at the logging camp.';
  return state.quests.tink_hot_work.status === 'completed'
    ? 'Hot work completed. Each batch makes twice the hardware.'
    : 'Finish Hot work for Tink to double each batch of hardware.';
}

export function campButton(state: GameState, playerId: PlayerId): ButtonModel {
  const count = state.camp.filter((piece) => piece.owner === playerId && !piece.position).length;
  return {
    label: count ? `Shore camp · ${count} packed` : 'Shore camp',
    intent: { type: 'open_camp' }, enabled: true, note: null,
  };
}

/** A direction to a known piece of gear, down to the last metre of packing range. */
export function campBearing(from: { x: number; z: number }, to: { x: number; z: number }): string {
  const metres = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z));
  if (!metres) return 'Here';
  return cardinalName(bearingBetween(from.x, from.z, to.x, to.z)) + ' · ' + metres + ' m';
}

export interface CampMark {
  station: CampStation | 'site';
  /** True location in packing radii, with the walker at (0, 0) looking up. */
  x: number;
  y: number;
  badgeX: number;
  badgeY: number;
  /** Clockwise from the bottom of the plan. A newly built station faces back. */
  turn: number;
  planned: boolean;
  label: string;
  where: string;
  front: string;
}

// The ink circle and its red point together take just under .22 of the
// plan radius. Leave close sites pinned to their real positions and give
// their drawings short leaders. Try the nearest clear space outwards first.
function spaceDrawings(marks: CampMark[]): void {
  const placed: CampMark[] = [];
  for (const mark of marks) {
    const bearing = Math.atan2(mark.y, mark.x);
    search: for (const length of [0, .31, .43, .57, .75, .96, 1.2, 1.5]) {
      for (let step = 0; step < (length ? 24 : 1); step++) {
        const angle = bearing + Math.ceil(step / 2) * (step % 2 ? 1 : -1) * Math.PI / 12;
        const x = mark.x + length * Math.cos(angle), y = mark.y + length * Math.sin(angle);
        const radius = Math.hypot(x, y);
        if (radius > .78 || radius < .28) continue;
        if (placed.some(p => Math.hypot(x - p.badgeX, y - p.badgeY) < .46)) continue;
        if (marks.some(p => p !== mark && Math.hypot(x - p.x, y - p.y) < (length ? .27 : .46))) continue;
        mark.badgeX = x;
        mark.badgeY = y;
        break search;
      }
    }
    placed.push(mark);
  }
  // A line crossing another can always be shortened by exchanging the
  // drawings. The actual locations stay fixed. At most five drawings.
  const length = (pin: CampMark, badge: CampMark) => Math.hypot(pin.x - badge.badgeX, pin.y - badge.badgeY);
  let changed: boolean;
  do {
    changed = false;
    for (let i = 0; i < marks.length; i++) {
      for (let j = i + 1; j < marks.length; j++) {
        const a = marks[i], b = marks[j];
        if (length(a, b) + length(b, a) + .0001 >= length(a, a) + length(b, b)) continue;
        [a.badgeX, b.badgeX] = [b.badgeX, a.badgeX];
        [a.badgeY, b.badgeY] = [b.badgeY, a.badgeY];
        changed = true;
      }
    }
  } while (changed);
}

export interface ShoreCampModel {
  location: string;
  bag: string;
  manifest: string;
  reach: string;
  facing: string;
  sides: { left: string; right: string; back: string };
  help: string;
  actionNote: string;
  pack: ButtonModel;
  unpack: ButtonModel;
  marks: CampMark[];
  rows: {
    station: CampStation;
    name: string;
    about: string;
    outputs: (ItemAmount & { name: string })[];
    tip: string;
    status: string;
    costs: CostRowModel[];
    action: ButtonModel | null;
    recipes: ButtonModel | null;
  }[];
}

// The panel stays open for many frames. Search for a walkable clearing
// only when the layout or an occupant changes. This caches the written
// advice alone. The button and the chalk always follow the live plan.
let lastLayout = '';
let lastStep: ReturnType<typeof unpackStep> = null;
function directions(state: GameState, playerId: PlayerId) {
  const player = playerOf(state, playerId);
  const boat = state.canoe;
  const layout = JSON.stringify([
    playerId, player.heading, player.islandId, player.mode, player.connected, !!player.dialogue, player.leap?.steps,
    state.players.map(p => p.position), state.camp, boat.position, boat.heading, boat.hullTier, boat.attachments,
  ]);
  if (lastLayout !== layout) {
    lastStep = unpackStep(state, player);
    lastLayout = layout;
  }
  return lastStep;
}

export function shoreCampModel(state: GameState, playerId: PlayerId, bindings: KeyBindings,
  costs: (items: readonly ItemAmount[]) => CostRowModel[], aim?: PanelState['campAim']): ShoreCampModel {
  const plan = selectCamp(state, playerId);
  const player = playerOf(state, playerId);
  const range = CAMP_PACK_RANGE;
  const c = Math.cos(player.heading), s = Math.sin(player.heading);
  const target = aim && {
    x: player.position.x + range * (aim.x * c - aim.y * s),
    z: player.position.z + range * (aim.x * s + aim.y * c),
    heading: (player.heading + aim.turn * Math.PI / 180) % (Math.PI * 2),
  };
  const clear = target && campTargetClear(state, player, target);
  const marks: CampMark[] = [];
  const mark = (point: { x: number; z: number }, station: CampMark['station'], heading: number, planned: boolean): void => {
    const dx = point.x - player.position.x;
    const dz = point.z - player.position.z;
    const c = Math.cos(player.heading);
    const s = Math.sin(player.heading);
    const x = (dx * c + dz * s) / range, y = (dz * c - dx * s) / range;
    const metres = Math.hypot(dx, dz);
    marks.push({
      x, y, badgeX: x, badgeY: y, station, planned, turn: heading - player.heading,
      label: station === 'site' ? (target ? 'Your spot' : 'Next build') : NAMES[station],
      where: metres < .05 ? 'Here' : `${+metres.toFixed(1)} m ${cardinalName(bearingBetween(player.position.x, player.position.z, point.x, point.z))}`,
      front: cardinalName(heading + Math.PI),
    });
  };
  const packed: string[] = [];
  const left: string[] = [];
  const rows = plan.options.map((option): ShoreCampModel['rows'][number] => {
    const { station, piece, distance, blocked } = option;
    const name = NAMES[station];
    let status = '';
    if (piece?.position && piece.islandId && distance !== null) {
      if (option.packable) mark(piece.position, station, piece.heading, false);
      else left.push(name);
      const where = option.packable ? Math.ceil(distance) + ' m' : campBearing(player.position, piece.position);
      let action: string;
      if (!option.packable) action = player.islandId === piece.islandId ? 'Stays here' : 'Map (' + primaryKey(bindings, 'map') + ')';
      else if (station === 'bed') action = distance <= CAMP_USE_RANGE ? 'Sleep and pack' : 'Pack only';
      else if (distance <= CAMP_USE_RANGE) action = 'Craft and pack';
      else action = option.inReach ? 'Pack yours · Recipes at another nearby station' : 'Pack only';
      status = [ISLANDS_BY_ID[piece.islandId].name, where, action].join(' · ');
    } else if (piece) {
      status = plan.needsLanding ? 'Packed · Camp needs a named landing.' : 'Packed';
      packed.push(name);
    } else if (!target && !option.preview && blocked) status = blocked;
    const need = option.missing.items.length ? blocked : null;
    const place: ButtonModel | null = target ? {
      label: piece ? 'Place' : 'Build', enabled: !!clear && !need, note: need,
      intent: { type: 'command', command: { type: 'place_camp', station, build: !piece, ...target } },
    } : null;
    return {
      station, name, about: USES[station], status, costs: piece ? [] : costs(option.cost),
      outputs: RECIPE_IDS.filter(id => RECIPES[id].station === station).map(id => ({
        ...recipeYield(state, id), name: RECIPES[id].name,
      })),
      tip: player.islandId === 'home_knoll' && !piece && (station === 'fire' || station === 'bench')
        ? (station === 'fire' ? 'Use the fire by the lean-to here. Build a second fire to take along.'
          : 'Use the stump bench here. Build a travelling bench to take along.')
        : station === 'fire' ? 'The firebox cooks the same recipes afloat.'
        : station === 'forge' ? forgeTip(state)
        : station === 'bench' && !state.flags.wren_taught_sailcloth ? 'Wren teaches the sailcloth seam.' : '',
      action: piece?.position ? option.packable ? {
        label: 'Pack', enabled: true, note: null, intent: { type: 'command', command: { type: 'pack_camp', station } },
      } : null : place ?? (piece ? {
        label: 'Place', enabled: false, note: 'Choose a spot on the plan first.', intent: { type: 'aim_camp' },
      } : {
        label: 'Build', enabled: !blocked, note: blocked, intent: { type: 'command', command: { type: 'build_camp', station } },
      }),
      recipes: station !== 'bed' && option.inReach ? {
        label: 'Recipes', enabled: true, note: null, intent: { type: 'use_station', station },
      } : null,
    };
  });
  if (target) mark(target, 'site', target.heading, true);
  else for (const site of plannedSites(plan)) mark(site, site.station ?? 'site', site.heading ?? player.heading, true);
  spaceDrawings(marks);
  const adjustment = plan.facingsAdjusted ? 'Layout adjusted to fit.' : '';
  const fit = adjustment
    ? `${adjustment} ${plan.packed === 2 ? 'Both' : 'All'} face ${cardinalName(plan.preview[0].heading + Math.PI)}.`
    : plan.packed === 1 ? 'One station fits here.' : `All ${plan.packed} stations fit here.`;
  const step = !target && plan.packed && plan.unpackBlocked ? directions(state, playerId) : null;
  // A short, checked walk back to a site takes priority. Across open water
  // the nearest place can be unreachable, and a new chart has no names yet.
  const needsLanding = plan.needsLanding && !plan.packable && (plan.packed > 0 || !plan.placed);
  const actionNote = step ? `Walk ${step.metres} m ${cardinalName(step.heading, 8)} to find room to unpack.`
    : needsLanding ? state.discoveredIslands.length && bindings.map.length
      ? `Check the map (${primaryKey(bindings, 'map')}) for a named landing to set up camp.`
      : 'Set up camp where a place name appears on shore.'
    : plan.packed && plan.unpackBlocked ? plan.unpackBlocked
    : left.length ? `Staying behind · ${left.join(', ')}${adjustment ? '. ' + adjustment : ''}`
    : plan.packed ? fit : 'Camp gear uses no supply slots. Only your own stations are packed.';
  return {
    location: player.mode === 'canoe' ? 'Aboard' : player.islandId ? ISLANDS_BY_ID[player.islandId].name : 'On shore',
    bag: `Packed · ${plan.packed} / ${CAMP_STATIONS.length}`,
    manifest: packed.length ? packed.join(' · ')
      : plan.placed ? `${plan.placed} station${plan.placed === 1 ? '' : 's'} set up` : 'Straps outside your backpack',
    facing: 'Facing ' + cardinalName(player.heading, 8),
    sides: {
      left: cardinalName(player.heading - Math.PI / 2, 8),
      right: cardinalName(player.heading + Math.PI / 2, 8),
      back: cardinalName(player.heading + Math.PI, 8),
    },
    reach: `${plan.packable} in packing range · ${range} m`,
    help: `Click the inner circle for one station. Q / E to turn. Craft within ${CAMP_USE_RANGE} m (${primaryKey(bindings, 'craft')}).`,
    actionNote: target ? (clear ? 'Clear · Pick Build or Place beside one station.' : 'Blocked · Choose clear, dry ground 1.6–6 m away.') + ' Esc to reset.' : actionNote, rows, marks,
    pack: { label: plan.packable ? `Pack camp (${plan.packable})` : 'Pack camp', enabled: !plan.packBlocked,
      note: plan.packBlocked, intent: { type: 'command', command: { type: 'pack_camp' } } },
    unpack: { label: plan.packed ? `Unpack camp (${plan.packed})` : 'Unpack camp', enabled: !target && !plan.unpackBlocked,
      note: plan.unpackBlocked, intent: { type: 'command', command: { type: 'unpack_camp' } } },
  };
}
