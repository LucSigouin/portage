const published = import.meta.env.VITE_PORTAGE_GAME !== undefined;
const betaThumbs = published ? import.meta.glob<string>('./beta-thumbs/*.webp', { eager: true, query: '?url', import: 'default' }) : {};
const thumbs = import.meta.glob<string>('./thumbs/*.webp', { eager: true, query: '?url', import: 'default' });

/** Same model previews in the browser and the full library. */
export function thumbnail(id: string): string | undefined {
  const file = id.replace('/', '-') + '.webp';
  return betaThumbs['./beta-thumbs/' + file] ?? thumbs['./thumbs/' + file];
}
