// Builds the SVG widgets in assets/ from live GitHub data. No dependencies (Node 20+).
// Usage: GITHUB_TOKEN=... node scripts/generate.mjs
import { mkdir, writeFile } from 'node:fs/promises';

const USER = 'SamVivan1';
const TOKEN = process.env.GITHUB_TOKEN;
if (!TOKEN) throw new Error('GITHUB_TOKEN is required');

const C = { bg: '#0d1117', panel: '#161b22', line: '#30363d', text: '#e6edf3', dim: '#8b949e', accent: '#b366ff', soft: '#d2a8ff' };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";

const STACK = [
  ['rust', 'Rust', '#f74c00'], ['cplusplus', 'C++', '#659ad2'], ['python', 'Python', '#ffd343'], ['typescript', 'TypeScript', '#3178c6'],
  ['javascript', 'JavaScript', '#f7df1e'], ['gnubash', 'Bash', '#4eaa25'], ['nodedotjs', 'Node.js', '#5fa04e'], ['react', 'React', '#61dafb'],
  ['nextdotjs', 'Next.js', '#e6edf3'], ['tailwindcss', 'Tailwind', '#06b6d4'], ['fedora', 'Fedora', '#51a2da'], ['archlinux', 'Arch', '#1793d1'],
  ['ubuntu', 'Ubuntu', '#e95420'], ['docker', 'Docker', '#2496ed'], ['amazonwebservices', 'AWS', '#ff9900'], ['git', 'Git', '#f05032'],
  ['arduino', 'Arduino', '#00979d'], ['espressif', 'ESP32', '#e7352c'], ['gnome', 'GNOME', '#4a86cf'], ['n8n', 'n8n', '#ea4b71'],
];

const HEADINGS = { about: 'person', journey: 'verified', homelab: 'server', printing: 'package', workbench: 'terminal', stack: 'tools', activity: 'graph' };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const num = (n) => n.toLocaleString('en-US');

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${TOKEN}`, 'user-agent': 'readme-generator' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors ?? body));
  return body.data;
}

// Octicons come as <svg ...><path/></svg>; keep only the inner paths.
const inner = (svg) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const octicon = async (name) => inner(await get(`https://cdn.jsdelivr.net/npm/@primer/octicons@19/build/svg/${name}-16.svg`));
const icon = (paths, x, y, size, fill) => `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 16 16" fill="${fill}">${paths}</svg>`;

const svg = (w, h, title, body, css = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>
text{font-family:${FONT}}
.in{animation:in .6s ease-out both}
@keyframes in{from{opacity:0;transform:translateY(6px)}}
${css}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
${body}
</svg>
`;

const panel = (w, h) => `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="12" fill="${C.bg}" stroke="${C.line}"/>`;

function streaks(days) {
  let longest = 0, run = 0;
  for (const d of days) {
    run = d.contributionCount ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // A day with nothing yet must not reset the current streak.
  let i = days.length - 1;
  if (!days[i].contributionCount) i--;
  let current = 0;
  while (i >= 0 && days[i].contributionCount) { current++; i--; }
  return { current, longest };
}

function activity(user, icons) {
  const cal = user.contributionsCollection.contributionCalendar;
  const weeks = cal.weeks;
  const days = weeks.flatMap((w) => w.contributionDays);
  const { current, longest } = streaks(days);
  const stars = user.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0);
  const W = 860, H = 430;

  const tiles = [
    [icons.commit, num(cal.totalContributions), 'contributions, past year'],
    [icons.flame, `${current}d`, 'current streak'],
    [icons.trophy, `${longest}d`, 'longest streak this year'],
    [icons.star, num(stars), 'stars earned'],
  ].map(([ic, value, label], i) => {
    const x = 24 + i * 207;
    return `<g class="in" style="animation-delay:${i * 0.1}s"><rect x="${x}" y="24" width="191" height="84" rx="10" fill="${C.panel}" stroke="${C.line}"/>
${icon(ic, x + 16, 42, 18, C.accent)}<text x="${x + 44}" y="58" font-size="24" font-weight="600" fill="${C.text}">${value}</text>
<text x="${x + 16}" y="89" font-size="12" fill="${C.dim}">${label}</text></g>`;
  }).join('\n');

  const max = Math.max(1, ...days.map((d) => d.contributionCount));
  const shades = [C.panel, '#3b2363', '#5e35a0', '#8a4fd8', C.accent];
  const cell = 15.2;
  const x0 = (W - weeks.length * cell) / 2;
  const grid = weeks.map((week, w) => `<g class="col" style="animation-delay:${(w * 0.018).toFixed(3)}s">${week.contributionDays.map((d) => {
    // Square root keeps quiet days visible next to very busy ones.
    const level = d.contributionCount ? Math.ceil(Math.sqrt(d.contributionCount / max) * 4) : 0;
    return `<rect x="${(x0 + w * cell).toFixed(1)}" y="${(132 + new Date(d.date).getUTCDay() * cell).toFixed(1)}" width="12" height="12" rx="3" fill="${shades[level]}"/>`;
  }).join('')}</g>`).join('\n');

  const totals = weeks.map((w) => w.contributionDays.reduce((a, d) => a + d.contributionCount, 0));
  const top = Math.max(1, ...totals);
  const pts = totals.map((t, i) => `${(x0 + 6 + i * cell).toFixed(1)},${(326 - (t / top) * 62).toFixed(1)}`);
  const line = `M${pts.join(' L')}`;

  const langs = new Map();
  for (const repo of user.repositories.nodes) {
    for (const { size, node } of repo.languages.edges) {
      const cur = langs.get(node.name) ?? { size: 0, color: node.color ?? C.dim };
      cur.size += size;
      langs.set(node.name, cur);
    }
  }
  const ranked = [...langs].sort((a, b) => b[1].size - a[1].size).slice(0, 6);
  const sum = ranked.reduce((a, [, l]) => a + l.size, 0) || 1;
  let x = 24;
  const bar = ranked.map(([, l]) => {
    const w = (l.size / sum) * 812;
    const r = `<rect x="${x.toFixed(1)}" y="362" width="${w.toFixed(1)}" height="10" fill="${l.color}"/>`;
    x += w;
    return r;
  }).join('');
  const legend = ranked.map(([name, l], i) => {
    const lx = 24 + i * 137;
    return `<circle cx="${lx + 5}" cy="399" r="5" fill="${l.color}"/><text x="${lx + 16}" y="403" font-size="12" fill="${C.text}">${esc(name)} <tspan fill="${C.dim}">${((l.size / sum) * 100).toFixed(1)}%</tspan></text>`;
  }).join('');

  return svg(W, H, `GitHub activity: ${cal.totalContributions} contributions in the past year`, `${panel(W, H)}
${tiles}
${grid}
<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.accent}" stop-opacity=".45"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></linearGradient>
<clipPath id="b"><rect x="24" y="362" width="812" height="10" rx="5"/></clipPath></defs>
<text x="24" y="262" font-size="11" fill="${C.dim}">weekly contributions</text>
<path class="area" d="${line} L${(x0 + 6 + (totals.length - 1) * cell).toFixed(1)},330 L${(x0 + 6).toFixed(1)},330 Z" fill="url(#a)"/>
<path class="draw" d="${line}" pathLength="1" fill="none" stroke="${C.soft}" stroke-width="2" stroke-linejoin="round"/>
<line x1="24" x2="836" y1="345" y2="345" stroke="${C.line}"/>
<g clip-path="url(#b)">${bar}</g>
${legend}`, `.col{animation:fade .4s ease-out both}
@keyframes fade{from{opacity:0}}
.draw{stroke-dasharray:1;animation:draw 2.2s ease-out .3s both}
@keyframes draw{from{stroke-dashoffset:1}}
.area{animation:fade 1.2s ease-out 1.6s both}`);
}

// Profile facts, taken from the portfolio's data file (SamVivan1/Portfolio-v1.0, frontend/src/data/portfolio.ts).
const ABOUT = [
  ['mortar-board', 'Education', 'Computer Engineering, Universitas Syiah Kuala', 'Expected graduation 2027'],
  ['location', 'Based in', 'Banda Aceh, Indonesia', 'Indonesian (native), English (advanced), Japanese (beginner)'],
  ['tools', 'Focus', 'DevOps, homelab and web', 'Systems that keep running after the demo'],
  ['briefcase', 'Status', 'Open to internship and entry-level roles', 'Also running ProtoPrime3D, a 3D printing service'],
];

const JOURNEY = [
  ['May 2024', 'Understanding', 'the Internet', 'SOI Asia'],
  ['Dec 2024', 'APIE Camp', 'Network design', 'SOI Asia'],
  ['Jun 2025', 'Service Design', 'Methodology', 'SOI Asia'],
  ['Jul 2025', 'APIE Advanced', 'Camp', 'SOI Asia'],
  ['Aug 2025', 'Junior Network', 'Administrator', 'VSGA DTS / BNSP'],
];

const SERVICES = [
  ['play', 'Media', ['Jellyfin, *arr', 'Navidrome, Seerr']],
  ['image', 'Photos & files', ['Immich', 'Nextcloud']],
  ['file', 'Documents', ['Paperless-ngx']],
  ['workflow', 'Automation', ['n8n, Home Assistant', 'ESPHome, Mosquitto']],
  ['shield', 'Network', ['Pi-hole, Samba', 'reverse proxy']],
  ['pulse', 'Operations', ['Portainer', 'Watchtower, Dashdot']],
];

function about(icons) {
  return svg(860, 184, ABOUT.map((a) => `${a[1]}: ${a[2]}. ${a[3]}`).join('. '), ABOUT.map(([ic, label, main, sub], i) => {
    const x = (i % 2) * 434, y = Math.floor(i / 2) * 96;
    return `<g class="in" style="animation-delay:${i * 0.1}s"><rect x="${x + 0.5}" y="${y + 0.5}" width="425" height="87" rx="12" fill="${C.bg}" stroke="${C.line}"/>
<rect x="${x + 16}" y="${y + 24}" width="40" height="40" rx="10" fill="${C.panel}"/>${icon(icons[ic], x + 27, y + 35, 18, C.accent)}
<text x="${x + 70}" y="${y + 27}" font-size="11" fill="${C.soft}">${label}</text>
<text x="${x + 70}" y="${y + 49}" font-size="14" font-weight="600" fill="${C.text}">${esc(main)}</text>
<text x="${x + 70}" y="${y + 70}" font-size="11.5" fill="${C.dim}">${esc(sub)}</text></g>`;
  }).join('\n'));
}

function journey(icons) {
  const nodes = JOURNEY.map(([date, a, b, org], i) => {
    const x = 90 + i * 170;
    return `<g class="in" style="animation-delay:${(0.3 + i * 0.3).toFixed(1)}s">
<text x="${x}" y="32" font-size="12" text-anchor="middle" fill="${C.soft}">${date}</text>
<circle cx="${x}" cy="58" r="14" fill="${C.panel}" stroke="${C.accent}" stroke-width="2"/>${icon(icons.verified, x - 8, 50, 16, C.accent)}
<text x="${x}" y="96" font-size="13" font-weight="600" text-anchor="middle" fill="${C.text}">${a}</text>
<text x="${x}" y="114" font-size="13" font-weight="600" text-anchor="middle" fill="${C.text}">${b}</text>
<text x="${x}" y="137" font-size="11" text-anchor="middle" fill="${C.dim}">${org}</text></g>`;
  }).join('\n');
  return svg(860, 158, `Certifications: ${JOURNEY.map((j) => `${j[1]} ${j[2]}, ${j[3]}, ${j[0]}`).join('; ')}`, `${panel(860, 158)}
<path d="M 90 58 H 770" stroke="${C.line}" stroke-width="2"/>
<path class="draw" d="M 90 58 H 770" pathLength="1" stroke="${C.accent}" stroke-width="2"/>
${nodes}`, `.draw{stroke-dasharray:1;animation:draw 1.8s ease-out .2s both}
@keyframes draw{from{stroke-dashoffset:1}}`);
}

function homelab(icons) {
  const specs = [['66', 'Docker containers'], ['Ryzen 5 4600G', 'processor'], ['14 GB', 'memory'], ['~3.7 TB', 'storage'], ['26.04 LTS', 'Ubuntu']];
  const head = specs.map(([v, l], i) => `<g class="in" style="animation-delay:${i * 0.08}s"><text x="${90 + i * 170}" y="46" font-size="${i ? 17 : 26}" font-weight="700" text-anchor="middle" fill="${i ? C.text : C.accent}">${v}</text>
<text x="${90 + i * 170}" y="68" font-size="11" text-anchor="middle" fill="${C.dim}">${l}</text></g>`).join('\n');
  const tiles = SERVICES.map(([ic, label, lines], i) => {
    const x = 24 + (i % 3) * 274, y = 92 + Math.floor(i / 3) * 90;
    return `<g class="in" style="animation-delay:${(0.4 + i * 0.1).toFixed(1)}s"><rect x="${x}" y="${y}" width="264" height="80" rx="10" fill="${C.panel}" stroke="${C.line}"/>
${icon(icons[ic], x + 14, y + 14, 16, C.accent)}<text x="${x + 38}" y="${y + 27}" font-size="13" font-weight="600" fill="${C.text}">${esc(label)}</text>
<circle class="led" style="animation-delay:-${(i * 0.37).toFixed(2)}s" cx="${x + 246}" cy="${y + 21}" r="4" fill="#3fb950"/>
${lines.map((l, n) => `<text x="${x + 14}" y="${y + 50 + n * 17}" font-size="12" fill="${C.dim}">${esc(l)}</text>`).join('')}</g>`;
  }).join('\n');
  return svg(860, 296, `Homelab: 66 Docker containers on Ubuntu 26.04 LTS. ${SERVICES.map((s) => `${s[1]}: ${s[2].join(', ')}`).join('; ')}`, `${panel(860, 296)}
${head}
${tiles}
<text x="836" y="285" font-size="10" text-anchor="end" fill="${C.dim}">snapshot, Nov 2026</text>`, `.led{animation:blink 2.2s ease-in-out infinite}
@keyframes blink{50%{opacity:.25}}`);
}

// ProtoPrime3D: the head sweeps while the part on the bed grows one layer at a time.
function printing() {
  const LAYERS = 14, LOOP = 7;
  const layers = Array.from({ length: LAYERS }, (_, i) => {
    const inset = i > 8 ? 20 : 0;
    return `<rect class="layer" style="animation-name:layer${i}" x="${90 + inset}" y="${150 - i * 6}" width="${120 - inset * 2}" height="5" rx="2" fill="${i % 2 ? C.accent : C.soft}"/>`;
  }).join('');
  const facts = [['Machine', 'Bambu Lab A1 mini'], ['Build volume', '180 x 180 x 180 mm'], ['Layer height', '0.1 mm'], ['Materials', 'PLA+, PETG, TPU'], ['Lead time', '2 to 5 working days']];
  return svg(860, 184, `ProtoPrime3D, FDM 3D printing in Banda Aceh. ${facts.map((f) => f.join(': ')).join('; ')}`, `${panel(860, 184)}
<path d="M 52 34 H 248 M 60 34 V 160 M 240 34 V 160" stroke="${C.line}" stroke-width="4"/>
<rect x="66" y="156" width="168" height="8" rx="3" fill="#8b949e"/>
${layers}
<g class="lift"><g class="sweep"><path d="M 140 34 h 20 v 18 l -7 9 h -6 l -7 -9 z" fill="${C.panel}" stroke="${C.soft}" stroke-width="1.5"/></g></g>
<text x="290" y="50" font-size="22" font-weight="700" fill="${C.text}">ProtoPrime3D</text>
<text x="290" y="72" font-size="13" fill="${C.dim}">My FDM 3D printing service in Banda Aceh: send an STL, get the part.</text>
${facts.map(([k, v], i) => {
    const x = 290 + (i % 3) * 180, y = 108 + Math.floor(i / 3) * 44;
    return `<text x="${x}" y="${y}" font-size="11" fill="${C.soft}">${k}</text><text x="${x}" y="${y + 18}" font-size="13" fill="${C.text}">${v}</text>`;
  }).join('\n')}
<text x="836" y="50" font-size="12" text-anchor="end" fill="${C.accent}">protoprime3d.my.id</text>`, `.layer{animation-duration:${LOOP}s;animation-timing-function:step-end;animation-iteration-count:infinite}
${Array.from({ length: LAYERS }, (_, i) => `@keyframes layer${i}{0%{opacity:${i ? 0 : 1}}${((i * 0.4) / LOOP * 100 || 0.1).toFixed(2)}%{opacity:1}}`).join('\n')}
.sweep{animation:sweep .8s ease-in-out infinite alternate}
@keyframes sweep{from{transform:translateX(-55px)}to{transform:translateX(55px)}}
.lift{animation:lift ${LOOP}s infinite}
@keyframes lift{0%{transform:translateY(88px);animation-timing-function:steps(${LAYERS - 1})}${(((LAYERS - 1) * 0.4) / LOOP * 100).toFixed(2)}%,100%{transform:translateY(10px)}}`);
}

async function stack() {
  const tiles = await Promise.all(STACK.map(async ([slug, label, color], i) => {
    const paths = inner(await get(`https://cdn.jsdelivr.net/npm/simple-icons@13/icons/${slug}.svg`)).replace(/<title>.*?<\/title>/, '');
    const x = (i % 10) * 86, y = Math.floor(i / 10) * 92;
    return `<g class="in" style="animation-delay:${(i * 0.04).toFixed(2)}s"><rect x="${x + 4.5}" y="${y + 4.5}" width="77" height="83" rx="12" fill="${C.bg}" stroke="${C.line}"/>
<svg x="${x + 27}" y="${y + 19}" width="32" height="32" viewBox="0 0 24 24" fill="${color}">${paths}</svg>
<text x="${x + 43}" y="${y + 72}" font-size="11" text-anchor="middle" fill="${C.dim}">${label}</text></g>`;
  }));
  return svg(860, 184, `Tech stack: ${STACK.map((s) => s[1]).join(', ')}`, tiles.join('\n'));
}

// The hero: a live circuit board. A central chip drives a scope, an 8-bit counter, a radio module and a homelab rack.
function hero() {
  const W = 860, H = 400;
  const MONO = "font-family:ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace";
  const COPPER = '#3d2a5c', SILK = '#c9d1d9', GREEN = '#3fb950';
  const text = (x, y, s, size = 11, fill = C.dim, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" style="${MONO}" ${extra}>${s}</text>`;
  const module = (x, y, ref, label) => `<rect x="${x}" y="${y}" width="232" height="126" rx="8" fill="#0b0f16" stroke="${C.line}"/>
${text(x + 12, y + 19, label, 11, SILK)}${text(x + 220, y + 19, ref, 10, C.dim, 'text-anchor="end"')}`;

  // Three-lane buses from the chip to each module.
  const buses = [
    (o) => `M 360 ${196 + o} H ${322 - o} V ${158 + o} H 264`,
    (o) => `M 360 ${264 + o} H ${322 + o} V ${306 + o} H 264`,
    (o) => `M 500 ${196 + o} H ${538 + o} V ${158 + o} H 596`,
    (o) => `M 500 ${264 + o} H ${538 - o} V ${306 + o} H 596`,
  ];
  const traces = buses.map((bus, b) => [0, 12, 24].map((o, lane) => {
    const d = bus(o);
    return `<path d="${d}" fill="none" stroke="${COPPER}" stroke-width="3"/>
<path class="pulse" style="animation-delay:-${((b * 0.7 + lane * 0.45) % 2.4).toFixed(2)}s" d="${d}" pathLength="100" fill="none" stroke="${C.soft}" stroke-width="3" stroke-linecap="round"/>`;
  }).join('')).join('\n');

  const pins = Array.from({ length: 8 }, (_, i) => {
    const o = 14 + i * 15.5;
    return `<path d="M ${360 + o} 170 v -12 M ${360 + o} 310 v 12 M 360 ${170 + o} h -12 M 500 ${170 + o} h 12" stroke="#b08d57" stroke-width="5"/>`;
  }).join('');

  // Scope: waveforms are one period wider than the screen, then slid left by one period.
  const square = 'M 0 168' + Array.from({ length: 7 }, () => ' h 20 v -24 h 20 v 24').join('');
  const sine = 'M 0 192' + Array.from({ length: 7 }, () => ' q 10 -22 20 0 t 20 0').join('');
  const scope = `${module(32, 96, 'U1', 'ELECTRONICS')}
<rect x="44" y="126" width="208" height="84" rx="4" fill="#010409"/>
<path d="M 44 168 h 208 M 148 126 v 84" stroke="${C.line}" stroke-dasharray="2 4"/>
<g clip-path="url(#screen)"><g transform="translate(44 0)"><g class="wave">
<path d="${square}" fill="none" stroke="${C.accent}" stroke-width="2"/><path d="${sine}" fill="none" stroke="${GREEN}" stroke-width="2"/></g></g></g>`;

  // A real binary counter: bit n toggles every 2^n ticks.
  const counter = Array.from({ length: 8 }, (_, i) => {
    const bit = 7 - i, x = 56 + i * 26;
    const period = 0.5 * 2 ** (bit + 1);
    return `<circle cx="${x}" cy="314" r="8" fill="#161b22" stroke="${C.line}"/>
<circle class="bit" style="animation-duration:${period}s" cx="${x}" cy="314" r="7" fill="${C.accent}"/>
${text(x, 340, bit, 10, C.dim, 'text-anchor="middle"')}`;
  }).join('\n');

  const radio = `${module(596, 96, 'U2', 'EMBEDDED / IOT')}
<rect x="612" y="128" width="88" height="80" rx="4" fill="#1c2128" stroke="#8b949e"/>
<path d="M 620 136 h 72 v 8 h -64 v 8 h 64 v 8 h -40" fill="none" stroke="#b08d57" stroke-width="2"/>
${text(656, 192, 'ESP32-C3', 11, SILK, 'text-anchor="middle"')}
<circle cx="742" cy="188" r="4" fill="${C.soft}"/>
${[18, 32, 46].map((r, i) => `<path class="ring" style="animation-delay:${i * 0.3}s" d="M ${742 - r * 0.7} ${188 - r * 0.7} A ${r} ${r} 0 0 1 ${742 + r * 0.7} ${188 - r * 0.7}" fill="none" stroke="${C.soft}" stroke-width="3" stroke-linecap="round"/>`).join('')}`;

  const rack = `${module(596, 246, 'U3', 'HOMELAB')}
${[0, 1, 2, 3].map((row) => {
    const y = 274 + row * 22;
    return `<rect x="608" y="${y}" width="208" height="17" rx="3" fill="${C.panel}" stroke="${C.line}"/>
${[0, 1, 2].map((n) => `<circle class="led" style="animation-delay:-${((row * 3 + n * 5) % 11) / 7}s" cx="${620 + n * 11}" cy="${y + 8.5}" r="2.5" fill="${n === 2 ? C.accent : GREEN}"/>`).join('')}
${[0, 1, 2, 3, 4, 5, 6].map((n) => `<rect class="load" style="animation-delay:-${((row * 7 + n * 3) % 13) / 10}s" x="${740 + n * 10}" y="${y + 3}" width="6" height="11" fill="${C.accent}"/>`).join('')}`;
  }).join('\n')}`;

  return svg(W, H, 'Muhammad Bintang Panji Kusuma: a circuit board with an oscilloscope, a binary counter, an ESP32 and a homelab rack', `
<defs><pattern id="vias" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="12" cy="12" r="1.5" fill="${COPPER}" fill-opacity=".55"/></pattern>
<clipPath id="screen"><rect x="44" y="126" width="208" height="84" rx="4"/></clipPath>
<radialGradient id="glow"><stop offset="0" stop-color="${C.accent}" stop-opacity=".35"/><stop offset="1" stop-color="${C.accent}" stop-opacity="0"/></radialGradient></defs>
${panel(W, H)}
<rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="12" fill="url(#vias)"/>
${[[18, 18], [842, 18], [18, 382], [842, 382]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="#010409" stroke="#b08d57" stroke-width="3"/>`).join('')}
<g class="in"><text x="430" y="48" font-size="28" font-weight="700" text-anchor="middle" fill="${C.text}">Muhammad Bintang Panji Kusuma</text>
${text(430, 72, 'COMPUTER ENGINEERING / UNIVERSITAS SYIAH KUALA', 12, C.soft, 'text-anchor="middle" letter-spacing="1.5"')}</g>
${traces}
<ellipse class="breathe" cx="430" cy="240" rx="120" ry="120" fill="url(#glow)"/>
${pins}
<rect x="360" y="170" width="140" height="140" rx="10" fill="#161b22" stroke="${C.accent}" stroke-width="1.5"/>
<circle cx="376" cy="186" r="4" fill="${C.dim}"/>
<text x="430" y="238" font-size="30" font-weight="700" text-anchor="middle" fill="${C.text}">SV-01</text>
${text(430, 262, 'SamVivan', 12, C.soft, 'text-anchor="middle"')}
${text(430, 282, 'rev. 2026', 10, C.dim, 'text-anchor="middle"')}
${scope}
${module(32, 246, 'D0-D7', 'DIGITAL LOGIC')}
${counter}
${radio}
${rack}`, `.pulse{stroke-dasharray:9 200;stroke-dashoffset:9;animation:pulse 2.4s linear infinite}
@keyframes pulse{to{stroke-dashoffset:-100}}
.wave{animation:wave 1.2s linear infinite}
@keyframes wave{to{transform:translateX(-40px)}}
.bit{opacity:0;animation-name:bit;animation-timing-function:step-end;animation-iteration-count:infinite}
@keyframes bit{50%{opacity:1}}
.ring{animation:ring 1.8s ease-in-out infinite}
@keyframes ring{0%,100%{opacity:.15}40%{opacity:1}}
.led{animation:blink 1.6s step-end infinite}
@keyframes blink{50%{opacity:.2}}
.load{animation:load 1.3s ease-in-out infinite}
@keyframes load{50%{opacity:.15}}
.breathe{animation:breathe 2.4s ease-in-out infinite}
@keyframes breathe{50%{opacity:.4}}`);
}

// The workbench: eight fields that switch on in turn, each printing a command.
const FIELDS = [
  ['zap', 'Electronics', '#ffd343', 'read adc --channel 0', 'sampling the sensor'],
  ['cpu', 'Embedded', '#e7352c', 'flash --chip esp32c3 firmware.bin', 'firmware uploaded'],
  ['server', 'Homelab', '#3fb950', 'ssh homelab uptime', 'all services running'],
  ['container', 'Containers', '#2496ed', 'docker compose up -d', 'stack is up'],
  ['workflow', 'Automation', '#ea4b71', 'n8n export:workflow --all', 'workflows backed up'],
  ['shield-lock', 'Security', '#f78166', 'nmap -sV homelab.local', 'checking open services'],
  ['device-desktop', 'Desktop', '#f74c00', 'cargo run --release', 'starting the native app'],
  ['globe', 'Web', '#b366ff', 'npm run dev', 'site on localhost:3000'],
];

async function workbench() {
  const W = 860, H = 196, STEP = 2.4, LOOP = STEP * FIELDS.length;
  const MONO = "font-family:ui-monospace,SFMono-Regular,Consolas,'Liberation Mono',monospace";
  const logos = await Promise.all(FIELDS.map(([name]) => octicon(name)));
  const at = (i) => `animation-delay:${(i * STEP).toFixed(1)}s`;

  const keys = FIELDS.map(([, label, color], i) => {
    const x = 500 + (i % 4) * 86, y = 20 + Math.floor(i / 4) * 80;
    return `<rect x="${x}" y="${y + 5}" width="76" height="70" rx="11" fill="#05070a"/>
<g class="press" style="${at(i)}"><rect x="${x}" y="${y}" width="76" height="70" rx="11" fill="${C.panel}" stroke="${C.line}"/>
<rect class="on" style="${at(i)}" x="${x}" y="${y}" width="76" height="70" rx="11" fill="${color}" fill-opacity=".16" stroke="${color}" stroke-width="2"/>
${icon(logos[i], x + 27, y + 13, 22, color)}<text x="${x + 38}" y="${y + 56}" font-size="10.5" text-anchor="middle" fill="${C.text}">${label}</text></g>`;
  }).join('\n');

  const screens = FIELDS.map(([, , color, cmd, out], i) => `<g class="on${i ? '' : ' first'}" style="${at(i)}">
<text x="40" y="94" font-size="15" style="${MONO}"><tspan fill="${C.accent}">$ </tspan><tspan fill="${C.text}">${esc(cmd)}</tspan><tspan class="cursor" fill="${C.soft}"> _</tspan></text>
<circle cx="46" cy="125" r="4" fill="${color}"/><text x="60" y="130" font-size="13" fill="${C.dim}" style="${MONO}">${esc(out)}</text></g>`).join('\n');

  return svg(W, H, `Fields of work: ${FIELDS.map((f) => f[1]).join(', ')}`, `${panel(W, H)}
<rect x="20" y="20" width="460" height="155" rx="10" fill="#010409" stroke="${C.line}"/>
<circle cx="40" cy="40" r="5" fill="#ff5f57"/><circle cx="58" cy="40" r="5" fill="#febc2e"/><circle cx="76" cy="40" r="5" fill="#28c840"/>
<text x="464" y="44" font-size="11" text-anchor="end" fill="${C.dim}">samvivan@homelab</text>
<line x1="21" x2="479" y1="58" y2="58" stroke="${C.line}"/>
${screens}
${keys}`, `.on{opacity:0;animation:on ${LOOP}s step-end infinite}
.first{opacity:1}
@keyframes on{0%{opacity:1}${100 / FIELDS.length}%{opacity:0}}
.press{animation:press ${LOOP}s ease-out infinite}
@keyframes press{0%{transform:translateY(0)}1%{transform:translateY(4px)}3%,100%{transform:translateY(0)}}
.cursor{animation:blink 1s step-end infinite}
@keyframes blink{50%{opacity:.2}}`);
}

const { user } = await gql(`query($login:String!){user(login:$login){
  contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}
  repositories(first:100,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){nodes{
    name stargazerCount
    languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name color}}}}}}}`, { login: USER });

const NAMES = ['git-commit', 'flame', 'trophy', 'star', 'mortar-board', 'location', 'tools', 'briefcase', 'verified', 'play', 'image', 'file', 'workflow', 'shield', 'pulse', 'person', 'server', 'package', 'graph', 'terminal'];
const icons = Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, await octicon(n)])));
Object.assign(icons, { commit: icons['git-commit'] });

await mkdir('assets/icons', { recursive: true });
await writeFile('assets/activity.svg', activity(user, icons));
await writeFile('assets/hero.svg', hero());
await writeFile('assets/workbench.svg', await workbench());
await writeFile('assets/stack.svg', await stack());
await writeFile('assets/about.svg', about(icons));
await writeFile('assets/journey.svg', journey(icons));
await writeFile('assets/homelab.svg', homelab(icons));
await writeFile('assets/printing.svg', printing());
for (const [file, ic] of Object.entries(HEADINGS)) {
  await writeFile(`assets/icons/${file}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 16 16" fill="${C.accent}">${icons[ic]}</svg>\n`);
}
console.log('assets written');
