/**
 * Canoe attachments. Each id has a builder that returns its mesh in the
 * mount's own space: the origin is the rules engine's mount point
 * (`attachmentTransformForHull`), +y up, and canoe.ts places and turns it.
 *
 * All sixteen are drawn for this game's hulls, in `canoe/`: see
 * LOOK-canoe.md. `registerAttachment(id, build)` swaps one out. The six that went ashore in wave B (the firebox,
 * workbench, smoker, forge, planter, rain catcher) keep their drawings there, stood on the ground by `stations.ts`.
 */
import type { AttachmentId } from '../data/index.ts';
import { plankChestPart, seaChestPart, tinTrunkPart } from './canoe/chest-parts.ts';
import { outriggerPart } from './canoe/deck-parts.ts';
import { canopyPart, cargoRackPart, fishingRigPart, mapTablePart } from './canoe/hull-parts.ts';
import type { AttachmentBuilder, AttachmentContext, AttachmentPiece } from './canoe/kit.ts';
import { figureheadPart, flagPart, lanternMastPart, mastSailPart, radioPart, rudderPart, winchPart } from './canoe/rig-parts.ts';

export type { AttachmentBuilder, AttachmentContext, AttachmentPiece };

const BUILDERS: Record<AttachmentId, AttachmentBuilder> = {
  cargo_rack: cargoRackPart,
  fishing_rig: fishingRigPart,
  outrigger_port: outriggerPart(-1),
  outrigger_starboard: outriggerPart(1),
  mast_sail: mastSailPart,
  rudder: rudderPart,
  lantern_mast: lanternMastPart,
  canopy: canopyPart,
  map_table: mapTablePart,
  winch: winchPart,
  radio: radioPart,
  flag: flagPart,
  figurehead: figureheadPart,
  plank_chest: plankChestPart,
  tin_trunk: tinTrunkPart,
  sea_chest: seaChestPart,
};

/** Replace how an attachment is drawn. */
export function registerAttachment(attachmentId: AttachmentId, build: AttachmentBuilder): void {
  BUILDERS[attachmentId] = build;
}

export function buildAttachment(attachmentId: AttachmentId, context: AttachmentContext): AttachmentPiece {
  return BUILDERS[attachmentId](context);
}

/** Attachments that still draw as a placeholder box. None: every one has its own drawing. */
export const PLACEHOLDER_ATTACHMENTS: AttachmentId[] = [];
