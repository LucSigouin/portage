/** A short name written on the canoe's card. Never interpret player text as markup. */
export const CANOE_NAME_LENGTH = 24;

export function canoeName(input: unknown): string {
  if (typeof input !== 'string') return '';
  const name = Array.from(input.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} .'’&-]/gu, '').trim().replace(/ +/g, ' '))
    .slice(0, CANOE_NAME_LENGTH).join('').trim();
  return /[\p{L}\p{N}]/u.test(name) ? name : '';
}
