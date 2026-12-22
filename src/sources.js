import { createHash } from 'node:crypto';
import Parser from 'rss-parser';

const HN = 'https://hacker-news.firebaseio.com/v0';
const parser = new Parser();

async function get(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': 'tech-news-agent/0.1' },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res;
}

const getJson = async (url) => (await get(url)).json();

function cleanUrl(raw) {
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('bad protocol');
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith('utm_')) url.searchParams.delete(key);
  }
  return url.href;
}

// Returns null for items with a missing title, bad URL or bad date.
function normalise({ title, url, source, date, snippet = '', score = null }) {
  try {
    const clean = cleanUrl(url);
    if (!title?.trim()) return null;
    return {
      id: createHash('sha256').update(clean).digest('hex').slice(0, 12),
      title: title.trim(),
      url: clean,
      source,
      publishedAt: new Date(date).toISOString(),
      snippet: snippet.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500),
      score,
    };
  } catch {
    return null;
  }
}

async function fetchRss({ name, url }, cutoff) {
  const feed = await parser.parseString(await (await get(url)).text());
  return feed.items
    .map((i) => normalise({
      title: i.title, url: i.link, source: name,
      date: i.isoDate ?? i.pubDate, snippet: i.contentSnippet ?? i.summary ?? '',
    }))
    .filter((s) => s && Date.parse(s.publishedAt) >= cutoff);
}

async function fetchHackerNews({ minScore, maxItemsPerList }, cutoff) {
  const lists = await Promise.all(
    ['topstories', 'beststories'].map((n) => getJson(`${HN}/${n}.json`)),
  );
  const ids = new Set(lists.flatMap((l) => l.slice(0, maxItemsPerList)));
  const results = await Promise.allSettled([...ids].map((id) => getJson(`${HN}/item/${id}.json`)));
  if (results.length && results.every((r) => r.status === 'rejected')) throw results[0].reason;
  return results
    .map((r) => r.value)
    .filter((i) => i && !i.dead && !i.deleted && i.score >= minScore && i.time * 1000 >= cutoff)
    .map((i) => normalise({
      title: i.title,
      url: i.url ?? `https://news.ycombinator.com/item?id=${i.id}`,
      source: 'Hacker News', date: i.time * 1000, score: i.score,
    }))
    .filter(Boolean);
}

async function fetchKev({ url }, cutoff) {
  const data = await getJson(url);
  // dateAdded has no time of day, so compare calendar dates.
  const firstDay = new Date(cutoff).toISOString().slice(0, 10);
  return data.vulnerabilities
    .filter((v) => v.dateAdded >= firstDay)
    .map((v) => normalise({
      title: `${v.cveID}: ${v.vulnerabilityName}`,
      url: `https://nvd.nist.gov/vuln/detail/${v.cveID}`,
      source: 'CISA KEV', date: v.dateAdded, snippet: v.shortDescription,
    }))
    .filter(Boolean);
}

export async function fetchAll(config, now = Date.now()) {
  const cutoff = now - config.windowHours * 3_600_000;
  const jobs = config.rss.map((feed) => [feed.name, () => fetchRss(feed, cutoff)]);
  if (config.hackerNews.enabled) jobs.push(['Hacker News', () => fetchHackerNews(config.hackerNews, cutoff)]);
  if (config.cisaKev.enabled) jobs.push(['CISA KEV', () => fetchKev(config.cisaKev, cutoff)]);

  const results = await Promise.allSettled(jobs.map(([, run]) => run()));
  const stories = [];
  const report = results.map((r, i) => {
    const name = jobs[i][0];
    if (r.status === 'rejected') return { name, error: r.reason.message };
    stories.push(...r.value);
    return { name, count: r.value.length };
  });
  // Same URL from two sources: keep the first.
  const unique = [...new Map(stories.reverse().map((s) => [s.id, s])).values()];
  unique.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { stories: unique, report };
}
