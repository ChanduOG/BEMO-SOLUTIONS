/* Clients answer questionnaires and sign documents (sign.html#TOKEN).
   Text from the database is only ever placed as text, except the document itself, which is
   shown in a frame that cannot run scripts. */
(function(){
'use strict';
const main = document.getElementById('main'), app = document.getElementById('app'), top_ = document.getElementById('top');
const T = location.hash.slice(1);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const $ = id => document.getElementById(id);
const when = (s, time) => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'}) + (time ? ' at ' + d.toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit', timeZoneName: 'short'}) : ''); };
let D, P;

async function rpc(fn, args){
  const r = await fetch(main.dataset.endpoint + fn, {method: 'POST', headers: {'Content-Type': 'application/json', apikey: main.dataset.key}, body: JSON.stringify(Object.assign({p_token: T}, args))});
  if(!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const OFFLINE = 'We could not reach our server. Check your internet connection and try again.';
function message(title, text, btn){
  app.innerHTML = `<div class="card msg" role="status"><h1>${esc(title)}</h1><p>${text}</p>${btn ? `<p style="margin-top:22px"><button class="btn" type="button" id="again">${btn}</button></p>` : ''}</div>`;
  if(btn) $('again').onclick = start;
}
const HELP = 'Please reply to the email we sent you, or write to <a href="mailto:emekamokotjo@bemosolutions.co.za">emekamokotjo@bemosolutions.co.za</a>, and we will send you a new link.';

async function start(){
  if(T.length !== 64) return message('This link is not complete', 'Open it again from the email, or copy the whole link. ' + HELP);
  try { D = await rpc('cds_online_open'); } catch(e){ return message('We could not open your document', OFFLINE, 'Try again'); }
  if(D.status === 'busy') return message('We are a little busy', 'Please wait a minute and try again.', 'Try again');
  if(D.status === 'expired') return message('This link has expired', HELP);
  if(D.status === 'cancelled') return message('This link is no longer in use', 'A newer link may already be in your inbox. ' + HELP);
  if(D.status !== 'open' && D.status !== 'done') return message('This link is not valid', HELP);
  P = D.payload || {};
  document.title = D.title + ' | BEMO-SOLUTIONS';
  if(D.status === 'done') return D.kind === 'form' ? formDone() : signed();
  if(D.kind === 'form') form(); else sign();
}

/* ------------------------------------------------ QUESTIONNAIRE */
function control(f, v){
  const id = 'q-' + f.k, a = `id="${esc(id)}" data-k="${esc(f.k)}"${f.h ? ` aria-describedby="${esc(id)}-h"` : ''}`;
  if(f.t === 'select') return `<select ${a}><option value="">Choose</option>${(f.o || []).map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  if(f.t === 'area' || f.t === 'list') return `<textarea ${a} maxlength="6000">${esc(v)}</textarea>`;
  if(f.t === 'date') return `<input type="date" ${a} value="${esc(v)}">`;
  return `<input type="text" ${a} maxlength="6000" value="${esc(v)}">`;
}
const person = () => `<div class="two"><div class="f"><label for="name">Your full name</label><input type="text" id="name" maxlength="120" autocomplete="name" value="${esc(P.signer || D.name)}"></div>
  <div class="f"><label for="title">Your job title</label><input type="text" id="title" maxlength="120" autocomplete="organization-title" value="${esc(P.signerTitle)}"></div></div>`;
let dirty = {}, timer, saving = false;
function form(){
  const ans = D.answers || {}, qs = P.groups.flatMap(g => g.f);
  top_.className = 'saved'; top_.setAttribute('role', 'status');
  app.innerHTML = `<h1>${esc(D.title)}</h1><p class="lead">${esc(P.intro || 'Please answer what you can. If you are unsure about a question, leave it and we will go through it together.')} Your answers save as you type, so you can stop and come back with the same link until ${when(D.expires)}.</p>
    <div class="bar" aria-hidden="true"><i id="bar"></i></div>
    ${P.groups.map(g => `<section class="card"><h2>${esc(g.g)}</h2>${g.f.map(f => `<div class="f"><label for="q-${esc(f.k)}">${esc(f.l)}</label>${f.h ? `<span class="hint" id="q-${esc(f.k)}-h">${esc(f.h)}</span>` : ''}${control(f, ans[f.k] || '')}</div>`).join('')}</section>`).join('')}
    <section class="card"><h2>Send your answers</h2>${person()}
      <label class="tick"><input type="checkbox" id="agree"><span>These answers are correct to the best of my knowledge. I understand that BEMO-SOLUTIONS uses them to prepare for, quote and deliver our work, as explained in its <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>
      <div id="left"></div><button class="btn" type="button" id="go">Send my answers</button><p class="err" id="err" role="alert" hidden></p></section>`;
  const bar = () => { $('bar').style.width = Math.round(qs.filter(f => $('q-' + f.k).value.trim()).length / (qs.length || 1) * 100) + '%'; };
  bar();
  app.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.k; if(!k) return; dirty[k] = e.target.value; bar(); top_.textContent = 'Saving…'; clearTimeout(timer); timer = setTimeout(save, 1500); });
  window.addEventListener('beforeunload', e => { if(Object.keys(dirty).length){ e.preventDefault(); e.returnValue = ''; } });
  let warned = false;
  $('go').onclick = async () => {
    const empty = qs.filter(f => !$('q-' + f.k).value.trim());
    if(empty.length && !warned){ warned = true; $('left').innerHTML = `<div class="note"><b>You left ${empty.length} question${empty.length === 1 ? '' : 's'} blank:</b> ${empty.slice(0, 5).map(f => esc(f.l)).join('; ')}${empty.length > 5 ? ` and ${empty.length - 5} more` : ''}. You can fill them in now, or press the button again to send it as it is.</div>`; $('go').textContent = 'Send anyway'; return; }
    const all = {}; qs.forEach(f => all[f.k] = $('q-' + f.k).value);
    clearTimeout(timer);
    if(await submit({answers: all}, $('go'))){ dirty = {}; top_.textContent = ''; formDone(); }
  };
}
async function save(){
  if(saving || !Object.keys(dirty).length) return;
  saving = true; const part = dirty; dirty = {};
  try { const r = await rpc('cds_online_save', {p_answers: part}); if(!r.ok) throw new Error(r.error); if(!Object.keys(dirty).length) top_.textContent = 'Saved'; }
  catch(e){ dirty = Object.assign(part, dirty); top_.textContent = 'Not saved yet'; timer = setTimeout(save, 8000); }
  saving = false; if(Object.keys(dirty).length){ clearTimeout(timer); timer = setTimeout(save, 1500); }
}
function formDone(){ message('Thank you. We have your answers.', 'We will read them and come back to you. You do not need to do anything else.'); window.scrollTo(0, 0); }

async function submit(extra, btn){
  const err = $('err'), label = btn.textContent; err.hidden = true;
  const fail = (t, el) => { err.textContent = t; err.hidden = false; btn.disabled = false; btn.textContent = label; if(el) el.focus(); return false; };
  if($('name').value.trim().length < 2) return fail('Please enter your full name.', $('name'));
  if(!$('agree').checked) return fail('Please tick the box to confirm.', $('agree'));
  btn.disabled = true; btn.textContent = 'Sending…';
  try {
    const r = await rpc('cds_online_submit', {p: Object.assign({name: $('name').value, title: $('title').value, agree: true, hash: D.hash}, extra)});
    return r.ok ? true : fail(r.error);
  } catch(e){ return fail(OFFLINE); }
}

/* ------------------------------------------------ THE DOCUMENT, in a frame without scripts */
const stamp = r => `<div class="cd-rec"><b>Signature record</b><br>Signed for ${esc(P.client)} by <b>${esc(r.name)}</b>${r.title ? ', ' + esc(r.title) : ''} on ${when(r.at, true)}. Email address confirmed with a code: ${esc(r.email)}. IP address: ${esc(r.ip || 'not available')}.${r.ours ? `<br>Signed for ${esc(P.company)} by <b>${esc(r.ours.name)}</b>${r.ours.title ? ', ' + esc(r.ours.title) : ''} on ${when(r.ours.at, true)}.` : D.both ? `<br>Waiting for the signature of ${esc(P.company)}.` : ''}<br>Document ${esc(D.doc)}, version ${esc(D.v)}. Fingerprint (SHA-256): <span style="overflow-wrap:anywhere">${esc(D.hash)}</span></div>`;
function put(doc, key, name, title, path, at){
  const set = (k, v) => doc.querySelectorAll(`[data-sg="${key}-${k}"]`).forEach(e => { e.textContent = v || ''; });
  set('name', name); set('title', title); set('date', when(at));
  doc.querySelectorAll(`[data-sg="${key}-sig"]`).forEach(e => { e.textContent = ''; if(path) e.append(drawing(doc, path)); else { e.textContent = name; e.style.cssText = 'font:italic 600 21px Fraunces,Georgia,serif'; } });
}
function drawing(doc, path){ // strokes are stored on a 600 x 170 sheet
  const NS = 'http://www.w3.org/2000/svg', s = doc.createElementNS(NS, 'svg'), p = doc.createElementNS(NS, 'path');
  s.setAttribute('viewBox', '0 0 600 170'); s.setAttribute('height', '46'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Signature'); s.style.maxWidth = '100%';
  p.setAttribute('d', /^[ML0-9 .]*$/.test(path) ? path : ''); p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#0B1220'); p.setAttribute('stroke-width', '4'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
  s.append(p); return s;
}
function frame(result){
  const f = document.createElement('iframe'); f.title = D.title; f.setAttribute('sandbox', 'allow-same-origin allow-modals');
  const fonts = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Urbanist:wght@400;500;600;700;800&display=swap">';
  f.srcdoc = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(D.doc + ' ' + D.title)}</title>${fonts}<style>*{box-sizing:border-box;margin:0}html,body{background:#fff}body{font-family:Urbanist,system-ui,sans-serif}${String(P.css || '').replace(/<\//g, '<\\/')}.doc.cdoc{box-shadow:none;border:0;border-radius:0;margin:0 auto;max-width:860px;padding:0}@page{margin:12mm}@media print{*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>${P.html || ''}</body></html>`;
  const fit = () => { const d = f.contentDocument; if(d && d.body) f.style.height = Math.max(420, d.body.scrollHeight + 2) + 'px'; };
  f.onload = () => { const d = f.contentDocument;
    if(result){ put(d, 'c', result.name, result.title, result.path, result.at); if(result.ours) put(d, 'o', result.ours.name, result.ours.title, result.ours.path, result.ours.at);
      const b = d.querySelector('.cd-body'); if(b) b.insertAdjacentHTML('beforeend', stamp(result)); }
    fit(); if(d.fonts) d.fonts.ready.then(fit); new ResizeObserver(fit).observe(f.parentNode); };
  return f;
}

/* ------------------------------------------------ SIGN */
function sign(){
  app.innerHTML = `<h1>${esc(D.title)}</h1><p class="lead">${esc(P.company)} prepared this for ${esc(P.client)}. Read it below, then sign at the end. You can do this until ${when(D.expires)}.</p><div id="doc"></div>
    <section class="card" id="sign"><h2>Sign this document</h2>${person()}
      <div class="f"><span class="lab" id="sl">Your signature</span><div class="seg" role="group" aria-labelledby="sl"><button type="button" id="m-draw" aria-pressed="true">Draw it</button><button type="button" id="m-type" aria-pressed="false">Use my typed name</button></div>
        <div class="pad" id="pad"><canvas id="cv" aria-label="Draw your signature here"></canvas><div class="typed" id="typed" hidden></div><button class="btn sec sm" type="button" id="clear">Clear</button></div></div>
      <label class="tick"><input type="checkbox" id="agree"><span>I have read this document and agree to it. I am allowed to sign for ${esc(P.client)}, and I agree to sign it electronically.</span></label>
      <div id="ask"><button class="btn" type="button" id="send">Email me a signing code</button><p class="hint" style="margin:10px 0 0">We send it to ${esc(D.email)} to confirm that it is you.</p></div>
      <div class="step" id="step" hidden><div class="f"><label for="code">The 6-digit code we emailed you</label><span class="hint">Sent to ${esc(D.email)}. It works for 15 minutes. Check your spam folder too.</span><input type="text" id="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7"></div>
        <div class="row"><button class="btn" type="button" id="go">Sign document</button><button class="btn sec" type="button" id="resend">Send a new code</button></div></div>
      <p class="err" id="err" role="alert" hidden></p></section>`;
  top_.innerHTML = '<a class="btn sm" href="#sign" id="jump">Go to signing</a>';
  $('jump').onclick = e => { e.preventDefault(); $('sign').scrollIntoView(); $('name').focus({preventScroll: true}); }; // keep the secret link in the address bar
  $('doc').append(frame());
  const pad = padOn($('cv')); let typed = false;
  const mode = t => { typed = t; $('m-draw').setAttribute('aria-pressed', String(!t)); $('m-type').setAttribute('aria-pressed', String(t)); $('cv').hidden = t; $('typed').hidden = !t; $('clear').hidden = t; $('typed').textContent = $('name').value; };
  $('m-draw').onclick = () => mode(false); $('m-type').onclick = () => mode(true); $('clear').onclick = pad.clear; $('name').addEventListener('input', () => { $('typed').textContent = $('name').value; });
  const err = $('err'), say = (t, el) => { err.textContent = t; err.hidden = false; if(el) el.focus(); };
  const ready = () => { err.hidden = true; if($('name').value.trim().length < 2) return say('Please enter your full name.', $('name')), false; if(!typed && !pad.path()) return say('Please draw your signature in the box, or use your typed name.', $('m-type')), false; if(!$('agree').checked) return say('Please tick the box to confirm.', $('agree')), false; return true; };
  const code = async btn => { if(!ready()) return; const l = btn.textContent; btn.disabled = true; btn.textContent = 'Sending…';
    try { const r = await rpc('cds_online_code'); if(r.ok){ $('ask').hidden = true; $('step').hidden = false; $('code').value = ''; $('code').focus(); } else say(r.error); } catch(e){ say(OFFLINE); } btn.disabled = false; btn.textContent = l; };
  $('send').onclick = e => code(e.currentTarget); $('resend').onclick = e => code(e.currentTarget);
  const go = async () => { if(!ready()) return; if($('code').value.replace(/\D/g, '').length !== 6) return say('Enter the 6-digit code from the email.', $('code'));
    if(await submit({code: $('code').value, path: typed ? '' : pad.path(), typed}, $('go'))){ await start(); window.scrollTo(0, 0); } };
  $('go').onclick = go; $('code').addEventListener('keydown', e => { if(e.key === 'Enter') go(); });
}
function signed(){
  const r = D.result; top_.textContent = '';
  app.innerHTML = `<h1>${D.both && !r.ours ? 'Thank you, you have signed' : 'Signed and complete'}</h1><p class="lead">${D.both && !r.ours ? `${esc(P.company)} will sign next. We will email you, and this link will then show both signatures.` : `Please save a copy of the ${esc(D.title)} for your records.`} This link works for 90 days after signing.</p><p style="margin-bottom:20px"><button class="btn" type="button" id="pdf">Save as PDF or print</button></p><div id="doc"></div>`;
  const f = frame(r); $('doc').append(f); $('pdf').onclick = () => { f.contentWindow.focus(); f.contentWindow.print(); };
}

/* signature pad: strokes kept as numbers on a 600 x 170 sheet, so it stays sharp and small */
function padOn(cv){
  const W = 600, H = 170; let strokes = [], cur = null; const x = cv.getContext('2d');
  const paint = () => { const r = cv.getBoundingClientRect(), k = window.devicePixelRatio || 1; if(!r.width) return; cv.width = r.width * k; cv.height = r.height * k; const s = Math.min(cv.width / W, cv.height / H), ox = (cv.width - W * s) / 2, oy = (cv.height - H * s) / 2; x.setTransform(s, 0, 0, s, ox, oy); x.lineWidth = 3.4; x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#0B1220';
    strokes.forEach(p => { x.beginPath(); p.forEach((q, i) => i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1])); if(p.length === 1) x.lineTo(p[0][0] + .1, p[0][1]); x.stroke(); }); };
  const at = e => { const r = cv.getBoundingClientRect(), s = Math.min(r.width / W, r.height / H); const c = (v, m) => Math.round(Math.min(m, Math.max(0, v)) * 10) / 10; return [c((e.clientX - r.left - (r.width - W * s) / 2) / s, W), c((e.clientY - r.top - (r.height - H * s) / 2) / s, H)]; };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); cur = [at(e)]; strokes.push(cur); paint(); e.preventDefault(); });
  cv.addEventListener('pointermove', e => { if(!cur) return; const p = at(e), l = cur[cur.length - 1]; if(Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.2 && strokes.reduce((n, s) => n + s.length, 0) < 4000){ cur.push(p); paint(); } });
  ['pointerup', 'pointercancel'].forEach(n => cv.addEventListener(n, () => { cur = null; }));
  new ResizeObserver(paint).observe(cv);
  return {clear: () => { strokes = []; paint(); }, path: () => strokes.reduce((n, s) => n + s.length, 0) < 6 ? '' : strokes.map(p => 'M' + p.map(q => q.join(' ')).join('L')).join('')};
}
start();
})();
