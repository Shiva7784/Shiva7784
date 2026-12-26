const fs = require('fs');
const path = require('path');

const USERNAME = 'Shiva7784';
const TOKEN = process.env.GITHUB_TOKEN || '';

const LANG_COLORS = {
  JavaScript: '#f1e05a',
  TypeScript: '#3178c6',
  Python: '#3572A5',
  CSS: '#563d7c',
  HTML: '#e34c26',
  PHP: '#4F5D95',
  Dockerfile: '#384d54',
  Shell: '#89e051',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
};

const THEMES = {
  light: {
    bg: '#fffefe',
    border: '#e4e2e2',
    title: '#2f80ed',
    text: '#434d58',
    subtext: '#333333',
    icon: '#4c71f2',
    ringTrack: '#2f80ed',
  },
  dark: {
    bg: '#151515',
    border: '#30363d',
    title: '#ffffff',
    text: '#9f9f9f',
    subtext: '#ffffff',
    icon: '#79ff97',
    ringTrack: '#fff',
  },
};

function headers() {
  const h = {
    'User-Agent': 'Shiva7784-Stats-Generator',
    Accept: 'application/vnd.github+json',
  };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { ...headers(), ...(options.headers || {}) },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json();
}

async function getLanguageTotals() {
  const repos = await fetchJson(
    `https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`
  );
  const totals = {};
  let totalStars = 0;

  for (const repo of repos) {
    if (repo.fork) continue;
    totalStars += repo.stargazers_count || 0;
    const langs = await fetchJson(repo.languages_url);
    for (const [lang, bytes] of Object.entries(langs)) {
      totals[lang] = (totals[lang] || 0) + bytes;
    }
  }

  const sorted = Object.entries(totals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const totalBytes = sorted.reduce((sum, [, b]) => sum + b, 0) || 1;

  const languages = sorted.map(([name, bytes]) => ({
    name,
    bytes,
    pct: ((bytes / totalBytes) * 100).toFixed(2),
    color: LANG_COLORS[name] || '#858585',
  }));

  return { languages, totalStars };
}

async function getUserStats(totalStars) {
  if (TOKEN) {
    const query = `
      query($login: String!) {
        user(login: $login) {
          contributionsCollection {
            totalCommitContributions
            restrictedContributionsCount
          }
          pullRequests(first: 1) { totalCount }
          issues(first: 1) { totalCount }
          repositoriesContributedTo(first: 1, contributionTypes: [COMMIT, ISSUE, PULL_REQUEST, REPOSITORY]) {
            totalCount
          }
        }
      }
    `;
    const res = await fetchJson('https://api.github.com/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables: { login: USERNAME } }),
    });
    const u = res.data.user;
    return {
      stars: totalStars,
      commits: u.contributionsCollection.totalCommitContributions,
      prs: u.pullRequests.totalCount,
      issues: u.issues.totalCount,
      contributedTo: u.repositoriesContributedTo.totalCount,
    };
  }

  // Fallback when run locally without GITHUB_TOKEN
  const prs = await fetchJson(
    `https://api.github.com/search/issues?q=author:${USERNAME}+type:pr`
  );
  const issues = await fetchJson(
    `https://api.github.com/search/issues?q=author:${USERNAME}+type:issue`
  );
  const existingStatsPath = path.join(__dirname, 'stats-light.svg');
  let commits = 297;
  let contributedTo = 2;
  if (fs.existsSync(existingStatsPath)) {
    const prev = fs.readFileSync(existingStatsPath, 'utf8');
    const cMatch = prev.match(/Total Commits[^:]*:\s*(\d+)/i);
    const ctMatch = prev.match(/Contributed to[^:]*:\s*(\d+)/i);
    if (cMatch) commits = Number(cMatch[1]);
    if (ctMatch) contributedTo = Number(ctMatch[1]);
  }
  return {
    stars: totalStars,
    commits,
    prs: prs.total_count || 0,
    issues: issues.total_count || 0,
    contributedTo,
  };
}

function calculateRank({ commits, prs, issues, stars }) {
  const score = commits * 1 + prs * 2 + issues * 1 + stars * 4;
  if (score >= 800) return { label: 'A+', pct: 90 };
  if (score >= 500) return { label: 'A', pct: 80 };
  if (score >= 300) return { label: 'B+', pct: 70 };
  if (score >= 150) return { label: 'C+', pct: 55 };
  return { label: 'C', pct: 40 };
}

function renderStatsSvg(stats, themeName) {
  const t = THEMES[themeName];
  const rank = calculateRank(stats);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const offset = (circumference * (1 - rank.pct / 100)).toFixed(2);

  const rows = [
    ['Total Stars Earned:', stats.stars],
    ['Total Commits (last year):', stats.commits],
    ['Total PRs:', stats.prs],
    ['Total Issues:', stats.issues],
    ['Contributed to (last year):', stats.contributedTo],
  ];

  const rowsSvg = rows
    .map(
      ([label, val], i) => `
    <g transform="translate(25, ${58 + i * 25})">
      <text class="stat bold" x="0" y="12.5">${label}</text>
      <text class="stat bold" x="215" y="12.5" text-anchor="end">${val}</text>
    </g>`
    )
    .join('');

  return `<svg width="450" height="195" viewBox="0 0 450 195" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="titleId descId">
  <title id="titleId">Shiva D S' GitHub Stats, Rank: ${rank.label}</title>
  <desc id="descId">Total Stars Earned: ${stats.stars}, Total Commits (last year): ${stats.commits}, Total PRs: ${stats.prs}, Total Issues: ${stats.issues}, Contributed to (last year): ${stats.contributedTo}</desc>
  <style>
    .header { font: 600 18px 'Segoe UI', Ubuntu, Sans-Serif; fill: ${t.title}; }
    .stat { font: 600 14px 'Segoe UI', Ubuntu, "Helvetica Neue", Sans-Serif; fill: ${t.text}; }
    .bold { font-weight: 700; }
    .rank-text { font: 800 24px 'Segoe UI', Ubuntu, Sans-Serif; fill: ${t.subtext}; }
  </style>
  <rect x="0.5" y="0.5" rx="4.5" height="194" width="449" fill="${t.bg}" stroke="${t.border}" />
  <text x="25" y="35" class="header">Shiva D S' GitHub Stats</text>
  ${rowsSvg}
  <g transform="translate(365, 110)">
    <circle cx="0" cy="0" r="${radius}" fill="none" stroke="${t.ringTrack}" stroke-width="6" opacity="0.2" />
    <circle cx="0" cy="0" r="${radius}" fill="none" stroke="${t.ringTrack}" stroke-width="6" stroke-dasharray="${circumference.toFixed(2)}" stroke-dashoffset="${offset}" stroke-linecap="round" transform="rotate(-90)" />
    <text x="0" y="0" text-anchor="middle" dominant-baseline="central" class="rank-text">${rank.label}</text>
  </g>
</svg>
`;
}

function renderTopLangsSvg(languages, themeName) {
  const t = THEMES[themeName];
  const barWidth = 250;
  let xCursor = 0;

  const barSegments = languages
    .map((lang) => {
      const w = (Number(lang.pct) / 100) * barWidth;
      const rect = `<rect x="${xCursor.toFixed(2)}" y="0" width="${w.toFixed(2)}" height="8" fill="${lang.color}" />`;
      xCursor += w;
      return rect;
    })
    .join('\n      ');

  const legendItems = languages
    .map((lang, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = col === 0 ? 25 : 160;
      const y = 85 + row * 25;
      return `
  <g transform="translate(${x}, ${y})">
    <circle cx="5" cy="6" r="5" fill="${lang.color}" />
    <text x="15" y="10" class="lang-name">${lang.name} ${lang.pct}%</text>
  </g>`;
    })
    .join('');

  return `<svg width="300" height="165" viewBox="0 0 300 165" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="titleId">
  <title id="titleId">Most Used Languages</title>
  <style>
    .header { font: 600 18px 'Segoe UI', Ubuntu, Sans-Serif; fill: ${t.title}; }
    .lang-name { font: 400 11px 'Segoe UI', Ubuntu, Sans-Serif; fill: ${t.text}; }
  </style>
  <rect x="0.5" y="0.5" rx="4.5" height="164" width="299" fill="${t.bg}" stroke="${t.border}" />
  <text x="25" y="35" class="header">Most Used Languages</text>
  <svg x="25" y="55" width="${barWidth}" height="8">
    <clipPath id="barClip"><rect width="${barWidth}" height="8" rx="4" /></clipPath>
    <g clip-path="url(#barClip)">
      ${barSegments}
    </g>
  </svg>
  ${legendItems}
</svg>
`;
}

async function main() {
  const { languages, totalStars } = await getLanguageTotals();
  const stats = await getUserStats(totalStars);

  fs.writeFileSync(path.join(__dirname, 'stats-light.svg'), renderStatsSvg(stats, 'light'));
  fs.writeFileSync(path.join(__dirname, 'stats-dark.svg'), renderStatsSvg(stats, 'dark'));
  fs.writeFileSync(path.join(__dirname, 'top-langs-light.svg'), renderTopLangsSvg(languages, 'light'));
  fs.writeFileSync(path.join(__dirname, 'top-langs-dark.svg'), renderTopLangsSvg(languages, 'dark'));

  console.log('Updated stats:', stats);
  console.log('Updated top languages:', languages.map((l) => `${l.name} ${l.pct}%`).join(', '));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

