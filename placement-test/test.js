(() => {
  const $ = (s, r = document) => r.querySelector(s), app = $('#app'), where = $('#where');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'ace-placement';
  let token = null;
  try { token = localStorage.getItem(KEY); } catch { /* private browsing */ }
  const setToken = (t) => { token = t; try { if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY); } catch { /* private browsing */ } };
  // made once for each visit, so a repeated start request is recognised as the same student
  const visit = [...crypto.getRandomValues(new Uint8Array(24))].map((x) => x.toString(16).padStart(2, '0')).join('');
  let st = null, ans = {}, plays = {}, away = 0, end = 0, tick = 0, saveT = 0, dirty = false, busy = false, sound = null, urls = [];

  async function api(method, path, body) {
    let r;
    try {
      r = await window.ptFetch('/api/' + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body && JSON.stringify(body) });
    } catch { throw Object.assign(new Error('We can\'t reach the test. Check your internet connection and try again.'), { offline: true }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Please try again.'), { status: r.status });
    return j;
  }
  const top = () => { window.scrollTo(0, 0); const h = $('h1', app); if (h) { h.tabIndex = -1; h.style.outline = 'none'; h.focus({ preventScroll: true }); } };

  function pinScreen(msg) {
    stop(); where.textContent = 'English placement test';
    app.innerHTML = `<div class="card narrow"><h1>English placement test</h1><p style="margin-top:12px">Enter the PIN from your teacher to begin.</p>
      <form id="f"><label class="f" for="pin">PIN</label><input id="pin" class="pin" type="text" autocomplete="off" maxlength="14" required>
      <p class="err" role="alert" id="e">${msg ? esc(msg) : ''}</p><div class="row"><button class="btn">Continue</button></div></form></div>`;
    $('#f').onsubmit = (ev) => {
      ev.preventDefault(); const pin = $('#pin').value.trim();
      run(async () => { const r = await api('POST', 'start', { pin, visit }); if (r.needName) nameScreen(pin, r.group); else { setToken(r.token); show(r.state); } });
    };
    $('#pin').focus();
  }
  function nameScreen(pin, group) {
    app.innerHTML = `<div class="card narrow"><h1>Your name</h1><p style="margin-top:12px">Group: <b>${esc(group)}</b></p>
      <form id="f"><label class="f" for="a">First name</label><input id="a" type="text" maxlength="40" autocomplete="given-name" required>
      <label class="f" for="b">Last name</label><input id="b" type="text" maxlength="40" autocomplete="family-name" required>
      <p class="small muted" style="margin-top:16px">We save your name, your answers and your results. Your teachers at Ace Learning use them only to find your level and prepare your lessons.</p>
      <p class="err" role="alert" id="e"></p><div class="row"><button class="btn">Continue</button></div></form></div>`;
    $('#f').onsubmit = (ev) => { ev.preventDefault(); run(async () => { const r = await api('POST', 'start', { pin, visit, first: $('#a').value, last: $('#b').value }); setToken(r.token); show(r.state); }); };
    $('#a').focus();
  }
  async function run(fn) {
    if (busy) return;
    busy = true;
    const b = [...document.querySelectorAll('button')].filter((x) => !x.disabled); b.forEach((x) => { x.disabled = true; });
    try { await fn(); } catch (e) {
      if (e.status === 401) { setToken(null); pinScreen(e.message); } else { const p = $('#e'); if (p) p.textContent = e.message; }
    } finally { busy = false; b.forEach((x) => { x.disabled = false; }); }
  }
  function stop() {
    clearInterval(tick); clearTimeout(saveT); if (sound) { sound.pause(); sound = null; }
    urls.forEach((u) => URL.revokeObjectURL(u)); urls = []; st = null; dirty = false; app.onchange = app.oninput = null;
  }

  const ABOUT = {
    language: ['Choose the best word or words for each sentence. The questions change to match your level.', 'Work quickly. If you have no idea, choose "I don\'t know".'],
    reading: ['Read two texts and answer five questions about each one.', 'You can look back at the texts as often as you like.'],
    listening: ['Listen to two recordings and answer five questions about each one. You can play each recording twice if you have time.', 'Use headphones if you have them, and read the questions before you press Play.'],
    writing: ['Write in your own words. Don\'t use a translator, a dictionary or AI. We need to see your real level to prepare the right lessons.', 'Your work is saved while you write.'],
  };
  function show(s) {
    stop(); st = s; ans = { ...(s.answers || {}) }; plays = {};
    if (s.stage === 'finished') {
      where.textContent = 'English placement test';
      app.innerHTML = `<div class="card narrow"><h1>Well done, ${esc(s.name)}!</h1><p style="margin-top:14px">You have finished the test, and your answers are saved. Your teacher will talk to you about your level and your lessons.</p><p>You can close this page now.</p></div>`;
      setToken(null); top(); return;
    }
    const n = s.sections.findIndex((x) => x.key === s.section), sec = s.sections[n];
    if (s.stage === 'intro') {
      where.innerHTML = `${esc(s.name)}<small>Section ${n + 1} of ${s.sections.length}</small>`;
      const tips = `<ul class="tips">${ABOUT[s.section].map((x) => `<li>${x}</li>`).join('')}<li>You have up to ${sec.minutes} minutes.</li></ul>`;
      app.innerHTML = `<div class="card">${n === 0
        ? `<h1>Hello, ${esc(s.name)}!</h1><p style="margin-top:14px">The test has four sections and takes about 30 minutes. You can rest between sections.</p><ol class="plan">${s.sections.map((x) => `<li><b>${x.title}</b> <span class="muted">(up to ${x.minutes} minutes)</span></li>`).join('')}</ol><h2 style="margin-top:28px">Section 1: ${sec.title}</h2>`
        : `<h1>Section ${n + 1}: ${sec.title}</h1><p style="margin-top:14px">Take a short break if you need one. The clock starts when you press the button.</p>`}${tips}
        <p class="err" role="alert" id="e"></p><div class="row"><button class="btn" id="go">Start section ${n + 1}</button></div></div>`;
      $('#go').onclick = () => run(async () => show(await api('POST', 'begin', { section: s.section })));
      top(); return;
    }
    end = Date.now() + s.remaining;
    where.innerHTML = `<span class="time" id="t"></span><small>${sec.title}${s.part ? `, part ${s.part} of ${s.parts}` : ''}</small>`;
    if (s.tasks) writing(s); else questions(s, sec);
    clock(); tick = setInterval(clock, 500); top();
  }
  function clock() {
    const t = $('#t'); if (!t) return;
    const ms = end - Date.now(), m = Math.max(0, Math.ceil(ms / 1000));
    t.textContent = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')} left`; t.classList.toggle('low', m <= 120);
    if (ms <= 0 && !busy) { clearInterval(tick); finish(); }
  }
  const foot = (label) => `<div id="warn" class="warn" role="alert" hidden></div><p class="err" role="alert" id="e"></p><div class="row"><button class="btn" id="next">${label}</button></div><p class="save" id="save" aria-live="polite"></p>`;

  function questions(s, sec) {
    let n = s.first || 0;
    const option = (id, k, text, cls = '') => `<label class="o ${cls}"><input type="radio" name="${id}" value="${k}" ${ans[id] === k ? 'checked' : ''}><span>${text}</span></label>`;
    const question = (i) => {
      n++;
      return `<fieldset data-id="${i.id}"><legend><span class="n">${n}.</span>${esc(i.q).replace('___', '<span class="gap" role="img" aria-label="blank"></span>')}</legend><div class="opts">${i.o.map((o, k) => option(i.id, k, esc(o))).join('')}${option(i.id, -1, 'I don\'t know', 'dk')}</div></fieldset>`;
    };
    app.innerHTML = `<h1>${sec.title}${s.part ? `: part ${s.part}` : ''}</h1>` + s.sets.map((g) => `<section class="card">${g.title ? `<h2>${esc(g.title)}</h2>` : ''}
      ${g.text ? `<div class="passage">${g.text.map((p) => `<p>${esc(p)}</p>`).join('')}</div>` : ''}
      ${g.intro ? `<p style="margin-top:8px">${esc(g.intro)}</p><div class="player" data-set="${g.id}"><button type="button" class="btn sm">Play</button><progress max="1" value="0" aria-label="Recording progress"></progress><span class="small" aria-live="polite"></span></div>` : ''}
      ${g.items.map(question).join('')}</section>`).join('') + foot('Continue');
    s.sets.forEach((g) => { if (g.intro) player(g); });
    app.onchange = (e) => { if (e.target.type === 'radio') { ans[e.target.name] = +e.target.value; changed(); } };
    next(() => {
      const miss = [...app.querySelectorAll('fieldset')].filter((f) => !(f.dataset.id in ans));
      return miss.length ? { text: `You have ${miss.length} unanswered question${miss.length > 1 ? 's' : ''}.`, el: miss[0] } : null;
    });
  }
  const words = (t) => (t.trim().match(/\S+/g) || []).length;
  function writing(s) {
    app.innerHTML = '<h1>Writing</h1>' + s.tasks.map((t) => `<section class="card"><h2>${esc(t.title)}</h2><p style="margin-top:10px">${esc(t.prompt)}</p>${t.points.length ? `<ul class="tips">${t.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}
      <p style="margin:12px 0"><b>Write ${t.min} to ${t.max} words.</b></p><textarea id="${t.id}" aria-label="${esc(t.title)}" maxlength="5000" spellcheck="false" autocorrect="off" autocapitalize="off" autocomplete="off">${esc(ans[t.id] || '')}</textarea><p class="small muted" data-c="${t.id}"></p></section>`).join('') + foot('Finish the test');
    const count = () => s.tasks.forEach((t) => { $(`[data-c=${t.id}]`).textContent = `${words(ans[t.id] || '')} words`; });
    app.oninput = (e) => { if (e.target.tagName === 'TEXTAREA') { ans[e.target.id] = e.target.value; count(); changed(); } };
    count();
    next(() => {
      const t = s.tasks.find((x) => words(ans[x.id] || '') < x.min);
      return { text: t ? `You have written fewer than ${t.min} words.` : 'You can\'t change your answers after you finish.', el: t && $('#' + t.id), final: true };
    });
  }
  function next(check) {
    $('#next').onclick = () => {
      const w = check(); if (!w) { finish(); return; }
      const b = $('#warn'); b.hidden = false;
      b.innerHTML = `<p><b>${esc(w.text)}</b>${w.final ? '' : ' You can\'t come back to this part later.'}</p><div class="row" style="margin-top:12px"><button class="btn sm" id="y">${w.final ? 'Finish now' : 'Continue anyway'}</button><button class="btn line sm" id="n">Go back</button></div>`;
      $('#y').onclick = finish;
      $('#n').onclick = () => { b.hidden = true; if (w.el) { w.el.scrollIntoView({ block: 'center' }); (w.el.querySelector('input') || w.el).focus({ preventScroll: true }); } };
      b.scrollIntoView({ block: 'center' }); $('#n').focus({ preventScroll: true });
    };
  }
  const pack = () => ({ key: st.key, answers: ans, plays, away });
  function changed() { dirty = true; clearTimeout(saveT); saveT = setTimeout(save, 2500); }
  async function save() {
    if (!st || st.stage !== 'questions' || !dirty || busy) return;
    dirty = false;
    const mine = st;
    try { await api('POST', 'save', pack()); if (st === mine && $('#save')) $('#save').textContent = 'Answers saved'; } catch (e) {
      if (st !== mine) return;
      if (e.status === 401) { setToken(null); pinScreen(e.message); return; }
      dirty = true; if ($('#save')) $('#save').textContent = 'Not saved yet. We will try again.';
      clearTimeout(saveT); saveT = setTimeout(save, 6000);
    }
  }
  function finish() {
    clearTimeout(saveT); if (sound) sound.pause();
    return run(async () => {
      try { show(await api('POST', 'next', pack())); } catch (e) { if (end <= Date.now() && e.status !== 401) setTimeout(finish, 4000); throw e; }
    });
  }
  function player(g) {
    const box = $(`[data-set="${g.id}"]`), b = $('button', box), bar = $('progress', box), txt = $('span', box);
    let url = null, on = false;
    plays[g.id] = g.plays;
    const label = () => {
      const left = 2 - plays[g.id];
      b.disabled = on || left <= 0; b.textContent = on ? 'Playing' : 'Play';
      txt.textContent = on ? '' : left === 2 ? 'You can play this twice.' : left === 1 ? 'You can play this once more.' : 'You have played this twice.';
    };
    b.onclick = async () => {
      if (sound && !sound.paused) { txt.textContent = 'Wait for the other recording to finish.'; return; }
      b.disabled = true; txt.textContent = 'Loading';
      try {
        if (!url) {
          const r = await window.ptFetch(`/api/audio/${g.id}`, { headers: { Authorization: 'Bearer ' + token } });
          if (!r.ok) throw new Error('audio');
          url = URL.createObjectURL(r.blob); urls.push(url);
        }
        const a = new Audio(url); sound = a;
        a.ontimeupdate = () => { if (a.duration) bar.value = a.currentTime / a.duration; };
        a.onended = () => { on = false; bar.value = 0; label(); };
        await a.play(); on = true; plays[g.id]++; label(); dirty = true; save();
      } catch { on = false; b.disabled = false; b.textContent = 'Play'; txt.textContent = 'The recording did not start. Please press Play again.'; }
    };
    label();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && st && st.stage === 'questions') { away++; dirty = true; save(); } });
  window.addEventListener('online', save);

  (async () => {
    if (!token) { pinScreen(); return; }
    app.innerHTML = '<p>Loading your test</p>';
    try { show(await api('GET', 'state')); } catch (e) {
      if (e.status === 401) { setToken(null); pinScreen(e.message); return; }
      app.innerHTML = `<div class="card narrow"><p class="err">${esc(e.message)}</p><div class="row"><button class="btn" onclick="location.reload()">Try again</button></div></div>`;
    }
  })();
})();
