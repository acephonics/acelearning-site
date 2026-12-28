// The home days. The stamp is posted only after runDay resolves.
import { playGame } from "./games.js";
import { gate, persist } from "./logic.js";
import { MicError, recorder } from "./record.js";
import { button, gated, h, noSkipping, nudge, silence, tapButton, wait } from "./ui.js";

/** «المطلوب»: says the screen's instruction again. */
const again = (say) => button("❓", "المطلوب", say, "help");

async function games(day, el, ctx) {
  for (const [n, game] of day.games.entries()) {
    await playGame(game, el, ctx);
    if (n < day.games.length - 1) await next(el, ctx);
  }
}

async function next(el, ctx) {
  const [go, tapped] = tapButton("➡️", "يلا", "go big");
  el.replaceChildren(h("div", { class: "cheer" }, "🎉"), go);
  ctx.play(ctx.say.next);
  await tapped;
}

async function videos(day, el, ctx) {
  for (const [n, src] of day.videos.entries()) {
    const [go, tapped] = tapButton("➡️", "يلا", "go");
    const video = h("video", { src, controls: true, playsinline: true, preload: "auto" });
    // one voice at a time: the instruction first, then the film
    const tell = async () => {
      video.pause();
      if ((await ctx.play(day.say)) && !video.ended) video.play();
    };
    video.addEventListener("play", silence);
    noSkipping(video);
    // watch first: an early tap starts a stopped video again
    const wake = gated(go, async () => {
      if (video.paused && ctx.voice.paused && (await ctx.play(ctx.say.listen_first))) video.play();
      else nudge(video);
    });
    video.addEventListener("ended", wake);
    video.addEventListener("error", wake);
    ctx.onEnd(() => video.pause());
    el.replaceChildren(again(tell), h("div", { class: "cinema" }, video), go);
    if (n === 0) tell();
    else video.play();
    await tapped;
    video.pause();
  }
}

/**
 * Plays one track whose silences are the child's turns: an ear while listening,
 * a mouth while it is their turn. beep: a sound as the turn starts.
 */
async function turns(track, face, ctx, beep) {
  let mine = false;
  const watch = () => {
    const t = ctx.voice.currentTime;
    const now = track.turns.some(([from, to]) => t >= from && t < to);
    if (now === mine) return;
    mine = now;
    face.textContent = mine ? "👄" : "👂";
    face.classList.toggle("mine", mine);
    if (mine && beep) ctx.effect(ctx.sounds.beep);
  };
  face.textContent = "👂";
  face.classList.remove("mine");
  const heard = ctx.play(track.audio);
  const timer = setInterval(watch, 100);
  ctx.onEnd(() => clearInterval(timer));
  const finished = await heard;
  clearInterval(timer);
  return finished;
}

async function listenAndSpeak(day, el, ctx, beep) {
  for (const [n, track] of day.tracks.entries()) {
    const face = h("div", { class: "face" }, "👂");
    const [go, tapped] = tapButton("➡️", "اللي بعده", "go");
    const replay = button("🔁", "تاني", () => run(), "say");
    const wake = gated(go, () => ctx.remind(face));
    // intro: say what to do before the track. A run cut off by another one does nothing more.
    const run = async (intro) => {
      replay.disabled = true;
      if (intro && !(await ctx.play(day.say))) return;
      if (!(await turns(track, face, ctx, beep))) return;
      replay.disabled = false;
      wake();
    };
    el.replaceChildren(h("div", { class: "count" }, `${n + 1} / ${day.tracks.length}`), face,
      h("div", { class: "row" }, again(() => run(true)), replay, go));
    run(n === 0);
    await tapped;
  }
}

async function shadow(day, el, ctx) {
  await listenAndSpeak(day, el, ctx, false);
}

async function talk(day, el, ctx) {
  await listenAndSpeak(day, el, ctx, true);
  await games(day, el, ctx);
}

async function book(day, el, ctx) {
  const [done, tapped] = tapButton("✅", "خلصت", "go big");
  // the stamp needs the day's step: every track of the page heard (or, with none, what to do)
  const tracks = day.tasks.map((task) => task.audio).filter(Boolean);
  const todo = new Map(); // key -> the buttons still to be heard
  const wake = gated(done, () => ctx.remind(...[...todo.values()].flat()));
  const heard = gate(tracks.length ? tracks : ["say"], wake);
  const listen = async (src, key) => {
    if (!(await ctx.play(src))) return;
    todo.get(key)?.forEach((b) => b.classList.replace("todo", "heard"));
    todo.delete(key);
    heard(key);
  };
  const mark = (key, b) => {
    b.classList.add("todo");
    todo.set(key, [...(todo.get(key) ?? []), b]);
    return b;
  };
  const rows = day.tasks.map((task) => {
    const help = button("❓", "المطلوب", () => listen(task.say, "say"), "help");
    const play = task.audio && button("🔊", "اسمع", () => listen(task.audio, task.audio), "say");
    if (play) mark(task.audio, play);
    else if (!tracks.length) mark("say", help);
    return h("div", { class: "row" }, h("div", { class: "task-sign" }, task.icon), help, play || null);
  });
  el.replaceChildren(...rows, done);
  listen(day.say, "say");
  await tapped;
}

async function record(day, el, ctx) {
  const [instruction, model] = day.tracks;
  const play = () => h("div", { class: "row" },
    button("❓", "المطلوب", () => ctx.play(instruction.audio), "help"),
    button("🔊", "المثال", () => ctx.play(model.audio), "say"));
  let mic = recorder();
  ctx.onEnd(() => mic.stop());

  const [start0, started] = tapButton("🎤", "سجّل", "rec big");
  el.replaceChildren(play(), start0);
  ctx.play(instruction.audio).then((finished) => finished && ctx.play(model.audio));
  await started;

  for (;;) {
    await ctx.play(ctx.sounds.beep);
    mic = recorder();
    try {
      await mic.start();
    } catch (error) {
      if (!(error instanceof MicError)) throw error;
      const [again, retry] = tapButton("🔁", "جرّب تاني", "say");
      const [skip, skipped] = tapButton("➡️", "كمّل من غير تسجيل", "go");
      el.replaceChildren(h("div", { class: "face" }, "🎤🚫"), again, skip);
      ctx.play(ctx.say.mic_off);
      if (await Promise.race([retry.then(() => false), skipped.then(() => true)])) return;
      continue;
    }
    if (!ctx.alive()) return mic.stop();
    silence(); // nothing but the child on the recording
    const [stop, stopped] = tapButton("⏹️", "خلصت", "rec big on");
    el.replaceChildren(h("div", { class: "face mine" }, "👄"), stop);
    await Promise.race([stopped, wait(60000)]);
    const blob = await mic.stop();

    const url = URL.createObjectURL(blob);
    const [send, sent] = tapButton("✅", "تمام", "go");
    const [redo, again] = tapButton("🔁", "تاني", "say");
    el.replaceChildren(button("▶️", "اسمع صوتك", () => ctx.play(url), "say big"),
      h("div", { class: "row" }, redo, send));
    ctx.play(url);
    const keep = await Promise.race([sent.then(() => true), again.then(() => false)]);
    if (keep) {
      send.disabled = true;
      await persist(() => ctx.send(blob), async () => {
        const [retry, retried] = tapButton("🔁", "جرّب تاني", "say big");
        el.replaceChildren(h("div", { class: "face" }, "📡"), retry);
        ctx.play(ctx.say.try_again);
        await retried;
      });
      el.replaceChildren(h("div", { class: "cheer" }, "🎉"));
      await ctx.play(ctx.say.sent);
      return;
    }
    URL.revokeObjectURL(url);
  }
}

const SCREENS = {
  video_game: async (day, el, ctx) => {
    await videos(day, el, ctx);
    await games(day, el, ctx);
  },
  shadow,
  book,
  talk,
  record,
  review: games,
};

/** «يلا نفتح صفحة رقم …» with the number as a big badge: the Student Book page of this day. */
function pageSign(day) {
  return h("div", { class: "page-sign" },
    h("span", { class: "ar", dir: "rtl", lang: "ar" }, `يلا نفتح صفحة رقم ${day.pageWords}`),
    h("b", { class: "page-badge" }, String(day.page)));
}

/** The Workbook page of this day, under the Student Book sign. */
function workbookSign(day) {
  return h("div", { class: "page-sign wb" },
    h("span", { class: "ar", dir: "rtl", lang: "ar" }, `وكمان صفحة رقم ${day.workbookWords} في كرّاسة التمارين`),
    h("b", { class: "page-badge" }, String(day.workbook)));
}

export async function runDay(day, el, ctx) {
  if (!day.page) return SCREENS[day.type](day, el, ctx);
  const stage = h("div", { class: "stage" });
  el.replaceChildren(pageSign(day), ...(day.workbook ? [workbookSign(day)] : []), stage);
  // the day's screen is drawn at once; the page lines lead its first sound, the instruction.
  // A missing file ends at once, so the day just starts.
  let cues = [`/deutsch/media/audio/say_page_${day.page}.mp3`,
    ...(day.workbook ? [`/deutsch/media/audio/say_wb_${day.workbook}.mp3`] : [])];
  const play = async (src) => {
    for (const cue of cues.splice(0)) if (!(await ctx.play(cue))) return false;
    return ctx.play(src);
  };
  await SCREENS[day.type](day, stage, { ...ctx, play });
}
