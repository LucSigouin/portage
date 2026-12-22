import { ATTACHMENTS, HULL_TIERS } from '../../data/index.ts';
import type { AttachmentId, ItemAmount } from '../../data/index.ts';
import type { InterfaceIntent } from '../intents.ts';
import type { UpgradeId, UpgradePreview } from '../panels.ts';
import type { BuildRowModel, CostRowModel } from './types.ts';

export const HULL_UPGRADES: UpgradeId[] = ['hull-0', 'hull-1', 'hull-2', 'hull-3'];

const GROUPS: Record<string, UpgradeId[]> = {
  Hull: HULL_UPGRADES,
  Sailing: ['outrigger_port', 'outrigger_starboard', 'mast_sail', 'rudder'],
  Storage: ['cargo_rack', 'plank_chest', 'tin_trunk', 'sea_chest'],
  Survival: ['firebox', 'rain_catcher', 'fishing_rig', 'canopy', 'planter'],
  Exploration: ['map_table', 'lantern_mast', 'radio', 'winch'],
  Keepsakes: ['flag', 'figurehead'],
};

// Coordinates on the 1020 × 535 canoe studies for fittings that sit almost flush with the deck.
const RINGS: Partial<Record<UpgradeId, number[]>> = {
  ...(import.meta.env?.MODE === 'beta' ? {} : {firebox: [314, 232, 67], figurehead: [133, 251, 96]}), tin_trunk: [579, 315, 58], sea_chest: [496, 222, 68], plank_chest: [448, 227, 82],
  map_table: [623, 278, 92], cargo_rack: [534, 286, 124],
};
const art = (name: string) => './upgrades/' + name + '.webp';
const tierOf = (id: UpgradeId) => id.startsWith('hull-') ? Number(id.slice(5)) : null;
const preview = (id: UpgradeId, view: UpgradePreview['view'] = 'on'): InterfaceIntent =>
  ({ type: 'preview_upgrade', upgrade: { id, view } });

export type UpgradeBook = ReturnType<typeof upgradeBook>;

/** The drawings are local previews. Only the next hull and real attachment rows can issue build commands. */
export function upgradeBook(
  current: number, next: BuildRowModel | null, attachments: BuildRowModel[], selection: UpgradePreview | undefined,
  costs: (items: ItemAmount[]) => CostRowModel[],
) {
  const hulls = GROUPS.Hull;
  const rows = new Map<UpgradeId, BuildRowModel>(attachments.map(row => [row.id as AttachmentId, row]));
  if (next) rows.set(hulls[current + 1], next);
  const wanted = attachments.find(row => row.questText)?.id;
  const id = selection?.id ?? (next?.questText ? hulls[current + 1] : wanted === 'hull' ? undefined : wanted)
    ?? (next ? hulls[current + 1] : 'firebox');
  const view = selection?.view ?? 'on';
  const tier = tierOf(id);
  const part = tier === null ? ATTACHMENTS[id as AttachmentId] : null;
  const definition = part ?? HULL_TIERS[tier!];
  const row = rows.get(id);
  const builtPart = (key: UpgradeId): boolean => {
    const level = tierOf(key);
    return level === null ? !!rows.get(key)?.built : level <= current;
  };
  const built = builtPart(id);
  const locked = !!part && !row?.build && !built;
  const available = row?.build ? row.costs : built || locked ? [] :
    costs([...definition.cost, ...definition.tools.map(itemId => ({ itemId, count: 1 }))]);
  const groups = Object.entries(GROUPS).map(([label, ids]) => {
    const fitted = ids.filter(builtPart).length;
    // Follow the current quest, then the next unfinished fitting. A preview never counts as installed.
    const suggested = ids.find(key => rows.get(key)?.questText) ?? ids.find(key => !builtPart(key)) ?? ids[0];
    return {
      label, ids, fitted, complete: fitted === ids.length, selected: ids.includes(id),
      intent: preview(ids.includes(id) ? id : suggested),
      quest: ids.map(key => rows.get(key)?.questText).find(Boolean) ?? '',
    };
  });
  const parts = groups.find(group => group.selected)!.ids.map(key => {
    const level = tierOf(key);
    const entry = rows.get(key);
    return {
      id: key, selected: id === key, name: level === null ? ATTACHMENTS[key as AttachmentId].name : HULL_TIERS[level].name,
      built: builtPart(key), quest: entry?.questText ?? '', pinned: !!entry?.pin?.pinned,
      image: art(key), intent: preview(key),
    };
  });
  const before = view === 'bare' && tier !== 0;
  const alone = view === 'part' && !!part;
  const image = part ? (alone ? id : 'fit-' + id + (before ? '-bare' : '-on')) : before ? 'hull-' + (tier! - 1) : id;
  const requires = part
    ? [HULL_TIERS[part.minimumHullTier].name + (part.minimumHullTier === 2 ? ' or better' : ''),
      ...part.requiresAttachments.map(key => ATTACHMENTS[key].name), ...(id === 'firebox' ? ['Shown on the long canoe'] : [])]
    : tier ? [HULL_TIERS[tier - 1].name] : [];
  return {
    id, name: definition.name, groups, parts, image: art(image), alone, ring: !before && !alone ? RINGS[id] : undefined,
    alt: before ? 'Before fitting ' + definition.name : definition.name + (alone ? '' : ' on display'),
    modes: [
      ...(tier === 0 ? [] : [{ label: 'Before', selected: before, intent: preview(id, 'bare') }]),
      { label: 'Fitted', selected: !alone && !before, intent: preview(id) },
      ...(part ? [{ label: 'Part only', selected: alone, intent: preview(id, 'part') }] : []),
    ],
    description: locked ? row!.description : definition.description,
    requires: locked ? '' : requires.join(' · '), materials: available.slice(0, definition.cost.length),
    tools: available.slice(definition.cost.length), needs: row?.needs ?? [],
    build: row?.build, pin: row?.pin, quest: row?.questText ?? '',
    status: built ? tier === null || tier === current ? 'Fitted' : 'Completed' : locked ? 'Locked' :
      !row ? 'Build the ' + HULL_TIERS[tier! - 1].name.toLowerCase() + ' first.' : '',
    list: view === 'list', toggle: preview(id, view === 'list' ? 'on' : 'list'),
  };
}
