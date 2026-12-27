/** Every image in src/art, by file name without its ending. Replace a file to change how it looks. */
const files = import.meta.glob('./art/*.{png,jpg,svg}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const ART: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.replace(/^.*\/|\.\w+$/g, ''), url]),
);
