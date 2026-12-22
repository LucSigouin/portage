import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, HULL_TIERS, NODE_IDS, NODES_BY_ID } from '../../src/data/index.ts';
import { Session } from '../../src/client/session.ts';
import { buildCanoeBuilderPanel } from '../../src/client/viewmodels/gamepanels.ts';
import { readCommand } from '../../src/net/messages.ts';
import { stepActions } from '../../src/client/viewmodels/questguide.ts';
import { boatOpensOn } from '../../src/client/viewmodels/stations.ts';
import { dispatch, selectInteractable } from '../../src/sim/index.ts';
import { build, FakeStorage, floatCanoeAt, give, newGame, standOn, teleportToNode } from '../support.ts';

function setup() {
  const game = newGame();
  const s = new Session({ storage: new FakeStorage() });
  s.adoptGame(game);
  return { s, game };
}
function press(s: Session, code: string, count = 1) {
  for (let i = 0; i < count; i++) {
    s.keyDown(code);
    s.keyUp(code);
  }
}

describe('the instruments on the lake', () => {
  it('opens the requested upgrade directly from the log even with camp packed', () => {
    const { s, game } = setup();
    standOn(game, 'home_knoll');
    game.camp.push({ owner: 0, station: 'bench', position: null, islandId: null, heading: 0 });
    expect(boatOpensOn(game)).toBe('camp');
    for (const build of ['hull', 'radio'] as const) {
      s.handleIntent({ type: 'open_panel', panel: 'quest_log' });
      const step = stepActions(game, 0, { tip: '', build, panel: 'canoe_builder' });
      s.handleIntent(step.find((a) => a.label === 'Canoe builder')!.intent);
      expect(s.panels.boatTab).toBe('builder');
      expect(s.panels.upgrade?.id).toBe(build === 'hull' ? 'hull-1' : 'radio');
      press(s, 'Escape');
    }
  });
  it('dismisses an unfinished repair if the boat leaves the beach', () => {
    const { s, game } = setup();
    standOn(game, 'home_knoll');
    for (const c of HULL_TIERS[1].cost) give(game, c.itemId, c.count, 'cargo');
    s.handleIntent({ type: 'open_panel', panel: 'canoe_builder' });
    s.handleIntent(buildCanoeBuilderPanel(game).hull!.build!.intent);
    expect(s.work?.kind).toBe('patch');
    game.canoe.beached = false;
    s.advance(0.1, 0);
    expect(s.work).toBeNull();
    expect(game.canoe.hullTier).toBe(0);
  });
  it('only accepts known targets and never spends a delayed haul on a different find', () => {
    const { game } = setup();
    const command = { type: 'scavenge', expectedNode: 'the_boathouse.wreck_buoy.1' } as const;
    expect(readCommand(command)).toEqual(command);
    expect(readCommand({ ...command, expectedNode: 'missing' })).toBeNull();
    teleportToNode(game, NODE_IDS.lookout);
    expect(dispatch(game, command).ok).toBe(false);
    expect(game.keyItems.beacon_bearing).toBeUndefined();
    expect(dispatch(game, { type: 'scavenge', expectedNode: NODE_IDS.lookout }).ok).toBe(true);
  });
  it('leaves the repair materials intact on cancel and fits one patch after sealing the three bark strips', () => {
    const { s, game } = setup();
    standOn(game, 'home_knoll');
    for (const c of HULL_TIERS[1].cost) give(game, c.itemId, c.count, 'cargo');
    const before = structuredClone(game.canoe.cargo);
    s.handleIntent({ type: 'open_panel', panel: 'canoe_builder' });
    const intent = buildCanoeBuilderPanel(game).hull!.build!.intent;
    s.handleIntent(intent);
    expect(s.work?.kind).toBe('patch');
    press(s, 'Space');
    press(s, 'Escape');
    expect(s.work).toBeNull();
    expect(game.canoe.cargo).toEqual(before);
    expect(game.canoe.hullTier).toBe(0);
    s.handleIntent(intent);
    press(s, 'Space', 3);
    press(s, 'Enter');
    expect(game.canoe.hullTier).toBe(1);
    expect(s.builtView?.piece).toMatchObject({ kind: 'hull', tier: 1 });
  });
  it('keeps the radio off the boat until the three clicks are found', () => {
    const { s, game } = setup();
    game.canoe.hullTier = 3;
    standOn(game, 'scrapyard_bar');
    for (const c of ATTACHMENTS.radio.cost) give(game, c.itemId, c.count, 'cargo');
    for (const t of ATTACHMENTS.radio.tools) give(game, t);
    s.handleIntent({ type: 'open_panel', panel: 'canoe_builder' });
    s.handleIntent(buildCanoeBuilderPanel(game).attachments.find((a) => a.id === 'radio')!.build!.intent);
    expect(s.work?.kind).toBe('radio');
    press(s, 'Enter');
    expect(game.canoe.attachments).not.toContain('radio');
    for (let n = 0; n < 60 && !s.work?.ready; n++) press(s, 'ArrowRight');
    expect(s.work?.ready).toBe(true);
    press(s, 'Enter');
    expect(game.canoe.attachments).toContain('radio');
  });
  it('sights the cairn before granting the bearing and keeps the solo clock stopped', () => {
    const { s, game } = setup();
    teleportToNode(game, NODE_IDS.lookout);
    expect(selectInteractable(game)).toMatchObject({ nodeId: NODE_IDS.lookout });
    press(s, 'KeyF');
    expect(s.work?.kind).toBe('sight');
    const clock = game.time;
    s.advance(0.1, 0);
    expect(game.time).toBe(clock);
    expect(game.keyItems.beacon_bearing).toBeUndefined();
    for (let n = 0; n < 80 && !s.work?.ready; n++) press(s, 'ArrowLeft');
    expect(s.work?.ready).toBe(true);
    press(s, 'Enter');
    expect(game.keyItems.beacon_bearing).toBe(1);
  });
  it('raises a load in stages and rechecks the buoy if someone else hauls it', () => {
    const { s, game } = setup();
    const node = NODES_BY_ID['the_boathouse.wreck_buoy.1'];
    floatCanoeAt(game, node.position.x + 3, node.position.z);
    build(game, 'winch');
    press(s, 'KeyF');
    expect(s.work?.kind).toBe('winch');
    press(s, 'Space', 3);
    expect(game.statistics.cachesHauled).toBe(0);
    game.nodes[node.id] = { readyAt: [null], leftover: [] };
    s.advance(0.02, 0);
    expect(s.work).toBeNull();
    delete game.nodes[node.id];
    press(s, 'KeyF');
    press(s, 'Space', 6);
    press(s, 'Enter');
    expect(game.statistics.cachesHauled).toBe(1);
    expect(s.work).toBeNull();
  });
});
