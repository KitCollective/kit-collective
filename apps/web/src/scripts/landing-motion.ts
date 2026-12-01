/**
 * Motion for the landing page. Every effect has a still equivalent: with reduced motion the
 * reveals are shown at once, the story still changes step on scroll (as a cut, not a move)
 * and parallax, tilt and the chat sequence are skipped.
 */
import { animate, inView, scroll } from "motion";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const all = (selector: string, root: ParentNode = document) =>
  Array.from(root.querySelectorAll<HTMLElement>(selector));
const one = (selector: string, root: ParentNode = document) =>
  root.querySelector<HTMLElement>(selector);

/** Phones are drawn at 390x844 and scaled to whatever width their container gives them. */
function fitPhones() {
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const phone = entry.target;
      if (!(phone instanceof HTMLElement)) continue;
      phone.style.setProperty("--s-num", String(entry.contentRect.width / 412));
    }
  });
  for (const phone of all("[data-phone]")) observer.observe(phone);
}

function reveals() {
  const targets = all("[data-reveal]");
  // A clip-path hides the wiped photos from IntersectionObserver, so their unclipped parent
  // is observed instead.
  const wipeGroups = all("[data-wipe-group]");
  if (reduced) {
    for (const el of [...targets, ...all("[data-wipe]")]) el.classList.add("is-in");
    return;
  }
  for (const el of targets) {
    inView(el, () => el.classList.add("is-in"), { amount: 0.25 });
  }
  for (const group of wipeGroups) {
    inView(
      group,
      () => {
        for (const el of all("[data-wipe]", group)) el.classList.add("is-in");
      },
      { amount: 0.2 },
    );
  }
}

/** The hero film: the picture drifts back as the page scrolls, and the loop starts when it can. */
function hero() {
  const section = one("[data-hero]");
  const film = one("[data-hero-film]");
  if (!section || !film) return;

  if (!reduced) {
    scroll((progress: number) => film.style.setProperty("--drift", progress.toFixed(3)), {
      target: section,
      offset: ["start start", "end start"],
    });
  }
  heroLoop(section);
}

type NetworkHints = { saveData?: boolean; effectiveType?: string };

declare global {
  /** The Network Information API, which only some browsers have. */
  interface Navigator {
    connection?: NetworkHints;
  }
}

/**
 * The loop is decoration, so it only loads once the page is done, and not at all with reduced
 * motion, data saver or a slow connection. Until it can play the still stays; if it never plays
 * (blocked autoplay, unsupported format) nothing changes for the visitor.
 */
function heroLoop(section: HTMLElement) {
  const video = section.querySelector<HTMLVideoElement>("[data-hero-loop]");
  if (!video || reduced) return;
  const network: NetworkHints = "connection" in navigator ? (navigator.connection ?? {}) : {};
  if (network.saveData || /2g/.test(network.effectiveType ?? "")) return;

  const load = () => {
    for (const source of Array.from(video.querySelectorAll("source"))) {
      if (source.dataset.src) source.src = source.dataset.src;
    }
    video.addEventListener("playing", () => video.classList.add("is-playing"), { once: true });
    video.load();
    video.play().catch(() => {});
    // Off screen the loop pauses, so it costs nothing while the visitor reads the rest.
    inView(section, () => {
      video.play().catch(() => {});
      return () => video.pause();
    });
  };
  if (document.readyState === "complete") load();
  else window.addEventListener("load", load, { once: true });
}

/** Pinned story: the scroll position inside the section picks one of three steps. */
function story() {
  const section = one("[data-story]");
  const stage = one("[data-step]", section ?? document);
  if (!section || !stage) return;
  scroll(
    (progress: number) => {
      const step = progress < 0.34 ? "1" : progress < 0.68 ? "2" : "3";
      if (stage.dataset.step !== step) stage.dataset.step = step;
    },
    { target: section, offset: ["start start", "end end"] },
  );
}

function parallax() {
  if (reduced) return;
  const wall = one("[data-wall]");
  const photo = one("[data-parallax]");
  if (wall && photo) {
    scroll(animate(photo, { y: ["-6%", "6%"], scale: [1.12, 1] }, { ease: "linear" }), {
      target: wall,
      offset: ["start end", "end start"],
    });
  }

  const wishes = one("[data-wishes]");
  const zoom = one("[data-slow-zoom]");
  if (wishes && zoom) {
    scroll(animate(zoom, { scale: [1.15, 1] }, { ease: "linear" }), {
      target: wishes,
      offset: ["start end", "end end"],
    });
  }

  const closing = one("[data-closing]");
  const light = one("[data-brighten]");
  if (closing && light) {
    scroll(animate(light, { opacity: [0.15, 0.55] }, { ease: "linear" }), {
      target: closing,
      offset: ["start end", "center center"],
    });
  }
}

function wishPush() {
  const push = one("[data-push]");
  if (!push) return;
  if (reduced) {
    push.classList.add("is-in");
    return;
  }
  // The push starts above the photo's clipped edge, so the photo is what gets observed.
  inView(
    push.parentElement ?? push,
    () => {
      window.setTimeout(() => push.classList.add("is-in"), 700);
    },
    { amount: 0.5 },
  );
}

/** The bid conversation plays once when the phone is in view. */
function chat() {
  const thread = one("[data-chat]");
  if (!thread) return;
  const steps = all("[data-seq]", thread);
  const typing = one("[data-typing]", thread);
  const accept = one("[data-accept]", thread);

  if (reduced) {
    for (const step of steps) if (step !== typing) step.classList.add("is-shown");
    return;
  }

  inView(
    thread,
    () => {
      const at = (ms: number, run: () => void) => window.setTimeout(run, ms);
      const show = (el: Element | undefined) => el?.classList.add("is-shown");
      show(steps[0]);
      at(700, () => show(steps[1]));
      at(1400, () => show(steps[2]));
      at(1700, () => show(typing ?? undefined));
      at(3000, () => {
        typing?.classList.remove("is-shown");
        show(steps[4]);
      });
      if (accept) {
        at(4600, () => accept.classList.add("is-pressed"));
        at(4780, () => {
          accept.classList.remove("is-pressed");
          accept.classList.add("is-done");
          accept.textContent = "Accepteret";
        });
      }
    },
    { amount: 0.5 },
  );
}

fitPhones();
reveals();
hero();
story();
parallax();
wishPush();
chat();
