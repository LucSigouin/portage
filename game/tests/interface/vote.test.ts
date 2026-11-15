/**
 * The vote card, drawn (`interface/vote.ts`): the words, the two buttons with their keys and commands, and a
 * style sheet in which nothing moves by itself.
 */
import { describe, expect, it } from 'vitest';
import { voteCard } from '../../src/client/viewmodels/vote.ts';
import { stageVote, stagedVoteFrom } from '../../src/client/debug/votestage.ts';
import { voteKeyIntent, voteView } from '../../src/interface/vote.ts';
import type { ViewNode } from '../../src/interface/dom.ts';
import { countVote, openVote } from '../../src/sim/index.ts';
import { newGame, run } from '../support.ts';

// The style sheet is read as a file (the project has no types for Node: `arrival.test.ts` reads its own the same way).
const fileSystemModule = 'node:fs';
const { readFileSync } = await import(/* @vite-ignore */ fileSystemModule) as { readFileSync: (path: URL, encoding: 'utf8') => string };
const css = readFileSync(new URL('../../src/interface/vote.css', import.meta.url), 'utf8');

/** Every node of a view, the root first. */
function every(nodes: ViewNode[]): ViewNode[] {
  return nodes.flatMap((node) => [node, ...every(node.children)]);
}
const words = (nodes: ViewNode[]): string => every(nodes).map((node) => node.text).filter((text) => text !== '').join(' | ');

describe('the vote card, drawn', () => {
  it('a crewmate asks: the piece, the cost, the counts, the seconds, and Yes and No with their keys and commands', () => {
    const game = stageVote(newGame(7), 'ask');
    const card = voteCard(game, 0)!;
    const view = voteView(card);
    const text = words(view);
    for (const part of ['Sam asks to build', 'Port outrigger', 'Yes 1 of 2. No 0. Needs 2.', '20 s', 'Yes', 'No']) expect(text).toContain(part);
    expect(text).toContain(card.cost[0]!);
    const buttons = every(view).filter((node) => node.tag === 'button');
    expect(buttons.map((button) => button.intent)).toEqual([
      { type: 'command', command: { type: 'vote_build', yes: true } }, { type: 'command', command: { type: 'vote_build', yes: false } },
    ]);
    expect(every(view).filter((node) => node.tag === 'kbd').map((node) => words([node]))).toEqual(['Y', 'N']);
    expect(voteKeyIntent(card, 'KeyY')).toEqual({ type: 'command', command: { type: 'vote_build', yes: true } });
    expect(voteKeyIntent(card, 'KeyN')).toEqual({ type: 'command', command: { type: 'vote_build', yes: false } });
    // A key the player paddles or walks with is never the card's.
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyF', 'KeyQ', 'KeyZ', 'Escape']) expect(voteKeyIntent(card, code), code).toBeNull();
    expect(voteKeyIntent(null, 'KeyY')).toBeNull();
  });

  it('the asker waits: no buttons, no keys', () => {
    const game = stageVote(newGame(7), 'asked');
    const card = voteCard(game, 0)!;
    const view = voteView(card);
    expect(words(view)).toContain('You asked to build');
    expect(words(view)).toContain('Waiting for the crew.');
    expect(every(view).filter((node) => node.tag === 'button')).toEqual([]);
    expect(voteKeyIntent(card, 'KeyY')).toBeNull();
  });

  it('the seconds count down in whole numbers and the staged vote ends by the rules', () => {
    const game = stageVote(newGame(7), 'ask');
    run(game, {}, 5.5);
    expect(voteCard(game, 0)!.secondsLeft).toBe(15);
    expect(countVote(game, openVote(game)!).voters).toBe(2);
    run(game, {}, 15);
    expect(voteCard(game, 0)).toBeNull();
    expect(stagedVoteFrom('ask')).toBe('ask');
    expect(stagedVoteFrom('yes')).toBeNull();
    expect(stageVote(newGame(7), null).vote).toBeUndefined();
  });

  it('nothing on the card moves by itself: its styles hold no transition and no animation', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(rules).not.toMatch(/transition|animation|@keyframes/);
    expect(rules).toContain('.iw-vote {');
  });

  // At 1366x768 one rem is 0.62vw + 0.78vh (theme.css).
  const rem = 0.0062 * 1366 + 0.0078 * 768;

  it('with the pack open the card stands slim in the strip under the sheet, clear of the tool belt, and the notes start above it', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const slim = /\.iw:has\(\.iw-panel-inventory\) > \.iw-vote \{([^}]*)\}/.exec(rules)?.[1] ?? '';
    expect(slim).toContain('top: auto;');
    expect(slim).toContain('bottom: 1.5rem;');
    const widest = Number(/max-width: ([\d.]+)rem;/.exec(slim)?.[1]);
    // The belt is five 3.7 rem slots and four 0.6 rem gaps, centred.
    const beltRight = 1366 / 2 + ((5 * 3.7 + 4 * 0.6) / 2) * rem;
    const cardLeft = 1366 - (1.6 + widest) * rem;
    expect(cardLeft).toBeGreaterThan(beltRight);
    expect(rules).toMatch(/\.iw:has\(\.iw-panel-inventory\):has\(> \.iw-vote > \.iw-vote-card\) > \.iw-toasts \{\s*bottom: 6rem;/);
  });

  it('with any other sheet open the card keeps the right edge, in the strip a 60 rem sheet leaves free', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const beside = /\.iw\.iw-sheet-open > \.iw-vote \{([^}]*)\}/.exec(rules)?.[1] ?? '';
    const width = Number(/width: ([\d.]+)rem;/.exec(beside)?.[1]);
    const right = Number(/\.iw-vote \{[^}]*right: ([\d.]+)rem;/.exec(rules)?.[1]);
    // The widest of the other sheets is 60 rem, centred (theme.css, .iw-panel).
    const sheetRight = 1366 / 2 + 30 * rem;
    const cardLeft = 1366 - (right + width) * rem;
    expect(cardLeft).toBeGreaterThan(sheetRight + 10);
    // It does not move down or up for a sheet: only the pack's sheet sends it to the strip below.
    expect(beside).not.toMatch(/top|bottom/);
  });
});
