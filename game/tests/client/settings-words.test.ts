/**
 * Two labels in Settings say what their thing does now (the fix round after the master review of round 3,
 * finding 11): the B key opens the builder (and its stations, until they went ashore in wave B), and the camera's
 * swing-back acts aboard only.
 */
import { describe, expect, it } from 'vitest';
import { CAMERA_TUNING } from '../../src/client/camera.ts';
import { reducePanels, createPanelState } from '../../src/client/panels.ts';
import { buildHowToPlayPanel } from '../../src/client/viewmodels/menus.ts';
import { bindingRows, settingsRows } from '../../src/client/viewmodels/settings.ts';
import { ACTION_LABELS, DEFAULT_KEY_BINDINGS, createDefaultSettings } from '../../src/settings/index.ts';

const settings = createDefaultSettings();

describe('Settings names the B key for what it opens now', () => {
  it('the canoe builder alone since wave B (it said "builder and stations" while the canoe carried four)', () => {
    expect(DEFAULT_KEY_BINDINGS.canoeBuilder).toEqual(['KeyB']);
    expect(ACTION_LABELS.canoeBuilder).toBe('Canoe builder');
    const row = bindingRows(settings, null).find((entry) => entry.action === 'canoeBuilder')!;
    expect(row.label).toBe('Canoe builder');
    // How to Play says the same of the same key.
    const howTo = buildHowToPlayPanel(settings).sections.flatMap((section) => section.controls).find((control) => control.keys === 'B')!;
    expect(howTo.label).toBe('The canoe builder (beached)');
    expect(howTo.label).not.toContain('stations');
  });

  it('because B opens on the builder, afloat too', () => {
    const opened = reducePanels(createPanelState('game'), { type: 'toggle', panel: 'canoe_builder' }, { canoeBeached: false, boatOpensOn: 'builder' });
    expect(opened.state.stack).toEqual(['canoe_builder']);
    expect(opened.state.boatTab).toBe('builder');
  });
});

describe('the camera setting says where it acts', () => {
  it('aboard: on foot the camera never swings back by itself', () => {
    const row = settingsRows(settings, 'controls').find((entry) => entry.setting === 'controls.cameraAutoCentre')!;
    expect(row.label).toBe('Aboard: camera swings back behind the heading');
    expect(CAMERA_TUNING.canoe.recentreRate).toBeGreaterThan(0);
    expect(CAMERA_TUNING.foot.recentreRate).toBe(0);
  });
});
