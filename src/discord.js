const MAX_EMBEDS = 10;
const MAX_CHARS = 6000;
const WEBHOOK = /^https:\/\/((ptb|canary)\.)?discord(app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

const cut = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export function toEmbed(story, now = new Date()) {
  const when = now.toLocaleString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'medium', timeStyle: 'short',
  });
  const r = story.report;
  const lines = [`**${[story.category, story.source].filter(Boolean).join(' · ')}**`];
  const n = story.number ?? 1;
  if (r) {
    lines.push(`**Importance: ${r.importance}**`, '', '**Key points**');
    lines.push(...r.points.map((p) => `• ${p} [${n}]`));
    lines.push('', `**Industry impact (AI assessment): ${r.sectors.join(', ') || 'no clear effect'}**`);
    if (r.impact) lines.push(r.impact);
    lines.push('', `[${n}] [${story.source}](${story.url}) · based on ${r.basis}`);
  } else {
    if (story.summary) lines.push(story.summary);
    if (story.whyItMatters) lines.push(`*Why it matters:* ${story.whyItMatters}`);
  }
  return {
    title: cut(story.number ? `${story.number}. ${story.title}` : story.title, 256),
    url: story.url,
    description: cut(lines.join('\n'), 4096),
    footer: { text: `${when} MYT` },
  };
}

const size = (e) => e.title.length + e.description.length + e.footer.text.length;

// Groups embeds so each message stays within Discord's limits.
export function splitEmbeds(embeds) {
  const messages = [];
  let chars = 0;
  for (const embed of embeds) {
    const current = messages.at(-1);
    if (!current || current.length === MAX_EMBEDS || chars + size(embed) > MAX_CHARS) {
      messages.push([embed]);
      chars = size(embed);
    } else {
      current.push(embed);
      chars += size(embed);
    }
  }
  return messages;
}

async function send(webhookUrl, embeds) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${webhookUrl}?wait=true`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ embeds, allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return;
    if (res.status !== 429 || attempt === 3) throw new Error(`Discord returned HTTP ${res.status}`);
    const { retry_after: seconds = 5 } = await res.json();
    await new Promise((done) => setTimeout(done, seconds * 1000));
  }
}

// Calls onSent after each confirmed message, so a later failure loses nothing.
export function overview(stories) {
  const date = new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Kuala_Lumpur', dateStyle: 'long' });
  const rows = stories.map((s) => `[${s.number}] ${s.report?.importance ?? 'Not rated'} · ${cut(s.title, 120)}`);
  return {
    title: `Daily tech report · ${date}`,
    description: cut(`Here are today's ${stories.length} items. Details and sources follow.\n\n${rows.join('\n')}`, 4096),
  };
}

export async function postStories(webhookUrl, stories, onSent) {
  if (!WEBHOOK.test(webhookUrl ?? '')) throw new Error('DISCORD_WEBHOOK_URL is missing or invalid');
  let done = 0;
  await send(webhookUrl, [overview(stories)]);
  for (const embeds of splitEmbeds(stories.map((s) => toEmbed(s)))) {
    await send(webhookUrl, embeds);
    await onSent(stories.slice(done, done + embeds.length));
    done += embeds.length;
  }
}
