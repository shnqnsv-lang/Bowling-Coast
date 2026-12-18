/* ============================================================
   APP.JS · motor de registro diario con puntos y recompensas
   Todo el contenido (actividades, premios, niveles) viene de config.js.
   Los datos se guardan en el propio dispositivo (localStorage).
   ============================================================ */
'use strict';

const C = window.APP_CONFIG;

/* ---------- Utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const pad = (n) => String(n).padStart(2, '0');
const dkey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dkey(new Date());
const toDate = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (k, n) => { const d = toDate(k); d.setDate(d.getDate() + n); return dkey(d); };
const fmt = (n) => Number(n).toLocaleString('es-ES');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const actById = Object.fromEntries(C.activities.map((a) => [a.id, a]));
const rewById = Object.fromEntries(C.rewards.map((r) => [r.id, r]));

/* ---------- Estado y guardado ---------- */
const emptyState = () => ({ v: 1, name: '', log: {}, spent: [], createdAt: Date.now() });
let S = load();
let view = 'today';

function load() {
  try {
    const raw = localStorage.getItem(C.storageKey);
    if (raw) { const o = JSON.parse(raw); if (o && o.v === 1 && o.log && Array.isArray(o.spent)) return o; }
  } catch (e) { /* sin acceso a almacenamiento: la app sigue funcionando en memoria */ }
  return emptyState();
}
function save() {
  try { localStorage.setItem(C.storageKey, JSON.stringify(S)); }
  catch (e) { toast('⚠️ No se pudo guardar (¿modo privado?)'); }
}

/* ---------- Cálculos ---------- */
const entriesOf = (day) => S.log[day] || [];
const countAct = (day, id) => entriesOf(day).filter((e) => e.act === id).length;
const dayPoints = (day) => entriesOf(day).reduce((s, e) => s + e.pts, 0);
const hasActivity = (day) => entriesOf(day).some((e) => e.act !== '_bonus');
const earnedTotal = () => Object.values(S.log).flat().reduce((s, e) => s + e.pts, 0);
const spentTotal = () => S.spent.reduce((s, x) => s + x.cost, 0);
const balance = () => earnedTotal() - spentTotal();

function levelOf(earned) {
  let idx = 0;
  C.levels.forEach((l, i) => { if (earned >= l.min) idx = i; });
  const cur = C.levels[idx], next = C.levels[idx + 1];
  const pct = next ? Math.min(100, Math.round(((earned - cur.min) / (next.min - cur.min)) * 100)) : 100;
  return { idx, cur, next, pct };
}

function streakInfo() {
  let cur = 0, d = today();
  if (!hasActivity(d)) d = addDays(d, -1);
  while (hasActivity(d)) { cur++; d = addDays(d, -1); }
  const days = Object.keys(S.log).filter(hasActivity).sort();
  let best = 0, run = 0, prev = null;
  for (const k of days) { run = prev && addDays(prev, 1) === k ? run + 1 : 1; best = Math.max(best, run); prev = k; }
  return { cur, best, doneToday: hasActivity(today()) };
}

/* ---------- Acciones ---------- */
function pushEntry(day, entry) { (S.log[day] = S.log[day] || []).push(entry); }

function addAct(id) {
  const a = actById[id]; if (!a) return;
  const day = today();
  if (countAct(day, id) >= a.max) return;
  const lvBefore = levelOf(earnedTotal()).idx;
  const firstOfDay = !hasActivity(day);
  pushEntry(day, { id: uid(), act: id, pts: a.pts, t: Date.now() });
  let msg = `+${a.pts} ${C.currency}`, party = false;
  if (firstOfDay) {
    const s = streakInfo().cur, b = C.streakBonuses[s];
    if (b) { pushEntry(day, { id: uid(), act: '_bonus', pts: b, label: `Racha de ${s} días`, t: Date.now() }); msg = `🔥 ¡Racha de ${s} días! +${a.pts + b} ${C.currency}`; party = true; }
  }
  const lv = levelOf(earnedTotal());
  if (lv.idx > lvBefore) { msg = (party ? msg + ' · ' : '') + `${lv.cur.emoji} ¡Subes a ${lv.cur.name}!`; party = true; }
  save(); render(); toast(msg); if (party) confetti();
}

function removeAct(id) {
  const day = today(), list = entriesOf(day);
  const i = list.map((e) => e.act).lastIndexOf(id);
  if (i < 0) return;
  const remaining = list.filter((_, k) => k !== i);
  const onlyBonusLeft = remaining.every((e) => e.act === '_bonus');
  const finalList = onlyBonusLeft ? [] : remaining;
  const lost = dayPoints(day) - finalList.reduce((s, e) => s + e.pts, 0);
  if (balance() - lost < 0) { toast('Ya has canjeado esos puntos: no se puede quitar'); return; }
  if (finalList.length) S.log[day] = finalList; else delete S.log[day];
  save(); render();
}

function makeCode() {
  const al = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = '';
  for (let i = 0; i < 4; i++) s += al[Math.floor(Math.random() * al.length)];
  return `${C.codePrefix}-${s}`;
}

function redeem(id) {
  const r = rewById[id]; if (!r) return;
  if (balance() < r.cost) { toast('Aún no llegas a los puntos necesarios'); return; }
  openModal(
    `<div style="font-size:54px">${r.emoji}</div><h3>¿Canjear ${esc(r.name)}?</h3><p>Se descontarán <b>${fmt(r.cost)} ${C.currency}</b> de tu saldo.</p>`,
    [{ label: 'Cancelar' }, {
      label: 'Canjear', cls: 'pri', fn: () => {
        const item = { id: uid(), reward: r.id, name: r.name, emoji: r.emoji, cost: r.cost, date: today(), code: makeCode(), delivered: false };
        S.spent.push(item); save(); render(); confetti(); showCode(item.id);
      }
    }]);
}

function showCode(sid) {
  const s = S.spent.find((x) => x.id === sid); if (!s) return;
  openModal(
    `<div style="font-size:54px">${s.emoji}</div><h3>${esc(s.name)}</h3><div class="code bigcode">${esc(s.code)}</div><p>Enseña este código en el mostrador para recoger tu premio.</p><p>Canjeado el ${toDate(s.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })}</p>`,
    [{ label: 'Cerrar', cls: 'pri' }]);
}

function deliver(sid) {
  const s = S.spent.find((x) => x.id === sid); if (!s) return;
  openModal(`<h3>¿Marcar como entregado?</h3><p>Lo hace el personal al dar el premio.<br><b>${esc(s.name)}</b> · ${esc(s.code)}</p>`,
    [{ label: 'Cancelar' }, { label: 'Entregado', cls: 'pri', fn: () => { s.delivered = true; save(); render(); } }]);
}

/* ---------- Datos de demostración (para presentar) ---------- */
function demoData() {
  const st = emptyState(); st.name = 'Alex';
  let seed = 11; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  const offsets = [-14, -13, -12, -10, -9, -8, -6, -5, -4, -3, -2, -1];   // racha de 6 días que acaba AYER: hoy sumas el 7º y salta el bonus
  const bonusDays = { '-12': 3, '-8': 3, '-4': 3 };
  offsets.forEach((o) => {
    const day = addDays(today(), o); const list = [];
    C.activities.forEach((a, i) => {
      let n = 0;
      if (i === 0) n = 1;
      else if (a.max > 1) n = Math.floor(rnd() * Math.min(a.max, 4) * 0.8);
      else n = rnd() > 0.6 ? 1 : 0;
      for (let k = 0; k < n; k++) list.push({ id: uid(), act: a.id, pts: a.pts, t: Date.now() });
    });
    if (bonusDays[String(o)]) { const d = bonusDays[String(o)]; list.push({ id: uid(), act: '_bonus', pts: C.streakBonuses[d] || 0, label: `Racha de ${d} días`, t: Date.now() }); }
    st.log[day] = list;
  });
  const r = C.rewards[0];
  st.spent.push({ id: uid(), reward: r.id, name: r.name, emoji: r.emoji, cost: r.cost, date: addDays(today(), -9), code: `${C.codePrefix}-D3MO`, delivered: true });
  return st;
}

/* ---------- Vistas ---------- */
function vToday() {
  const day = today(), earned = earnedTotal(), lv = levelOf(earned), st = streakInfo();
  const name = esc(S.name || C.welcomeName);
  const dTxt = cap(new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
  const nextB = Object.keys(C.streakBonuses).map(Number).sort((a, b) => a - b).find((k) => k > st.cur);
  let sTitle, sText;
  if (st.cur === 0) { sTitle = 'Sin racha todavía'; sText = 'Registra una actividad hoy para empezar.'; }
  else {
    sTitle = `${st.cur} ${st.cur === 1 ? 'día' : 'días'} seguidos`;
    const left = nextB ? ` · a ${nextB - st.cur} ${nextB - st.cur === 1 ? 'día' : 'días'} del bonus +${C.streakBonuses[nextB]}` : '';
    sText = st.doneToday ? `¡Hoy ya cuenta!${left}` : `¡Registra algo hoy para no perderla!${left}`;
  }
  const acts = C.activities.map((a) => {
    const n = countAct(day, a.id), sub = `+${a.pts} ${C.currency}${a.max > 1 ? ` · máx. ${a.max} al día` : ' · 1 vez al día'}`;
    const ctl = a.max > 1
      ? `<button class="rb" data-do="remove" data-id="${a.id}" aria-label="Quitar uno: ${esc(a.name)}" ${n ? '' : 'disabled'}>−</button><span class="cnt">${n}</span><button class="pb" data-do="add" data-id="${a.id}" aria-label="Sumar uno: ${esc(a.name)}" ${n >= a.max ? 'disabled' : ''}>+</button>`
      : `<button class="tg ${n ? 'on' : ''}" data-do="${n ? 'remove' : 'add'}" data-id="${a.id}">${n ? '✓ Hecho' : 'Marcar'}</button>`;
    return `<div class="row ${n ? 'on' : ''}"><div class="ico">${a.emoji}</div><div class="meta"><b>${esc(a.name)}</b><small>${sub}</small></div><div class="ctl">${ctl}</div></div>`;
  }).join('');
  return `
    <section class="hero">
      <p class="hi">Hola, <b>${name}</b> 👋 · ${dTxt}</p>
      <div class="big">${fmt(balance())}<small>${esc(C.currency)} disponibles</small></div>
      <div class="sub">Hoy has sumado <b>${fmt(dayPoints(day))}</b> ${esc(C.currency)}</div>
      <div class="lv"><div class="badge">${lv.cur.emoji}</div>
        <div class="txt"><b>Nivel ${esc(lv.cur.name)}</b>${lv.next ? ` · faltan ${fmt(lv.next.min - earned)} para ${esc(lv.next.name)}` : ' · ¡nivel máximo!'}
          <div class="bar"><i style="width:${lv.pct}%"></i></div></div></div>
    </section>
    <div class="card streak ${st.cur ? '' : 'off'}"><div class="flame">🔥</div><div><b>${sTitle}</b><p>${sText}</p></div></div>
    <h2>Registro de hoy</h2>${acts}`;
}

function vRewards() {
  const bal = balance();
  const cards = C.rewards.map((r) => {
    const can = bal >= r.cost, pct = Math.min(100, Math.round((bal / r.cost) * 100));
    return `<div class="row reward ${can ? 'can' : ''}"><div class="ico">${r.emoji}</div><div class="meta"><b>${esc(r.name)}</b><small>${fmt(r.cost)} ${esc(C.currency)}${can ? ' · ¡disponible!' : ` · te faltan ${fmt(r.cost - bal)}`}</small><div class="bar"><i style="width:${pct}%"></i></div></div><button class="redeem" data-do="redeem" data-id="${r.id}" ${can ? '' : 'disabled'}>Canjear</button></div>`;
  }).join('');
  const hist = S.spent.length ? [...S.spent].reverse().map((s) =>
    `<div class="row spent"><div class="ico">${s.emoji}</div><div class="meta"><b>${esc(s.name)}</b><small><span class="code">${esc(s.code)}</span> · ${toDate(s.date).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })} · −${fmt(s.cost)}</small></div>${s.delivered ? '<span class="tag ok">Entregado</span>' : `<button class="mini" data-do="showcode" data-id="${s.id}">Ver código</button><button class="mini" data-do="deliver" data-id="${s.id}">Entregar</button>`}</div>`).join('')
    : '<div class="empty">Aún no has canjeado nada.<br>¡Suma puntos y elige tu primer premio!</div>';
  return `<div class="card"><small style="color:var(--muted)">Tu saldo</small><div style="font-size:34px;font-weight:900;color:var(--accent3)">${fmt(bal)} <small style="font-size:14px;color:var(--muted)">${esc(C.currency)}</small></div></div>
    <h2>Premios</h2>${cards}<h2>Mis canjes</h2>${hist}`;
}

function vHistory() {
  const t = today(), days = Object.keys(S.log).filter((k) => S.log[k].length).sort();
  const nActs = Object.values(S.log).flat().filter((e) => e.act !== '_bonus').length;
  const st = streakInfo();
  const week = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const wmax = Math.max(1, ...week.map(dayPoints));
  const bars = week.map((k) => { const p = dayPoints(k); return `<div class="col"><em>${p || ''}</em><i style="height:${Math.max(3, Math.round((p / wmax) * 90))}px"></i><span>${toDate(k).toLocaleDateString('es-ES', { weekday: 'narrow' })}</span></div>`; }).join('');
  const m28 = Array.from({ length: 28 }, (_, i) => addDays(t, i - 27));
  const hmax = Math.max(1, ...m28.map(dayPoints));
  const heat = m28.map((k) => { const p = dayPoints(k), l = p ? Math.ceil((p / hmax) * 4) : 0; return `<div class="l${l} ${k === t ? 'now' : ''}" title="${k}: ${p} ${C.currency}">${toDate(k).getDate()}</div>`; }).join('');
  const list = days.reverse().slice(0, 14).map((k) => {
    const g = {}; S.log[k].forEach((e) => { const key = e.act === '_bonus' ? e.label : e.act; (g[key] = g[key] || { n: 0, pts: 0, e }).n++; g[key].pts += e.pts; });
    const chips = Object.entries(g).map(([key, v]) => v.e.act === '_bonus' ? `<span>🔥 ${esc(key)} · +${v.pts}</span>` : `<span>${actById[key] ? actById[key].emoji : '•'} ${actById[key] ? esc(actById[key].name) : esc(key)}${v.n > 1 ? ` ×${v.n}` : ''} · +${v.pts}</span>`).join('');
    const label = k === t ? 'Hoy' : k === addDays(t, -1) ? 'Ayer' : toDate(k).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
    return `<div class="day"><header><b>${label}</b><span>+${fmt(dayPoints(k))} ${esc(C.currency)}</span></header><div class="chips">${chips}</div></div>`;
  }).join('') || '<div class="empty">Todavía no hay registros.<br>Empieza desde la pestaña Hoy.</div>';
  return `<div class="stats">
      <div class="stat"><b>${fmt(earnedTotal())}</b><span>${esc(C.currency)} ganados en total</span></div>
      <div class="stat"><b>${days.length}</b><span>días con actividad</span></div>
      <div class="stat"><b>${nActs}</b><span>actividades registradas</span></div>
      <div class="stat"><b>${st.best}</b><span>mejor racha (días)</span></div></div>
    <h2>Últimos 7 días</h2><div class="card"><div class="bars">${bars}</div></div>
    <h2>Últimas 4 semanas</h2><div class="card"><div class="heat">${heat}</div><p class="note">Cuanto más intenso el color, más puntos ese día.</p></div>
    <h2>Detalle por día</h2>${list}`;
}

function vSettings() {
  return `<div class="card"><label for="nm">Tu nombre</label><input id="nm" type="text" maxlength="24" placeholder="${esc(C.welcomeName)}" value="${esc(S.name)}" autocomplete="nickname"></div>
    ${window._installEvt ? '<div class="card"><b>Instalar la app</b><p class="note">Añádela a tu pantalla de inicio como una app más.</p><div class="btns"><button class="btn pri" data-do="install">Instalar</button></div></div>' : ''}
    <h2>Presentación</h2><div class="card"><b>Modo demostración</b><p class="note">Carga 2 semanas de datos de ejemplo (con una racha lista para que hoy salte el bonus de 7 días). Sustituye los datos actuales.</p><div class="btns"><button class="btn pri" data-do="demo">Cargar demo</button><button class="btn warn" data-do="reset">Borrar todo</button></div></div>
    <h2>Copia de seguridad</h2><div class="card"><p class="note" style="margin-top:0">Tus datos viven solo en este dispositivo. Copia el texto y guárdalo (notas, correo…) para restaurarlo en otro móvil.</p>
      <textarea id="bk" aria-label="Copia de seguridad" placeholder="Aquí aparece la copia o pega una para restaurar"></textarea>
      <div class="btns"><button class="btn" data-do="export">Copiar copia</button><button class="btn" data-do="import">Restaurar</button></div></div>
    <p class="note" style="text-align:center">${esc(C.appName)} · v1.0 · funciona sin conexión</p>`;
}

/* ---------- Pintado y eventos ---------- */
function render() {
  const views = { today: vToday, rewards: vRewards, history: vHistory, settings: vSettings };
  $('#view').innerHTML = views[view]();
  $$('.tab').forEach((t) => t.classList.toggle('on', t.dataset.view === view));
  $('#hdrBal').textContent = fmt(balance());
}

function setView(v) { view = v; render(); window.scrollTo({ top: 0 }); }

const handlers = {
  add: (d) => addAct(d.id),
  remove: (d) => removeAct(d.id),
  redeem: (d) => redeem(d.id),
  showcode: (d) => showCode(d.id),
  deliver: (d) => deliver(d.id),
  dismissIos: () => { $('#ios').hidden = true; try { localStorage.setItem(C.storageKey + '_ios', '1'); } catch (e) { } },
  demo: () => openModal('<h3>¿Cargar datos de demostración?</h3><p>Se sustituirán los datos actuales de esta app.</p>',
    [{ label: 'Cancelar' }, { label: 'Cargar', cls: 'pri', fn: () => { S = demoData(); save(); setView('today'); toast('Demo cargada ✨'); } }]),
  reset: () => openModal('<h3>¿Borrar todo?</h3><p>Se perderán puntos, historial y canjes. No se puede deshacer.</p>',
    [{ label: 'Cancelar' }, { label: 'Borrar', cls: 'warn', fn: () => { S = emptyState(); save(); setView('today'); toast('Datos borrados'); } }]),
  export: () => {
    const txt = JSON.stringify(S), ta = $('#bk'); ta.value = txt; ta.select();
    (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast('Copia copiada ✔'), () => toast('Selecciona el texto y cópialo'));
  },
  import: () => {
    try {
      const o = JSON.parse($('#bk').value);
      if (!o || o.v !== 1 || typeof o.log !== 'object' || !Array.isArray(o.spent)) throw new Error('formato');
      openModal('<h3>¿Restaurar copia?</h3><p>Sustituirá los datos actuales.</p>', [{ label: 'Cancelar' }, { label: 'Restaurar', cls: 'pri', fn: () => { S = o; save(); setView('today'); toast('Datos restaurados ✔'); } }]);
    } catch (e) { toast('Ese texto no es una copia válida'); }
  },
  install: async () => { const ev = window._installEvt; if (!ev) return; ev.prompt(); await ev.userChoice; window._installEvt = null; render(); }
};

document.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab'); if (tab) { setView(tab.dataset.view); return; }
  const mb = e.target.closest('[data-mb]');
  if (mb) { const m = $('#modal'), b = m._btns[+mb.dataset.mb]; closeModal(); if (b && b.fn) b.fn(); return; }
  if (e.target.id === 'modal') { closeModal(); return; }
  const el = e.target.closest('[data-do]'); if (el && handlers[el.dataset.do]) handlers[el.dataset.do](el.dataset);
});
document.addEventListener('change', (e) => { if (e.target.id === 'nm') { S.name = e.target.value.trim(); save(); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

/* ---------- Modal, aviso y confeti ---------- */
function openModal(html, buttons) {
  const m = $('#modal');
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}<div class="sheet-btns">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-mb="${i}">${esc(b.label)}</button>`).join('')}</div></div>`;
  m._btns = buttons; m.hidden = false;
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }

let toastTimer;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = $('#fx'), ctx = cv.getContext('2d'), w = (cv.width = innerWidth), h = (cv.height = innerHeight);
  const cs = getComputedStyle(document.documentElement);
  const cols = ['--accent', '--accent2', '--accent3', '--good'].map((v) => cs.getPropertyValue(v).trim() || '#fff');
  const ps = Array.from({ length: 90 }, () => ({ x: w / 2, y: h * 0.38, vx: (Math.random() - 0.5) * 13, vy: Math.random() * -13 - 3, r: Math.random() * 5 + 3, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6, va: (Math.random() - 0.5) * 0.4 }));
  const t0 = performance.now();
  (function frame(t) {
    const dt = t - t0; ctx.clearRect(0, 0, w, h);
    ps.forEach((p) => { p.vy += 0.36; p.x += p.vx; p.y += p.vy; p.a += p.va; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - dt / 1800); ctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); ctx.restore(); });
    if (dt < 1800) requestAnimationFrame(frame); else ctx.clearRect(0, 0, w, h);
  })(t0);
}

/* ---------- Arranque ---------- */
(function init() {
  const root = document.documentElement.style;
  Object.entries(C.theme || {}).forEach(([k, v]) => root.setProperty('--' + k, v));
  const meta = $('meta[name=theme-color]'); if (meta && C.theme) meta.content = C.theme.bg;
  document.title = C.appName;
  $('#brandEmoji').textContent = C.headerEmoji;
  if (C.logo) {
    const el = $('#brandEmoji'), im = new Image();
    im.alt = ''; im.width = 44; im.height = 44; im.src = C.logo;
    im.onload = () => { el.classList.add('has-logo'); el.textContent = ''; el.appendChild(im); };   // si la imagen falla, se queda el emoji
  } $('#brandName').textContent = C.appName;
  $('#brandTag').textContent = C.tagline; $('#hdrCur').textContent = C.currency;

  // Aviso de instalación en iPhone/iPad (Safari no la ofrece solo)
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  let seen = false; try { seen = !!localStorage.getItem(C.storageKey + '_ios'); } catch (e) { }
  if (isIOS && !standalone && !seen) $('#ios').hidden = false;

  // Botón de instalar en Android/Chrome
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); window._installEvt = e; if (view === 'settings') render(); });

  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => { });
  render();
})();
