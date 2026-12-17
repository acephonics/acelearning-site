(() => {
  const $ = (s, r = document) => r.querySelector(s), app = $('#app');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let code = sessionStorage.getItem('ace-teacher') || '', data = null;
  const LV = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1'];
  const DESC = {
    writing: ['Single words or copied phrases only', 'Short, simple phrases about themselves, with many basic mistakes', 'Simple linked sentences (and, but, because); the meaning is clear', 'Connected text with reasons and examples; mistakes rarely confuse the reader', 'Clear, detailed argument with good range and control', 'Well-structured, precise and natural, with only rare mistakes'],
    speaking: ['Can\'t answer basic questions', 'Answers very simple questions with words and short phrases', 'Handles short exchanges about familiar topics', 'Keeps talking about familiar topics, tells a story and gives reasons, with some pauses', 'Speaks fluently and in detail, and defends an opinion', 'Speaks spontaneously and precisely, with little searching for words'],
  };
  async function api(method, path, body) {
    let r;
    try { r = await window.ptFetch('/api/teacher/' + path, { method, headers: { 'X-Teacher-Code': code, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }, path === 'groups' && method === 'POST' ? 1 : 5); } catch { throw new Error('We can\'t reach the test server. Check your internet connection.'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong.'), { status: r.status });
    return j;
  }
  const guard = (fn) => async () => {
    try { await fn(); } catch (e) {
      if (e.status === 401 || !$('#e')) { sessionStorage.removeItem('ace-teacher'); login(e.message); return; }
      $('#e').textContent = e.message; $('#e').scrollIntoView({ block: 'center' });
    }
  };
  const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

  function login(msg) {
    app.innerHTML = `<div class="card narrow"><h1>Teacher page</h1><form id="f"><label class="f" for="c">Teacher PIN</label><input id="c" type="password" autocomplete="current-password" required><p class="err" role="alert">${esc(msg)}</p><div class="row"><button class="btn">Open</button></div></form></div>`;
    $('#f').onsubmit = (e) => { e.preventDefault(); code = $('#c').value.trim(); guard(async () => { await groups(); sessionStorage.setItem('ace-teacher', code); })(); };
  }
  async function groups() {
    const { groups: gs } = await api('GET', 'groups');
    const row = (g) => `<tr><td><b>${esc(g.name)}</b></td><td class="pinbig">${g.pin}</td><td>${g.students} of ${g.max}</td><td>${g.open ? `Open until ${day(g.expires)}` : 'Closed'}</td><td><button class="btn sm" data-r="${g.pin}">Results</button> <button class="btn line sm" data-t="${g.pin}" data-on="${g.open ? 0 : 1}">${g.open ? 'Close' : 'Open'}</button></td></tr>`;
    app.innerHTML = `<h1>Groups and PINs</h1><p class="err" role="alert" id="e"></p>
      <section class="card"><h2>New group</h2><form id="f" class="form" style="margin-top:14px"><label>Group name<input type="text" id="n" maxlength="80" required placeholder="Italian group, July 2027"></label><label>PIN (4 to 6 numbers)<input type="text" id="p" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" title="4 to 6 numbers" placeholder="Automatic"></label><label>Maximum students<input type="number" id="m" min="1" max="500" value="45"></label><label>PIN works for (days)<input type="number" id="d" min="1" max="365" value="30"></label><button class="btn">Create PIN</button></form></section>
      <section class="card"><h2>Your groups</h2>${gs.length ? `<div class="scroll"><table><thead><tr><th>Group</th><th>PIN</th><th>Students</th><th>Status</th><th></th></tr></thead><tbody>${gs.map(row).join('')}</tbody></table></div>` : '<p class="muted" style="margin-top:12px">No groups yet. Create a PIN above, then give it to the students.</p>'}
      <p class="small muted" style="margin-top:16px">Students take the test at <b>${esc(location.host)}/placement-test/</b></p></section>`;
    $('#f').onsubmit = (e) => { e.preventDefault(); guard(async () => { await api('POST', 'groups', { name: $('#n').value, pin: $('#p').value, max: $('#m').value, days: $('#d').value }); await groups(); })(); };
    app.querySelectorAll('[data-r]').forEach((b) => { b.onclick = guard(() => results(b.dataset.r)); });
    app.querySelectorAll('[data-t]').forEach((b) => { b.onclick = guard(async () => { await api('POST', 'group', { pin: b.dataset.t, active: b.dataset.on === '1' }); await groups(); }); });
  }
  const sk = (s, k) => s.report?.skills[k]?.label || '';
  async function results(pin) {
    data = await api('GET', 'results?pin=' + pin);
    const g = data.group, ss = data.students.sort((a, b) => (b.report?.theta ?? -9) - (a.report?.theta ?? -9)), done = ss.filter((s) => s.finished);
    const levels = [...new Set(done.map((s) => s.report?.level).filter(Boolean))];
    const level = (l) => { const m = done.filter((s) => s.report?.level === l); return `<tr><td><span class="lv">${esc(l)}</span></td><td>${m.length}</td><td>${m.map((s) => `${esc(s.first)} ${esc(s.last)}${s.report.borderline ? ' (borderline)' : ''}`).join(', ')}</td></tr>`; };
    const row = (s) => `<tr><td><b>${esc(s.first)} ${esc(s.last)}</b></td><td>${s.report ? `<span class="lv">${esc(s.report.level)}</span>` : ''}</td><td>${esc(s.report?.range)}</td><td>${sk(s, 'L')}</td><td>${sk(s, 'R')}</td><td>${sk(s, 'S')}</td><td>${esc(s.marks.writing || 'To mark')}</td><td>${esc(s.marks.speaking || 'To mark')}</td><td>${esc(s.at)}</td><td class="noprint"><button class="btn line sm" data-s="${s.sid}">Open</button></td></tr>`;
    app.innerHTML = `<div class="noprint"><button class="btn line sm" id="back">All groups</button></div><h1 style="margin-top:18px">${esc(g.name)}</h1><p style="margin-top:8px">PIN <b>${g.pin}</b>. ${done.length} of ${ss.length} students have finished.</p><p class="err" role="alert" id="e"></p>
      <section class="card"><h2>Results</h2>${ss.length ? `<div class="scroll"><table><thead><tr><th>Student</th><th>Level</th><th>Likely range</th><th>Grammar, vocabulary</th><th>Reading</th><th>Listening</th><th>Writing</th><th>Speaking</th><th>Progress</th><th class="noprint"></th></tr></thead><tbody>${ss.map(row).join('')}</tbody></table></div><div class="row noprint"><button class="btn sm" id="csv">Download for Excel</button><button class="btn line sm" id="pr">Print</button><button class="btn line sm" id="re">Refresh</button></div>` : '<p class="muted" style="margin-top:12px">Nobody has started yet.</p>'}</section>
      ${levels.length ? `<section class="card"><h2>Levels in the class</h2><p class="muted" style="margin-top:8px">Use this to plan pair and group work. Levels can change after you mark writing and speaking.</p><div class="scroll"><table><thead><tr><th>Level</th><th>Students</th><th>Names</th></tr></thead><tbody>${levels.map(level).join('')}</tbody></table></div></section>` : ''}
      <section class="card noprint"><details><summary>How the level is worked out</summary><p>The online sections give the main result (70%). Speaking counts for 20% and writing for 10% when you mark them. A plus sign, such as A2+, means the upper half of the level.</p><p>"Likely range" shows how certain the online result is. If it covers two levels, the student is borderline, and the speaking interview should decide.</p></details></section>
      <section class="card noprint"><details><summary>Speaking interview (3 to 5 minutes)</summary><ol class="plan"><li><b>Warm-up (A1):</b> What's your name? Where do you live? Tell me about your family.</li><li><b>Everyday life (A2):</b> What did you do last weekend? What are you going to do this summer?</li><li><b>Experience (B1):</b> Tell me about a trip you remember well. What would you do if you could live abroad for a year?</li><li><b>Opinion (B2):</b> Should schools ban mobile phones? What would someone who disagrees with you say?</li><li><b>Discussion (C1):</b> Does tourism do more harm than good to the places people visit?</li></ol><p style="margin-top:12px">Stop when two questions in a row are too hard. Give the highest level the student can manage comfortably.</p></details></section>
      <section class="card noprint"><h2>Delete this group</h2><p class="muted" style="margin-top:8px">This permanently deletes the PIN, the names and all the answers.</p><div class="row"><button class="btn danger sm" id="del">Delete group</button></div></section>`;
    $('#back').onclick = guard(groups);
    if (ss.length) { $('#re').onclick = guard(() => results(pin)); $('#csv').onclick = csv; $('#pr').onclick = () => window.print(); }
    app.querySelectorAll('[data-s]').forEach((b) => { b.onclick = () => one(b.dataset.s); });
    $('#del').onclick = guard(async () => { if (prompt(`This can't be undone. Type ${g.pin} to delete the group.`) === g.pin) { await api('DELETE', 'group?pin=' + g.pin); await groups(); } });
    window.scrollTo(0, 0);
  }
  function one(sid) {
    const s = data.students.find((x) => x.sid === sid), r = s.report, pin = data.group.pin;
    const pick = (k) => `<label class="f">${k === 'writing' ? 'Writing level' : 'Speaking level'}<select id="${k}"><option value="">Not marked yet</option>${LV.map((l, i) => `<option value="${l}" ${s.marks[k] === l ? 'selected' : ''}>${l}: ${DESC[k][i]}</option>`).join('')}</select></label>`;
    const fact = (n, v) => `<div><dt>${n}</dt><dd>${v}</dd></div>`;
    const work = (t) => `<h3 style="margin-top:16px">${esc(t.title)}</h3><p class="small muted">${esc(t.prompt)} ${esc(t.points.join(', '))}</p><div class="answer">${esc(s.writing[t.id]) || 'No answer'}</div><p class="small muted" style="margin-top:6px">${(s.writing[t.id].trim().match(/\S+/g) || []).length} words (the task asks for ${t.min} to ${t.max})</p>`;
    app.innerHTML = `<div class="noprint"><button class="btn line sm" id="back">Back to the group</button></div><h1 style="margin-top:18px">${esc(s.first)} ${esc(s.last)}</h1><p class="err" role="alert" id="e"></p>
      <section class="card"><h2>Level: ${esc(r?.level || 'not ready yet')}</h2><dl class="facts">${r ? fact('Likely range', esc(r.range)) + [['L', 'Grammar, vocabulary'], ['R', 'Reading'], ['S', 'Listening']].filter(([k]) => r.skills[k]).map(([k, n]) => fact(n, `${r.skills[k].label} <span class="small muted">${r.skills[k].right} of ${r.skills[k].total}</span>`)).join('') : ''}${fact('Left the test page', `${s.away} time${s.away === 1 ? '' : 's'}`)}${fact('Progress', esc(s.at))}</dl></section>
      <section class="card"><h2>Writing</h2>${s.tasks.length ? s.tasks.map(work).join('') : '<p class="muted" style="margin-top:8px">No writing yet.</p>'}</section>
      <section class="card"><h2>Your marks</h2><form id="f">${pick('writing')}${pick('speaking')}<label class="f">Note<input type="text" id="note" maxlength="500" value="${esc(s.marks.note)}"></label><div class="row"><button class="btn">Save marks</button><span id="ok" role="status"></span></div></form></section>
      ${s.finished ? '' : `<section class="card noprint"><h2>Continue on another device</h2><p style="margin-top:8px">If this student loses their page, ask them to type this in the PIN box:</p><p class="pinbig">${pin}-${esc(s.resume)}</p></section>`}
      <section class="card noprint"><h2>Delete this student</h2><p class="muted" style="margin-top:8px">This deletes the student's answers. They can then take the test again.</p><div class="row"><button class="btn danger sm" id="del">Delete student</button></div></section>`;
    $('#back').onclick = guard(() => results(pin));
    $('#f').onsubmit = (e) => { e.preventDefault(); guard(async () => { const { student } = await api('POST', 'marks', { pin, sid, writing: $('#writing').value, speaking: $('#speaking').value, note: $('#note').value }); Object.assign(s, student); one(sid); $('#ok').textContent = `Saved. Level: ${s.report?.level || 'not ready yet'}`; $('#ok').scrollIntoView({ block: 'center' }); })(); };
    $('#del').onclick = guard(async () => { if (confirm(`Delete all answers from ${s.first} ${s.last}? This can't be undone.`)) { await api('DELETE', `student?pin=${pin}&sid=${sid}`); await results(pin); } });
    window.scrollTo(0, 0);
  }
  function csv() {
    const q = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    const rows = [['First name', 'Last name', 'Level', 'Likely range', 'Grammar and vocabulary', 'Reading', 'Listening', 'Writing', 'Speaking', 'Progress', 'Times left the page', 'Note'],
      ...data.students.map((s) => [s.first, s.last, s.report?.level, s.report?.range, sk(s, 'L'), sk(s, 'R'), sk(s, 'S'), s.marks.writing, s.marks.speaking, s.at, s.away, s.marks.note])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = `placement-${data.group.pin}.csv`; a.click();
  }
  if (code) { app.innerHTML = '<p>Loading</p>'; guard(groups)(); } else login('');
})();
