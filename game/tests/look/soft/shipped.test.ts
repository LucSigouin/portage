/**
 * The soft look's models ship only in a copy built with PORTAGE_SOFT=1 (the dev server always has them). A copy
 * without them asks for no model file, draws every thing as its coded stand-in, and says so in one console line.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { softModelsShipped } from '../../../src/look/soft/shipped.ts';
import { MODELS_SHIPPED, NOT_SHIPPED_LINE, loadModels } from '../../../src/look/soft/models.ts';

afterEach(() => vi.restoreAllMocks());

describe('the soft models ship only when asked for', () => {
  it('the dev server always has them; a build only with PORTAGE_SOFT=1', () => {
    expect(softModelsShipped(undefined, 'serve')).toBe(true);
    expect(softModelsShipped('', 'serve')).toBe(true);
    expect(softModelsShipped(undefined, 'build')).toBe(false);
    expect(softModelsShipped('', 'build')).toBe(false);
    expect(softModelsShipped('1', 'build')).toBe(true);
  });

  it('any other word stops the build', () => {
    for (const word of ['yes', 'true', '0', ' 1']) expect(() => softModelsShipped(word, 'build')).toThrow(/PORTAGE_SOFT/);
  });

  it('the tests run as the dev server does: the models are there', () => {
    expect(MODELS_SHIPPED).toBe(true);
  });

  it('a copy without them fetches nothing, keeps an empty table and prints one plain line', async () => {
    const fetched = vi.fn(async () => new Response('[]'));
    vi.stubGlobal('fetch', fetched);
    const said = vi.spyOn(console, 'info').mockImplementation(() => {});
    const library = await loadModels(false);
    expect(fetched).not.toHaveBeenCalled();
    expect(library.ids()).toEqual([]);
    expect(library.table.size).toBe(0);
    expect(said).toHaveBeenCalledTimes(1);
    expect(said.mock.calls[0][0]).toBe(NOT_SHIPPED_LINE);
    expect(NOT_SHIPPED_LINE).toMatch(/not in this build/);
    vi.unstubAllGlobals();
  });
});
