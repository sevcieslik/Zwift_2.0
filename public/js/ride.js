import { World } from './world.js';
import { FocusGate } from '../visual-lab/ride-core.mjs';
import { RideAudio } from './audio.js';
import { TIMES, WEATHERS, WINDS } from './atmosphere.js';
import { QUALITY, setQuality } from './quality.js';
import { Physics, draftFactor } from './physics.js';
import { Trainer, HeartRate, bluetoothAvailable } from './trainer.js';
import { Voice } from './voice.js';
import { Profile, MiniMap, Ahead } from './hud.js';
import { cdaFor, saveProfile, appearanceEditor, zoneColor } from './profile.js';
import { VIEWS } from './camera.js';
import { RiderPreview } from './preview.js';
import { KITS } from './kits.js';
import { Recorder, summarize, download, saveRide, saveDraft, clearDraft } from './recorder.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtTime = (s) => {
  s = Math.max(0, Math.floor(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
};
const colorOf = (a) => (a.kit && KITS[a.kit] ? KITS[a.kit].color : a.jersey);

/**
 * Join a room and start riding.
 * opts: { code, routeId, profile, start: { mode: 'start'|'rider'|'event', riderId } }
 */
export async function startRide({ code, routeId, profile, start, onError }) {
  const socket = io();
  const joinMsg = (extra = {}) => ({
    room: code, routeId,
    profile: { name: profile.name, weight: profile.weight, height: profile.height, appearance: profile.appearance },
    ...extra,
  });
  const res = await new Promise((resolve) => socket.emit('room:join', joinMsg(), resolve));
  if (res.error) { socket.close(); onError && onError(res.error); return; }

  const room = res.room;
  const legacyRequested=new URLSearchParams(location.search).get('legacy')==='1';
  history.replaceState(null, '', '/?room=' + encodeURIComponent(room.code)+(legacyRequested?'&legacy=1':''));
  const [route, config] = await Promise.all([
    fetch('/api/routes/' + encodeURIComponent(room.routeId)).then((r) => r.json()),
    fetch('/api/config').then((r) => r.json()),
  ]);
  routeId = route.id;

  let world;
  $('lobby').classList.add('hidden');
  $('ride').classList.remove('hidden');
  try{
    if(route.synthetic){
      $('loading').classList.remove('hidden','fade');
      $('ldWhere').textContent='Cwm Derw · 20 km';
      $('ldTiles').textContent='Przygotowuję autorską scenę w pamięci';
      $('ldNote').textContent='Bez pobierania map i generowania pakietu DTM.';
      $('ldSkip').classList.add('hidden');$('ldBack').classList.add('hidden');
      const {DesignedWorld}=await import('./designed-world.js');
      world=await DesignedWorld.create($('view'),route,{seed:code});
      $('loading').classList.add('hidden');
    }else if(route.id==='snowdonia-rally'&&!legacyRequested){
      const {PackWorld}=await import('./pack-world.js');
      world=await PackWorld.create($('view'),route,{seed:code});
    }else world=new World($('view'),route,{lidar:config.lidar,seed:code});
  }catch(e){
    socket.emit('room:leave');socket.close();
    $('loading').classList.add('hidden');
    $('ride').classList.add('hidden');$('lobby').classList.remove('hidden');
    onError?.('Nie można uruchomić świata: '+e.message+(route.synthetic?'':' (awaryjny renderer: /?legacy=1)'));
    return;
  }
  $('roomCode').textContent = room.code;
  $('sDistTotal').textContent = '/ ' + (route.total / 1000).toFixed(1) + ' km';
  if(world.isDesigned){
    $('worldEngine').textContent='SVIFT '+world.version+' · Cwm Derw';
    $('attrib').textContent='Cwm Derw · fikcyjny krajobraz zaprojektowany dla SVIFT';
  }else if(world.isPack) {
    $('worldEngine').textContent='SVIFT R04l · świat '+world.version+' / R04g';
    $('attrib').textContent='Teren: DTM © Welsh Government / NRW (OGL v3.0) · Drogi: OpenFreeMap © OpenMapTiles, dane © OpenStreetMap';
  }
  else $('worldEngine').textContent='Renderer zgodności (legacy)';
  const track = world.track;
  const profileHud = new Profile($('profile'), route);
  const minimap = new MiniMap($('minimap'), route);
  const aheadHud = new Ahead($('ahead'), route);
  const physics = new Physics({ riderKg: profile.weight, cda: cdaFor(profile.height, profile.weight) });
  const trainer = new Trainer();
  const hrm = new HeartRate();
  const voice = new Voice(socket, config.iceServers);
  const recorder = new Recorder(route, profile);

  let myId = res.you.id;
  const state = {
    dist: 0, lap: 0, power: 0, cadence: 0, hr: 0, elapsed: 0,
    finished: false, finishTime: 0, hostId: room.hostId, event: room.event,
    manual: 0, difficulty: 0.5, draft: 0, paused: false, saved: false,
    test: false, timeScale: 1, sprintTestUntil: 0, warp: 0, warpOn: false,
    results: room.results || {}, mySeg: null, rideOns: 0, rideOnsGiven: 0, segDone: [],
  };
  let others = new Map();
  let clockOffset = room.now - Date.now();
  world.atmo.clock = () => Date.now() + clockOffset; // shared weather in a group ride

  // ---------- Test bots ----------
  $('botAdd').onclick = () => socket.emit('bot:add', { count: +$('botCount').value, wkg: +$('botWkg').value, mode: $('botMode').value });
  $('botClear').onclick = () => socket.emit('bot:clear');

  // ---------- Sound ----------
  const audio = new RideAudio();
  audio.start();
  const wakeAudio = () => audio.start();
  document.addEventListener('pointerdown', wakeAudio);
  document.addEventListener('keydown', wakeAudio);
  const soundUi = () => { $('soundBtn').textContent = audio.enabled ? '🔊 Dźwięk' : '🔈 Dźwięk: wył.'; $('soundBtn').classList.toggle('on', audio.enabled); };
  $('soundBtn').onclick = () => { audio.setEnabled(!audio.enabled); soundUi(); };
  soundUi();

  // ---------- Time of day, weather, wind ----------
  const weatherKey=world.isDesigned?'svift.designed.weather':'gpxride.weather';
  const wStore = (() => { try { return JSON.parse(localStorage.getItem(weatherKey) || '{}'); } catch { return {}; } })();
  Object.assign(world.atmo.settings, wStore);
  const fill = (id, list, key) => {
    $(id).innerHTML = list.map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
    $(id).value = world.atmo.settings[key];
    $(id).onchange = () => {
      world.atmo.settings[key] = $(id).value;
      try { localStorage.setItem(weatherKey, JSON.stringify(world.atmo.settings)); } catch {}
    };
  };
  fill('wTime', TIMES, 'time'); fill('wWeather', WEATHERS, 'weather'); fill('wWind', WINDS, 'wind');
  $('wQuality').value = QUALITY.level;
  $('wQuality').onchange = () => {
    setQuality($('wQuality').value);
    world.applyQuality();
    world.terrain.forceRebuild = true; // trees, forests and ground maps follow the new level
    addChat({ system: true, text: `Grafika: ${QUALITY.label}.` });
  };
  // Read actual game frame intervals, not a duplicate requestAnimationFrame loop.
  let fpsFrames=0,fpsStart=performance.now();
  $('perfTools').classList.toggle('hidden',!world.isPack);
  if(world.isPack){
    $('autoScale').onchange=()=>world.setAutoScale($('autoScale').checked);
    $('perfCopy').onclick=async()=>{
      const info={...world.diagnostics(),km:state.dist/1000,quality:QUALITY.level,view:world.rig.view,
        speedKmh:physics.v*3.6,timeScale:state.timeScale,userAgent:navigator.userAgent};
      try{await navigator.clipboard.writeText(JSON.stringify(info,null,2));$('perfCopy').textContent='Skopiowano pomiar';}
      catch{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(info,null,2)],{type:'application/json'}));a.download='svift-performance.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
    };
  }
  $('weatherBtn').onclick = () => { $('weatherPanel').classList.toggle('hidden'); $('weatherBtn').classList.toggle('on', !$('weatherPanel').classList.contains('hidden')); };
  const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  window.gpxRide = { voice, trainer, physics, recorder, world, get state() { return state; } };

  // ---------- Positioning ----------
  function setAbs(abs, speed = null) {
    if (route.loop) {
      abs = Math.max(0, abs);
      state.lap = Math.floor(abs / route.total);
      state.dist = abs - state.lap * route.total;
    } else {
      state.lap = 0;
      state.dist = Math.max(0, Math.min(route.total - 1, abs));
    }
    state.finished = false;
    if (speed !== null) physics.v = speed;
    recorder.newSegment();
    world.resetCamera();
    // jumped somewhere the world isn't loaded yet: wait for it instead of riding in an empty place
    const p = track.sample(state.dist);
    if(world.isPack)world.ensureDistance(state.dist);
    if (!world.terrain.status(p.x, p.z).ground) startLoading(`km ${(state.dist / 1000).toFixed(1)}`);
  }
  // ---------- Loading screen: don't start riding in an empty world ----------
  const loading = { on: false, t0: 0 };
  function startLoading(where) {
    loading.on = true; loading.t0 = performance.now();
    state.loading = true;
    const el = $('loading');
    el.classList.remove('hidden', 'fade');
    $('ldWhere').textContent = where || '';
    $('ldSkip').classList.add('hidden');
    $('ldBack').classList.toggle('hidden',!world.isPack);
    $('ldNote').textContent=world.isDesigned?'Autorska pętla, bez DTM i pobierania map.':world.isPack?'Wczytywany jest tylko potrzebny fragment trasy. Brakujące segmenty wymagają dokończenia generatora.':'Zwykle kilka sekund.';
    for (const id of ['ldGround', 'ldObjects']) $(id).classList.remove('done', 'active');
  }
  function endLoading() {
    if (!loading.on) return;
    loading.on = false; state.loading = false;
    const el = $('loading');
    el.classList.add('fade');
    setTimeout(() => { if (!loading.on) el.classList.add('hidden'); }, 650);
  }
  $('ldSkip').onclick = () => { if(!world.isPack)endLoading(); };
  setInterval(() => {
    if (!loading.on) return;
    const s = track.sample(state.dist);
    if(world.isPack)world.ensureDistance(state.dist);
    const st = world.terrain.status(s.x, s.z);
    const ground = st.ground, objects = st.objects;
    const mark = (id, done, active) => { $(id).classList.toggle('done', done); $(id).classList.toggle('active', !done && active); };
    mark('ldGround', ground, true);
    mark('ldObjects', objects, ground);
    $('ldBarIn').style.width = Math.max(4, Math.round((st.frac ?? (ground ? 1 : 0)) * 80 + (objects ? 20 : 0))) + '%';
    $('ldTiles').textContent = world.isPack ? st.message : st.pending ? `pobieram dane: ${st.pending} w kolejce, ${st.loaded} gotowe` : (st.online ? '' : 'brak połączenia z serwerem map – teren zastępczy');
    const el = performance.now() - loading.t0;
    if (!world.isPack && el > 12000) $('ldSkip').classList.remove('hidden');
    if ((ground && objects && el > 600) || (!world.isPack && el > 180000)) endLoading();
  }, 250);

  const myAbs = () => state.lap * route.total + state.dist;
  function absOf(r) { return r.lap * route.total + r.dist + r.speed * Math.min(r.age || 0, 2000) / 1000; }

  function teleportToRider(id) {
    const o = others.get(id) || room.riders.find((r) => r.id === id);
    if (!o) return;
    const abs = o.disp !== undefined ? o.disp : absOf(o);
    leaveEventIfWaiting();
    setAbs(abs - 4, o.speed || 0);
    addChat({ system: true, text: `Teleport do: ${o.name}` });
  }
  function teleportToStart() {
    leaveEventIfWaiting();
    setAbs(0, 0);
  }

  // ---------- Group ride event ----------
  let joinedEventAt = null;
  const isParticipant = () => !!(state.event && state.event.participants.includes(myId));
  const eventLeft = () => (state.event ? (state.event.startAt - clockOffset - Date.now()) / 1000 : -Infinity);
  const waitingForEvent = () => isParticipant() && eventLeft() > 0;
  async function joinEvent() {
    const r = await new Promise((resolve) => socket.emit('event:join', {}, resolve));
    if (r.error) return addChat({ system: true, text: r.error });
    if (state.event && !state.event.participants.includes(myId)) state.event.participants.push(myId);
    joinedEventAt = r.startAt;
    setAbs(0, 0);
    state.elapsed = 0;
    addChat({ system: true, event: true, text: 'Jesteś zapisany na jazdę grupową. Czekasz na starcie – możesz się rozgrzewać, a ruszysz razem z grupą.' });
  }
  function leaveEventIfWaiting() {
    if (!waitingForEvent()) return;
    socket.emit('event:leave');
    state.event.participants = state.event.participants.filter((x) => x !== myId);
  }

  // Initial position
  if (start && start.mode === 'rider') {
    const t = room.riders.find((r) => r.id === start.riderId);
    if (t) { setAbs(absOf(t) - 4, t.speed); addChat({ system: true, text: `Dołączasz do: ${t.name}` }); }
  } else if (start && start.mode === 'event') {
    await joinEvent();
  }

  // ---------- Server events ----------
  socket.on('room:state', (msg) => {
    clockOffset = msg.now - Date.now();
    state.hostId = msg.hostId;
    state.event = msg.event;
    if (isParticipant() && eventLeft() > 0 && joinedEventAt !== state.event.startAt) {
      joinedEventAt = state.event.startAt;
      setAbs(0, 0);
      state.elapsed = 0;
    }
    const now = performance.now();
    const next = new Map();
    for (const r of msg.riders) {
      if (r.id === myId) continue;
      const prev = others.get(r.id);
      const abs = r.lap * route.total + r.dist;
      const o = { ...r, abs, recvAt: now - Math.min(r.age, 2000), disp: prev ? prev.disp : abs };
      if (Math.abs(o.disp - abs) > 200) o.disp = abs; // teleport
      next.set(r.id, o);
    }
    others = next;
  });
  socket.on('chat', (m) => addChat(m));

  // ---------- Ride on 👍 ----------
  const rideOnSent = new Map(), rideOnFlash = new Map();
  let rideOnTimer = 0;
  function showRideOn(text, quiet) {
    const el = $('rideOnToast');
    el.textContent = text; el.classList.remove('hidden');
    el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
    el.style.background = quiet ? 'rgba(14,17,22,.8)' : ''; el.style.color = quiet ? '#fff' : '';
    clearTimeout(rideOnTimer);
    rideOnTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }
  function sendRideOn(id) {
    if (rideOnSent.get(id) > Date.now() - 10000) return;
    rideOnSent.set(id, Date.now());
    socket.emit('rideon', { to: id });
  }
  socket.on('rideon', (m) => {
    rideOnFlash.set(m.to, Date.now());
    if (m.to === myId) { state.rideOns++; showRideOn(`👍 ${m.fromName}: Ride on!`); audio.ding && audio.ding(); }
    else if (m.from === myId) { state.rideOnsGiven++; showRideOn(`👍 Ride on dla: ${m.toName}`, true); }
  });

  // ---------- Timed segments (KOM / sprint) ----------
  const segs = route.segments || [];
  const fmtSeg = (ms) => { const s = ms / 1000; return s >= 60 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : s.toFixed(1) + ' s'; };
  let segBannerTimer = 0;
  function segBanner(html, gold) {
    $('segBanner').innerHTML = html; $('segBanner').classList.remove('hidden'); $('segBanner').classList.toggle('gold', !!gold);
    clearTimeout(segBannerTimer);
    segBannerTimer = setTimeout(() => $('segBanner').classList.add('hidden'), 6000);
  }
  socket.on('segment:reset', () => { state.results = {}; state.segDone = []; });
  socket.on('segment:done', (r) => {
    state.results[r.segId] = r.board;
    if (r.riderId !== myId) return;
    state.segDone.push(r);
    const medal = ['🥇', '🥈', '🥉'][r.rank - 1] || `${r.rank}.`;
    segBanner(`${medal} ${esc(r.name)}<small>${r.timeTxt}${r.pb ? '' : ' (bez poprawy)'} · ${r.rank}. miejsce z ${r.board.length}</small>`, r.rank === 1);
    addChat({ system: true, text: `${r.type === 'kom' ? '⛰' : '⚡'} ${r.name}: ${r.timeTxt}, ${r.rank}. miejsce${r.pb ? '' : ' (wcześniej było lepiej)'}` });
  });
  // my own live segment (the server times it; here we just show progress)
  let mySegT0 = 0, mySegId = null;
  function updateSegBox() {
    const box = $('segBox');
    if (!segs.length) { box.classList.add('hidden'); return; }
    const d = state.dist;
    const cur = segs.find((s) => d >= s.start && d < s.end);
    let html = '', cls = '';
    if (cur) {
      if (mySegId !== cur.id) { mySegId = cur.id; mySegT0 = state.elapsed; }
      const el = (state.elapsed - mySegT0) * 1000, left = cur.end - d;
      const board = state.results[cur.id] || [];
      const live = [...others.values()].filter((o) => o.seg && o.seg.id === cur.id).map((o) => ({ name: o.name, abs: o.disp, t: o.seg.t }));
      live.push({ name: profile.name, abs: myAbs(), t: el, me: true });
      live.sort((a, b) => b.abs - a.abs);
      const ahead = live.findIndex((x) => x.me);
      cls = cur.type;
      html = `<div class="hd"><span>${cur.type === 'kom' ? '⛰' : '⚡'} ${esc(cur.name)}</span><span class="t">${fmtSeg(el)}</span></div>` +
        `<div class="bar"><i style="width:${(100 * (d - cur.start) / (cur.end - cur.start)).toFixed(1)}%"></i></div>` +
        `<div class="muted">${left >= 1000 ? (left / 1000).toFixed(1) + ' km' : Math.round(left) + ' m'} do mety premii · na premii jesteś ${ahead + 1}. z ${live.length}</div>` +
        (board.length ? `<ol>${board.slice(0, 3).map((b) => `<li class="${b.id === myId ? 'me' : ''}"><span>${esc(b.name)}</span><span>${fmtSeg(b.time)}</span></li>`).join('')}</ol>` : '<div class="muted">Nikt jeszcze nie ma czasu – bądź pierwszy!</div>');
    } else {
      mySegId = null;
      const next = segs.find((s) => s.start > d && s.start - d < 1500);
      if (next) {
        cls = next.type;
        const best = (state.results[next.id] || [])[0];
        html = `<div class="hd"><span>${next.type === 'kom' ? '⛰' : '⚡'} ${esc(next.name)}</span><span>za ${Math.round(next.start - d)} m</span></div>` +
          `<div class="muted">${(next.len / 1000).toFixed(1)} km${next.avg ? ` · śr. ${next.avg}%` : ''}${best ? ` · najlepszy: ${esc(best.name)} ${fmtSeg(best.time)}` : ''}</div>`;
      }
    }
    box.className = 'panel ' + cls;
    box.classList.toggle('hidden', !html);
    if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  }
  function resultsHtml() {
    if (!segs.length) return '<p class="muted">Na tej trasie nie ma premii.</p>';
    return segs.map((sg) => {
      const b = state.results[sg.id] || [];
      return `<div class="res-seg"><h3>${sg.type === 'kom' ? '⛰' : '⚡'} ${esc(sg.name)} <small class="muted">km ${(sg.start / 1000).toFixed(1)}–${(sg.end / 1000).toFixed(1)}${sg.avg ? ' · ' + sg.avg + '%' : ''}</small></h3>` +
        (b.length ? `<table>${b.map((r, i) => `<tr class="${r.id === myId ? 'me' : ''}"><td>${['🥇', '🥈', '🥉'][i] || i + 1}</td><td>${esc(r.name)}</td><td style="text-align:right">${fmtSeg(r.time)}</td><td style="text-align:right" class="muted">${i ? '+' + fmtSeg(r.time - b[0].time) : ''}</td></tr>`).join('')}</table>` : '<p class="muted small">brak czasów</p>') + '</div>';
    }).join('');
  }
  $('resultsBtn').onclick = () => { $('resultsBody').innerHTML = resultsHtml(); $('resultsModal').classList.remove('hidden'); };
  $('resultsClose').onclick = () => $('resultsModal').classList.add('hidden');
  let firstConnect = true;
  socket.on('connect', async () => {
    if (firstConnect) { firstConnect = false; return; }
    // Reconnected (network blip / server restart): rejoin at the current position.
    const wasVoice = voice.active;
    if (wasVoice) voice.leave();
    const r = await new Promise((resolve) => socket.emit('room:join', joinMsg({ dist: state.dist, lap: state.lap, rejoin: true }), resolve));
    if (r.ok) {
      myId = r.you.id;
      addChat({ system: true, text: 'Połączono ponownie ✔' });
      if (wasVoice) voice.join().catch(() => {});
    }
  });
  socket.on('disconnect', () => addChat({ system: true, text: 'Utracono połączenie z serwerem – ponowne łączenie…' }));

  // ---------- UI ----------
  let pointerDown = false;
  $('ride').addEventListener('pointerdown', () => (pointerDown = true));
  window.addEventListener('pointerup', () => setTimeout(() => (pointerDown = false), 0));

  $('toStartBtn').onclick = () => { if (confirm('Przenieść Cię na start trasy?')) teleportToStart(); };
  $('riders').onclick = (e) => {
    const ro = e.target.closest('[data-ro]');
    if (ro) { sendRideOn(ro.dataset.ro); return; }
    const b = e.target.closest('[data-tp]');
    if (b) teleportToRider(b.dataset.tp);
  };
  $('inviteBtn').onclick = async () => {
    const link = location.origin + '/?room=' + encodeURIComponent(room.code);
    try { await navigator.clipboard.writeText(link); $('inviteBtn').textContent = '✅ Skopiowano'; }
    catch { prompt('Skopiuj link i wyślij znajomym:', link); }
    setTimeout(() => ($('inviteBtn').textContent = '🔗 Zaproś'), 2000);
  };
  $('evCreate').onclick = () => socket.emit('event:create', { minutes: Number($('evMinutes').value), together: $('evTogether').checked });
  $('evCancel').onclick = () => { if (confirm('Odwołać jazdę grupową?')) socket.emit('event:cancel'); };
  $('eventBar').onclick = (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'join') joinEvent();
    if (a === 'leave') leaveEventIfWaiting();
    if (a === 'solo' && confirm('Odłączyć się od grupy i jechać własnym tempem?')) socket.emit('event:leave');
  };

  $('difficulty').oninput = (e) => { state.difficulty = e.target.value / 100; $('diffVal').textContent = e.target.value + '%'; };
  $('manual').oninput = (e) => { state.manual = +e.target.value; $('manVal').textContent = e.target.value + ' W'; };
  const modalOpen = () => !$('wardrobe').classList.contains('hidden') || !$('endModal').classList.contains('hidden') || !$('resultsModal').classList.contains('hidden');
  window.addEventListener('keydown', (e) => {
    if (document.activeElement === $('chatIn') || modalOpen() || e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      state.manual = Math.max(0, Math.min(1500, state.manual + (e.key === 'ArrowUp' ? 10 : -10)));
      $('manual').value = state.manual; $('manVal').textContent = state.manual + ' W';
      e.preventDefault();
    } else if (e.key === 'c' || e.key === 'C') {
      world.rig.next();
    } else if (e.key === 'r' || e.key === 'R') {
      let best = null, bd = 60;
      for (const o of others.values()) { const d = Math.abs(o.disp - myAbs()); if (d < bd) { bd = d; best = o; } }
      if (best) sendRideOn(best.id); else showRideOn('Nikogo w pobliżu – podjedź bliżej 🙂', true);
    } else if (e.key === 'm' || e.key === 'M') {
      if (voice.active) voice.setMuted(!voice.muted);
    } else if (e.key === 'Enter') {
      $('chatIn').focus(); e.preventDefault();
    }
  });
  $('chatIn').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const t = e.target.value.trim();
      if (t) socket.emit('chat', t);
      e.target.value = ''; e.target.blur();
    } else if (e.key === 'Escape') e.target.blur();
  });
  function addChat(m) {
    const div = document.createElement('div');
    if (m.system) { div.className = m.event ? 'sys ev' : 'sys'; div.textContent = m.text; }
    else div.innerHTML = `<b style="color:${esc(m.color)}">${esc(m.from)}:</b> ${esc(m.text)}`;
    $('chatLog').appendChild(div);
    $('chatLog').scrollTop = 1e9;
  }

  // Trainer & HR
  const trainerStatus = (t) => ($('trainerStatus').textContent = t);
  $('trainerBtn').onclick = async () => {
    if (!bluetoothAvailable()) return alert('Bluetooth niedostępny w tej przeglądarce. Użyj Chrome lub Edge.');
    if (trainer.connected) { trainer.disconnect(); return; }
    try { trainerStatus('Łączenie…'); await trainer.connect(); }
    catch (e) { trainerStatus('Nie połączono: ' + (e.message || e)); }
  };
  trainer.addEventListener('connected', () => {
    $('trainerBtn').classList.add('on');
    $('trainerBtn').textContent = '🔌 ' + trainer.name;
    trainerStatus(trainer.canControl
      ? `${trainer.name}: tryb symulacji – opór zmienia się z nachyleniem.`
      : `${trainer.name}: odczyt mocy (bez sterowania oporem).`);
    $('manualWrap').classList.add('hidden');
  });
  trainer.addEventListener('disconnected', () => {
    $('trainerBtn').classList.remove('on');
    $('trainerBtn').textContent = '🔌 Trener';
    trainerStatus('Trener rozłączony.');
    $('manualWrap').classList.remove('hidden');
  });
  $('hrBtn').onclick = async () => {
    if (!bluetoothAvailable()) return alert('Bluetooth niedostępny w tej przeglądarce. Użyj Chrome lub Edge.');
    try { await hrm.connect(); } catch (e) { console.warn(e); }
  };
  hrm.addEventListener('connected', () => $('hrBtn').classList.add('on'));
  hrm.addEventListener('disconnected', () => { $('hrBtn').classList.remove('on'); state.hr = 0; });

  // Voice
  $('voiceBtn').onclick = async () => {
    if (voice.active) { voice.leave(); return; }
    try { await voice.join(); } catch (e) { alert('Brak dostępu do mikrofonu: ' + (e.message || e)); }
  };
  $('muteBtn').onclick = () => voice.setMuted(!voice.muted);
  voice.addEventListener('change', () => {
    $('voiceBtn').classList.toggle('on', voice.active);
    $('voiceBtn').textContent = voice.active ? '📞 Rozłącz' : '🎙️ Rozmowa';
    $('muteBtn').classList.toggle('hidden', !voice.active);
    $('muteBtn').textContent = voice.muted ? '🎙️ Mikrofon' : '🔇 Wycisz';
  });
  voice.addEventListener('failed', () =>
    addChat({ system: true, text: 'Nie udało się zestawić połączenia głosowego z jedną z osób (sieć blokuje P2P). Admin może dodać serwer TURN – patrz README.' }));

  // Wardrobe (change look during the ride)
  let wPreview = null, wEditor = null;
  $('wardrobeBtn').onclick = () => {
    $('wardrobe').classList.remove('hidden');
    if (!wPreview) wPreview = new RiderPreview($('wPreview'));
    wPreview.set(profile.appearance, profile.height);
    wEditor = appearanceEditor($('wLook'), profile.appearance, (a) => wPreview.set(a, profile.height));
  };
  $('wCancel').onclick = () => $('wardrobe').classList.add('hidden');
  $('wSave').onclick = () => {
    profile.appearance = wEditor.get();
    saveProfile(profile);
    socket.emit('rider:profile', { appearance: profile.appearance });
    $('wardrobe').classList.add('hidden');
  };

  // End of ride
  function openEnd() {
    state.paused = true;
    physics.v = 0;
    const ride = recorder.toJSON();
    const s = ride.samples.length ? summarize(ride) : null;
    $('summary').innerHTML = s ? [
      [(s.distance / 1000).toFixed(2) + ' km', 'dystans'], [fmtTime(s.moving), 'czas jazdy'], [(s.avgSpeed * 3.6).toFixed(1) + ' km/h', 'śr. prędkość'],
      [Math.round(s.avgPower) + ' W', 'śr. moc'], [s.wkg.toFixed(2) + ' W/kg', 'śr. W/kg'], [s.maxPower + ' W', 'maks. moc'],
      ['↑ ' + Math.round(s.ascent) + ' m', 'przewyższenie'], [s.avgHr ? Math.round(s.avgHr) + ' bpm' : '–', 'śr. tętno'], [Math.round(s.kj) + ' kJ', 'praca'],
    ].map(([v, l]) => `<div><b>${v}</b><small>${l}</small></div>`).join('') : '<p class="muted">Za krótka jazda – nic nie zostało nagrane.</p>';
    $('summarySegs').innerHTML = state.segDone.length || Object.keys(state.results).length
      ? `<h3 style="margin:8px 0 0">🏆 Premie${state.rideOns ? ` · 👍 ${state.rideOns} ride on` : ''}</h3>` + resultsHtml() : (state.rideOns ? `<p>👍 Dostałeś ${state.rideOns} ride on</p>` : '');
    for (const id of ['eSave', 'eGpx', 'eTcx']) $(id).disabled = !s;
    $('eGpx').classList.toggle('hidden',!!route.synthetic);
    $('eMsg').textContent = state.saved ? 'Zapisano w historii ✔' : '';
    $('endModal').classList.remove('hidden');
  }
  $('endBtn').onclick = openEnd;
  $('eResume').onclick = () => { state.paused = false; $('endModal').classList.add('hidden'); };
  $('eSave').onclick = () => {
    if (saveRide(recorder.toJSON())) { state.saved = true; clearDraft(); $('eMsg').textContent = 'Zapisano w historii ✔ (znajdziesz go w menu w „Moje przejazdy”)'; }
    else $('eMsg').textContent = 'Brak miejsca w przeglądarce – pobierz plik TCX.';
  };
  $('eGpx').onclick = () => download(recorder.toJSON(), 'gpx');
  $('eTcx').onclick = () => download(recorder.toJSON(), 'tcx');
  $('eExit').onclick = () => {
    if (!state.saved && recorder.samples.length > 30 && !confirm('Przejazd nie jest zapisany. Wyjść bez zapisywania?')) return;
    if (!state.saved) clearDraft();
    socket.emit('room:leave');
    socket.close();
    location.href = '/';
  };

  $('ldBack').onclick=()=> $('eExit').onclick();

  try { localStorage.removeItem('gpxride.terrain'); } catch { /* old Google 3D Tiles setting */ }
  if(world.isPack)world.ensureDistance(state.dist);
  if (!loading.on) startLoading(state.dist > 100 ? `km ${(state.dist / 1000).toFixed(1)}` : 'Start trasy');

  // ---------- Hyper focus (sprint) ----------
  const focusGate = new FocusGate();
  function updateWarp(now) {
    state.warpOn = focusGate.update(now, state.power, profile.ftp || 200,
      !state.paused && !state.loading && !state.finished && !waitingForEvent());
  }

  // ---------- Test mode & camera ----------
  $('tView').innerHTML = VIEWS.map((v, i) => `<option value="${i}">${v.name}</option>`).join('');
  $('tView').onchange = (e) => world.rig.setView(Number(e.target.value));
  let toastTimer = 0;
  world.rig.addEventListener('view', (e) => {
    $('tView').value = world.rig.view;
    $('camToast').textContent = '🎥 ' + e.detail;
    $('camToast').classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('camToast').classList.add('hidden'), 1400);
  });
  setTimeout(() => $('camHint').classList.add('fade'), 9000);
  $('testBtn').onclick = () => {
    state.test = !state.test;
    $('testPanel').classList.toggle('hidden', !state.test);
    $('testBtn').classList.toggle('on', state.test);
    $('testBtn').textContent = state.test ? '🧪 Tryb testowy: WŁ.' : '🧪 Tryb testowy';
    if (state.test) {
      recorder.newSegment();
      if (!state.manual && !trainer.connected) { state.manual = 200; $('manual').value = 200; $('manVal').textContent = '200 W'; }
      addChat({ system: true, text: 'Tryb testowy: jazda nie jest nagrywana. Moc ustawisz suwakiem lub strzałkami ↑ ↓.' });
    } else {
      state.timeScale = 1; $('tSpeed').value = '1';
      recorder.newSegment();
    }
  };
  $('tSpeed').onchange = (e) => { state.timeScale = Number(e.target.value); };
  $('tJump').onclick = () => {
    const km = Number($('tKm').value);
    if (!Number.isFinite(km)) return;
    leaveEventIfWaiting();
    setAbs(Math.max(0, Math.min(route.total - 1, km * 1000)), physics.v);
  };
  $('tSprint').onclick = () => { state.sprintTestUntil = Date.now() + 8000; };

  // ---------- Timers ----------
  let lastSentGrade = null, lastSentAt = 0, lastSentWind = 0;
  setInterval(() => {
    if (!trainer.canControl) return;
    const idle = waitingForEvent() || state.finished || state.paused || state.loading;
    // look ~1 s ahead: the trainer's brake needs time to change, so the resistance arrives with the slope
    const ahead = Math.max(3, physics.v * 1.0);
    const g = idle ? 0 : track.gradeAt(state.dist + ahead) * state.difficulty;
    const wind = idle ? 0 : (state.headwind || 0) * (1 - state.draft);
    const now = Date.now();
    if (lastSentGrade === null || Math.abs(g - lastSentGrade) > 0.0015 || Math.abs(wind - (lastSentWind || 0)) > 0.4 || now - lastSentAt > 5000) {
      lastSentWind = wind;
      trainer.setSimulation(g, { wind });
      lastSentGrade = g; lastSentAt = now;
    }
  }, 1000);

  setInterval(() => {
    socket.emit('rider:update', {
      dist: state.dist, lap: state.lap, speed: physics.v, power: state.power,
      cadence: state.cadence, hr: state.hr, finished: state.finished, test: state.test,
    });
  }, 250);

  // Record 1 sample per second while riding
  setInterval(() => {
    if (state.paused || state.loading || waitingForEvent() || state.finished || state.test) return;
    if (physics.v < 0.1 && recorder.samples.length === 0) return;
    const s = track.sample(state.dist);
    recorder.add({ x: s.x, y: -s.z, ele: s.ele, power: state.power, hr: state.hr, cadence: state.cadence, speed: physics.v });
  }, 1000);
  setInterval(() => { if (!state.saved && recorder.samples.length > 30) saveDraft(recorder.toJSON()); }, 30000);
  // leaving the page: let go of the trainer and HR strap right away so another app (Zwift…) can pair
  window.addEventListener('pagehide', () => { try { trainer.disconnect(); } catch {} try { hrm.disconnect(); } catch {} });
  window.addEventListener('beforeunload', (e) => {
    if (!state.saved && recorder.samples.length > 30) { saveDraft(recorder.toJSON()); e.preventDefault(); }
  });

  // ---------- Keep together: in such a group ride nobody gets dropped and nobody rides away ----------
  function groupMiddle() {
    const ev = state.event;
    if (!ev || !ev.together || eventLeft() > 0 || !isParticipant()) return null;
    const xs = [myAbs()];
    for (const o of others.values()) if (ev.participants.includes(o.id)) xs.push(o.disp);
    if (xs.length < 2) return null;
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  }
  function togetherFactor(me) {
    const mid = groupMiddle();
    if (mid === null) { state.together = 0; return 1; }
    const d = me - mid, a = Math.abs(d);
    state.together = a < 12 ? 0 : Math.sign(d);
    return a < 6 ? 1 : 1 - Math.sign(d) * Math.min(d > 0 ? 0.8 : 0.6, (a - 6) / 30);
  }

  // ---------- Simulation (runs even when the tab is in the background) ----------
  let simLast = performance.now();
  let wasWaiting = false;
  function simulate() {
    const now = performance.now();
    let total = Math.min(30, (now - simLast) / 1000) * (state.test ? state.timeScale : 1); // background tabs tick ~1/s
    simLast = now;

    const trainerLive = trainer.connected && now - trainer.lastData < 3000;
    state.power = trainerLive ? trainer.power : trainer.connected ? 0 : state.manual;
    if (Date.now() < state.sprintTestUntil) state.power = Math.round((profile.ftp || 200) * 3 * 1.15);
    state.cadence = trainerLive ? trainer.cadence : 0;
    state.hr = hrm.connected ? hrm.hr : 0;
    updateWarp(now);
    { const h = track.sample(state.dist); state.headwind = world.atmo.headwind(h.dx, h.dz); }

    if(world.isPack&&!world.ensureDistance(state.dist)&&!loading.on)startLoading('km '+(state.dist/1000).toFixed(2));
    const waiting = waitingForEvent();
    if (wasWaiting && !waiting && isParticipant()) state.elapsed = 0;
    wasWaiting = waiting;

    while (total > 0) {
      const dt = Math.min(0.05, total);
      total -= dt;
      for (const o of others.values()) {
        const target = o.abs + (o.finished ? 0 : o.speed * (now - o.recvAt) / 1000);
        o.disp += (target - o.disp) * (1 - Math.exp(-dt * 3));
      }
      const me = myAbs();
      let gapAhead = Infinity;
      for (const o of others.values()) {
        const gap = o.disp - me;
        if (gap > 0 && gap < gapAhead) gapAhead = gap;
      }
      state.draft = draftFactor(gapAhead);
      if (!waiting && !state.finished && !state.paused && !state.loading) {
        const moved = physics.step(state.power, track.gradeAt(state.dist), dt, state.draft, state.headwind || 0) * togetherFactor(me);
        state.dist += moved;
        recorder.addDistance(moved);
        if (state.dist >= route.total) {
          if (route.loop) { state.dist -= route.total; state.lap++; }
          else { state.dist = route.total; state.finished = true; state.finishTime = state.elapsed; physics.v = 0; }
        }
        if (physics.v > 0.1 || state.elapsed > 0) state.elapsed += dt;
        if(world.isPack&&!world.ensureDistance(state.dist)){
          if(!loading.on)startLoading('km '+(state.dist/1000).toFixed(2));
          physics.v=0;
        }
      } else if (waiting || state.paused || state.loading) physics.v = 0;
    }
  }
  setInterval(simulate, 100);

  // ---------- Render loop ----------
  let last = performance.now();
  let uiTimer = 0;
  function frame(now) {
    const frameMs=now-last,dt=Math.min(.1,frameMs/1000);
    last=now;
    if(world.isPack)world.observeFrame(frameMs,now,!state.loading&&!document.hidden);
    fpsFrames++;
    if(now-fpsStart>=1000){
      const fps=Math.round(fpsFrames*1000/(now-fpsStart));fpsFrames=0;fpsStart=now;
      $('fpsInfo').textContent=fps+' klatek/s';
      if(world.isPack&&state.test){
        const d=world.diagnostics(),f=(v)=>Number.isFinite(v)?v.toFixed(1):'–';
        $('perfInfo').textContent=fps+' FPS | P95 '+f(d.p95)+' ms | '+Math.round(d.scale*100)+'% | '+d.calls+' wywołań | '+Math.round(d.triangles/1000)+'k tris | '+d.models+' kolarzy | segment '+(d.segment||'–')+'/'+d.total+(d.preload?' · preload':'');
      }
    }
    simulate();
    const me = myAbs();
    const waiting = waitingForEvent();

    const riders = [{ id: 'me', name: profile.name, appearance: profile.appearance, height: profile.height, color: colorOf(profile.appearance),
      dist: state.dist, speed: physics.v, cadence: state.cadence || (state.power > 20 ? 80 : 0), wkg: state.power / (profile.weight || 75), me: true }];
    for (const o of others.values()) {
      riders.push({ id: o.id, name: o.name, appearance: o.appearance, height: o.height, color: o.color,
        dist: ((o.disp % route.total) + route.total) % route.total, speed: o.speed, cadence: o.cadence, wkg: (o.power || 0) / (o.weight || 75) });
    }
    state.warp += ((state.warpOn ? 1 : 0) - state.warp) * (1 - Math.exp(-dt * (state.warpOn ? 2.5 : 1.4)));
    if (state.warp < 0.002) state.warp = 0;
    world.render(dt, riders, { warp: state.warp, speed: physics.v });
    if (world.env) audio.update({ speed: physics.v, airspeed: physics.v + (state.headwind || 0), power: state.power, cadence: state.cadence || (state.power > 20 ? 80 : 0),
      rain: world.env.rain, wet: world.env.wet, day: world.env.day, windSpeed: world.atmo.state.windSpeed });
    $('ride').classList.toggle('warp', state.warp > 0.5);

    uiTimer += dt;
    if (uiTimer > 0.2) {
      uiTimer = 0;
      $('sPower').textContent = Math.round(state.power);
      $('sPower').style.color = zoneColor(state.power / (profile.ftp || 200));
      $('sSpeed').textContent = (physics.v * 3.6).toFixed(1);
      $('sCad').textContent = state.cadence ? Math.round(state.cadence) : '–';
      $('sHr').textContent = state.hr || '–';
      $('sDist').textContent = (me / 1000).toFixed(2);
      $('sGrade').textContent = (track.gradeAt(state.dist) * 100).toFixed(1);
      $('sTime').textContent = fmtTime(state.elapsed);
      $('sWkg').textContent = (state.power / profile.weight).toFixed(1);
      $('draft').classList.toggle('hidden', state.draft < 0.05);
      { // wind relative to the rider: arrow shows where it blows to, on screen "up" = ahead
        const ws = world.atmo.state, hdg = world.camAng || 0; // camAng: atan2(dx, dz)
        const bearing = Math.atan2(Math.sin(hdg), -Math.cos(hdg)); // heading as compass bearing (north = -Z)
        const rel = ws.windFrom + Math.PI - bearing;
        const hw = state.headwind || 0;
        const deg = Math.round(((ws.windFrom * 180 / Math.PI) % 360 + 360) % 360);
        $('windChip').innerHTML = ws.windSpeed < 0.5 ? '💨 bezwietrznie' :
          `💨 <span class="arrow" style="transform:rotate(${(rel * 180 / Math.PI).toFixed(0)}deg)">⬆</span> ${ws.windSpeed.toFixed(1)} m/s z ${COMPASS[Math.round(deg / 45) % 8]}` +
          (Math.abs(hw) > 0.7 ? ` · <span class="${hw > 0 ? 'head' : 'tail'}">${hw > 0 ? 'pod wiatr' : 'z wiatrem'}</span>` : ' · z boku');
      }
      updateEventUi();
      updateSegBox();
      aheadHud.draw(state.dist);
      if (!pointerDown) renderRiderList(me);
      profileHud.draw(riders);
      minimap.draw(riders);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  function updateEventUi() {
    const amHost = state.hostId === myId;
    $('hostBox').classList.toggle('hidden', !amHost);
    const ev = state.event, left = eventLeft();
    $('evCancel').classList.toggle('hidden', !(amHost && ev && left > 0));
    $('evCreate').disabled = !!(ev && left > 0);

    const bar = $('eventBar');
    let barHtml = '';
    if (ev && left > 0) {
      barHtml = isParticipant()
        ? `<span>⏳ Czekasz na starcie · jazda grupowa za <span class="timer"></span> · ${ev.participants.length} os.</span><button data-a="leave">Wypisz się</button>`
        : `<span>📅 Jazda grupowa za <span class="timer"></span> · ${ev.participants.length} os.</span><button data-a="join">Dołącz do eventu</button>`;
    } else if (ev && ev.together && isParticipant()) {
      barHtml = `<span>🤝 Trzymamy się razem${state.together > 0 ? ' · jesteś z przodu, grupa Cię dogania' : state.together < 0 ? ' · grupa Cię podciąga' : ''}</span><button data-a="solo">Jadę sam</button>`;
    }
    if (bar.dataset.html !== barHtml && !pointerDown) { bar.innerHTML = barHtml; bar.dataset.html = barHtml; }
    const tm = bar.querySelector('.timer');
    if (tm) tm.textContent = fmtTime(left);
    bar.classList.toggle('hidden', !barHtml);

    const banner = $('banner');
    if (isParticipant() && left > 0 && left <= 10) { banner.innerHTML = Math.ceil(left) + '<small>Start jazdy grupowej</small>'; banner.classList.remove('hidden'); }
    else if (isParticipant() && left <= 0 && left > -2) { banner.innerHTML = 'START!'; banner.classList.remove('hidden'); }
    else if (state.finished) { banner.innerHTML = '🏁 Meta!<small>Czas: ' + fmtTime(state.finishTime) + ' · kliknij „Zakończ”, aby zapisać</small>'; banner.classList.remove('hidden'); }
    else banner.classList.add('hidden');
  }

  function renderRiderList(me) {
    const list = [{ id: myId, name: profile.name, color: colorOf(profile.appearance), avatar: profile.appearance.avatar, abs: me, power: state.power, me: true,
      voice: voice.active, muted: voice.muted, speaking: voice.active && !voice.muted && voice.isSpeaking('me') }];
    for (const o of others.values()) {
      list.push({ id: o.id, name: o.name, color: o.color, avatar: o.appearance.avatar, abs: o.disp, power: o.power, weight: o.weight,
        voice: o.voice, muted: o.muted, speaking: voice.isSpeaking(o.id), finished: o.finished });
    }
    list.sort((a, b) => b.abs - a.abs);
    const html = list.map((r) => {
      const gapM = r.abs - me;
      const gap = r.me ? '' : Math.abs(gapM) >= 1000 ? (gapM > 0 ? '+' : '−') + (Math.abs(gapM) / 1000).toFixed(1) + ' km' : (gapM >= 0 ? '+' : '−') + Math.abs(Math.round(gapM)) + ' m';
      const wkg = (r.power / (r.me ? profile.weight : r.weight || 75)).toFixed(1);
      const v = r.voice ? (r.muted ? '🔇' : r.speaking ? '<span class="spk">🔊</span>' : '🎧') : '';
      return `<li class="${r.me ? 'me' : ''}${rideOnFlash.get(r.me ? myId : r.id) > Date.now() - 1600 ? ' flash' : ''}"><span class="dot" style="background:${esc(r.color)}"></span>` +
        `<span class="nm">${esc(r.avatar)} ${esc(r.name)} ${v}${r.finished ? ' 🏁' : ''}</span>` +
        `<span class="gap">${gap}</span><span class="w">${wkg} W/kg</span>` +
        (r.me ? `<span class="acts">${state.rideOns ? '👍' + state.rideOns : ''}</span>` : `<span class="acts"><button class="ro" data-ro="${esc(r.id)}" title="Ride on dla ${esc(r.name)}" ${rideOnSent.get(r.id) > Date.now() - 10000 ? 'disabled' : ''}>👍</button><button class="tp" data-tp="${esc(r.id)}" title="Dołącz do ${esc(r.name)}">↪</button></span>`) + '</li>';
    }).join('');
    if (html !== $('riders').dataset.html) { $('riders').innerHTML = html; $('riders').dataset.html = html; }
  }

  addChat({ system: true, text: `Jesteś w przejeździe „${room.code}”. Trasa: ${route.name}. Kliknij ↪ przy kolarzu, aby do niego dołączyć.` });
  if(world.isDesigned)addChat({system:true,text:'SVIFT '+world.version+': autorski świat Cwm Derw. Pętla 20 km, bez danych mapowych.'});
  else if(world.isPack)addChat({system:true,text:'SVIFT R04k: nowy świat Snowdonii (R04g), odległość, fizyka i zapis pozostają zgodne z trasą pokoju.'});
  if(!route.synthetic)addChat({ system: true, text: route.snap ? `Trasa dopasowana do dróg OSM: ${route.snap.coverage}% punktów, średnio ${route.snap.meanOffset} m korekty.` : 'Trasa NIE jest dopasowana do dróg OSM (sprawdź okno serwera).' });
}

