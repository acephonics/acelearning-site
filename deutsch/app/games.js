// The six games. A game shows right or wrong; it never judges speech.
import { boards, isOrder, shuffle } from "./logic.js";
import { button, gated, h, nudge, picture, tapButton, wait } from "./ui.js";

/** A German word or sentence; a noun keeps its article word and colour. */
function german(text, article) {
  return h("span", { class: article ? `de ${article}` : "de", lang: "de", dir: "ltr" }, text);
}

const dots = (n, at) => h("div", { class: "dots" },
  Array.from({ length: n }, (_, i) => h("i", { class: i < at ? "on" : i === at ? "now" : "" })));

/** A different order from the right one, whenever there is one. */
function mixed(list) {
  if (new Set(list).size < 2) return [...list];
  let out;
  do out = shuffle(list); while (out.join() === list.join());
  return out;
}

async function listenTap(items, el, ctx) {
  const order = shuffle(items);
  for (const [n, item] of order.entries()) {
    let solved;
    const done = new Promise((resolve) => (solved = resolve));
    const choices = shuffle([item.picture, ...item.wrong]).map((p) => {
      const card = h("button", { type: "button", class: "choice", "data-right": p === item.picture || null }, picture(p));
      card.addEventListener("click", async () => {
        if (el.dataset.solved) return;
        if (p === item.picture) {
          el.dataset.solved = "1";
          card.classList.add("right");
          ctx.effect(ctx.sounds.right);
          await wait(900);
          solved();
        } else {
          card.classList.remove("wrong");
          void card.offsetWidth;
          card.classList.add("wrong");
          if (await ctx.play(ctx.sounds.wrong)) ctx.play(item.audio);
        }
      });
      return card;
    });
    delete el.dataset.solved;
    el.replaceChildren(dots(order.length, n), button("🔊", "", () => ctx.play(item.audio), "say"),
      h("div", { class: "choices" }, choices));
    await ctx.ready;
    ctx.play(item.audio);
    await done;
  }
}

async function memoryPairs(items, el, ctx) {
  const all = boards(shuffle(items), 4);
  for (const [n, board] of all.entries()) {
    let finished;
    const done = new Promise((resolve) => (finished = resolve));
    let open = [];
    let word = Promise.resolve(true); // the last word tapped, while it is being said
    let left = board.length;
    const cards = shuffle(board.flatMap((item) => [{ item, face: "picture" }, { item, face: "word" }])).map((card) => {
      const front = card.face === "picture" ? picture(card.item.picture) : german(card.item.de, card.item.article);
      card.el = h("button", { type: "button", class: "card", "data-pair": card.item.de },
        h("span", { class: "back" }, "❓"), h("span", { class: "front" }, front));
      card.el.addEventListener("click", async () => {
        if (open.length === 2 || card.el.classList.contains("up")) return;
        card.el.classList.add("up");
        if (card.face === "word") word = ctx.play(card.item.audio);
        open.push(card);
        if (open.length < 2) return;
        const [a, b] = open;
        if (a.item === b.item) {
          a.el.classList.add("right");
          b.el.classList.add("right");
          open = [];
          const last = --left === 0;
          // the sound of being right never talks over the word; another word cutting it off drops it
          if (await word) ctx.effect(ctx.sounds.right);
          if (last) {
            await wait(1500);
            finished();
          }
        } else {
          await wait(1500);
          a.el.classList.remove("up");
          b.el.classList.remove("up");
          open = [];
        }
      });
      return card.el;
    });
    el.replaceChildren(dots(all.length, n), h("div", { class: "memory" }, cards));
    await done;
  }
}

/** word_builder and sentence_order: tap the pieces into order. */
async function builder(items, el, ctx, kind) {
  for (const [n, item] of items.entries()) {
    let solved;
    const done = new Promise((resolve) => (solved = resolve));
    const target = item.tiles.join(" ");
    const row = h("div", { class: "answer", dir: "ltr" });
    const bank = h("div", { class: "bank", dir: "ltr" });
    let chosen = [];
    let misses = 0;
    let busy = false;
    const tiles = mixed(item.tiles).map((text) => {
      const tile = h("button", { type: "button", class: "tile" }, german(text, item.article));
      tile.dataset.text = text;
      tile.addEventListener("click", async () => {
        if (busy) return;
        if (tile.parentElement === row) {
          chosen = chosen.filter((t) => t !== tile);
          bank.append(tile);
          hint();
          return;
        }
        chosen.push(tile);
        row.append(tile);
        hint();
        // a word card says its word
        const word = item.tileAudio?.[item.tiles.indexOf(text)];
        const said = word ? ctx.play(word) : null;
        if (chosen.length < item.tiles.length) return;
        busy = true;
        await said;
        if (isOrder(chosen.map((t) => t.dataset.text), target)) {
          row.classList.add("right");
          ctx.effect(ctx.sounds.right);
          await wait(600);
          await ctx.play(item.audio);
          solved();
        } else {
          misses += 1;
          row.classList.add("wrong");
          await ctx.play(ctx.sounds.wrong);
          await wait(400);
          row.classList.remove("wrong");
          chosen.forEach((t) => bank.append(t));
          chosen = [];
          busy = false;
          hint();
          ctx.play(item.audio);
        }
      });
      return tile;
    });
    // after two misses the next right piece glows, so no child stays stuck
    const hint = () => {
      tiles.forEach((t) => t.classList.remove("hint"));
      if (misses < 2) return;
      const right = chosen.every((t, i) => t.dataset.text === item.tiles[i]);
      const next = right && tiles.find((t) => t.parentElement === bank && t.dataset.text === item.tiles[chosen.length]);
      if (next) next.classList.add("hint");
    };
    bank.append(...tiles);
    el.replaceChildren(dots(items.length, n), h("div", { class: "scene" }, picture(item.picture)),
      button("🔊", "", () => ctx.play(item.audio), "say"), row, bank);
    el.dataset.kind = kind;
    await ctx.ready;
    ctx.play(item.audio);
    await done;
  }
}

/** shop_roleplay and review_quest: hear, say it aloud, confirm. Nothing listens. */
async function speak(items, el, ctx, compare) {
  for (const [n, item] of items.entries()) {
    const [said, tapped] = tapButton("✅", "قلتها", "go");
    const turn = h("div", { class: "turn" }, "👂");
    // "I said it" wakes up only once the prompt has been heard to the end
    const listen = button("🔊", "اسمع", () => hear(), "say todo");
    const wake = gated(said, () => ctx.remind(listen));
    const hear = async () => {
      if (!(await ctx.play(item.audio)) || !turn.isConnected) return;
      listen.classList.replace("todo", "heard");
      wake();
      turn.textContent = "👄";
      ctx.effect(ctx.sounds.beep);
    };
    el.replaceChildren(dots(items.length, n), h("div", { class: "scene" }, picture(item.picture)),
      h("div", { class: "line" }, german(item.de, item.article)), turn,
      h("div", { class: "row" },
        listen,
        compare ? button("👂", "قارن", () => ctx.play(item.answerAudio ?? item.audio), "say") : null,
        said));
    await ctx.ready;
    hear();
    await tapped;
  }
}

const GAMES = {
  listen_tap: listenTap,
  memory_pairs: memoryPairs,
  word_builder: (items, el, ctx) => builder(items, el, ctx, "word_builder"),
  sentence_order: (items, el, ctx) => builder(items, el, ctx, "sentence_order"),
  shop_roleplay: (items, el, ctx) => speak(items, el, ctx, false),
  review_quest: (items, el, ctx) => speak(items, el, ctx, true),
};

/** Resolves when the child has finished the game. */
export async function playGame(game, el, ctx) {
  const how = ctx.how[game.type];
  const stage = h("div", { class: "stage", "data-game": game.type });
  el.replaceChildren(button("❓", "إزاي ألعب؟", () => ctx.play(how), "help"), stage);
  // the how-to line comes first, then the game's own sounds
  const spoken = ctx.play(how);
  await GAMES[game.type](game.items, stage, { ...ctx, ready: spoken });
}
