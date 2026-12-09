import fs from 'node:fs/promises';
import path from 'node:path';

const USERNAME = process.env.GITHUB_USERNAME || 'Atlantikmnwg';
const TOKEN = process.env.GITHUB_TOKEN || '';

const HEADERS = {
  Accept: 'application/vnd.github+json',
  'User-Agent': `${USERNAME}-profile-telemetry`,
  ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {})
};

async function fetchJson(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchGraphQLContributions(username) {
  if (!TOKEN) return null;
  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          totalCommitContributions
          totalPullRequestContributions
          totalIssueContributions
          restrictedContributionsCount
        }
      }
    }
  `;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...HEADERS, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: username } })
  });
  if (!res.ok) return null;
  const payload = await res.json();
  return payload?.data?.user?.contributionsCollection || null;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const LANG_COLORS_DARK = ['#FF5A26', '#F4F0E8', '#B8B2A6', '#948E82', '#736E63', '#4A473F'];
const LANG_COLORS_LIGHT = ['#B82E00', '#121210', '#3D3A34', '#59554D', '#6E695E', '#9E988C'];

function renderSvg(theme, data) {
  const isDark = theme === 'dark';
  const palette = isDark
    ? {
        bg: '#0E0E0C',
        surface: '#171714',
        elevated: '#201F1B',
        textPrimary: '#F4F0E8',
        textSecondary: '#B8B2A6',
        textMuted: '#948E82',
        accent: '#FF5A26',
        border: '#2E2C27',
        barColors: LANG_COLORS_DARK
      }
    : {
        bg: '#F3EFE6',
        surface: '#EAE4D7',
        elevated: '#FAF7F2',
        textPrimary: '#121210',
        textSecondary: '#3D3A34',
        textMuted: '#59554D',
        accent: '#B82E00',
        border: '#CFC8BA',
        barColors: LANG_COLORS_LIGHT
      };

  const barWidth = 500;
  let barOffset = 0;
  const barSegments = data.topLanguages
    .map((lang, i) => {
      const w = i === data.topLanguages.length - 1 ? barWidth - barOffset : Math.max(4, Math.round((lang.pct / 100) * barWidth));
      const rect = `<rect x="${636 + barOffset}" y="114" width="${w}" height="14" fill="${palette.barColors[i % palette.barColors.length]}"/>`;
      barOffset += w;
      return rect;
    })
    .join('\n    ');

  const langRows = data.topLanguages
    .map((lang, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 636 + col * 260;
      const y = 158 + row * 34;
      const color = palette.barColors[idx % palette.barColors.length];
      return `
    <rect x="${x}" y="${y - 10}" width="10" height="10" fill="${color}"/>
    <text x="${x + 18}" y="${y}" fill="${palette.textPrimary}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="13" font-weight="600">${escapeXml(lang.name)}</text>
    <text x="${x + 236}" y="${y}" text-anchor="end" fill="${palette.textMuted}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="13">${lang.pct.toFixed(1)}%</text>`;
    })
    .join('');

  const metrics = [
    { label: 'PUBLIC REPOS', value: String(data.publicRepos).padStart(2, '0') },
    { label: 'TOTAL STARS', value: String(data.totalStars).padStart(2, '0') },
    { label: 'LANGUAGES', value: String(data.totalLanguages).padStart(2, '0') },
    data.commits1Y !== null
      ? { label: 'COMMITS (1Y)', value: String(data.commits1Y) }
      : { label: 'FOLLOWERS', value: String(data.followers).padStart(2, '0') }
  ];

  const metricCells = metrics
    .map((m, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = 36 + col * 276;
      const y = 112 + row * 72;
      return `
    <rect x="${x}" y="${y}" width="260" height="60" fill="${palette.bg}" stroke="${palette.border}" stroke-width="1"/>
    <text x="${x + 16}" y="${y + 22}" fill="${palette.textMuted}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="11" letter-spacing="1.5">${m.label}</text>
    <text x="${x + 16}" y="${y + 48}" fill="${idx === 0 ? palette.accent : palette.textPrimary}" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" font-weight="800" font-size="24">${escapeXml(m.value)}</text>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 296" width="1200" height="296" role="img" aria-label="GitHub Telemetry for ${escapeXml(USERNAME)}">
  <rect width="1200" height="296" fill="${palette.bg}"/>
  <rect x="16" y="16" width="1168" height="264" fill="${palette.surface}" stroke="${palette.border}" stroke-width="1.5"/>

  <!-- Header -->
  <line x1="16" y1="56" x2="1184" y2="56" stroke="${palette.border}" stroke-width="1"/>
  <rect x="36" y="31" width="8" height="8" fill="${palette.accent}"/>
  <text x="56" y="40" fill="${palette.textPrimary}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="12" font-weight="700" letter-spacing="2">AUTO-SYNCED GITHUB TELEMETRY // ${escapeXml(USERNAME.toUpperCase())}</text>
  <text x="1160" y="40" text-anchor="end" fill="${palette.textMuted}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="11" letter-spacing="1.5">LAST SYNC: ${escapeXml(data.syncedAt)}</text>

  <!-- Left Section: Repository Metrics -->
  <text x="36" y="92" fill="${palette.textSecondary}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="12" letter-spacing="1.5">01 // ACCOUNT METRICS</text>
  ${metricCells}

  <!-- Vertical Divider -->
  <line x1="608" y1="56" x2="608" y2="280" stroke="${palette.border}" stroke-width="1"/>

  <!-- Right Section: Language Distribution -->
  <text x="636" y="92" fill="${palette.textSecondary}" font-family="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace" font-size="12" letter-spacing="1.5">02 // CODEBASE LANGUAGES (BYTE-WEIGHTED)</text>
  <rect x="636" y="114" width="${barWidth}" height="14" fill="${palette.bg}"/>
  ${barSegments}
  ${langRows}
</svg>
`;
}

async function main() {
  const [user, repos, contributions] = await Promise.all([
    fetchJson(`https://api.github.com/users/${USERNAME}`),
    fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`),
    fetchGraphQLContributions(USERNAME)
  ]);

  const ownRepos = repos.filter((r) => !r.fork);
  const totalStars = ownRepos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);

  const langTotals = new Map();
  for (const repo of ownRepos) {
    const langs = await fetchJson(repo.languages_url);
    for (const [lang, bytes] of Object.entries(langs)) {
      langTotals.set(lang, (langTotals.get(lang) || 0) + bytes);
    }
  }

  const totalBytes = Array.from(langTotals.values()).reduce((a, b) => a + b, 0) || 1;
  const sortedLangs = Array.from(langTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .map(([name, bytes]) => ({ name, pct: (bytes / totalBytes) * 100 }));

  const topLanguages = sortedLangs.slice(0, 5);
  if (sortedLangs.length > 5) {
    const otherPct = sortedLangs.slice(5).reduce((sum, l) => sum + l.pct, 0);
    topLanguages.push({ name: 'Other', pct: otherPct });
  }

  const commits1Y = contributions
    ? contributions.totalCommitContributions + contributions.restrictedContributionsCount
    : null;

  const now = new Date();
  const syncedAt = `${now.toISOString().slice(0, 16).replace('T', ' ')} UTC`;

  const data = {
    publicRepos: user.public_repos ?? ownRepos.length,
    followers: user.followers ?? 0,
    totalStars,
    totalLanguages: langTotals.size,
    commits1Y,
    topLanguages,
    syncedAt
  };

  const outDir = path.resolve(process.cwd(), 'assets');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(path.join(outDir, 'telemetry-dark.svg'), renderSvg('dark', data), 'utf8');
  await fs.writeFile(path.join(outDir, 'telemetry-light.svg'), renderSvg('light', data), 'utf8');

  console.log(`Generated telemetry SVGs for ${USERNAME}:`, {
    publicRepos: data.publicRepos,
    totalStars: data.totalStars,
    totalLanguages: data.totalLanguages,
    topLanguages: data.topLanguages.map((l) => `${l.name} (${l.pct.toFixed(1)}%)`)
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
