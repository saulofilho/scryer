import { VS, GEN_NAMES, genFS, MEDIA_FS, FEEDBACK_FS, PRESENT_FS } from './shaders.js';
import { AudioIn } from './audio.js';
import { PARAMS, GROUPS, MOD_SOURCES, LFO_SHAPES, Mods } from './params.js';
import { LOOKS } from './looks.js';

const W = 1280, H = 720;
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const msg = (t) => { $('#msg').textContent = t; };

// ---------------------------------------------------------------- GL
const canvas = $('#out');
canvas.width = W;
canvas.height = H;
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false });
if (!gl) {
  $('#hint').textContent = 'WebGL2 is not available in this browser.';
  throw new Error('WebGL2 unavailable');
}
const floatOK = !!gl.getExtension('EXT_color_buffer_float');

function compile(type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}
const vs = compile(gl.VERTEX_SHADER, VS);

function program(fs) {
  const p = gl.createProgram();
  gl.attachShader(p, vs);
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const cache = {};
  const u = (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n)));
  return {
    use() { gl.useProgram(p); return this; },
    f(n, v) { gl.uniform1f(u(n), v); return this; },
    i(n, v) { gl.uniform1i(u(n), v); return this; },
    v2(n, a, b) { gl.uniform2f(u(n), a, b); return this; },
  };
}

function newTex(w, h, float, wrap = gl.MIRRORED_REPEAT) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (w) {
    gl.texImage2D(gl.TEXTURE_2D, 0, float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA,
      float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return t;
}
function target(float) {
  const tex = newTex(W, H, float);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.clearColor(0, 0, 0, 1);
  gl.clear(gl.COLOR_BUFFER_BIT);
  return { tex, fbo };
}
const bindTex = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

const gens = Object.fromEntries(GEN_NAMES.map((n) => [n, program(genFS(n))]));
const mediaProg = program(MEDIA_FS);
const feedbackProg = program(FEEDBACK_FS);
const presentProg = program(PRESENT_FS);

const fb = [target(floatOK), target(floatOK)];
let fbIndex = 0;

// Spectrum (row 0) and waveform (row 1) as a 512×2 texture.
const audioTex = newTex(0, 0, false, gl.CLAMP_TO_EDGE);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 512, 2, 0, gl.RED, gl.UNSIGNED_BYTE, null);
const audioBuf = new Uint8Array(1024);

// ---------------------------------------------------------------- state
const audio = new AudioIn();
const mods = new Mods();
const selects = { blend: 'mix', mirror: 'off', lfo1shape: 'sine', lfo2shape: 'tri' };
const SELECT_DEFS = {
  mirror: { label: 'Mirror', group: 'out', options: ['off', 'mirror x', 'mirror xy', 'kaleido 6', 'kaleido 8'] },
  blend: { label: 'Blend', group: 'mix', options: ['mix', 'add', 'lighten', 'difference'] },
  lfo1shape: { label: 'LFO 1 shape', group: 'lfo', options: LFO_SHAPES },
  lfo2shape: { label: 'LFO 2 shape', group: 'lfo', options: LFO_SHAPES },
};

const library = []; // { name, el, tex, aspect, frame }
let camIndex = -1;
const channels = [
  { id: 'A', sel: 'gen:goo', phase: 0, t: target(false), selEl: $('#srcA') },
  { id: 'B', sel: 'gen:spectrum', phase: 0, t: target(false), selEl: $('#srcB') },
];

// ---------------------------------------------------------------- panel
const panel = $('#panel');
const rows = {};
const selEls = {};
let learning = false;
let learnId = null;

for (const [gid, gname] of GROUPS) {
  const sec = document.createElement('section');
  sec.innerHTML = `<h3>${gname}</h3>`;
  panel.append(sec);
  for (const p of PARAMS.filter((p) => p.group === gid)) {
    const row = document.createElement('div');
    row.className = 'row';
    row.innerHTML = `<span class="name">${p.label}</span>
      <div class="slider"><input type="range" class="base" min="${p.min}" max="${p.max}" step="0.001"><i class="mark"></i></div>
      <select class="src" title="modulation source">${MOD_SOURCES.map((s) => `<option value="${s}">${s === 'none' ? '—' : s}</option>`).join('')}</select>
      <input type="range" class="amt" min="-1" max="1" step="0.01" title="modulation amount (double-click resets)">`;
    const st = mods.state[p.id];
    const r = { row, p, base: row.querySelector('.base'), src: row.querySelector('.src'), amt: row.querySelector('.amt'), mark: row.querySelector('.mark') };
    r.base.oninput = () => { st.base = +r.base.value; };
    r.base.ondblclick = () => { st.base = p.def; r.base.value = p.def; };
    r.src.onchange = () => { st.src = r.src.value; if (st.src !== 'none' && st.amt === 0) { st.amt = 0.3; r.amt.value = 0.3; } row.classList.toggle('modded', st.src !== 'none'); };
    r.amt.oninput = () => { st.amt = +r.amt.value; };
    r.amt.ondblclick = () => { st.amt = 0; r.amt.value = 0; };
    row.addEventListener('pointerdown', (e) => {
      if (!learning) return;
      e.preventDefault();
      document.querySelectorAll('.row.learn-target').forEach((x) => x.classList.remove('learn-target'));
      learnId = p.id;
      row.classList.add('learn-target');
      msg(`Move a knob to map it to ${p.label}`);
    }, true);
    rows[p.id] = r;
    sec.append(row);
  }
  for (const [id, d] of Object.entries(SELECT_DEFS).filter(([, d]) => d.group === gid)) {
    const row = document.createElement('div');
    row.className = 'row sel';
    row.innerHTML = `<span class="name">${d.label}</span><select>${d.options.map((o) => `<option>${o}</option>`).join('')}</select>`;
    const s = row.querySelector('select');
    s.onchange = () => { selects[id] = s.value; };
    selEls[id] = s;
    sec.append(row);
  }
}

function syncUI() {
  for (const id in rows) {
    const r = rows[id], st = mods.state[id];
    r.base.value = st.base;
    r.src.value = st.src;
    r.amt.value = st.amt;
    r.row.classList.toggle('modded', st.src !== 'none');
  }
  for (const id in selEls) selEls[id].value = selects[id];
}
syncUI();

// ---------------------------------------------------------------- meters
const METERS = ['bass', 'mid', 'high', 'level', 'lfo1', 'lfo2'];
$('#meters').innerHTML = METERS.map((m) => `<div class="m"><span>${m}</span><b><i data-m="${m}"></i></b></div>`).join('');
const meterEls = Object.fromEntries(METERS.map((m) => [m, document.querySelector(`[data-m="${m}"]`)]));

// ---------------------------------------------------------------- sources
function fillSourceSelect(ch) {
  ch.selEl.innerHTML =
    `<optgroup label="Generators">${GEN_NAMES.map((n) => `<option value="gen:${n}">${n}</option>`).join('')}</optgroup>` +
    `<optgroup label="Inputs"><option value="cam">webcam</option><option value="file">load file…</option></optgroup>` +
    (library.length ? `<optgroup label="Library">${library.map((it, i) => `<option value="lib:${i}">${esc(it.name)}</option>`).join('')}</optgroup>` : '');
  ch.selEl.value = ch.sel;
}
const refreshSources = () => channels.forEach(fillSourceSelect);
const setChannel = (ch, v) => { ch.sel = v; refreshSources(); };
const addLibrary = (item) => { library.push(item); refreshSources(); return library.length - 1; };

function loadMedia(file) {
  const url = URL.createObjectURL(file);
  let el;
  if (file.type.startsWith('video/')) {
    el = document.createElement('video');
    Object.assign(el, { src: url, muted: true, loop: true, playsInline: true });
    el.play().catch(() => {});
  } else if (file.type.startsWith('image/')) {
    el = new Image();
    el.src = url;
  } else return -1;
  return addLibrary({ name: file.name, el });
}

async function webcam() {
  if (camIndex >= 0) return camIndex;
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
  const el = document.createElement('video');
  Object.assign(el, { muted: true, playsInline: true, srcObject: stream });
  await el.play();
  camIndex = addLibrary({ name: 'webcam', el });
  return camIndex;
}

let pendingChannel = channels[0];
const fileIn = $('#fileIn');
fileIn.onchange = () => {
  const f = fileIn.files[0];
  fileIn.value = '';
  if (!f) return;
  const i = loadMedia(f);
  if (i >= 0) setChannel(pendingChannel, `lib:${i}`);
};
for (const ch of channels) {
  ch.selEl.onchange = async () => {
    const v = ch.selEl.value;
    if (v === 'file') { ch.selEl.value = ch.sel; pendingChannel = ch; fileIn.click(); return; }
    if (v === 'cam') {
      ch.selEl.value = ch.sel;
      try { setChannel(ch, `lib:${await webcam()}`); } catch (e) { msg(`Webcam: ${e.message}`); }
      return;
    }
    setChannel(ch, v);
  };
}
refreshSources();

// Drop a file on the picture: audio goes to the analyser, video/image to the
// channel that is currently faded in.
const screen = $('.screen');
screen.addEventListener('dragover', (e) => { e.preventDefault(); screen.classList.add('drop'); });
screen.addEventListener('dragleave', () => screen.classList.remove('drop'));
screen.addEventListener('drop', async (e) => {
  e.preventDefault();
  screen.classList.remove('drop');
  const f = e.dataTransfer.files[0];
  if (!f) return;
  if (f.type.startsWith('audio/')) return startAudio(() => audio.file(f));
  const i = loadMedia(f);
  if (i >= 0) setChannel(channels[mods.state.xfade.base < 0.5 ? 0 : 1], `lib:${i}`);
});

function uploadMedia(item, frame) {
  const el = item.el;
  let w, h;
  if (el instanceof HTMLVideoElement) {
    if (el.readyState < 2 || !el.videoWidth) return false;
    w = el.videoWidth; h = el.videoHeight;
  } else {
    if (!el.complete || !el.naturalWidth) return false;
    w = el.naturalWidth; h = el.naturalHeight;
    if (item.tex) return true; // still images upload once
  }
  if (!item.tex) item.tex = newTex(0, 0, false, gl.CLAMP_TO_EDGE);
  item.aspect = w / h;
  if (item.frame === frame) return true; // both channels on the same clip
  item.frame = frame;
  gl.bindTexture(gl.TEXTURE_2D, item.tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el);
  return true;
}

// ---------------------------------------------------------------- audio UI
async function startAudio(fn) {
  try {
    await fn();
    $('#astatus').textContent = audio.label;
    $('#hint').hidden = true;
  } catch (e) {
    msg(`Audio: ${e.message}`);
  }
}
$('#mic').onclick = () => startAudio(() => audio.mic());
$('#afile').onclick = () => $('#audioIn').click();
$('#audioIn').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) startAudio(() => audio.file(f)); };
$('#aoff').onclick = () => { audio.stop(); $('#astatus').textContent = 'off'; };

// ---------------------------------------------------------------- record / resample
let rec = null;
let clipCount = 0;
function toggleRec() {
  if (rec) { rec.stop(); return; }
  const stream = canvas.captureStream(30);
  audio.tracks().forEach((t) => stream.addTrack(t));
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']
    .find((m) => MediaRecorder.isTypeSupported(m));
  const chunks = [];
  rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 12e6 });
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    stream.getVideoTracks().forEach((t) => t.stop());
    addClip(new Blob(chunks, { type: mime }), mime);
    rec = null;
    $('#rec').classList.remove('on');
  };
  rec.start(250);
  $('#rec').classList.add('on');
}

function addClip(blob, mime) {
  const url = URL.createObjectURL(blob);
  const name = `clip-${String(++clipCount).padStart(2, '0')}`;
  const el = document.createElement('video');
  Object.assign(el, { src: url, muted: true, loop: true, playsInline: true });
  el.addEventListener('ended', () => { el.currentTime = 0; el.play(); });
  el.play().catch(() => {});
  const i = addLibrary({ name, el });
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';
  const li = document.createElement('li');
  li.innerHTML = `<span>${name}</span><button data-ch="0">→ A</button><button data-ch="1">→ B</button><a href="${url}" download="scryer-${name}.${ext}">save</a>`;
  li.querySelectorAll('button').forEach((b) => { b.onclick = () => setChannel(channels[+b.dataset.ch], `lib:${i}`); });
  $('#clips').append(li);
}
$('#rec').onclick = toggleRec;

// ---------------------------------------------------------------- output window, fullscreen
function openOutput() {
  const w = window.open('output.html', 'scryer-output', 'popup,width=960,height=540');
  if (!w) { msg('The browser blocked the popup.'); return; }
  const attach = () => {
    const v = w.document.getElementById('v');
    if (!v) { setTimeout(attach, 100); return; }
    v.srcObject = canvas.captureStream(60);
    v.play().catch(() => {});
  };
  if (w.document.readyState === 'complete' && w.location.href !== 'about:blank') attach();
  else w.addEventListener('load', attach);
}
$('#outwin').onclick = openOutput;
const fullscreen = () => canvas.requestFullscreen?.();
$('#fs').onclick = fullscreen;

// ---------------------------------------------------------------- MIDI
const MIDI_KEY = 'scryer.midi.v1';
const midiMap = JSON.parse(localStorage.getItem(MIDI_KEY) || '{}');
const showMidiLabels = () => {
  for (const id in rows) delete rows[id].row.dataset.cc;
  for (const [k, id] of Object.entries(midiMap)) if (rows[id]) rows[id].row.dataset.cc = `cc${k.split('/')[1]}`;
};
showMidiLabels();

function onMidi(e) {
  const [s, d1, d2] = e.data;
  if ((s & 0xf0) !== 0xb0) return;
  const key = `${s & 15}/${d1}`;
  if (learning && learnId) {
    for (const k in midiMap) if (midiMap[k] === learnId) delete midiMap[k];
    midiMap[key] = learnId;
    localStorage.setItem(MIDI_KEY, JSON.stringify(midiMap));
    rows[learnId].row.classList.remove('learn-target');
    msg(`${rows[learnId].p.label} ← CC ${d1}`);
    learnId = null;
    showMidiLabels();
  }
  const id = midiMap[key];
  if (id && rows[id]) {
    const p = rows[id].p;
    mods.state[id].base = p.min + (d2 / 127) * (p.max - p.min);
    rows[id].base.value = mods.state[id].base;
  }
}
$('#midi').onclick = async () => {
  try {
    const acc = await navigator.requestMIDIAccess();
    const hook = () => {
      let n = 0;
      acc.inputs.forEach((inp) => { inp.onmidimessage = onMidi; n++; });
      msg(`MIDI: ${n} input${n === 1 ? '' : 's'}`);
    };
    hook();
    acc.onstatechange = hook;
    $('#learn').disabled = false;
  } catch (e) {
    msg(`MIDI unavailable: ${e.message}`);
  }
};
$('#learn').onclick = () => {
  learning = !learning;
  learnId = null;
  $('#learn').classList.toggle('on', learning);
  document.body.classList.toggle('learning', learning);
  document.querySelectorAll('.row.learn-target').forEach((r) => r.classList.remove('learn-target'));
  msg(learning ? 'Learn: click a row, then move a knob' : '');
};

// ---------------------------------------------------------------- slots, random, clear
const SLOT_KEY = 'scryer.slots.v1';
const slots = JSON.parse(localStorage.getItem(SLOT_KEY) || '[null,null,null,null]');
const slotBtns = [...document.querySelectorAll('.slot')];
const paintSlots = () => slotBtns.forEach((b, i) => b.classList.toggle('full', !!slots[i]));
paintSlots();

const snapshot = () => ({
  mods: structuredClone(mods.state),
  selects: { ...selects },
  gens: channels.map((c) => (c.sel.startsWith('gen:') ? c.sel : null)),
});
function restore(s) {
  for (const id in s.mods) if (mods.state[id]) Object.assign(mods.state[id], s.mods[id]);
  Object.assign(selects, s.selects);
  s.gens?.forEach((g, i) => { if (g) channels[i].sel = g; });
  syncUI();
  refreshSources();
}
function useSlot(i, save) {
  if (save) {
    slots[i] = snapshot();
    localStorage.setItem(SLOT_KEY, JSON.stringify(slots));
    paintSlots();
    msg(`Saved slot ${i + 1}`);
  } else if (slots[i]) {
    restore(slots[i]);
    msg(`Slot ${i + 1}`);
  }
}
slotBtns.forEach((b, i) => { b.onclick = (e) => useSlot(i, e.shiftKey); });

function randomize() {
  for (const p of PARAMS) {
    if (p.group === 'A' || p.group === 'B' || p.id === 'xfade') continue;
    const st = mods.state[p.id];
    st.base = p.min + Math.random() * (p.max - p.min);
    if (p.id === 'feedback') st.base = 0.6 + Math.random() * 0.38;
    if (p.id === 'inject') st.base = 0.08 + Math.random() * 0.4;
    if (p.id === 'key') st.base = Math.random() < 0.6 ? 0 : Math.random() * 0.5;
    if (p.id === 'tear') st.base = Math.random() < 0.6 ? 0 : Math.random();
    if (p.id === 'desync') st.base = Math.random() < 0.75 ? 0 : Math.random() * 0.6;
    st.src = Math.random() < 0.35 ? pick(MOD_SOURCES.slice(1)) : 'none';
    st.amt = st.src === 'none' ? 0 : (Math.random() * 2 - 1) * 0.5;
  }
  selects.blend = pick(SELECT_DEFS.blend.options);
  selects.mirror = Math.random() < 0.5 ? 'off' : pick(SELECT_DEFS.mirror.options);
  syncUI();
}
function clearLoop() {
  for (const t of fb) { gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); gl.clear(gl.COLOR_BUFFER_BIT); }
}
$('#rand').onclick = randomize;

// Looks: reset to defaults, then apply the look's values.
const lookSel = $('#look');
lookSel.innerHTML = `<option value="">look…</option>${Object.keys(LOOKS).map((k) => `<option>${k}</option>`).join('')}`;
function applyLook(name) {
  const L = LOOKS[name];
  if (!L) return;
  for (const p of PARAMS) Object.assign(mods.state[p.id], { base: p.def, src: 'none', amt: 0 });
  for (const [id, val] of Object.entries(L.params)) {
    const [base, src = 'none', amt = 0] = Array.isArray(val) ? val : [val];
    Object.assign(mods.state[id], { base, src, amt });
  }
  Object.assign(selects, L.selects);
  L.gens.forEach((g, i) => { channels[i].sel = `gen:${g}`; });
  syncUI();
  refreshSources();
  clearLoop();
  msg(L.note);
}
lookSel.onchange = () => applyLook(lookSel.value);

// ?look=moving-inward opens with that look applied.
const startLook = new URLSearchParams(location.search).get('look')?.replace(/-/g, ' ');
if (startLook && LOOKS[startLook]) { lookSel.value = startLook; applyLook(startLook); }
$('#clear').onclick = clearLoop;

// ---------------------------------------------------------------- keys
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.target.tagName === 'SELECT') return;
  const d = /^Digit([1-4])$/.exec(e.code);
  if (d) { useSlot(+d[1] - 1, e.shiftKey); return; }
  const k = e.key.toLowerCase();
  if (k === 'r') toggleRec();
  else if (k === 'x') clearLoop();
  else if (k === 'f') fullscreen();
  else if (k === 'o') openOutput();
  else if (k === 'z') randomize();
});

// ---------------------------------------------------------------- render
const BLEND = { mix: 0, add: 1, lighten: 2, difference: 3 };
const MIRROR = { off: 0, 'mirror x': 1, 'mirror xy': 2, 'kaleido 6': 3, 'kaleido 8': 4 };
let last = performance.now();
let frame = 0;
let fpsT = 0, fpsN = 0;
let clock = 0;

function renderChannel(ch, v) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, ch.t.fbo);
  const b = audio.bands;
  let prog;
  if (ch.sel.startsWith('gen:')) {
    prog = gens[ch.sel.slice(4)].use();
  } else {
    const item = library[+ch.sel.slice(4)];
    if (!item || !uploadMedia(item, frame)) { gl.clear(gl.COLOR_BUFFER_BIT); return; }
    prog = mediaProg.use();
    bindTex(1, item.tex);
    prog.i('uTex', 1).f('uAspect', item.aspect);
  }
  bindTex(0, audioTex);
  prog.i('uAudio', 0).v2('uRes', W, H)
    .f('uTime', ch.phase).f('uScale', v[`scale${ch.id}`])
    .f('uBass', b.bass).f('uMid', b.mid).f('uHigh', b.high).f('uLevel', b.level);
  draw();
}

function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  clock += dt;
  frame++;

  audio.update();
  mods.lfos[0].shape = selects.lfo1shape;
  mods.lfos[1].shape = selects.lfo2shape;
  mods.update(dt, audio.bands);
  const v = mods.values;

  audioBuf.set(audio.fft, 0);
  audioBuf.set(audio.wave, 512);
  gl.bindTexture(gl.TEXTURE_2D, audioTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 2, gl.RED, gl.UNSIGNED_BYTE, audioBuf);

  gl.viewport(0, 0, W, H);
  for (const ch of channels) {
    ch.phase += dt * v[`speed${ch.id}`];
    renderChannel(ch, v);
  }

  const prev = fb[fbIndex], next = fb[1 - fbIndex];
  gl.bindFramebuffer(gl.FRAMEBUFFER, next.fbo);
  bindTex(0, prev.tex);
  bindTex(1, channels[0].t.tex);
  bindTex(2, channels[1].t.tex);
  feedbackProg.use().i('uPrev', 0).i('uA', 1).i('uB', 2).v2('uRes', W, H)
    .f('uTime', clock).f('uXfade', v.xfade).f('uFeedback', v.feedback)
    .f('uZoom', v.zoom).f('uRot', v.rotate).f('uDrift', v.drift).f('uHue', v.hue)
    .f('uWarp', v.warp).f('uSmear', v.smear).f('uBands', v.bands).f('uTear', v.tear).f('uSplit', v.split).f('uSteps', v.steps)
    .f('uInject', v.inject).f('uKey', v.key).i('uBlend', BLEND[selects.blend]);
  draw();

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  bindTex(0, next.tex);
  presentProg.use().i('uTex', 0).v2('uRes', W, H).i('uMirror', MIRROR[selects.mirror]).f('uTime', clock).f('uDesync', v.desync);
  draw();
  fbIndex = 1 - fbIndex;

  // UI
  for (const m of METERS) {
    const val = m.startsWith('lfo') ? mods.src[m] : audio.bands[m];
    meterEls[m].style.transform = `scaleX(${val.toFixed(3)})`;
  }
  for (const id in rows) {
    const r = rows[id];
    if (mods.state[id].src === 'none') continue;
    r.mark.style.left = `${((v[id] - r.p.min) / (r.p.max - r.p.min)) * 100}%`;
  }
  fpsT += dt; fpsN++;
  if (fpsT > 0.5) { $('#fps').textContent = `${Math.round(fpsN / fpsT)} fps`; fpsT = 0; fpsN = 0; }

  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
if (!floatOK) msg('No float buffers here: trails will band a little.');
