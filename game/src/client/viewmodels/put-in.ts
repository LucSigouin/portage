/** The short prompts on the put-in use the player's current bindings. */
import { actionForKey } from '../../settings/index.ts';
import type { Settings } from '../../settings/index.ts';
import { PUT_IN } from '../../sim/index.ts';
import type { GameState, PlayerState, ShorePhase } from '../../sim/index.ts';
import { primaryKey, waterPercent } from './format.ts';
import type { HudModel, InterfaceModel, PromptModel } from './types.ts';

const instructions: Record<ShorePhase, [string, string]> = {
  inspect: ['Inspect canoe', 'Check the seams of the canoe.'],
  stroll: ['Inspect canoe', 'Check the seams of the canoe.'],
  walk: ['Stop', 'Walk down to Dad’s canoe.'],
  kneel: ['Inspecting…', 'Both seams are leaking.'],
  ready: ['Bail canoe', 'Bail before you paddle.'],
  bail: ['Bailing…', 'Bail before you paddle.'],
  rise: ['Canoe empty', 'Look for the lean-to across the bay.'],
  sight: ['Look across', 'Look for the lean-to across the bay.'],
  look: ['Board canoe', 'Look under the fire stone at camp.'],
  board: ['Board canoe', 'Paddle to the lean-to across the bay.'],
};

export function shorePrompt(state: GameState, settings: Settings, phase: ShorePhase): PromptModel {
  const [text, instruction] = instructions[phase];
  const held = phase === 'kneel' || phase === 'bail' || phase === 'rise';
  const keys = settings.controls.keyBindings;
  const cue = (phase === 'look' || phase === 'board') && keys.paddle.length
    ? `Board, then hold ${primaryKey(keys, 'paddle')} to paddle to the lean-to.` : instruction;
  const bail = keys.bail[0];
  const useBail = phase === 'ready' && bail && !actionForKey(keys, bail, 'foot');
  const walking = ['moveForward', 'moveLeft', 'moveBack', 'moveRight'] as const;
  const showWater = phase === 'ready' || phase === 'bail' || phase === 'rise';
  return {
    text, keyLabel: held ? '' : primaryKey(keys, useBail ? 'bail' : 'interact'),
    mode: held ? 'blocked' : 'press',
    shore: {
      id: phase, cue: settings.gameplay.hints ? cue : '', intent: { type: 'shore_action' },
      water: showWater ? waterPercent(state) : null,
      walk: phase === 'inspect' && settings.gameplay.hints ? walking.map((key) => primaryKey(keys, key)).join('') : '',
      notebook: {
        label: 'Trip plan', intent: { type: 'notebook_page', page: 'trip_plan' },
        note: keys.notebook.length ? primaryKey(keys, 'notebook') : null, enabled: true,
      },
    },
  };
}

// A straight crossing is 121 m. At a normal stroke each tip gets five seconds,
// then three quiet seconds. Keep the last stretch clear for the landing.
const crossing = [
  { metres: 12, action: 'autoPaddle', text: 'to auto-paddle' },
  { metres: 37, action: 'map', text: 'to open the map' },
  { metres: 62, action: 'quest_log', text: 'to check your quests' },
  { metres: 87, action: 'inventory', text: 'to open your pack' },
] as const;

/** Each paddler learns independently. Distance keeps a resumed trip in step with the shore. */
export class CrossingHints {
  private used = new Set<string>();
  private current = '';
  private seconds = 0;

  update(state: GameState, player: PlayerState, settings: Settings, model: InterfaceModel,
    autoPaddle: boolean, dt: number): HudModel['crossingHint'] {
    const { canoe, statistics, quests } = state;
    const launch = canoe.lastBeached;
    if (launch.x !== PUT_IN.canoe.x || launch.z !== PUT_IN.canoe.z || quests.bail_out.status !== 'active') return;

    if (autoPaddle) this.used.add('autoPaddle');
    for (const panel of model.openPanels) this.used.add(panel);
    const { hud } = model;
    if (!quests.bail_out.progress[0] || quests.bail_out.progress[1] || !settings.gameplay.hints
      || !hud || hud.hint || hud.prompt || hud.lineNote || model.paused
      || model.openPanels.length || model.arrival || model.vote || model.built || model.work || model.note
      || player.mode !== 'canoe' || player.bailing || canoe.beached) return;

    const distance = statistics.distancePaddled;
    const tip = crossing.find(({ metres }) => distance >= metres && distance < metres + 16);
    if (!tip || this.used.has(tip.action)) return;
    const key = tip.action === 'autoPaddle' ? primaryKey(settings.controls.keyBindings, 'autoPaddle') : hud.shortcutKeys[tip.action];
    if (key === 'unbound') return;
    // Drifting or stopping should never pin a tip to the screen.
    if (this.current !== tip.action) {
      this.current = tip.action;
      this.seconds = 0;
    }
    this.seconds += dt;
    if (this.seconds > 5.5) return;
    return { key, text: tip.text, panel: tip.action === 'autoPaddle' ? null : tip.action };
  }
}
