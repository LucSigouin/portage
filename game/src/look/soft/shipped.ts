/**
 * Whether a copy of the game carries the soft look's models (`public/soft/`, about 7 MB in 116 files). Read by
 * `vite.config.ts` from the one setting PORTAGE_SOFT: "1" ships them, nothing leaves them out, any other word stops
 * the build. The dev server always has them. A copy without them still has `?look=soft`: the coded shapes in soft
 * colour, and one console line (`models.ts`).
 */
export function softModelsShipped(setting: string | undefined, command: 'serve' | 'build'): boolean {
  if (command === 'serve') return true;
  if (setting === undefined || setting === '') return false;
  if (setting !== '1') throw new Error(`PORTAGE_SOFT is "${setting}". It is "1" or it is not set.`);
  return true;
}
