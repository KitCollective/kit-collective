/**
 * Motion for the landing page. Every effect has a still equivalent: with reduced motion the
 * reveals are shown at once, the story still changes step on scroll (as a cut, not a move)
 * and parallax, tilt and the chat sequence are skipped.
 */
import { animate, inView, scroll } from "motion";

const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(pointer: fine)").matches;
const easeOut = [0.23, 1, 0.32, 1] as const;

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

function hero() {
  const section = one("[data-hero]");
  const card = one("[data-card]");
  const scan = one("[data-scan]");
  const caption = one("[data-card-caption]");
  if (!section || !card || !scan || !caption || reduced) return;

  animate(card, { opacity: [0, 1], y: [60, 0] }, { duration: 1.2, delay: 0.25, ease: easeOut });
  // The scan corners close in on the crest, like the app reading the shirt.
  animate(scan, { opacity: [0, 1], scale: [1.8, 1] }, { duration: 0.8, delay: 1.1, ease: easeOut });
  animate(caption, { y: ["100%", "0%"] }, { duration: 0.7, delay: 1.7, ease: easeOut });

  // On a phone the card sits in the column under the buttons, so it must not drift up into them.
  if (window.matchMedia("(min-width: 901px)").matches) {
    scroll(animate(card, { y: [0, -140] }, { ease: "linear" }), {
      target: section,
      offset: ["start start", "end start"],
    });
  }

  if (finePointer) {
    section.addEventListener("pointermove", (event) => {
      const rect = section.getBoundingClientRect();
      const dx = (event.clientX - rect.left) / rect.width - 0.5;
      const dy = (event.clientY - rect.top) / rect.height - 0.5;
      animate(card, { rotateY: dx * 10, rotateX: dy * -8 }, { duration: 0.8, ease: easeOut });
    });
    section.addEventListener("pointerleave", () => {
      animate(card, { rotateY: 0, rotateX: 0 }, { duration: 1, ease: easeOut });
    });
  }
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
