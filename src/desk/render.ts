// Renders the scroll-through desk as an HTML string.
// Kept framework-free on purpose: Astro injects it with set:html, and the same
// function can render a static preview outside Astro.
import type { BoardProject, EducationProps, ExperienceProps, ProjectProps, SiteConfig, SiteContent } from "../types";

export type SceneKind = "hero" | "card" | "screen" | "board" | "contact";

export interface DeskScene {
  id: string;
  label: string;
  kind: SceneKind;
  steps: number;
  /** Extra scroll (in viewport units) the camera rests on this scene. */
  hold: number;
}

/** What the 3D world draws on its own screens, signs and diplomas. */
export interface WorldContent {
  titles: Record<string, string>;
  about: { name: string; role: string; text: string; lines: string[] };
  experience: { company: string; position: string; dates: string; points: string[] }[];
  ball: WorldProject[];
  phone: WorldProject[];
  education: {
    school: string;
    degree: string;
    field: string;
    years: string;
    dates: string;
    gpa: string;
    location: string;
    logo: string;
    primary: string;
    secondary: string;
  }[];
}

export interface WorldProject {
  name: string;
  summary: string;
  image: string;
  url: string;
  source: string;
}

export interface DeskData {
  scenes: DeskScene[];
  world: WorldContent;
}

// Screenshots used on the desk (optimized copies in /public/desk).
const SHOTS: Record<string, string> = {
  "/wc.png": "/desk/shot-wc.webp",
  "/xg.png": "/desk/shot-xg.webp",
  "/predictions.png": "/desk/shot-predictions.webp",
  "/portfolio.png": "/desk/shot-portfolio.webp",
  "/kalshi.png": "/desk/shot-kalshi.webp",
};

const ACCENTS = {
  blue: { accent: "#2B6AF5", ink: "#FFFFFF" },
  yellow: { accent: "#FFE600", ink: "#1A1A00" },
  orange: { accent: "#FF7400", ink: "#1A0A00" },
  lime: { accent: "#9FD800", ink: "#0F1A00" },
};
type AccentName = keyof typeof ACCENTS;

const esc = (s: string): string =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const style = (a: AccentName): string =>
  `--accent:${ACCENTS[a].accent};--accent-ink:${ACCENTS[a].ink}`;

const shot = (p: ProjectProps): string => SHOTS[p.image] ?? p.image;

const ext = `<svg class="ext" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3h7v7M13 3 4 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const projectLinks = (p: ProjectProps): string => {
  const links: string[] = [];
  if (p.linkPreview)
    links.push(
      `<a class="desk-btn" href="${esc(p.linkPreview)}" target="_blank" rel="noopener">Open project${ext}</a>`,
    );
  if (p.linkSource)
    links.push(
      `<a class="desk-btn desk-btn--ghost" href="${esc(p.linkSource)}" target="_blank" rel="noopener">Source${ext}</a>`,
    );
  return `<div class="desk-links">${links.join("")}</div>`;
};

const stepper = (n: number, label: string): string =>
  n < 2
    ? ""
    : `<div class="desk-stepper" role="tablist" aria-label="${esc(label)}">${Array.from(
        { length: n },
        (_, i) =>
          `<button type="button" class="desk-dot" data-goto-step="${i}" aria-label="${esc(label)} ${i + 1} of ${n}"></button>`,
      ).join("")}</div>`;

const projectStep = (p: ProjectProps, i: number): string => `
  <article class="desk-step" data-step="${i}">
    <h3 class="desk-title">${esc(p.name)}</h3>
    <p class="desk-text">${esc(p.summary)}</p>
    <img class="desk-shot" src="${esc(shot(p))}" alt="Screenshot of ${esc(p.name)}" loading="lazy" decoding="async" />
    ${projectLinks(p)}
  </article>`;

const cardScene = (
  id: string,
  eyebrow: string,
  heading: string,
  accent: AccentName,
  projects: ProjectProps[],
): string => `
<section class="desk-panel desk-card" id="${id}" data-scene="${id}" style="${style(accent)}" aria-label="${esc(heading)}">
  <p class="desk-eyebrow">${esc(eyebrow)}</p>
  <h2 class="desk-kicker">${esc(heading)}</h2>
  ${projects.map(projectStep).join("")}
  ${stepper(projects.length, heading)}
</section>`;

const boardCard = (p: BoardProject): string => `
    <li class="board-card" data-paper>
      ${p.image ? `<img src="${esc(p.image)}" width="720" height="480" alt="${esc(p.imageAlt ?? `Screenshot of ${p.name}`)}" loading="lazy" decoding="async" />` : ""}
      <h3>${esc(p.name)}</h3>
      ${p.tag ? `<p class="board-tag"><span data-ink>${esc(p.tag)}</span></p>` : ""}
      <p class="board-summary">${esc(p.summary)}</p>
      ${p.outcome ? `<p class="board-outcome"><span data-ink>${esc(p.outcome)}</span></p>` : ""}
      <div class="board-links">${(p.links ?? [])
        .map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener" aria-label="${esc(`${p.name}: ${l.text}`)}">${esc(l.text)}${ext}</a>`)
        .join("")}${p.privateCode ? `<span>Private code</span>` : ""}</div>
      <button class="board-open" type="button" aria-label="${esc(`More about ${p.name}`)}"></button>
    </li>`;

// The projects on the ball and the phone get a card too, so the board has everything.
const boardProjects = (content: SiteContent): BoardProject[] => [
  ...(content.moreProjects ?? []),
  ...content.projects.map((p) => ({
    name: p.name,
    summary: p.summary,
    outcome: p.outcome,
    tag: p.tag,
    image: shot(p),
    links: [
      ...(p.linkPreview ? [{ text: "Open", href: p.linkPreview }] : []),
      ...(p.linkSource ? [{ text: "GitHub", href: p.linkSource }] : []),
    ],
  })),
];

const boardPanel = (projects: BoardProject[]): string => `
<section class="desk-board" id="more" aria-labelledby="more-title">
  <header class="board-head">
    <h2 id="more-title" data-paper>Everything I have built</h2>
    <p class="board-count" data-paper>${projects.length} projects</p>
  </header>
  <ul class="board-cards">${projects.map(boardCard).join("")}
  </ul>
</section>`;

// A card taken off the board on a phone. Filled in by src/desk/cards.ts.
const cardSheet = `
<dialog class="desk-sheet" aria-label="Project">
  <div class="sheet">
    <button class="sheet-close" type="button" aria-label="Back to the board">×</button>
    <div class="sheet-body"></div>
    <div class="sheet-bar">
      <button class="sheet-prev" type="button" aria-label="Previous project">‹</button>
      <span class="sheet-count" aria-live="polite"></span>
      <button class="sheet-next" type="button" aria-label="Next project">›</button>
    </div>
  </div>
</dialog>`;

export function buildScenes(content: SiteContent): DeskScene[] {
  const groups = groupProjects(content.projects);
  const edu = content.education ?? [];
  const scenes: DeskScene[] = [
    { id: "top", label: "The desk", kind: "hero", steps: 1, hold: 0.35 },
    { id: "about", label: "About me", kind: "screen", steps: 1, hold: 0.8 },
    {
      id: "experience",
      label: "Experience",
      kind: "screen",
      steps: Math.max(1, content.experience.length),
      hold: 0.6 + 0.8 * content.experience.length,
    },
  ];
  // One highlight each, just a glimpse on the way down: the board has the rest.
  if (groups.ball.length) scenes.push({ id: "projects", label: "Football", kind: "screen", steps: 1, hold: 0.85 });
  if (groups.phone.length) scenes.push({ id: "finance", label: "Finance", kind: "screen", steps: 1, hold: 0.85 });
  if (edu.length) scenes.push({ id: "education", label: "Education", kind: "screen", steps: edu.length, hold: 0.3 + 0.6 * edu.length });
  // Every project, last before contact. The page works out this stop's length from the height of the cards.
  scenes.push({ id: "more", label: "Everything I have built", kind: "board", steps: 1, hold: 1 });
  scenes.push({ id: "contact", label: "Let's talk", kind: "contact", steps: 1, hold: 0.6 });
  return scenes;
}

/** The highlight on each desk object: the first project with that `deskSpot`, if any. */
function groupProjects(projects: ProjectProps[]) {
  const ball = projects.filter((p) => p.deskSpot === "ball").slice(0, 1);
  const phone = projects.filter((p) => p.deskSpot === "phone").slice(0, 1);
  return { ball, phone };
}

const points = (job: ExperienceProps): string[] => (Array.isArray(job.summary) ? job.summary : [job.summary]);

const worldProject = (p: ProjectProps): WorldProject => ({
  name: p.name,
  summary: p.summary,
  image: shot(p),
  url: p.linkPreview ?? "",
  source: p.linkSource ?? "",
});

export function worldContent(content: SiteContent, scenes: DeskScene[]): WorldContent {
  const groups = groupProjects(content.projects);
  return {
    titles: Object.fromEntries(scenes.map((s) => [s.id, s.label])),
    about: {
      name: content.hero.name,
      role: content.hero.specialty,
      text: content.about.description.trim(),
      lines: content.hero.summary
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean),
    },
    experience: content.experience.map((j) => ({
      company: j.company,
      position: j.position,
      dates: `${j.startDate} to ${j.endDate}`,
      points: points(j),
    })),
    ball: groups.ball.map(worldProject),
    phone: groups.phone.map(worldProject),
    education: (content.education ?? []).map((e: EducationProps) => ({
      school: e.school,
      degree: e.degree,
      field: e.field,
      years: `${e.startYear} to ${e.endYear}`,
      dates: `${e.startDate ?? e.startYear} to ${e.endDate ?? e.endYear}`,
      gpa: e.gpa ?? "",
      location: e.location ?? "",
      logo: e.logo ?? "",
      primary: e.colors?.primary ?? "#0A192F",
      secondary: e.colors?.secondary ?? "#2B6AF5",
    })),
  };
}

export function renderDesk(config: SiteConfig, content: SiteContent): string {
  const { hero, about, experience } = content;
  const groups = groupProjects(content.projects);
  const scenes = buildScenes(content);
  const data: DeskData = { scenes, world: worldContent(content, scenes) };
  const has = (id: string) => scenes.some((s) => s.id === id);

  const hud = `
<div class="desk-tip" aria-hidden="true"></div>
<div class="desk-loader" aria-hidden="true" style="--p:0.05">
  <svg class="loader-chemex" viewBox="0 0 120 172" width="120" height="172">
    <defs>
      <clipPath id="chemex-bulb"><path d="M54 80 C40 94 22 112 22 132 C22 152 40 164 60 164 C80 164 98 152 98 132 C98 112 80 94 66 80 Z" /></clipPath>
      <clipPath id="chemex-cone"><path d="M34 12 L60 70 L86 12 Z" /></clipPath>
      <linearGradient id="chemex-wood" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#7f4a21" />
        <stop offset="0.38" stop-color="#c58548" />
        <stop offset="0.55" stop-color="#b8763d" />
        <stop offset="1" stop-color="#74431d" />
      </linearGradient>
      <linearGradient id="chemex-brew" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#5a2f12" />
        <stop offset="0.035" stop-color="#1c0e06" />
        <stop offset="0.4" stop-color="#0d0603" />
        <stop offset="1" stop-color="#070302" />
      </linearGradient>
    </defs>
    <path class="cx-filter" d="M30 6 L60 72 L90 6 Z" />
    <g clip-path="url(#chemex-cone)">
      <rect class="cx-grounds" x="20" y="34" width="80" height="40" />
      <rect class="cx-water" x="20" y="22" width="80" height="14" />
    </g>
    <g clip-path="url(#chemex-bulb)">
      <rect class="cx-brew" x="10" y="84" width="100" height="82" />
      <path class="cx-shine" d="M31 118 C27 130 30 145 41 154" />
    </g>
    <circle class="cx-drip" cx="60" cy="80" r="2.1" />
    <circle class="cx-drip cx-drip--2" cx="60" cy="80" r="1.7" />
    <circle class="cx-drip cx-drip--3" cx="60" cy="80" r="1.9" />
    <path class="cx-glass" d="M24 10 L54 80 C40 94 22 112 22 132 C22 152 40 164 60 164 C80 164 98 152 98 132 C98 112 80 94 66 80 L96 10" />
    <path class="cx-glass" d="M24 10 C20 8 18 6 17 4" />
    <path class="cx-collar" d="M40.5 57.0 L41.6 58.1 42.4 59.1 43.2 60.2 43.9 61.3 44.5 62.3 45.0 63.4 45.5 64.5 46.0 65.6 46.4 66.6 46.9 67.7 47.3 68.8 47.8 69.8 48.3 70.9 48.7 72.0 49.2 73.0 49.6 74.1 50.1 75.2 50.5 76.2 51.0 77.3 51.4 78.4 51.4 79.5 50.9 80.5 50.0 81.6 48.9 82.7 47.9 83.7 46.8 84.8 45.8 85.9 44.8 86.9 43.8 88.0 42.8 89.1 41.7 90.2 40.7 91.2 39.6 92.3 38.4 93.4 37.2 94.4 35.7 95.5 Q60 97.9 84.3 95.5 L84.3 95.5 82.8 94.4 81.6 93.4 80.4 92.3 79.3 91.2 78.3 90.2 77.2 89.1 76.2 88.0 75.2 86.9 74.2 85.9 73.2 84.8 72.1 83.7 71.1 82.7 70.0 81.6 69.1 80.5 68.6 79.5 68.6 78.4 69.0 77.3 69.5 76.2 69.9 75.2 70.4 74.1 70.8 73.0 71.3 72.0 71.7 70.9 72.2 69.8 72.7 68.8 73.1 67.7 73.6 66.6 74.0 65.6 74.5 64.5 75.0 63.4 75.5 62.3 76.1 61.3 76.8 60.2 77.6 59.1 78.4 58.1 79.5 57.0 Q60 59.2 40.5 57.0 Z" />
    <path class="cx-grain" d="M47 60.5 Q51.5 69 54.5 78 M53 59.5 Q55.5 68 57.4 78.5 M66.5 60 Q65 69 63 78.5 M46 91.5 Q50.5 86.5 55 82.5 M73.5 91 Q69 86.5 65 82.5" />
    <path class="cx-seam" d="M60 59.2 L60 97.6" />
    <path class="cx-tie" d="M50.4 79.3 Q60 83.2 69.6 79.3" />
    <path class="cx-cord" d="M62.6 81.4 C61.8 84.5 63.8 86.5 63.4 89.6 M62.6 81.4 C64.6 83.6 66.2 85.4 65.9 88.8" />
    <circle class="cx-bead" cx="64.4" cy="91.6" r="3.1" />
    <path class="cx-steam" d="M52 2 C48 -6 56 -10 52 -18" />
    <path class="cx-steam cx-steam--2" d="M66 2 C62 -6 70 -10 66 -18" />
  </svg>
  <p class="loader-status"><span class="loader-word">Brewing…</span><span class="loader-pct">5%</span></p>
  <div class="loader-bar"><span></span></div>
</div>`;

  const navTargets = [
    ["about", "About"],
    ["experience", "Experience"],
    ["education", "Education"],
    ["more", "Projects"],
    ["contact", "Contact"],
  ].filter(([id]) => has(id));

  const nav = `
<header class="desk-nav">
  <a class="desk-brand" href="#top" data-goto="top" aria-label="Back to the top">
    <img src="/desk/avatar.webp" width="36" height="39" alt="" />
    <span>${esc(config.author)}</span>
  </a>
  <nav aria-label="Sections"><ul>${navTargets
    .map(([id, text]) => `<li><a href="#${id}" data-goto="${id}">${text}</a></li>`)
    .join("")}</ul></nav>
  <a class="desk-resume" href="/">3D view</a>
  <div class="desk-progress" aria-hidden="true"><span></span></div>
</header>`;

  const heroPanel = `
<section class="desk-panel desk-hero" id="top" data-scene="top">
  <h1>${esc(hero.name)}</h1>
  <p class="desk-role">${esc(hero.specialty)}</p>
  <a class="desk-cue" href="#about" data-goto="about">Scroll to start</a>
  <div class="hero-more">
    <a class="desk-btn" href="mailto:${esc(hero.email)}">Get in touch</a>
    ${config.socialLinks
      .slice(0, 2)
      .map((l) => `<a class="desk-btn desk-btn--ghost" href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.text)}${ext}</a>`)
      .join("")}
  </div>
</section>`;

  const summaryLines = hero.summary
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const aboutPanel = `
<section class="desk-panel desk-card" id="about" data-scene="about" style="${style("blue")}" aria-label="About me">
  <p class="desk-eyebrow">The frame on my desk</p>
  <h2 class="desk-title">About me</h2>
  <img class="desk-goat" src="/desk/goat-toon.webp" width="600" height="779" alt="${esc(hero.name)} holding a goat" loading="lazy" />
  <p class="desk-text">${esc(about.description.trim())}</p>
  ${summaryLines.map((l) => `<p class="desk-text desk-text--muted">${esc(l)}</p>`).join("")}
</section>`;

  // Each job has two heads: .xp-meta (a real heading, shown only in the text view)
  // and the .xp-head button that picks the job on the 3D page. CSS hides the other one.
  const xpPanel = `
<section class="desk-panel desk-screen" id="experience" data-scene="experience" style="${style("blue")}" aria-label="Work experience">
  <div class="desk-window">
    <div class="desk-chrome"><i></i><i></i><i></i><span>experience</span></div>
    <div class="desk-window-body">
      <h2 class="desk-kicker">Where I've worked</h2>
      <ol class="xp-list">
        ${experience
          .map(
            (job, i) => `
        <li class="xp-job desk-step" data-step="${i}">
          <div class="xp-meta">
            <h3 class="xp-company">${esc(job.company)}</h3>
            <p class="xp-role">${esc(job.position)}</p>
            <p class="xp-dates">${esc(job.startDate)} to ${esc(job.endDate)}</p>
          </div>
          <button type="button" class="xp-head" data-goto-step="${i}">
            <span class="xp-company">${esc(job.company)}</span>
            <span class="xp-role">${esc(job.position)}</span>
            <span class="xp-dates">${esc(job.startDate)} to ${esc(job.endDate)}</span>
          </button>
          <ul class="xp-points">${(Array.isArray(job.summary) ? job.summary : [job.summary])
            .map((b) => `<li>${esc(b)}</li>`)
            .join("")}</ul>
        </li>`,
          )
          .join("")}
      </ol>
    </div>
  </div>
</section>`;

  const ballPanel = groups.ball.length
    ? cardScene("projects", "The ball under my desk", "Football, with data", "orange", groups.ball)
    : "";
  const phonePanel = groups.phone.length
    ? cardScene("finance", "The phone on my desk", "Markets, simulated", "yellow", groups.phone)
    : "";
  const edu = content.education ?? [];
  const eduPanel = edu.length
    ? `
<section class="desk-panel desk-card" id="education" data-scene="education" style="${style("lime")}" aria-label="Education">
  <p class="desk-eyebrow">On the wall above my desk</p>
  <h2 class="desk-title">Education</h2>
  <ul class="desk-edu">${edu
    .map(
      (e) => `
    <li><span class="edu-school">${esc(e.school)}</span><span class="edu-degree">${esc(e.degree)}, ${esc(e.field)}</span><span class="edu-years">${esc(e.startDate ?? e.startYear)} to ${esc(e.endDate ?? e.endYear)}${e.gpa ? ` · GPA ${esc(e.gpa)}` : ""}</span>${e.location ? `<span class="edu-place">${esc(e.location)}</span>` : ""}</li>`,
    )
    .join("")}
  </ul>
</section>`
    : "";

  const contactPanel = `
<section class="desk-panel desk-contact" id="contact" data-scene="contact" style="${style("blue")}" aria-label="Contact">
  <p class="desk-eyebrow">That's the whole desk</p>
  <h2 class="desk-title">Let's talk data.</h2>
  <p class="desk-text">${esc(summaryLines[0] ?? "")}</p>
  <a class="desk-btn" href="mailto:${esc(hero.email)}">Get in touch</a>
  <p class="desk-mail"><a href="mailto:${esc(hero.email)}">${esc(hero.email)}</a></p>
  <ul class="desk-social">${config.socialLinks
    .map((l) => `<li><a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.text)}</a></li>`)
    .join("")}</ul>
  <p class="desk-foot">© ${new Date().getFullYear()} ${esc(config.author)}</p>
</section>`;

  return `
<div class="desk" id="desk">
  <script type="application/json" id="desk-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
  ${nav}
  <button class="desk-enter" type="button" hidden><span>Enter portfolio</span></button>
  <div class="desk-track">
    <div class="desk-stage">
      <canvas class="desk-canvas" aria-hidden="true"></canvas>
      <p class="desk-sr">A 3D model of Gabriel's desk: two monitors with code on them, a yellow keyboard, a phone lying on the desk, a ZZ plant, a framed photo of Gabriel with a goat, two diplomas on the wall and a football under the desk.</p>
      <div class="desk-shade" aria-hidden="true"></div>
      ${hud}
      <div class="desk-pages" hidden>
        <button type="button" aria-label="Previous item">‹</button>
        <span aria-live="polite"></span>
        <button type="button" aria-label="Next item">›</button>
      </div>
      <div class="desk-utils">
        <a href="?read">Text view</a>
      </div>
      ${heroPanel}
      ${aboutPanel}
      ${xpPanel}
      ${ballPanel}
      ${phonePanel}
      ${eduPanel}
      ${boardPanel(boardProjects(content))}
      ${contactPanel}
    </div>
  </div>
  ${cardSheet}
</div>`;
}
