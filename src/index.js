import { mkdir, readFile, writeFile } from 'node:fs/promises';
import dotenv from 'dotenv';
import { postStories } from './discord.js';
import { writeReports } from './report.js';
import { fetchAll } from './sources.js';
import { addSeen, filterNew, loadSeen, saveSeen } from './state.js';
import { pickHeadlines, summarise } from './summarizer.js';

dotenv.config({ quiet: true });
const log = (msg) => console.error(`[${new Date().toISOString()}] ${msg}`);
const dataDir = new URL('../data/', import.meta.url);

async function saveLatest(stories) {
  const date = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' });
  const items = stories.map((s, i) => ({
    number: i + 1, title: s.title, source: s.source, url: s.url,
    summary: s.report?.points.join(' ') ?? s.summary ?? '',
    importance: s.report?.importance ?? '', impact: s.report?.impact ?? '', category: s.category ?? '', date,
  }));
  await mkdir(dataDir, { recursive: true });
  await writeFile(new URL('latest.json', dataDir), `${JSON.stringify(items, null, 2)}\n`);
}

try {
  const config = JSON.parse(await readFile(new URL('./sources.json', import.meta.url), 'utf8'));
  const { stories, report } = await fetchAll(config);
  for (const r of report) {
    if (r.error) log(`ERROR ${r.name}: ${r.error}`);
    else console.log(`${r.name}: ${r.count}`);
  }
  if (report.every((r) => r.error)) throw new Error('All sources failed');

  let seen = await loadSeen();
  const fresh = filterNew(stories, seen);
  let picked = [];
  if (fresh.length) {
    try {
      picked = await summarise(fresh, {
        apiKey: process.env.GROQ_API_KEY,
        model: process.env.GROQ_MODEL || undefined,
      });
    } catch (err) {
      log(`ERROR Groq: ${err.message}. Posting headlines without summaries.`);
      picked = pickHeadlines(fresh);
    }
  }
  console.log(`Selected: ${picked.length}`);
  picked = await writeReports(picked, {
    apiKey: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || undefined,
  }, log);

  if (process.argv.includes('--dry-run')) {
    picked.forEach((s, i) => console.log(`${i + 1}. [${s.source}] ${s.title}\n   ${s.report ? `${s.report.importance}: ${s.report.points.join(' ')}\n   Impact: ${s.report.impact}` : '(no report)'}\n   ${s.url}`));
    console.log('Dry run: nothing posted or written.');
  } else if (picked.length) {
    const sent = [];
    await postStories(process.env.DISCORD_WEBHOOK_URL, picked, async (batch) => {
      sent.push(...batch);
      seen = addSeen(seen, batch);
      await saveSeen(seen);
      await saveLatest(sent);
    });
    console.log(`Posted ${sent.length} stories to Discord.`);
  }
} catch (err) {
  log(`FATAL ${err.message}`);
  process.exitCode = 1;
}
