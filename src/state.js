import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

export const SEEN_PATH = fileURLToPath(new URL('../data/seen.json', import.meta.url));
const KEEP_MS = 14 * 86_400_000;
const MAX_ENTRIES = 200;

export const normaliseTitle = (title) =>
  title.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export async function loadSeen(path = SEEN_PATH) {
  try {
    const data = JSON.parse(await readFile(path, 'utf8'));
    if (!Array.isArray(data)) throw new Error(`${path} is not a JSON array`);
    return data;
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
}

// Drops stories already seen, and repeats within this batch.
export function filterNew(stories, seen) {
  const urls = new Set(seen.map((e) => e.url));
  const titles = new Set(seen.map((e) => e.title));
  return stories.filter((s) => {
    const title = normaliseTitle(s.title);
    if (urls.has(s.url) || (title && titles.has(title))) return false;
    urls.add(s.url);
    if (title) titles.add(title);
    return true;
  });
}

// Newest first, at most 14 days old and 200 entries.
export function addSeen(seen, stories, now = Date.now()) {
  const added = stories.map((s) => ({
    url: s.url,
    title: normaliseTitle(s.title),
    seenAt: new Date(now).toISOString(),
  }));
  return [...added, ...seen]
    .filter((e) => now - Date.parse(e.seenAt) <= KEEP_MS)
    .slice(0, MAX_ENTRIES);
}

export async function saveSeen(entries, path = SEEN_PATH) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(`${path}.tmp`, `${JSON.stringify(entries, null, 2)}\n`);
  await rename(`${path}.tmp`, path);
}
