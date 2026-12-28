// The child's way in: name, start, journey map and day path, one day.
import { childName, nextStep, parseStep, starCount, stepId } from "./logic.js";
import { runDay } from "./tasks.js";
import { button, gated, h, nudge, session, silence } from "./ui.js";

const app = document.getElementById("app");
const ICONS = { video_game: "🎮", shadow: "🦜", book: "📖", talk: "💬", record: "🎤", review: "🏆" };
// Lindenfeld's 8 places on the map, bottom to top; unit 1 is the house
const PLACES = [[32, 82], [79, 66], [24, 58], [75, 44], [22, 44], [73, 25], [27, 22], [68, 8]];

let data;
let child = "";
let done = [];
let screen = session();

const query = () => `child=${encodeURIComponent(child)}`;

async function api(path, options) {
  const response = await fetch(path, options);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
}

function show(...nodes) {
  screen.end();
  screen = session();
  app.replaceChildren(...nodes);
  window.scrollTo(0, 0);
  return screen;
}

async function welcome() {
  const names = await api("/api/children");
  const saved = localStorage.getItem("child");
  // a name typed but not yet added counts: never start as the child before
  const go = button("▶️", "يلا نبدأ", () => {
    if (input.value.trim() && !add()) return;
    begin();
  }, "go huge");
  // before the first tap there is nothing to say yet: show where to tap
  let wake = gated(go, () => [...chips.children, input].forEach(nudge));
  if (child) wake();
  const chips = h("div", { class: "names" });
  const pick = (name) => {
    child = name;
    localStorage.setItem("child", name);
    wake();
    for (const chip of chips.children) chip.classList.toggle("picked", chip.textContent === name);
  };
  const chip = (name) => h("button", { type: "button", class: "name", onclick: () => pick(name) }, name);
  chips.append(...names.map(chip));
  if (saved && !names.includes(saved)) chips.append(chip(saved));
  const input = h("input", { type: "text", maxlength: "30", placeholder: "الاسم", dir: "auto", "aria-label": "اسم الطفل" });
  const form = h("form", { class: "add" }, input, h("button", { type: "submit", class: "name" }, "➕"));
  const add = () => {
    const name = childName(input.value);
    if (!name) {
      input.classList.add("bad");
      return false;
    }
    input.classList.remove("bad");
    if (![...chips.children].some((c) => c.textContent === name)) chips.append(chip(name));
    input.value = "";
    pick(name);
    return true;
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    add();
  });
  input.addEventListener("input", () => {
    if (child || input.value.trim()) wake();
    else wake = gated(go, go.remind);
  });
  show(h("div", { class: "hello" }, "👋"), chips, form, go);
  if (saved) pick(saved);
}

async function begin() {
  // this tap is what lets the browser play sound from here on; silent, so the map's greeting is heard once
  screen.voice.muted = true;
  screen.play(data.say.hello);
  const s = screen;
  try {
    done = (await api(`/api/progress?${query()}`)).done;
  } finally {
    s.voice.muted = false;
  }
  if (s.alive) journey(true);
}

async function journey(greet) {
  const step = nextStep(data.weeks, done);
  const glow = step ? parseStep(step) : null;
  const places = PLACES.map(([x, y], i) => {
    const open = i === 0;
    const pin = h("button", { type: "button", class: `place ${open ? "open" : "shut"}`, "aria-disabled": String(!open),
      "aria-label": `${i + 1}`, onclick: () => {
        if (open) document.querySelector(".path").scrollIntoView({ behavior: "smooth" });
        else nudge(document.querySelector(".place.open"));
      } },
      open ? "⭐" : "🔒");
    pin.style.left = `${x}%`;
    pin.style.top = `${y}%`;
    return pin;
  });
  const path = h("div", { class: "path" }, data.weeks.map((week) => h("div", { class: "week" },
    h("div", { class: "week-sign" }, "⭐".repeat(week.w)),
    week.days.map((day) => {
      const id = stepId(week.w, day.day);
      const state = done.includes(id) ? "done" : id === step ? "next" : "locked";
      // a locked day points at the one that comes next
      const tap = () => {
        if (state !== "locked") return open(week, day);
        const now = document.querySelector(".day.next");
        now.scrollIntoView({ block: "center", behavior: "smooth" });
        nudge(now);
      };
      return h("button", { type: "button", class: `day ${state}`, "data-step": id,
        "aria-disabled": String(state === "locked"), "aria-label": id, onclick: tap },
        ICONS[day.type], day.page ? h("span", { class: "page-no" }, String(day.page)) : null,
        state === "done" ? h("span", { class: "stamp" }, "⭐") : null);
    }))));
  const bar = h("div", { class: "bar" });
  const s = show(
    h("header", {}, button("👤", "", () => welcome(), "small"), h("b", { dir: "auto" }, child)),
    h("div", { class: "map" }, h("img", { src: data.map, alt: "" }), places), path, bar);
  if (glow) {
    const week = data.weeks[glow.week - 1];
    const day = week.days.find((d) => d.day === glow.day);
    // the map stays quiet about the day: its activity screen says what to do
    bar.append(
      button("📺", "شوف إزاي", () => demo(day), "help"),
      button("▶️", "يلا", () => open(week, day), "go grow"));
    path.querySelector(".next").scrollIntoView({ block: "center" });
    if (greet) s.play(data.say.hello);
  } else {
    bar.append(h("div", { class: "cheer" }, "🏆"));
  }
  replies(s, bar);
}

/** What the teacher sent back: stars and a voice reply, shown once, kept behind 💌. */
async function replies(s, bar) {
  const answered = (await api(`/api/recordings?${query()}`)).filter((r) => r.stars || r.reply);
  if (!s.alive || !answered.length) return;
  const key = (r) => JSON.stringify([r.file, r.stars, r.reply]);
  const seenKey = `seen:${child}`;
  const seen = new Set(JSON.parse(localStorage.getItem(seenKey) || "[]"));
  const open = (list) => {
    const rows = list.map((r) => h("div", { class: "reply" },
      h("div", { class: "stars" }, "⭐".repeat(starCount(r.stars)) + "☆".repeat(3 - starCount(r.stars))),
      r.reply ? button("▶️", "رد المدرّسة", () => s.play(`/api/audio?file=${encodeURIComponent(r.reply)}`), "say") : null));
    const close = () => box.remove();
    const box = h("div", { class: "popup" }, h("div", { class: "sheet" },
      h("div", { class: "cheer" }, "💌"), rows, button("✅", "تمام", close, "go")));
    app.append(box);
    list.forEach((r) => seen.add(key(r)));
    localStorage.setItem(seenKey, JSON.stringify([...seen]));
  };
  bar.append(button("💌", "", () => open(answered), "small"));
  const unread = answered.filter((r) => !seen.has(key(r))).reverse();
  if (unread.length) {
    open(unread);
    const reply = unread.find((r) => r.reply);
    if ((await s.play(data.say.reply)) && reply) s.play(`/api/audio?file=${encodeURIComponent(reply.reply)}`);
  }
}

function demo(day) {
  silence();
  const video = h("video", { src: day.demo, controls: true, playsinline: true, autoplay: true });
  const box = h("div", { class: "popup" }, h("div", { class: "sheet" }, video,
    button("✖️", "", () => { video.pause(); box.remove(); }, "small")));
  screen.onEnd(() => video.pause());
  app.append(box);
}

async function open(week, day) {
  const stage = h("div", { class: "day-screen" });
  const s = show(h("header", {}, button("🏠", "", () => journey(false), "small"),
    h("span", { class: "sign" }, ICONS[day.type])), stage);
  const ctx = {
    play: s.play, effect: s.effect, voice: s.voice,
    // an early tap on a waiting button: point at what is left, and say so unless something is playing
    remind: (...targets) => {
      targets.forEach(nudge);
      if (s.quiet()) s.play(data.say.listen_first);
    }, onEnd: s.onEnd, alive: () => s.alive,
    how: data.how, say: data.say, sounds: data.sounds,
    send: (blob) => api(`/api/recording?${query()}&week=${week.w}`,
      { method: "POST", headers: { "Content-Type": blob.type || "audio/webm" }, body: blob }),
  };
  await runDay(day, stage, ctx);
  if (!s.alive) return;
  await stamp(s, stage, stepId(week.w, day.day));
}

async function stamp(s, stage, step) {
  try {
    done = (await api("/api/progress", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ child, step }) })).done;
  } catch {
    // the server is off: keep the child's work on screen and let them try again
    stage.replaceChildren(h("div", { class: "face" }, "📡"),
      button("🔁", "جرّب تاني", () => stamp(s, stage, step), "say big"));
    s.play(data.say.try_again);
    return;
  }
  if (!s.alive) return;
  stage.replaceChildren(h("div", { class: "big-stamp" }, "⭐"), button("➡️", "يلا", () => journey(false), "go big"));
  s.play(data.say.stamp);
}

async function main() {
  data = await api("/deutsch/app/data/u01.json");
  await welcome();
}

main().catch(() => app.replaceChildren(h("div", { class: "face" }, "📡"),
  button("🔁", "جرّب تاني", () => location.reload(), "say big")));
