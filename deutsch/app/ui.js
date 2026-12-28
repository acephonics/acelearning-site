// Small page helpers shared by the child screens and the teacher page.

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
    else if (key === "class") el.className = value;
    else if (value !== false && value != null) el.setAttribute(key, value === true ? "" : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

/** A big button: a picture sign for the child, a few Arabic words as a backup. */
export function button(icon, ar, onclick, cls = "") {
  const tap = (event) => (el.getAttribute("aria-disabled") === "true" ? el.remind() : onclick(event));
  const el = h("button", { type: "button", class: `btn ${cls}`, onclick: tap, "aria-label": ar || icon },
    h("span", { class: "icon" }, icon), ar ? h("span", { class: "ar", dir: "rtl", lang: "ar" }, ar) : null);
  return el;
}

/**
 * Greys a button that waits for something. Unlike a disabled one it still takes the
 * tap, to tell the child what to do first. Returns the function that wakes it.
 */
export function gated(el, remind) {
  const shut = (yes) => el.setAttribute("aria-disabled", String(yes));
  el.remind = remind;
  shut(true);
  return () => shut(false);
}

/** A video can be watched again, but not dragged past what has been seen. */
export function noSkipping(video) {
  let seen = 0;
  video.addEventListener("timeupdate", () => {
    if (!video.seeking) seen = Math.max(seen, video.currentTime);
  });
  video.addEventListener("seeking", () => {
    if (video.currentTime > seen + 0.5) video.currentTime = seen;
  });
}

/** A short shake that draws the eye. */
export function nudge(el) {
  el.classList.remove("nudge");
  void el.offsetWidth;
  el.classList.add("nudge");
}

/** Resolves on the first tap of the button it returns. */
export function tapButton(icon, ar, cls = "") {
  let done;
  const tapped = new Promise((resolve) => (done = resolve));
  const el = button(icon, ar, () => { el.disabled = true; done(); }, cls);
  return [el, tapped];
}

export function picture(p) {
  if (!p.overlays) return h("img", { class: "pic", src: p.src, alt: "" });
  const box = h("div", { class: "pic" });
  // the flags and letters come from our own build (tools/make_app_data.py)
  box.innerHTML = `<svg viewBox="0 0 ${p.w} ${p.h}"><image href="${p.src}" width="${p.w}" height="${p.h}"/>${p.overlays}</svg>`;
  return box;
}

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const voice = new Audio();
const effects = new Audio();
let settle = () => {};

function start(audio, src) {
  audio.src = src;
  const turn = (audio.turn = (audio.turn ?? 0) + 1);
  audio.play().catch((error) => {
    // a sound replaced while loading is rejected too, and a missing file is rejected after the
    // next one may have started: neither is a failure of the new one
    if (turn === audio.turn && error.name !== "AbortError") audio.dispatchEvent(new Event("error"));
  });
}

export function silence() {
  voice.pause();
  effects.pause();
  settle(false);
}

/**
 * One screen's life. Once it has ended (the child went back), nothing it started
 * makes a sound or carries on, so a half-done day never gets its stamp.
 */
export function session() {
  const cleanups = [];
  const s = {
    alive: true,
    voice,
    quiet: () => voice.paused || voice.ended,
    /**
     * Stops the sound before. Resolves true when this one has finished (or could not play),
     * false when another sound cut it off: then nothing should be chained after it.
     */
    play(src) {
      if (!s.alive) return new Promise(() => {});
      silence();
      return new Promise((resolve) => {
        const over = (finished) => {
          voice.removeEventListener("ended", ended);
          voice.removeEventListener("error", ended);
          settle = () => {};
          if (s.alive) resolve(finished);
        };
        const ended = () => over(true);
        settle = over;
        voice.addEventListener("ended", ended);
        voice.addEventListener("error", ended);
        start(voice, src);
      });
    },
    effect(src) {
      if (s.alive) start(effects, src);
    },
    onEnd(fn) {
      cleanups.push(fn);
    },
    end() {
      s.alive = false;
      silence();
      cleanups.splice(0).forEach((fn) => fn());
    },
  };
  return s;
}
