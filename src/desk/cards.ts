// On a phone the cork board shows small cards, two across. Tapping one takes it
// off the board: it flies up to reading size, swipes to the next project, and
// goes back to its own pin when you let it go.
const TOP_EASE = "cubic-bezier(0.2, 0.9, 0.25, 1)";

export function setupCards(board: HTMLElement, dialog: HTMLDialogElement, still: () => boolean, reveal: (card: HTMLElement) => void) {
  const cards = Array.from(board.querySelectorAll<HTMLElement>(".board-card"));
  const sheet = dialog.querySelector<HTMLElement>(".sheet")!;
  const body = dialog.querySelector<HTMLElement>(".sheet-body")!;
  const count = dialog.querySelector<HTMLElement>(".sheet-count")!;
  let at = -1;
  let busy = false;

  const run = (frames: Keyframe[], duration: number, easing = TOP_EASE) =>
    still() ? Promise.resolve() : sheet.animate(frames, { duration, easing, fill: "backwards" }).finished.then(() => {}, () => {});

  /** The transform that puts the sheet exactly over a card on the board. */
  function overCard(card: HTMLElement): string {
    const a = card.getBoundingClientRect();
    const b = sheet.getBoundingClientRect();
    const x = a.left + a.width / 2 - (b.left + b.width / 2);
    const y = a.top + a.height / 2 - (b.top + b.height / 2);
    return `translate(${x}px, ${y}px) scale(${card.offsetWidth / b.width}) rotate(${getComputedStyle(card).getPropertyValue("--tilt") || "0deg"})`;
  }

  function show(i: number) {
    if (cards[at]) cards[at].style.visibility = "";
    at = (i + cards.length) % cards.length;
    const card = cards[at];
    card.style.visibility = "hidden"; // it's in your hand now
    body.replaceChildren(...Array.from(card.children, (el) => el.cloneNode(true)).filter((el) => !(el as HTMLElement).matches(".board-open")));
    body.scrollTop = 0;
    sheet.style.setProperty("--pin", getComputedStyle(card).getPropertyValue("--pin"));
    count.textContent = `${at + 1} / ${cards.length}`;
  }

  async function open(i: number) {
    if (dialog.open) return;
    show(i);
    dialog.showModal();
    dialog.classList.add("is-lit");
    await run([{ transform: overCard(cards[at]) }, { transform: "none" }], 420);
  }

  async function close() {
    if (!dialog.open || busy) return;
    busy = true;
    const card = cards[at];
    reveal(card);
    dialog.classList.remove("is-lit");
    const start = getComputedStyle(sheet).transform;
    sheet.style.transform = "";
    const end = overCard(card);
    if (!still()) await sheet.animate([{ transform: start }, { transform: end }], { duration: 300, easing: "cubic-bezier(0.4, 0, 0.2, 1)", fill: "forwards" }).finished;
    card.style.visibility = "";
    dialog.close();
    sheet.getAnimations().forEach((a) => a.cancel());
    card.querySelector<HTMLElement>(".board-open")?.focus({ preventScroll: true });
    busy = false;
  }

  async function turn(dir: number) {
    if (busy) return;
    busy = true;
    const start = getComputedStyle(sheet).transform;
    sheet.style.transform = "";
    await run([{ transform: start }, { transform: `translateX(${-dir * 115}vw) rotate(${-dir * 7}deg)` }], 170, "ease-in");
    show(at + dir);
    await run([{ transform: `translateX(${dir * 60}vw) rotate(${dir * 4}deg)`, opacity: 0 }, { transform: "none", opacity: 1 }], 280);
    busy = false;
  }

  cards.forEach((card, i) => card.querySelector(".board-open")?.addEventListener("click", () => open(i)));
  dialog.querySelector(".sheet-prev")!.addEventListener("click", () => turn(-1));
  dialog.querySelector(".sheet-next")!.addEventListener("click", () => turn(1));
  dialog.querySelector(".sheet-close")!.addEventListener("click", close);
  dialog.addEventListener("click", (ev) => ev.target === dialog && close());
  dialog.addEventListener("cancel", (ev) => {
    ev.preventDefault();
    close();
  });
  dialog.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowRight") turn(1);
    if (ev.key === "ArrowLeft") turn(-1);
  });
  dialog.addEventListener("wheel", (ev) => !body.contains(ev.target as Node) && ev.preventDefault(), { passive: false });

  // The card follows the finger: sideways for the next one, down to put it back.
  let x0 = 0;
  let y0 = 0;
  let axis: "" | "x" | "y" | "scroll" = "";
  dialog.addEventListener("touchstart", (ev) => {
    x0 = ev.touches[0].clientX;
    y0 = ev.touches[0].clientY;
    axis = ev.touches.length > 1 ? "scroll" : "";
  }, { passive: true });
  dialog.addEventListener("touchmove", (ev) => {
    const dx = ev.touches[0].clientX - x0;
    const dy = ev.touches[0].clientY - y0;
    if (!axis && Math.hypot(dx, dy) > 8) {
      const scrolls = body.scrollHeight > body.clientHeight + 1 && (dy < 0 || body.scrollTop > 0);
      axis = Math.abs(dx) > Math.abs(dy) ? "x" : scrolls ? "scroll" : "y";
    }
    if (axis === "scroll") return;
    ev.preventDefault(); // never scroll the desk behind the card
    if (busy) return;
    if (axis === "x") sheet.style.transform = `translateX(${dx}px) rotate(${dx * 0.025}deg)`;
    if (axis === "y") sheet.style.transform = `translateY(${dy > 0 ? dy : dy * 0.2}px) scale(${1 - Math.max(0, dy) * 0.0006})`;
  }, { passive: false });
  const release = (ev: TouchEvent) => {
    const dx = ev.changedTouches[0].clientX - x0;
    const dy = ev.changedTouches[0].clientY - y0;
    const was = axis;
    axis = "";
    if (busy || (was !== "x" && was !== "y")) return;
    if (was === "x" && Math.abs(dx) > 56) return turn(dx < 0 ? 1 : -1);
    if (was === "y" && dy > 80) return close();
    const start = getComputedStyle(sheet).transform;
    sheet.style.transform = "";
    run([{ transform: start }, { transform: "none" }], 260);
  };
  dialog.addEventListener("touchend", release);
  dialog.addEventListener("touchcancel", release);
}
