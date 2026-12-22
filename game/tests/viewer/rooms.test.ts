/**
 * The workshop's top bar: on the dev server it links to the dev server's tools; a published copy stands
 * alone beside the live game.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('the top bar', () => {
  it('on the dev server links to the sound lab, the readout and the game at this site\'s root', async () => {
    const { ROOMS, SCREENS, TOOLS } = await import('../../src/viewer/rooms.ts');
    expect(ROOMS[0]!.href).toBe('/viewer.html');
    expect(ROOMS.map((room) => room.id)).toEqual(['assets', 'country', 'library']);
    expect(ROOMS[2]!.href).toBe('./library.html');
    expect(ROOMS[1]!.href).toBe('/viewer.html?room=country');
    expect(TOOLS.map((tool) => tool.href)).toEqual(['/audio-lab.html', '/?perf=1']);
    expect(SCREENS.length).toBeGreaterThan(10);
    expect(SCREENS.every((screen) => screen.href.startsWith('/?shot='))).toBe(true);
  });

  it('as a published copy is its own front page, drops the dev-only tools, and opens screens in the live game', async () => {
    // deploy/build-assets.mjs: the live game is the root of its own site (portage.sigouin.net), the viewer at /viewer/.
    vi.stubEnv('VITE_PORTAGE_GAME', '/');
    vi.resetModules();
    const { ROOMS, SCREENS, TOOLS } = await import('../../src/viewer/rooms.ts');
    expect(ROOMS[0]!.href).toBe('./');
    // the country room is the dev server's alone: no row for it in a published copy
    expect(ROOMS.map((room) => room.id)).toEqual(['assets', 'library']);
    expect(TOOLS).toEqual([]);
    expect(SCREENS.length).toBeGreaterThan(10);
    expect(SCREENS.every((screen) => screen.href.startsWith('/?shot='))).toBe(true);
  });

  it('as the beta\'s map (VITE_PORTAGE_COUNTRY=only) is the country room alone, with one link: back to the beta game', async () => {
    vi.stubEnv('VITE_PORTAGE_GAME', '/portage-beta/');
    vi.stubEnv('VITE_PORTAGE_COUNTRY', 'only');
    vi.resetModules();
    const { COUNTRY_ONLY, ROOMS, TOOLS } = await import('../../src/viewer/rooms.ts');
    expect(COUNTRY_ONLY).toBe(true);
    // served as /portage-beta/viewer: its own tab is the page itself, and no assets room (that one lives at /portage-assets/)
    expect(ROOMS.map((room) => [room.id, room.href])).toEqual([['country', 'viewer']]);
    expect(TOOLS.map((tool) => tool.href)).toEqual(['/portage-beta/']);
    expect(JSON.stringify([ROOMS, TOOLS])).not.toMatch(/pin/i);
  });

  it('is not the country room alone for any other word, so the live asset viewer\'s copy stays as it is', async () => {
    for (const word of [undefined, '', 'yes', 'ONLY']) {
      vi.unstubAllEnvs();
      vi.stubEnv('VITE_PORTAGE_GAME', '/portage/');
      if (word !== undefined) vi.stubEnv('VITE_PORTAGE_COUNTRY', word);
      vi.resetModules();
      const { COUNTRY_ONLY, ROOMS } = await import('../../src/viewer/rooms.ts');
      expect(COUNTRY_ONLY).toBe(false);
      expect(ROOMS.map((room) => room.id)).toEqual(['assets', 'library']);
    }
  });
});
