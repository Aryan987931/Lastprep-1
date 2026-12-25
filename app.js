const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
let db = { name: '', exams: [], active: 0 };
try { db = JSON.parse(localStorage.lastprep) || db; } catch {}
const save = () => { try { localStorage.lastprep = JSON.stringify(db); return true; } catch { alert('Storage is full. Use a smaller photo.'); return false; } };
const exam = () => db.exams[db.active] || db.exams[0];
const done = e => e.topics.filter(t => t.done);
const pct = e => e.topics.length ? Math.round(done(e).length / e.topics.length * 100) : 0;
const daysLeft = e => Math.ceil((new Date(e.date + 'T00:00') - new Date().setHours(0,0,0,0)) / 864e5);
const empty = (title, text, link = 'syllabus', label = 'Add your exam') =>
  `<div class="empty"><div class="wave" aria-hidden="true">${{ videos: '🎬', tracker: '✅', test: '🧠' }[location.hash.slice(1)] || '📚'}</div><h2>${title}</h2><p>${text}</p><a class="btn" href="#${link}">${label}</a></div>`;
const skeleton = '<div class="sk"></div><div class="sk"></div><div class="sk"></div>';
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const picker = () => db.exams.length > 1 ? `<label>Exam<select id="pick">${db.exams.map((e,i) => `<option value="${i}" ${e === exam() ? 'selected' : ''}>${esc(e.name)}</option>`).join('')}</select></label>` : '';

async function api(body) {
  const r = await fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({ error: 'Server not reachable. Deploy on Vercel as shown in the README.' }));
  if (!r.ok) throw new Error(data.error || 'Request failed. Try again.');
  return data;
}
async function load(out, button, body, show) {
  out.innerHTML = skeleton; button.disabled = true;
  try { await show(await api(body)); }
  catch (e) { out.innerHTML = `<div class="card">${esc(e.message)}</div>`; }
  button.disabled = false;
}
const shrink = file => new Promise((ok, no) => {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas'), k = Math.min(1, 1000 / img.width);
    c.width = img.width * k; c.height = img.height * k;
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(img.src); ok(c.toDataURL('image/jpeg', .7));
  };
  img.onerror = no; img.src = URL.createObjectURL(file);
});

const pages = {
  dashboard(v) {
    if (!db.exams.length) return v.innerHTML = empty(`Hi ${esc(db.name)}, let’s get you ready`, 'Add your exam to see your progress here.');
    v.innerHTML = `<div class="hero"><h1>Hi ${esc(db.name)} 👋</h1><p>Small steps today, better marks on exam day.</p></div><div class="grid">${db.exams.map(e => {
      const d = daysLeft(e), s = e.scores || [];
      return `<section class="card"><h2>🎯 ${esc(e.name)}</h2><div class="days">${d < 0 ? 'Done' : d}</div><p>${d < 0 ? 'Exam date has passed' : d === 0 ? 'Exam is today. All the best!' : 'days left'}</p>
      <progress max="100" value="${pct(e)}"></progress><p>${pct(e)}% complete (${done(e).length} of ${e.topics.length} topics)</p>
      <p>${s.length ? `Average test score: ${Math.round(s.reduce((a,b) => a+b) / s.length)}% over ${s.length} test(s)` : 'No tests taken yet'}</p></section>`;
    }).join('')}</div>`;
  },
  syllabus(v, fresh) {
    const e = fresh ? null : exam();
    v.innerHTML = `<h1>📚 ${e ? 'Edit exam' : 'Add exam'}</h1>${fresh ? '' : picker()}
    <form class="card" id="f"><label>Exam name<input name="name" required value="${esc(e?.name)}"></label>
    <label>Exam date<input name="date" type="date" required value="${esc(e?.date)}"></label>
    <label>Syllabus, one topic per line<textarea name="topics" rows="8" required>${esc(e?.topics.map(t => t.title).join('\n'))}</textarea></label>
    <label>Time table photo<input name="photo" type="file" accept="image/*"></label>
    ${e?.photo ? `<img src="${e.photo}" loading="lazy" alt="Exam time table"><label class="check"><input type="checkbox" name="remove">Remove this photo</label>` : ''}
    <button>💾 Save exam</button></form>
    ${e ? '<div class="row"><button class="ghost" id="new">Add another exam</button><button class="ghost" id="del">Delete exam</button></div>' : ''}`;
    $('#f').onsubmit = async ev => {
      ev.preventDefault();
      const f = ev.target.elements, file = f.photo.files[0];
      const titles = [...new Set(f.topics.value.split('\n').map(x => x.trim()).filter(Boolean))];
      if (!titles.length) return alert('Add at least one topic.');
      let photo = f.remove?.checked ? '' : e?.photo || '';
      if (file) try { photo = await shrink(file); } catch { return alert('That photo could not be read. Try a JPG or PNG.'); }
      const next = { name: f.name.value.trim(), date: f.date.value, photo, scores: e?.scores || [],
        topics: titles.map(title => ({ title, done: !!e?.topics.find(t => t.title === title)?.done })) };
      const old = JSON.stringify(db);
      if (e) db.exams[db.exams.indexOf(e)] = next; else db.active = db.exams.push(next) - 1;
      if (save()) location.hash = 'dashboard'; else db = JSON.parse(old);
    };
    if (e) {
      $('#new').onclick = () => pages.syllabus(v, true);
      $('#del').onclick = () => { if (confirm('Delete this exam and its progress?')) { db.exams.splice(db.exams.indexOf(e), 1); db.active = 0; save(); render(); } };
    }
  },
  videos(v) {
    const e = exam();
    if (!e) return v.innerHTML = empty('No syllabus yet', 'Add your syllabus and pick a topic to find videos.');
    v.innerHTML = `<h1>🎬 Video finder</h1>${picker()}<p>${esc(db.name)}, which topic should I find videos for?</p>
    <form id="f" class="row"><input id="q" required maxlength="100" placeholder="Search your topics"><button id="go">🔍 Find videos</button></form>
    <div class="chips" id="chips"></div><div id="out"></div>`;
    const chips = () => $('#chips') && ($('#chips').innerHTML = e.topics.filter(t => t.title.toLowerCase().includes($('#q').value.toLowerCase())).slice(0, 8)
      .map(t => `<button type="button" class="ghost">${esc(t.title)}</button>`).join(''));
    chips();
    $('#q').oninput = debounce(chips, 300);
    $('#chips').onclick = ev => { if (ev.target.matches('button')) { $('#q').value = ev.target.textContent; $('#f').requestSubmit(); } };
    $('#f').onsubmit = ev => {
      ev.preventDefault();
      const out = $('#out');
      load(out, $('#go'), { action: 'videos', q: $('#q').value.trim(), exam: e.name }, ({ videos }) => {
        out.innerHTML = videos.length ? `<div class="grid">${videos.map(x => `<a class="card video" target="_blank" rel="noopener" href="https://youtu.be/${esc(x.id)}">
          <img class="thumb" loading="lazy" width="320" height="180" src="${esc(x.thumb)}" alt=""><h3>${esc(x.title)}</h3><p>${esc(x.channel)}</p></a>`).join('')}</div>`
          : '<div class="empty">No videos from Indian channels found. Try a shorter topic name.</div>';
      });
    };
  },
  tracker(v) {
    const e = exam();
    if (!e) return v.innerHTML = empty('Nothing to track yet', 'Add your syllabus, then tick topics as you finish them.');
    v.innerHTML = `<h1>✅ Syllabus tracker</h1>${picker()}<div class="card"><progress id="p" max="100" value="${pct(e)}"></progress><p id="t">${pct(e)}% complete</p>
    ${e.topics.map((t,i) => `<label class="check"><input type="checkbox" data-i="${i}" ${t.done ? 'checked' : ''}>${esc(t.title)}</label>`).join('')}</div>`;
    v.querySelectorAll('[data-i]').forEach(c => c.onchange = () => {
      e.topics[c.dataset.i].done = c.checked; save();
      $('#p').value = pct(e); $('#t').textContent = pct(e) + '% complete';
    });
  },
  notes(v) {
    v.innerHTML = `<h1>📝 AI notes</h1><form id="f" class="card noprint"><label>YouTube video link<input id="url" type="url" required placeholder="https://youtu.be/..."></label>
    <label>Number of pages<input id="n" type="number" min="1" max="6" value="2" required></label><button id="go">✨ Make notes</button></form>
    <div id="out"><div class="empty">Paste a public video link above and your notes will appear here.</div></div>`;
    $('#f').onsubmit = ev => {
      ev.preventDefault();
      const out = $('#out');
      load(out, $('#go'), { action: 'notes', url: $('#url').value, pages: +$('#n').value, name: db.name }, async data => {
        out.innerHTML = data.pages.map(p => {
          const max = Math.max(1, ...(p.chart || []).map(c => +c.value || 0));
          return `<article class="card"><h2>${esc(p.title)}</h2><ul>${p.points.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
          ${p.diagram ? `<pre class="mermaid">${esc(p.diagram)}</pre>` : ''}
          ${(p.chart || []).map(c => `<div class="bar"><span>${esc(c.label)}</span><span><i style="width:${Math.max(0, +c.value || 0) / max * 100}%"></i></span><b>${esc(c.value)}</b></div>`).join('')}</article>`;
        }).join('') + '<button class="noprint" onclick="print()">Print or save as PDF</button>';
        try {
          const { default: m } = await import('https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.esm.min.mjs');
          m.initialize({ startOnLoad: false, securityLevel: 'strict', theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'default' });
          await m.run({ nodes: out.querySelectorAll('.mermaid'), suppressErrors: true });
        } catch {}
      });
    };
  },
  test(v) {
    const e = exam();
    if (!e || !done(e).length) return v.innerHTML = empty('No completed topics yet', 'Tick at least one topic in the tracker to unlock a recap test.', e ? 'tracker' : 'syllabus', e ? 'Open tracker' : 'Add your exam');
    v.innerHTML = `<h1>🧠 Recap test</h1>${picker()}<p>5 questions from your completed topics.</p><button id="go">▶️ Start test</button><div id="out"></div>`;
    $('#go').onclick = () => {
      const out = $('#out');
      load(out, $('#go'), { action: 'test', exam: e.name, topics: done(e).map(t => t.title).sort(() => Math.random() - .5).slice(0, 10), nonce: Date.now() }, ({ questions }) => {
        out.innerHTML = `<form id="quiz">${questions.map((q,i) => `<fieldset class="card"><legend>${i+1}. ${esc(q.q)}</legend>
          ${q.options.map((o,j) => `<label class="check"><input type="radio" name="q${i}" value="${j}" required>${esc(o)}</label>`).join('')}<p hidden></p></fieldset>`).join('')}<button>Check answers</button></form><h2 id="score"></h2>`;
        $('#quiz').onsubmit = ev => {
          ev.preventDefault();
          let right = 0;
          questions.forEach((q,i) => {
            const ok = +ev.target.elements['q'+i].value === q.answer; right += ok;
            const p = ev.target.querySelectorAll('p')[i]; p.hidden = false;
            p.textContent = `${ok ? 'Correct.' : 'Answer: ' + q.options[q.answer] + '.'} ${q.why}`;
          });
          ev.target.querySelector('button').disabled = true;
          const score = Math.round(right / questions.length * 100);
          (e.scores ||= []).push(score); save();
          $('#score').textContent = `${db.name}, you scored ${right}/${questions.length} (${score}%)`;
        };
      });
    };
  }
};

function render() {
  const key = Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'dashboard';
  const draw = () => {
    const v = document.createElement('div');
    $('#view').replaceChildren(v);
    pages[key](v);
    const p = $('#pick'); if (p) p.onchange = () => { db.active = +p.value; save(); render(); };
    document.querySelectorAll('nav a').forEach(a => a.hash === '#' + key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  };
  document.startViewTransition ? document.startViewTransition(draw) : draw();
}
function theme(t) {
  document.documentElement.dataset.theme = t;
  $('#theme').textContent = t === 'dark' ? '☀️' : '🌙';
  $('#theme').setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  try { localStorage.theme = t; } catch {}
}
let saved; try { saved = localStorage.theme; } catch {}
theme(saved || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('#theme').onclick = () => theme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
addEventListener('hashchange', render);
render();
if (!db.name) {
  const d = $('#login'); d.showModal();
  d.oncancel = e => e.preventDefault();
  d.querySelector('form').onsubmit = e => {
    const n = $('#name').value.trim();
    if (!n) return e.preventDefault();
    db.name = n; save(); render();
  };
}
