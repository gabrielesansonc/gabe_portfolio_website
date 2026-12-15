// Renders the scroll-through desk as an HTML string.
// Kept framework-free on purpose: Astro injects it with set:html, and the same
// function can render a static preview outside Astro.
import type { ProjectProps, SiteConfig, SiteContent } from "../types";

export type ImgId = "wide" | "corner" | "trophy" | "ball";
export type Rect = [x: number, y: number, w: number, h: number];
export type Quad = [number, number][];
export type SceneKind = "hero" | "card" | "screen" | "contact";

export interface DeskScene {
  id: string;
  label: string;
  img: ImgId;
  /** Area to frame, in the coordinates of `img`. */
  rect: Rect;
  /** Where the object sits in the wide photo (for scenes shot on a close-up). */
  anchor?: Rect;
  /** Monitor screen corners in the wide photo (TL, TR, BR, BL). */
  quad?: Quad;
  kind: SceneKind;
  steps: number;
  /** Extra scroll (in viewport units) the camera rests on this scene. */
  hold: number;
}

export interface DeskData {
  images: Record<ImgId, { src: string; w: number; h: number }>;
  scenes: DeskScene[];
}

export const DESK_IMAGES: DeskData["images"] = {
  wide: { src: "/desk/desk-wide.webp", w: 2016, h: 1512 },
  corner: { src: "/desk/desk-corner.webp", w: 2016, h: 1512 },
  trophy: { src: "/desk/desk-trophy.webp", w: 1800, h: 1350 },
  ball: { src: "/desk/desk-ball.webp", w: 1300, h: 1733 },
};

// Screen corners measured on the wide photo of the desk.
const PORTRAIT_QUAD: Quad = [
  [522, 412],
  [840, 406],
  [865, 917],
  [581, 975],
];
const CURVED_QUAD: Quad = [
  [877, 565],
  [1474, 560],
  [1469, 882],
  [882, 885],
];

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

export function buildScenes(content: SiteContent): DeskScene[] {
  const groups = groupProjects(content.projects);
  const scenes: DeskScene[] = [
    { id: "top", label: "Desk", img: "wide", rect: [0, 0, 2016, 1330], kind: "hero", steps: 1, hold: 0.35 },
    {
      id: "about",
      label: "About",
      img: "corner",
      rect: [0, 120, 1000, 860],
      anchor: [1470, 790, 190, 230],
      kind: "card",
      steps: 1,
      hold: 0.8,
    },
    {
      id: "experience",
      label: "Experience",
      img: "wide",
      rect: [500, 360, 385, 640],
      quad: PORTRAIT_QUAD,
      kind: "screen",
      steps: Math.max(1, content.experience.length),
      hold: 0.5 + 0.55 * content.experience.length,
    },
  ];
  if (groups.trophy.length)
    scenes.push({
      id: "projects",
      label: "Projects",
      img: "trophy",
      rect: [880, 360, 640, 520],
      anchor: [655, 905, 150, 140],
      kind: "card",
      steps: groups.trophy.length,
      hold: 0.3 + 0.55 * groups.trophy.length,
    });
  if (groups.ball.length)
    scenes.push({
      id: groups.trophy.length ? "football" : "projects",
      label: "Football",
      img: "ball",
      rect: [330, 640, 820, 780],
      anchor: [1250, 1260, 420, 252],
      kind: "card",
      steps: groups.ball.length,
      hold: 0.3 + 0.55 * groups.ball.length,
    });
  if (groups.monitor.length)
    scenes.push({
      id: "on-screen",
      label: "On screen",
      img: "wide",
      rect: [860, 520, 635, 390],
      quad: CURVED_QUAD,
      kind: "screen",
      steps: groups.monitor.length,
      hold: 0.3 + 0.55 * groups.monitor.length,
    });
  scenes.push({ id: "contact", label: "Contact", img: "wide", rect: [0, 0, 2016, 1512], kind: "contact", steps: 1, hold: 0.6 });
  return scenes;
}

function groupProjects(projects: ProjectProps[]) {
  const trophy = projects.filter((p) => p.deskSpot === "trophy");
  const ball = projects.filter((p) => p.deskSpot === "ball");
  const monitor = projects.filter((p) => !p.deskSpot || p.deskSpot === "monitor");
  return { trophy, ball, monitor };
}

export function renderDesk(config: SiteConfig, content: SiteContent): string {
  const { hero, about, experience } = content;
  const groups = groupProjects(content.projects);
  const scenes = buildScenes(content);
  const data: DeskData = { images: DESK_IMAGES, scenes };
  const has = (id: string) => scenes.some((s) => s.id === id);

  const layers = (Object.keys(DESK_IMAGES) as ImgId[])
    .map((id) => {
      const im = DESK_IMAGES[id];
      const alt: Record<ImgId, string> = {
        wide: "Gabriel's desk: a portrait monitor and a curved monitor, a yellow keyboard, a ZZ plant and a framed photo",
        corner: "Corner of the desk with a framed photo of Gabriel holding a goat, next to a blue patterned cup",
        trophy: "A small 3D-printed trophy at the base of the portrait monitor",
        ball: "A football on the floor under the desk",
      };
      return `<div class="desk-layer" data-img="${id}"><img src="${im.src}" width="${im.w}" height="${im.h}" alt="${esc(alt[id])}" decoding="async"${id === "wide" ? ' fetchpriority="high"' : ""} /></div>`;
    })
    .join("");

  const navTargets = [
    ["about", "About"],
    ["experience", "Experience"],
    ["projects", "Projects"],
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
  <div class="desk-progress" aria-hidden="true"><span></span></div>
</header>`;

  const heroPanel = `
<section class="desk-panel desk-hero" id="top" data-scene="top">
  <h1>${esc(hero.name)}</h1>
  <p class="desk-role">${esc(hero.specialty)}</p>
  <p class="desk-cue"><span class="desk-mouse" aria-hidden="true"></span>Scroll to look around my desk</p>
</section>`;

  const summaryLines = hero.summary
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const aboutPanel = `
<section class="desk-panel desk-card" id="about" data-scene="about" style="${style("blue")}" aria-label="About me">
  <p class="desk-eyebrow">The frame on my desk</p>
  <h2 class="desk-title">About me</h2>
  <img class="desk-goat" src="/desk/goat.webp" width="600" height="779" alt="${esc(hero.name)} holding a goat" loading="lazy" />
  <p class="desk-text">${esc(about.description.trim())}</p>
  ${summaryLines.map((l) => `<p class="desk-text desk-text--muted">${esc(l)}</p>`).join("")}
</section>`;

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

  const trophyPanel = groups.trophy.length
    ? cardScene("projects", "The cup on my desk", "A cup for a World Cup model", "yellow", groups.trophy)
    : "";
  const ballPanel = groups.ball.length
    ? cardScene(
        groups.trophy.length ? "football" : "projects",
        "The ball under my desk",
        "Football, with data",
        "orange",
        groups.ball,
      )
    : "";

  const monitorPanel = groups.monitor.length
    ? `
<section class="desk-panel desk-screen desk-screen--wide" id="on-screen" data-scene="on-screen" style="${style("lime")}" aria-label="More projects">
  <div class="desk-window">
    <div class="desk-chrome"><i></i><i></i><i></i>
      <div class="desk-tabs" role="tablist" aria-label="More projects">${groups.monitor
        .map(
          (p, i) =>
            `<button type="button" class="desk-tab" data-goto-step="${i}">${esc(p.name)}</button>`,
        )
        .join("")}</div>
    </div>
    <div class="desk-window-body">
      ${groups.monitor
        .map(
          (p, i) => `
      <article class="desk-step desk-browser" data-step="${i}">
        <img class="desk-shot" src="${esc(shot(p))}" alt="Screenshot of ${esc(p.name)}" loading="lazy" decoding="async" />
        <div class="desk-browser-text">
          <p class="desk-eyebrow">Running on my monitor</p>
          <h3 class="desk-title">${esc(p.name)}</h3>
          <p class="desk-text">${esc(p.summary)}</p>
          ${projectLinks(p)}
        </div>
      </article>`,
        )
        .join("")}
    </div>
  </div>
</section>`
    : "";

  const contactPanel = `
<section class="desk-panel desk-contact" id="contact" data-scene="contact" style="${style("blue")}" aria-label="Contact">
  <p class="desk-eyebrow">That's the whole desk</p>
  <h2 class="desk-title">Let's talk data.</h2>
  <p class="desk-text">${esc(summaryLines[0] ?? "")}</p>
  <a class="desk-btn" href="mailto:${esc(hero.email)}">Get in touch</a>
  <ul class="desk-social">${config.socialLinks
    .map((l) => `<li><a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.text)}</a></li>`)
    .join("")}</ul>
  <p class="desk-foot">© ${new Date().getFullYear()} ${esc(config.author)}</p>
</section>`;

  return `
<div class="desk" id="desk">
  <script type="application/json" id="desk-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
  ${nav}
  <div class="desk-track">
    <div class="desk-stage">
      ${layers}
      <div class="desk-shade" aria-hidden="true"></div>
      ${heroPanel}
      ${aboutPanel}
      ${xpPanel}
      ${trophyPanel}
      ${ballPanel}
      ${monitorPanel}
      ${contactPanel}
    </div>
  </div>
</div>`;
}
