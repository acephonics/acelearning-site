// Pure rules: no page, no network. Tested by tests/logic.test.js.

export const stepId = (w, day) => `w${w}d${day}`;

export const parseStep = (id) => {
  const [, week, day] = /^w(\d)d(\d)$/.exec(id);
  return { week: Number(week), day: Number(day) };
};

/** The first day not yet done, in course order; null when all are done. */
export function nextStep(weeks, done) {
  for (const week of weeks) {
    for (const day of week.days) {
      const id = stepId(week.w, day.day);
      if (!done.includes(id)) return id;
    }
  }
  return null;
}

/** A shuffled copy. */
export function shuffle(list, rand = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function boards(items, size = 4) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Word cards or syllables, in order, spell the target exactly. */
export function isOrder(tiles, target) {
  const joined = tiles.join(" ");
  return joined === target || tiles.join("") === target.split("-").join("");
}

export const starCount = (stars) => Object.values(stars ?? {}).filter(Boolean).length;

/** Runs action until it works; onFail waits for the child to ask for another try. */
export async function persist(action, onFail) {
  for (;;) {
    try {
      return await action();
    } catch {
      await onFail();
    }
  }
}

/** Calls open once every key has been reported heard. */
export function gate(keys, open) {
  const left = new Set(keys);
  return (key) => {
    if (left.delete(key) && !left.size) open();
  };
}

/** A first name ready to save, or null: letters of any alphabet, spaces and hyphens, 1-30. */
export function childName(text) {
  const name = text.trim().replace(/\s+/g, " ").normalize("NFC");
  return /^[\p{L}\p{M} -]{1,30}$/u.test(name) ? name : null;
}
