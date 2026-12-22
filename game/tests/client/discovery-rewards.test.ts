import { it, expect } from 'vitest';
import { bonus } from '../../src/sim/perks.ts';
import { updateQuests } from '../../src/sim/quests.ts';
import { drainEvents } from '../../src/sim/index.ts';
import { deserialize, serialize } from '../../src/save/index.ts';
import { toastsForPlayer, buildQuestLogPanel } from '../../src/client/viewmodels/index.ts';
import { newGame } from '../support.ts';
import { arrivalFrame, arrivalWords } from '../../src/client/viewmodels/arrival.ts';
import { arrivalView } from '../../src/interface/arrival.ts';
it('awards storm protection at nine, eighteen and twenty-seven jars without stacking on reload', () => {
  const s = newGame();
  drainEvents(s);
  for (let i = 1; i <= 27; i++) {
    s.bottlesFound.push(('bottle_' + String(i).padStart(2, '0')) as (typeof s.bottlesFound)[number]);
    updateQuests(s);
    expect(bonus(s, 'ten_bottles')).toBe(i < 9 ? 0 : i < 18 ? 0.15 : i < 27 ? 0.3 : 0.5);
    const words = toastsForPlayer(drainEvents(s), s, 0)
      .map((t) => t.text)
      .join(' ');
    // The journal carries the perk. Only physical rewards belong in the pickup stack.
    expect(words).not.toMatch(/storm|jars|energy/i);
    if (i === 9 || i === 18) {
      const row = buildQuestLogPanel(s)
        .groups.flatMap((g) => g.quests)
        .find((q) => q.questId === 'ten_bottles')!;
      expect(row.perk).toContain(i === 9 ? '15%' : '30%');
      expect(row.perk).toContain(i === 9 ? '18' : '27');
      const loaded = deserialize(serialize(s, 111));
      if (!loaded.ok) throw Error(loaded.reason);
      expect(bonus(loaded.state, 'ten_bottles')).toEqual(bonus(s, 'ten_bottles'));
    }
  }
});
it('inks an illustrated place onto paper, then lifts it away while Still remains constant', () => {
  const frame = (id: string, n: number, motion: 'animated' | 'still' = 'animated') =>
    arrivalView(arrivalFrame(arrivalWords(id)!, motion, n)!)[0];
  const a = 'island:home_knoll';
  expect(frame(a, 0.3).attributes.style).not.toEqual(frame(a, 0.6).attributes.style);
  expect(frame(a, 1.5)).toEqual(frame(a, 3.6));
  expect(frame(a, 1.5).attributes.style).not.toEqual(frame(a, 5.1).attributes.style);
  expect(frame(a, 0, 'still')).toEqual(frame(a, 2, 'still'));
  const painting = (id: string) => frame(id, 1.5).children.find((c) => c.classes === 'iw-arrival-art')?.html;
  expect(painting(a)).toContain('<svg');
  expect(painting(a)).not.toEqual(painting('landmark:fire_tower_ridge:fire_tower'));
});
