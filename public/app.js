// ACM — panel. Sin framework: rutas por hash, render con plantillas y delegación de eventos.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: d, minimumFractionDigits: d });
const usd = (n) => 'USD ' + fmt(Math.round(n));

const LOGO = () => '<img class="logo" src="/logo.png" alt="" aria-hidden="true">';
// íconos oficiales de cada red (trazos de Simple Icons, iguales a los de las marcas)
const NETS = {
  instagram: { name: 'Instagram', svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/></svg>' },
  facebook: { name: 'Facebook', svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#fff"/><path fill="#0866FF" d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/></svg>' },
  tiktok: { name: 'TikTok', svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#25F4EE" transform="translate(-.6 -.6)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#FE2C55" transform="translate(.6 .6)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#fff" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>' },
  youtube: { name: 'YouTube', svg: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M8.5 7.5h8v9h-8z"/><path fill="#FF0000" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>' },
};
// nombre de una cuenta: el que trajo la conexión, o la red mientras no está conectada
// «@usuario» sin repetir la arroba (los de YouTube ya vienen con @)
const at = (h) => '@' + String(h || '').replace(/^@+/, '');
const accName = (a) => a.connected_as || a.handle ? (a.connected_as || at(a.handle)) : `${NETS[a.network]?.name || a.network} sin conectar`;
const ACC_STATUS = { pendiente: 'Sin conectar', conectada: 'Conectada', error: 'Con error', pausada: 'Pausada', manual: 'A mano' };
const ICON = {
  home: 'M3 11.5 12 4l9 7.5M5 10v10h14V10',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  x: 'M6 6l12 12M18 6 6 18',
  send: 'M21 3 10 14M21 3l-7 18-4-7-7-4 18-7z',
  dots: 'M12 5.5h.01M12 12h.01M12 18.5h.01',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  phone: 'M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM11 18.5h2',
  check: 'm5 12 5 5 9-10',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  up: 'M12 16V4m0 0-5 5m5-5 5 5M4 20h16',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4',
  pause: 'M9 5v14M15 5v14',
  play: 'M7 5v14l11-7Z',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  refresh: 'M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7',
  star: 'm12 3 2.7 5.6 6.2.9-4.5 4.4 1.1 6.1L12 17l-5.5 3 1.1-6.1L3.1 9.5l6.2-.9z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-5-5',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  move: 'M12 3v18M3 12h18M12 3l-3 3m3-3 3 3M12 21l-3-3m3 3 3-3M3 12l3-3m-3 3 3 3M21 12l-3-3m3 3-3 3',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5',
  flask: 'M9 3h6M10 3v6L4.5 18.5A1.7 1.7 0 0 0 6 21h12a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M16 3.5a4 4 0 0 1 0 7.5M19 14a5 5 0 0 1 3 5v2',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  heart: 'M12 20s-7-4.4-9.2-8.6A5 5 0 0 1 12 6a5 5 0 0 1 9.2 5.4C19 15.6 12 20 12 20z',
  chat: 'M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z',
  share: 'M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  ext: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
};
const icon = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[k]}"/></svg>`;
const netBadge = (n) => `<span class="net ${n}" title="${NETS[n]?.name || n}">${NETS[n]?.svg || ''}</span>`;
// pastillas de métricas: vistas (azul), me gusta (rojo), comentarios (naranja), compartidos (verde), % (gris)
const MP = { views: ['▶', 'Vistas'], likes: ['♥', 'Me gusta'], comments: ['💬', 'Comentarios'], shares: ['↗', 'Compartidos'], rate: ['%', 'Interacción'] };
const mpill = (k, v, txt) => v == null || v === '' ? '' : `<span class="mp mp-${k}" title="${MP[k][1]}"><b aria-hidden="true">${MP[k][0]}</b>${txt ?? fmtK(v)}</span>`;
const initials = (s) => String(s || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
// size: true o 'lg' = grande, 'sm' = chico (barra lateral)
const avatar = (p, size) => { const c = `avatar${size === 'sm' ? ' sm' : size ? ' lg' : ''}`; return p.photo
  ? `<img class="${c}" src="/media/${esc(p.photo)}" alt="">`
  : `<span class="${c}" style="background:${esc(p.color)}">${esc(initials(p.name))}</span>`; };
function daysTo(date) {
  if (!date) return null;
  const t = new Date(date + 'T00:00:00'); const now = new Date(); now.setHours(0, 0, 0, 0);
  return Math.round((t - now) / 864e5);
}
const countdown = (p) => { const d = daysTo(p.election_date); if (d === null) return ''; return `<span class="chip countdown">${d > 1 ? `Faltan ${d} días` : d === 1 ? 'Mañana es la elección' : d === 0 ? 'Hoy es la elección' : 'Elección terminada'}</span>`; };
const fmtDate = (s) => new Date(String(s).replace(' ', 'T')).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
const fmtTime = (s) => new Date(s.replace(' ', 'T')).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
const pdate = (s) => new Date(String(s).replace(' ', 'T'));
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const fmtShort = (s) => new Date(String(s).slice(0, 10) + 'T12:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
const fmtDay = (s) => pdate(s).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' });
const fmtK = (n) => n >= 1e6 ? fmt(n / 1e6, 1) + ' M' : n >= 1e4 ? fmt(n / 1e3) + ' mil' : fmt(n);
const localInput = (d) => { const z = new Date(d.getTime() - d.getTimezoneOffset() * 6e4); return z.toISOString().slice(0, 16); };

// ---------- api ----------
async function api(url, opt = {}) {
  const o = { ...opt, headers: { ...(opt.headers || {}) } };
  if (o.body && !(o.body instanceof FormData)) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(o.body); }
  const r = await fetch(url, o);
  if (r.status === 401 && !url.endsWith('/login')) { state.authed = false; render(); throw new Error('Sin sesión'); }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Algo falló'), { data, status: r.status });
  return data;
}
function toast(msg, err, action) {
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg;
  if (action) {
    const b = document.createElement('button'); b.className = 'toast-act'; b.textContent = action.label;
    b.addEventListener('click', () => { t.remove(); action.fn(); }, { once: true });
    t.append(b);
  }
  $('#toasts').append(t); setTimeout(() => t.remove(), action ? 6000 : 3200);
}
const fail = (e) => toast(e.message || 'Algo falló', true);

// ---------- estado ----------
const state = { authed: false, me: null, projects: [], project: null, accounts: [], reels: [], posts: [], uploads: [] };
// qué puede ver cada rol (el servidor igual niega lo que no corresponde)
const isGeneral = () => state.me?.role === 'general', isContent = () => ['sombra', 'editor'].includes(state.me?.role), isEditor = () => state.me?.role === 'editor', contentHome = () => (isEditor() ? 'aprobar' : 'crudos'), canUsers = () => ['general', 'admin'].includes(state.me?.role);
// a quién le llega: en un club, socios; en política, vecinos
const gente = (p = state.project, pl = true) => p?.kind === 'politica' ? (pl ? 'vecinos' : 'vecino') : (pl ? 'socios' : 'socio');
const ROLE_NAME = { general: 'Administrador general', admin: 'Administrador del dirigente', editor: 'Editor del dirigente', sombra: 'Sombra del dirigente' };
// en el celular el calendario arranca en Lista (la grilla del mes queda en iconitos)
const calDef = () => { try { return matchMedia('(max-width: 560px)').matches ? 'lista' : 'mes'; } catch { return 'mes'; } };
try { state.calMode = localStorage.getItem('acm.calMode') || calDef(); } catch { state.calMode = calDef(); }

async function loadProjects() { state.projects = await api('/api/projects'); }
async function loadProject(id) {
  if (isContent()) { const [p, r, a, s] = await Promise.all([api(`/api/projects/${id}`), api(`/api/projects/${id}/reels`), api(`/api/projects/${id}/accounts`), api(`/api/projects/${id}/posts`)]); state.project = p; state.reels = r; state.accounts = a; state.posts = s; return; }
  const [p, a, r, s] = await Promise.all([api(`/api/projects/${id}`), api(`/api/projects/${id}/accounts`), api(`/api/projects/${id}/reels`), api(`/api/projects/${id}/posts`)]);
  state.project = p; state.accounts = a; state.reels = r; state.posts = s;
  // qué redes se conectan con un clic (el botón de Facebook también está en Meta Ads)
  if (state.oauth === undefined) state.oauth = await api('/api/oauth').catch(() => null);
}

function route() {
  const [, a, id, tab, sub] = location.hash.replace(/^#/, '').split('/');
  if (a === 'p' && id) return { view: 'project', id: Number(id), tab: tab || 'resumen', sub: Number(sub) || 0 };
  if (a === 'lab') return { view: 'lab', tab: id || 'corridas' };
  if (a === 'usuarios') return { view: 'users' };
  return { view: 'home' };
}

// ---------- render ----------
async function render() {
  const app = $('#app');
  if (!state.authed) {
    // sin sesión: en la raíz, el home público; con un link adentro (o «Entrar»), el ingreso
    const h = location.hash.replace(/^#\/?/, '');
    // home oculto por ahora: se vuelve a mostrar poniendo HOME_PUBLICO en true
    if (!h && HOME_PUBLICO) { app.innerHTML = landingView(); window.scrollTo(0, 0); wireLanding(); return; }
    app.innerHTML = loginView(); wireReels(app); $('#em')?.focus(); return;
  }
  let r = route();
  // un administrador de dirigente, un editor o una sombra van directo a su proyecto; el editor a Para aprobar, la sombra a Subir crudos
  if (!isGeneral() && (r.view === 'home' || r.view === 'lab' || (r.view === 'project' && r.id !== state.me?.project_id))) { location.replace(`#/p/${state.me.project_id}${isContent() ? `/${contentHome()}` : ''}`); return; }
  if (r.view === 'users' && !canUsers()) { location.replace('#'); return; }
  if (!isGeneral() && !isContent() && r.view === 'project' && r.tab === 'memoria') { location.replace(`#/p/${r.id}`); return; }
  if (isContent() && r.view === 'project' && !(isEditor() ? ['crudos', 'aprobar', 'calendario'] : ['crudos', 'calendario']).includes(r.tab)) { location.replace(`#/p/${r.id}/${contentHome()}`); return; }
  try {
    await loadProjects();
    if (state.storage == null) state.storage = await api('/api/storage').catch(() => ({ r2: false }));
    if (r.view === 'project') { await loadProject(r.id); state.sub = r.sub; if (r.tab === 'campanas') state.camps = await api(`/api/projects/${r.id}/campaigns`); if (r.tab === 'aprobar') state.review = await api(`/api/projects/${r.id}/review`); if (r.tab === 'calendario' && !isContent()) state.best = await api(`/api/projects/${r.id}/best-times`).catch(() => null); if ((r.tab || 'resumen') === 'resumen' && !r.sub && !isContent()) state.perf = await api(`/api/projects/${r.id}/performance?days=${state.perfDays || 30}`).catch(() => null); if (r.tab === 'comentarios') state.inbox = await api(`/api/projects/${r.id}/inbox`); if (r.tab === 'memoria') state.memory = await api(`/api/projects/${r.id}/memory`); if (r.tab === 'investigacion') state.agent = (await api('/api/agent')).ready; }
    else if (r.view === 'lab') await loadLab(r.tab);
    else if (r.view === 'users') state.users = await api('/api/users');
    else state.overview = await api('/api/overview');
    if (r.view === 'project') aplicarNombres();
  } catch (e) { if (e.message !== 'Sin sesión') { fail(e); location.hash = ''; } return; }
  const head = r.view === 'users' ? `<div><h1 class="page-title">Usuarios</h1><p class="lead">${isGeneral() ? 'Quién entra a ACM y qué puede hacer.' : 'El equipo de contenido de tu dirigente: los editores dicen qué video va y cuál no; las sombras solo suben crudos.'}</p></div><button class="btn primary" data-act="user-new">${icon('plus')} ${isGeneral() ? 'Nuevo usuario' : 'Sumar al equipo'}</button>` : r.view === 'lab' ? `<div><h1 class="page-title">Laboratorio</h1><p class="lead">Lo que hizo ACM paso a paso, el banco de pruebas y el control técnico de los videos.</p></div>` : r.view === 'project' ? projectHead(state.project) : `<div><h1 class="page-title">Inicio</h1><p class="lead">Todas las campañas, sus cuentas y lo que sale publicado.</p></div><button class="btn primary" data-act="new-project">${icon('plus')} Nuevo proyecto</button>`;
  const body = r.view === 'users' ? usersView() : r.view === 'lab' ? labView(r.tab) : r.view === 'project' ? projectView(r.tab) : homeView();
  // los videos que ya estaban cargados se reusan: volver a dibujar la página no los deja en negro mientras recargan
  // (un mismo video puede estar dos veces, como en la Grilla: celu y compu)
  const keep = new Map();
  for (const v of app.querySelectorAll('video[src]')) if (v.readyState >= 2 && v.paused) { const k = v.getAttribute('src'); keep.set(k, [...(keep.get(k) || []), v]); }
  app.innerHTML = `
  <div class="layout">
    <header class="mobilebar"><button class="burger" data-act="menu" aria-label="Abrir menú"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>ACM</header>
    <div class="scrim" data-act="menu"></div>
    <aside class="side">${sideNav(r)}</aside>
    <div class="main"><header class="topbar">${head}</header><main class="page ${viewKey() !== state.lastView ? 'enter' : ''}">${body}</main></div>
  </div>`;
  if (keep.size) app.querySelectorAll('video[src]').forEach((v) => { const old = keep.get(v.getAttribute('src'))?.shift(); if (old && old !== v) { old.className = v.className; v.replaceWith(old); } });
  afterRender(r);
}

function sideNav(r) {
  return `
  <a class="brand" href="#"><span class="mark">${LOGO()}ACM</span><span class="sub">Agentic Campaign Manager</span></a>
  <nav aria-label="Principal">
    ${isGeneral() ? `<a class="item ${r.view === 'home' ? 'active' : ''}" href="#">${icon('home', 20)}<span class="t">Inicio</span></a>
    <a class="item ${r.view === 'lab' ? 'active' : ''}" href="#/lab">${icon('flask', 20)}<span class="t">Laboratorio</span></a>` : ''}
    ${canUsers() ? `<a class="item ${r.view === 'users' ? 'active' : ''}" href="#/usuarios">${icon('users', 20)}<span class="t">Usuarios</span></a>` : ''}
    ${isContent() ? '' : `<button class="item pal-btn" data-act="palette">${icon('search', 20)}<span class="t">Buscar</span><kbd>⌘K</kbd></button>`}
    <div class="nav-label">Proyectos</div>
    ${pinnedFirst(state.projects).map((p) => `<a class="item ${r.id === p.id ? 'active' : ''} ${isPinned(p.id) ? 'pinned' : ''}" href="#/p/${p.id}">${avatar(p, 'sm')}<span class="t">${esc(p.name)}</span>${p.review_pending ? `<span class="count" title="Recortes para aprobar">${p.review_pending}</span>` : ''}<button class="pin" data-act="pin" data-pin="${p.id}" title="${isPinned(p.id) ? 'Desfijar' : 'Fijar arriba'}" aria-label="${isPinned(p.id) ? 'Desfijar' : 'Fijar arriba'}" aria-pressed="${isPinned(p.id)}">${icon('star', 14)}</button></a>`).join('')}
    ${isGeneral() ? `<button class="item add" data-act="new-project">${icon('plus', 20)}<span class="t">Nuevo proyecto</span></button>` : ''}
  </nav>
  <div class="side-foot"><span class="live" title="${esc(ROLE_NAME[state.me?.role] || '')}"><i></i>${esc(state.me?.name || 'En línea')}</span><button data-act="logout">Salir</button></div>`;
}

// ---------- home público (antes de entrar) ----------
// Capturas reales de ACM (proyecto de demostración ficticio) y fotos libres de Unsplash (public/landing/CREDITOS.txt).
const HOME_PUBLICO = false;
const LD = (n) => `/landing/${n}`;
// reel vertical de ejemplo (videos libres de Mixkit): arranca solo cuando está en pantalla, ver wireReels
// los videos se miran con la vista liviana si ya está hecha ('-' = no hace falta); publicar y descargar usan siempre el original
const vsrc = (r) => `/media/${r.preview && r.preview !== '-' ? r.preview : r.file}`;
const vsrcP = (x) => vsrc({ file: x.reel_file, preview: x.reel_preview });
const REEL = (i) => `<video class="reel" src="/landing/r${i}.mp4" poster="/landing/r${i}.jpg" muted loop playsinline preload="none" aria-hidden="true"></video>`;
function landingView() {
  const words = ['Instagram', 'Facebook', 'TikTok', 'YouTube', 'Edición automática', 'Aprobación del equipo', 'Calendario', 'Grilla del perfil', 'Comentarios por segundo', 'Roles y permisos'];
  const band = [...words, ...words].map((w) => `<span>${w}</span><i></i>`).join('');
  // pared de videos verticales: tres columnas que se deslizan en sentidos opuestos
  const col = (ids, dir, dur) => `<div class="hm-col ${dir}" style="--t:${dur}s"><div class="hm-col-in">${[...ids, ...ids].map((i) => `<figure>${REEL(i)}</figure>`).join('')}</div></div>`;
  const NET = ['instagram', 'facebook', 'tiktok', 'youtube'];
  return `<div class="hm">
    <header class="hm-nav"><a class="lg-mark" href="#">${LOGO()}<div><b>ACM</b><span>Agentic Campaign Manager</span></div></a>
      <nav><a href="#" data-act="ld-go" data-to="hm-flujo">Cómo funciona</a><a href="#" data-act="ld-go" data-to="hm-bento">Qué incluye</a><a href="#" data-act="ld-go" data-to="hm-redes">Redes</a><a href="#" data-act="ld-go" data-to="hm-equipo">Equipo</a><a href="/acerca">Sobre ACM</a></nav>
      <a class="btn primary" href="#/entrar">Entrar</a></header>

    <section class="hm-hero">
      <div class="hm-glow g1"></div><div class="hm-glow g2"></div>
      <div class="hm-hero-copy">
        <span class="hm-pill"><b>Nuevo</b> Edición automática a partir del video crudo</span>
        <h1>Tus campañas en redes, <span class="hm-grad">de punta a punta.</span></h1>
        <p>Del video que graba el equipo a la publicación en Instagram, Facebook, TikTok y YouTube. Versiones editadas, aprobación con comentarios y el calendario de todas las cuentas en un solo lugar.</p>
        <div class="hm-cta"><a class="btn primary" href="#/entrar">Entrar a ACM</a><a class="btn" href="#" data-act="ld-go" data-to="hm-flujo">Ver cómo funciona ${icon('right', 16)}</a></div>
        <div class="hm-nets">${NET.map(netBadge).join('')}<span>Con la conexión oficial de cada red</span></div>
      </div>
      <div class="hm-wall" aria-hidden="true">${col([1, 2, 3, 4], 'up', 38)}${col([5, 6, 7, 8, 13], 'down', 44)}${col([9, 10, 11, 12, 14], 'up', 41)}</div>
    </section>

    <div class="hm-band"><div class="hm-track">${band}</div></div>

    <section class="hm-sec" id="hm-flujo">
      <div class="hm-head hm-rev"><span class="hm-kick">Cómo funciona</span><h2>Del video crudo al video publicado</h2><p>El equipo sube lo que grabó. ACM encuentra los mejores momentos, arma varias versiones y las deja listas para aprobar.</p></div>
      <div class="hm-flow">
        <div class="hm-raw hm-rev"><div class="hm-raw-strip">${[5, 9, 4, 12, 7, 1, 6, 11].map((i) => `<img src="${LD(`r${i}.jpg`)}" alt="" loading="lazy">`).join('')}</div><div class="hm-raw-cap"><span class="hm-dot-rec"></span>Crudo · 1 h 12 min</div></div>
        <div class="hm-arrow hm-rev">${icon('right', 22)}</div>
        <div class="hm-vers">${[[2, 'Gancho con pregunta'], [6, 'Frase del vecino'], [11, 'Directo al punto']].map(([i, t], k) => `<figure class="hm-ver hm-rev" style="--d:${k * 0.15}s">${REEL(i)}<figcaption><b>Versión ${k + 1}</b>${t}</figcaption></figure>`).join('')}</div>
      </div>
      <ol class="hm-line">${[['Subís el material', 'Los videos tal como se grabaron, desde la compu o el celu.'], ['Salen versiones', 'Con el estilo de cada cuenta: textos, subtítulos, música y ritmo.'], ['El equipo aprueba', 'Comenta en el segundo exacto y aprueba o pide un cambio.'], ['Se publica y se mide', 'Cada pieza sale a su hora en cada red y se sigue cómo rinde.']].map(([t, d], i) => `<li class="hm-rev" style="--d:${i * 0.12}s"><span class="hm-big">0${i + 1}</span><h3>${t}</h3><p>${d}</p></li>`).join('')}</ol>
    </section>

    <section class="hm-sec" id="hm-bento">
      <div class="hm-head hm-rev"><span class="hm-kick">Qué incluye</span><h2>Todo el circuito en una sola herramienta</h2><p>Pantallas reales de ACM, con un proyecto de ejemplo.</p></div>
      <div class="hm-bento">
        <article class="hm-tile t-ver hm-rev"><div class="hm-tile-tx"><h3>Las versiones, lado a lado</h3><p>Cada momento con sus versiones para mirar, comparar y aprobar ahí mismo.</p></div><div class="hm-tile-img"><img src="${LD('b-versiones.jpg')}" alt="Pantalla Para aprobar" loading="lazy"></div></article>
        <article class="hm-tile t-com dark hm-rev" style="--d:.1s"><div class="hm-tile-tx"><h3>Comentarios en el segundo exacto</h3><p>Se pausa, se escribe y queda marcado en la línea del video.</p></div><div class="hm-tile-img"><img src="${LD('b-comentarios.jpg')}" alt="Una versión con dos comentarios marcados en la línea del video" loading="lazy"></div></article>
        <article class="hm-tile t-sem hm-rev" style="--d:.15s"><div class="hm-tile-tx"><h3>La semana de todas las cuentas</h3><p>Cada publicación con su foto, su hora y su red. Arrastrás una y cambia de día.</p></div><div class="hm-tile-img"><img src="${LD('b-semana.jpg')}" alt="Calendario semanal" loading="lazy"></div></article>
        <article class="hm-tile t-mes hm-rev" style="--d:.2s"><div class="hm-tile-tx"><h3>El mes de un vistazo</h3><p>Mes, semana, lista y la grilla de cada perfil.</p></div><div class="hm-tile-img"><img src="${LD('app-mes.jpg')}" alt="Calendario mensual" loading="lazy"></div></article>
      </div>
    </section>

    <section class="hm-sec hm-redes" id="hm-redes">
      <div class="hm-redes-l hm-rev"><span class="hm-kick">Redes</span><h2>Una publicación, cuatro redes</h2><p>Cada cuenta se conecta con el inicio de sesión oficial de la red y el permiso de quien la administra. ACM publica solo lo que el equipo aprobó, a la hora que se programó.</p>
        <div class="hm-redes-reel">${REEL(7)}</div></div>
      <ul class="hm-redes-list">${[['instagram', 'Instagram', 'Reels en la cuenta profesional, con su texto y su portada.', 'Reels'], ['facebook', 'Facebook', 'Reels en las páginas que administra el equipo.', 'Reels'], ['tiktok', 'TikTok', 'Sale directo o queda como borrador para terminarlo en la app.', 'Directo o borrador'], ['youtube', 'YouTube', 'Los videos verticales suben al canal como Shorts.', 'Shorts']].map(([n, t, d, f], i) => `<li class="hm-rev" style="--d:${i * 0.1}s">${netBadge(n)}<div><h3>${t}</h3><p>${d}</p></div><span class="hm-redes-tag">${f}</span></li>`).join('')}</ul>
    </section>

    <section class="hm-sec" id="hm-equipo">
      <div class="hm-head hm-rev"><span class="hm-kick">Para todo el equipo</span><h2>Cada persona ve lo que necesita</h2></div>
      <div class="hm-roles">${[['Quien maneja la campaña', 'Arma el plan, conecta las cuentas, ve el calendario completo y cómo rinde cada publicación.'], ['Equipo de contenido', 'Sube los crudos, comenta cada versión, aprueba y ve el calendario.'], ['Aprobar desde un link', 'Para quien no tiene usuario: aprueba o pide cambios desde el celu, con un link que vence.']].map(([t, d], i) => `<div class="hm-role hm-rev" style="--d:${i * 0.12}s"><h3>${t}</h3><p>${d}</p></div>`).join('')}</div>
    </section>

    <section class="hm-final hm-rev">
      <div class="hm-final-strip" aria-hidden="true"><div class="hm-final-in">${[...Array(2)].map(() => [1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 4, 8, 12].map(REEL).join('')).join('')}</div></div>
      <div class="hm-final-tx"><h2>¿Ya tenés usuario?</h2><p>Entrá con el mail y la contraseña que te dio tu equipo.</p><a class="btn primary" href="#/entrar">Entrar a ACM</a></div>
    </section>

    <footer class="hm-foot">
      <div class="hm-foot-top">
        <div class="hm-foot-brand"><a class="lg-mark" href="#">${LOGO()}<div><b>ACM</b><span>Agentic Campaign Manager</span></div></a><p>Contenido para redes, del video crudo a la publicación, con el equipo aprobando cada pieza.</p></div>
        <div class="hm-foot-col"><b>Producto</b><a href="#" data-act="ld-go" data-to="hm-flujo">Cómo funciona</a><a href="#" data-act="ld-go" data-to="hm-bento">Qué incluye</a><a href="#" data-act="ld-go" data-to="hm-redes">Redes</a><a href="#" data-act="ld-go" data-to="hm-equipo">Equipo</a><a href="#/entrar">Entrar</a></div>
        <div class="hm-foot-col"><b>Legal</b><a href="/acerca">Sobre ACM</a><a href="/privacidad">Privacidad</a><a href="/terminos">Términos</a></div>
        <div class="hm-foot-col"><b>Contacto</b><a href="mailto:sincro.support@gmail.com">sincro.support@gmail.com</a></div>
      </div>
      <div class="hm-foot-bot"><span>© ${new Date().getFullYear()} ACM</span><span>Instagram · Facebook · TikTok · YouTube</span></div>
    </footer>
  </div>`;
}
// animaciones del home: aparecer al entrar en pantalla y la inclinación del navegador del inicio
function wireLanding() {
  const root = $('.hm'); if (!root) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
  root.querySelectorAll('.hm-rev').forEach((el) => io.observe(el));
  const onScroll = () => { if (!document.body.contains(root)) { window.removeEventListener('scroll', onScroll); return; } root.classList.toggle('scrolled', window.scrollY > 10); };
  window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
  wireReels(root);
}
// los reels de ejemplo se reproducen solo mientras se ven (son muchos: no gastar datos ni batería en los de afuera)
function wireReels(root) {
  const vids = root.querySelectorAll('video.reel'); if (!vids.length) return;
  const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const v = e.target;
    if (!document.body.contains(v)) { io.unobserve(v); return; }
    if (e.isIntersecting && !quieto) v.play().catch(() => {}); else v.pause();
  }), { rootMargin: '120px' });
  vids.forEach((v) => io.observe(v));
}

function loginView() {
  const NET = ['instagram', 'tiktok', 'facebook', 'youtube'];
  // reels de ejemplo (videos libres, nada de reels de clientes: la pantalla es pública)
  const col = (ids, dir, dur) => `<div class="hm-col ${dir}" style="--t:${dur}s"><div class="hm-col-in">${[...ids, ...ids].map((i) => `<figure>${REEL(i)}</figure>`).join('')}</div></div>`;
  return `<div class="login2">
    <section class="lg-brand">
      <div class="lg-mark">${LOGO()}<div><b>ACM</b><span>Agentic Campaign Manager</span></div></div>
      <div class="lg-copy">
        <h1>Tus campañas en redes, de punta a punta.</h1>
        <ul class="lg-points">
          <li><span>1</span><div><b>Del crudo al video</b>Subís el video tal como se grabó y salen versiones editadas listas para publicar.</div></li>
          <li><span>2</span><div><b>El equipo aprueba</b>Cada versión se revisa, se comenta en el segundo exacto y se aprueba.</div></li>
          <li><span>3</span><div><b>Publica y mide</b>Instagram, Facebook, TikTok y YouTube, con su calendario y sus números.</div></li>
        </ul>
      </div>
      <div class="lg-art hm-wall" aria-hidden="true">${col([3, 8, 12, 1], 'up', 40)}${col([13, 6, 2, 10], 'down', 46)}${col([7, 14, 4, 9], 'up', 43)}</div>
      <div class="lg-nets" aria-hidden="true">${NET.map(netBadge).join('')}<span>Publica en las cuatro redes con su API oficial</span></div>
    </section>
    <section class="lg-side">
      <div class="lg-top">${HOME_PUBLICO ? `<a class="lg-back small" href="#">${icon('left', 14)} Volver al inicio</a>` : '<span></span>'}<span class="small muted">¿Primera vez? Tu usuario te lo da quien administra el proyecto.</span></div>
      <form id="login-form" class="lg-form">
        <div class="lg-mark sm">${LOGO()}<b>ACM</b></div>
        <div><h2>Entrá a tu cuenta</h2><p class="muted">Con el mail y la contraseña que te dio tu equipo.</p></div>
        <label class="field">Mail<input class="input" id="em" type="email" autocomplete="username" placeholder="nombre@equipo.com"></label>
        <label class="field">Contraseña<span class="lg-pw"><input class="input" id="pw" type="password" autocomplete="current-password" required><button type="button" class="lg-eye" data-act="pw-toggle" aria-label="Mostrar la contraseña">Ver</button></span></label>
        <div class="err" id="login-err"></div>
        <button class="btn primary lg-go" type="submit">Entrar</button>
        <div class="lg-sep"><span>¿No podés entrar?</span></div>
        <p class="lg-help small muted">Pedile a quien administra tu proyecto que te genere una contraseña nueva.</p>
      </form>
      <footer class="lg-foot small muted"><span>© ${new Date().getFullYear()} ACM</span><nav><a href="/acerca">Sobre ACM</a><a href="/privacidad">Privacidad</a><a href="/terminos">Términos</a></nav></footer>
    </section>
  </div>`;
}

// ---------- inicio ----------
function homeView() {
  const P = state.projects, O = state.overview || { upcoming: [], upcoming14: [], networks: [], byProject: [], next: [] };
  const sum = (k) => P.reduce((a, p) => a + (p[k] || 0), 0);
  const nets = (pid) => O.byProject.filter((x) => x.project_id === pid);
  const nextOf = (pid) => O.next.find((x) => x.project_id === pid)?.at;
  const kpis = `<div class="home-kpis">
    <div><span class="lbl">Proyectos</span><b>${P.length}</b><span class="sub">${fmt(sum('padron'))} personas en los padrones</span></div>
    <div><span class="lbl">Cuentas conectadas</span><b>${sum('accounts_live')}<small>/${sum('accounts')}</small></b><span class="sub">en ${O.networks.length} redes</span></div>
    <div><span class="lbl">Videos</span><b>${sum('reels')}</b><span class="sub">cargados en total</span></div>
    <div><span class="lbl">Programadas</span><b>${sum('scheduled')}</b><span class="sub">${sum('published')} ya publicadas</span></div>
    <div><span class="lbl">Pauta</span><b>${usd(P.reduce((a, p) => a + (Number(p.pauta?.budget) || 0), 0))}</b><span class="sub">invertida en todos</span></div>
  </div>`;
  const rows = P.map((p) => { const c = pautaCalc(p, p.pauta); const dE = daysTo(p.election_date); const nx = nextOf(p.id); return `
    <a class="hp" href="#/p/${p.id}" style="--c:${esc(p.color)}">
      <div class="hp-who">${avatar(p, true)}<div class="hp-name"><b>${esc(p.name)}</b><span>${esc([p.role, p.org].filter(Boolean).join(' · ') || 'Sin cargo cargado')}</span></div>${countdown(p)}</div>
      <div class="hp-stats">
        <div><span class="lbl">Elección</span><b>${dE === null ? '—' : dE >= 0 ? dE + ' días' : 'Terminó'}</b><span>${p.election_date ? fmtShort(p.election_date) : 'sin fecha'}${p.propaganda_until ? ' · propaganda hasta ' + fmtShort(p.propaganda_until) : ''}</span></div>
        <div><span class="lbl">Padrón</span><b>${p.padron ? fmt(p.padron) : '—'}</b><span>${p.padron_contacts ? fmt(p.padron_contacts) + ' contactables' : 'sin archivo'}</span></div>
        <div><span class="lbl">Cuentas</span><b>${p.accounts_live}/${p.accounts}</b><span class="hp-nets">${nets(p.id).map((x) => `${netBadge(x.network)}<small>${x.n}</small>`).join('') || 'ninguna'}</span></div>
        <div><span class="lbl">Videos</span><b>${p.reels}</b><span>${p.scheduled} programadas · ${p.published} publicadas</span></div>
        <div><span class="lbl">Pauta</span><b>${c.budget ? usd(c.budget) : '—'}</b><span>${c.budget ? `cada ${gente(p, false)} la ve ${fmt(c.freq, c.freq < 10 ? 1 : 0)} veces` : 'sin cargar'}</span></div>
        <div><span class="lbl">Próxima</span><b>${nx ? fmtTime(nx) : '—'}</b><span>${nx ? fmtDay(nx) : 'nada programado'}</span></div>
      </div>
    </a>`; }).join('');
  // actividad de los próximos 14 días, todos los proyectos
  const days14 = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  const perDay = days14.map((d) => O.upcoming14.filter((x) => sameDay(pdate(x.scheduled_at), d)));
  const maxD = Math.max(1, ...perDay.map((l) => l.length));
  const activity = `<section class="card home-act"><div class="card-head"><h2 class="h2">Próximas dos semanas</h2><span class="small muted">${perDay.reduce((a, l) => a + l.length, 0)} publicaciones en todos los proyectos</span></div>
    <div class="ha">${days14.map((d, i) => { const L = perDay[i]; return `<div class="ha-d ${i === 0 ? 'today' : ''}" title="${L.length} publicaciones">
      <span class="ha-bar">${P.map((p) => { const n = L.filter((x) => x.project_id === p.id).length; return n ? `<i style="height:${n / maxD * 100}%;background:${esc(p.color)}"></i>` : ''; }).join('')}</span>
      <b>${L.length || ''}</b><span>${d.toLocaleDateString('es-AR', { weekday: 'narrow' })} ${d.getDate()}</span></div>`; }).join('')}</div>
    <div class="ha-leg">${P.map((p) => `<span><i style="background:${esc(p.color)}"></i>${esc(p.name)}</span>`).join('')}</div></section>`;
  const agenda = O.upcoming.length ? O.upcoming.slice(0, 9).map((x) => `<a class="ag" href="#/p/${x.project_id}/calendario"><span class="ag-t"><b>${fmtTime(x.scheduled_at)}</b>${fmtDay(x.scheduled_at)}</span>${netBadge(x.network)}<span class="ag-w"><b>${esc(x.reel_title)}</b><span><i class="dot" style="background:${esc(x.color)}"></i>${esc(x.project)} · ${esc(x.handle ? at(x.handle) : NETS[x.network].name)}</span></span></a>`).join('')
    : '<p class="muted small">No hay publicaciones programadas.</p>';
  const netCards = Object.keys(NETS).map((n) => { const x = O.networks.find((y) => y.network === n) || { total: 0, live: 0, followers: 0 }; return `<div class="hn">${netBadge(n)}<div><b>${x.live}/${x.total}</b><span>${NETS[n].name} · ${x.followers ? fmtK(x.followers) + ' seguidores' : 'conectadas'}</span></div></div>`; }).join('');
  return `<div class="home">
    ${kpis}
    <div class="home-grid">
      <section class="card home-projects"><div class="card-head"><h2 class="h2">Proyectos</h2><button class="btn sm primary" data-act="new-project">${icon('plus', 16)} Nuevo proyecto</button></div>
        ${rows ? rows : `<div class="empty"><h2 class="h2">Todavía no hay proyectos</h2><p>Cada proyecto es un dirigente o candidato con sus cuentas, videos y pauta.</p><button class="btn primary" data-act="new-project">${icon('plus')} Nuevo proyecto</button></div>`}
      </section>
      ${P.length ? activity : ''}
      <aside class="home-side">
        <section class="card"><div class="card-head"><h2 class="h2">Cuentas por red</h2></div><div class="hn-grid">${netCards}</div></section>
        <section class="card home-agenda"><div class="card-head"><h2 class="h2">Agenda</h2><span class="small muted">próximas en todos los proyectos</span></div>${agenda}</section>
      </aside>
    </div>
  </div>`;
}


// ---------- laboratorio ----------
const RUN_KIND = { publicacion: 'Publicación', conexion: 'Prueba de conexión', meta_ads: 'Meta Ads', pauta: 'Pauta', banco: 'Banco de pruebas' };
const RUN_ST = { ok: 'Bien', error: 'Falló', corriendo: 'Corriendo', cortada: 'Cortada' };
async function loadLab(tab) {
  state.lab ||= { kind: '', sel: null, detail: null };
  if (tab === 'reels') { state.lab.reels = await api('/api/lab/reels'); return; }
  const kind = tab === 'banco' ? 'banco' : state.lab.kind;
  state.lab.runs = await api('/api/lab/runs' + (kind ? `?kind=${kind}` : ''));
  if (tab === 'banco' && !state.lab.bancoSel && state.lab.runs[0]) state.lab.bancoSel = state.lab.runs[0].id;
  const want = tab === 'banco' ? state.lab.bancoSel : state.lab.sel;
  state.lab.detail = want ? await api(`/api/lab/runs/${want}`).catch(() => null) : null;
}
const when = (s) => { const d = new Date(String(s).replace(' ', 'T') + (String(s).includes('Z') || String(s).includes('T') ? '' : 'Z')); return d.toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }); };
const ms = (n) => n == null ? '' : n < 1000 ? `${n} ms` : `${fmt(n / 1000, 1)} s`;
function labView(tab) {
  const tabs = [['corridas', 'Corridas'], ['banco', 'Banco de pruebas'], ['reels', 'Revisión de videos']];
  const nav = `<nav class="tabs">${tabs.map(([k, l]) => `<a href="#/lab/${k}" class="${tab === k ? 'active' : ''}">${l}</a>`).join('')}</nav>`;
  return nav + (tab === 'banco' ? labBanco() : tab === 'reels' ? labReels() : labCorridas());
}
function traceView(d) {
  if (!d) return `<div class="empty"><h2 class="h2">Elegí una corrida</h2><p>Vas a ver cada llamada a las redes con su respuesta y su tiempo. Los tokens nunca se guardan.</p></div>`;
  const r = d.run;
  return `<div class="card-head"><div><h2 class="h2">${esc(r.title || RUN_KIND[r.kind])}</h2><p class="small muted">${RUN_KIND[r.kind] || r.kind}${r.project ? ' · ' + esc(r.project) : ''} · ${when(r.started_at)} · ${ms(r.ms)}</p></div><span class="chip s-run-${r.status}">${RUN_ST[r.status] || r.status}</span></div>
    ${r.error ? `<p class="banner err">${esc(r.error)}</p>` : r.summary ? `<p class="banner ok">${esc(r.summary)}</p>` : ''}
    <ol class="tr">${d.steps.map((s) => `<li class="tr-${s.kind} ${/^[45]|falló|sin respuesta/.test(String(s.status)) ? 'bad' : ''}">
      <div class="tr-h"><span class="tr-k">${s.kind === 'http' ? 'API' : s.kind === 'caso' ? 'Caso' : 'Nota'}</span><code>${esc(s.label)}</code><span class="spacer"></span><span class="tr-s">${esc(s.status)}</span><span class="small muted">${ms(s.ms)}</span></div>
      ${s.detail ? `<pre>${esc(s.detail)}</pre>` : ''}</li>`).join('') || '<li class="muted small">Sin pasos registrados.</li>'}</ol>`;
}
function labCorridas() {
  const L = state.lab, R = L.runs || [];
  const kinds = [['', 'Todas'], ['publicacion', 'Publicaciones'], ['conexion', 'Conexiones'], ['meta_ads', 'Meta Ads'], ['banco', 'Banco']];
  const cnt = (k) => R.filter((r) => !k || r.kind === k);
  return `<div class="lab">
    <section class="card lab-list">
      <div class="card-head"><div class="seg">${kinds.map(([k, l]) => `<button data-act="lab-kind" data-k="${k}" aria-pressed="${L.kind === k}">${l}</button>`).join('')}</div>
        <span class="small muted">${R.length} corridas · ${R.filter((r) => r.status === 'error').length} con error</span></div>
      <div class="table-wrap"><table class="list lab-t"><thead><tr><th>Cuándo</th><th>Qué</th><th>Estado</th><th class="r">Duró</th></tr></thead><tbody>
        ${R.map((r) => `<tr data-act="lab-open" data-rid="${r.id}" class="${L.sel === r.id ? 'sel' : ''}">
          <td class="nowrap small">${when(r.started_at)}</td>
          <td><div class="handle" style="font-weight:500">${r.network && NETS[r.network] ? netBadge(r.network) : `<span class="net" style="background:var(--navy)">${icon('flask', 14)}</span>`}<div class="lab-what">${esc(r.title || RUN_KIND[r.kind])}<small>${RUN_KIND[r.kind] || r.kind} · ${r.steps} ${r.steps === 1 ? 'paso' : 'pasos'}${r.project ? ` · <span class="pdot" style="background:${esc(r.color)}"></span>${esc(r.project)}` : ''}</small>${r.error || r.summary ? `<small class="${r.status === 'error' ? 'lab-err' : ''}">${esc(r.error || r.summary)}</small>` : ''}</div></div></td>
          <td><span class="chip s-run-${r.status}">${RUN_ST[r.status] || r.status}</span></td>
          <td class="r num small">${ms(r.ms)}</td></tr>`).join('') || `<tr><td colspan="4" class="muted small" style="padding:30px;text-align:center">Todavía no hay corridas. Aparecen cuando ACM publica, prueba una conexión o usa Meta Ads.</td></tr>`}
      </tbody></table></div>
    </section>
    <section class="card lab-trace">${traceView(L.detail)}</section>
  </div>`;
}
function labBanco() {
  const L = state.lab, R = (L.runs || []).filter((r) => r.kind === 'banco'), d = L.detail;
  const casos = d ? d.steps.filter((s) => s.kind === 'caso') : [];
  const groups = [...new Set(casos.map((c) => c.label.split(' · ')[0]))];
  const ok = casos.filter((c) => c.status === 'ok').length;
  return `<div class="lab bk">
    <div class="lab-main">
      <section class="bk-hero">
        <div><span class="lbl">Último banco</span><b>${d ? `${ok}/${casos.length}` : '—'}</b><span class="sub">${d ? `${when(d.run.started_at)} · ${ms(d.run.ms)}` : 'todavía no se corrió'}</span></div>
        <div class="bk-txt"><p>Corre los casos contra un <b>simulador de Meta, TikTok y Google</b> que vive dentro de ACM: conectar y publicar en las cuatro redes, que los errores no muestren tokens, el padrón, la pauta, Meta Ads y las reglas del programador. Después hace el <b>recorrido completo</b> sobre una copia aislada de ACM: de entrar con la contraseña a publicar, pautar e investigar. No toca ninguna cuenta real ni la base de los proyectos.</p>
          <button class="btn accent" data-act="lab-banco" ${L.running ? 'disabled' : ''}>${L.running ? '<span class="spin"></span> Corriendo…' : 'Correr el banco de pruebas'}</button></div>
      </section>
      <div class="bk-groups">${groups.map((g) => `<section class="card"><div class="card-head"><h2 class="h2">${esc(g)}</h2><span class="small muted">${casos.filter((c) => c.label.startsWith(g + ' · ') && c.status === 'ok').length}/${casos.filter((c) => c.label.startsWith(g + ' · ')).length}</span></div>
        <ul class="bk-cases">${casos.filter((c) => c.label.startsWith(g + ' · ')).map((c) => `<li class="${c.status === 'ok' ? 'ok' : 'bad'}"><span class="ic">${c.status === 'ok' ? icon('check', 14) : icon('x', 14)}</span><div><b>${esc(c.label.slice(g.length + 3))}</b>${c.detail ? `<span>${esc(c.detail)}</span>` : ''}</div><span class="small muted">${ms(c.ms)}</span></li>`).join('')}</ul></section>`).join('') || `<section class="card empty"><h2 class="h2">Sin resultados todavía</h2><p>Tocá «Correr el banco de pruebas».</p></section>`}</div>
    </div>
    <section class="card lab-hist"><div class="card-head"><h2 class="h2">Historial</h2></div>
      <ul class="bk-hist">${R.map((r) => `<li><button data-act="lab-banco-sel" data-rid="${r.id}" class="${L.bancoSel === r.id ? 'sel' : ''}"><span class="chip s-run-${r.status}">${esc((r.summary || r.error || '').replace(/^Pasaron (los )?/, '').replace(' casos', ''))}</span><span class="small">${when(r.started_at)}</span><span class="small muted">${ms(r.ms)}</span></button></li>`).join('') || '<li class="muted small">Nada todavía.</li>'}</ul></section>
  </div>`;
}
function labReels() {
  const R = state.lab.reels || [];
  const nets = Object.keys(NETS);
  const okAll = R.filter((r) => nets.every((n) => r.review[n].ok)).length;
  return `<section class="card">
    <div class="card-head"><div><h2 class="h2">Control técnico de los videos</h2><p class="small muted">Duración, tamaño, proporción y peso de cada video contra lo que pide cada red. Se mide solo al subirlo.</p></div><span class="chip ${okAll === R.length ? 's-conectada' : 's-pausada'}">${okAll} de ${R.length} sirven para las cuatro redes</span></div>
    <div class="table-wrap"><table class="list rv-t"><thead><tr><th>Video</th><th>Proyecto</th><th class="r">Duración</th><th class="r">Tamaño</th><th class="r">Peso</th>${nets.map((n) => `<th class="c">${netBadge(n)}</th>`).join('')}</tr></thead><tbody>
      ${R.map((r) => `<tr><td><div class="handle"><video src="${esc(vsrc(r))}#t=0.5" preload="metadata" muted></video><div>${esc(r.title)}<small>${esc(r.original_name || '')}</small></div></div></td>
        <td class="small"><span class="pdot" style="background:${esc(r.color)}"></span>${esc(r.project)}</td>
        <td class="r num">${r.duration != null ? fmt(r.duration, 1) + ' s' : '—'}</td>
        <td class="r num small">${r.width ? `${r.width}×${r.height}` : '—'}</td>
        <td class="r num small">${fmt(r.size / 1048576, 1)} MB</td>
        ${nets.map((n) => { const v = r.review[n]; return `<td class="c"><span class="rv ${v.ok ? 'ok' : 'bad'}" title="${esc(v.why.join(' · ') || 'Cumple')}">${v.ok ? icon('check', 14) : icon('x', 14)}</span>${v.ok ? '' : `<small class="rv-why">${esc(v.why[0])}</small>`}</td>`; }).join('')}</tr>`).join('') || `<tr><td colspan="9" class="muted small" style="padding:30px;text-align:center">No hay videos cargados.</td></tr>`}
    </tbody></table></div>
    <p class="small muted" style="margin-top:12px">Reglas: Instagram 3 s a 15 min · Facebook 3 a 90 s · TikTok hasta 10 min · YouTube Shorts hasta 3 min; todos verticales (9:16), al menos 540 px de ancho para Meta.</p>
  </section>`;
}

// ---------- proyecto ----------
function projectHead(p) {
  return `<div class="who">${avatar(p, true)}<div style="min-width:0"><h1 class="page-title">${esc(p.name)}</h1><p class="lead">${esc([p.role, p.org].filter(Boolean).join(' · ') || 'Proyecto')}</p></div></div>
  <div class="row">${p.demo ? '<span class="chip s-pausada" title="No publica ni pauta nada">Demo · no publica</span>' : ''}${countdown(p)}${p.padron && !isContent() ? `<span class="chip nodot">Padrón ${fmt(p.padron)}</span>` : ''}</div>`;
}
const TABS = [['resumen', 'Resumen'], ['cuentas', 'Cuentas'], ['reels', 'Videos'], ['aprobar', 'Para aprobar'], ['calendario', 'Calendario'], ['pauta', 'Pauta'], ['campanas', 'Campañas'], ['memoria', 'Memoria'], ['investigacion', 'Investigación'], ['ajustes', 'Ajustes']]; // Comentarios: fuera por ahora (la ruta sigue)
function projectView(tab) {
  const p = state.project;
  const counts = { cuentas: state.accounts.length, reels: state.reels.length, aprobar: p.review_pending, calendario: state.posts.filter((x) => x.status === 'programado').length };
  const on = tab === 'reel' ? 'reels' : tab;
  const T = isContent() ? [['crudos', 'Subir crudos'], ...(isEditor() ? [['aprobar', 'Para aprobar']] : []), ['calendario', 'Calendario']] : isGeneral() ? TABS : TABS.filter(([k]) => k !== 'memoria');
  if (isContent()) counts.crudos = state.reels.length;
  const tabs = `<nav class="tabs">${T.map(([k, l]) => `<a href="#/p/${p.id}/${k}" class="${on === k ? 'active' : ''}">${l}${counts[k] ? `<span class="count">${counts[k]}</span>` : ''}</a>`).join('')}</nav>`;
  const views = { crudos: crudosView, resumen: resumenView, cuentas: cuentasView, reels: reelsView, calendario: calendarioView, aprobar: aprobarView, pauta: pautaView, campanas: campanasView, memoria: memoriaView, reel: reelDetailView, investigacion: investigacionView, comentarios: comentariosView, ajustes: ajustesView };
  return tabs + `<div id="ed-band">${edBand()}</div>` + (views[tab] || resumenView)();
}


// ---------- Para aprobar: cada recorte con sus 3 ediciones lado a lado ----------
// «karaoke» era un estilo de subtítulo (hoy es el modo karaoke sobre el estilo recuadro): lo guardado con ese nombre se muestra como Recuadro
const ESTILOS_SUB = { recuadro: 'Recuadro', karaoke: 'Recuadro', placa: 'Placa', minimo: 'Mínimo', frase: 'Frase', grande: 'Grande', chango: 'Chango' };
const estiloSubtitulo = (x) => ESTILOS_SUB[x] || x;
// transiciones de los cortes (efecto + sonido) y karaoke (con/sin) con nombre legible, para el resumen de receta y la memoria
const NOMBRE_TRANSICION = { seco: 'Seco', zoom: 'Zoom', destello: 'Destello', barrido: 'Barrido', glitch: 'Glitch' };
const NOMBRE_KARAOKE = { con: 'Con karaoke', sin: 'Sin karaoke' };
// el valor de una variable aprendida, legible (estilo de subtítulos, transición, karaoke; lo demás tal cual)
const valorDeVariable = (variable, v) => (variable === 'subtitulos' ? estiloSubtitulo(v) : variable === 'transicion' ? NOMBRE_TRANSICION[v] || v : variable === 'karaoke' ? NOMBRE_KARAOKE[v] || v : v);
function recetaResumen(r) {
  if (!r) return '';
  const v = r.variables || {}, gancho = v.gancho || (r.gancho?.texto ? 'con texto' : 'directo');
  const musica = r.musica === null ? 'sin' : (r.musica?.clima || v.musica || '—');
  return [['Gancho', gancho + (r.gancho?.texto ? ` «${r.gancho.texto}»` : '')], ['Subtítulos', estiloSubtitulo(r.subtitulos || v.subtitulos) + (r.subtitulos && r.karaoke !== false ? ' · karaoke' : '')], ['Música', musica], ['Ritmo', r.ritmo], ['Transición', (r.transicion || v.transicion) && (NOMBRE_TRANSICION[r.transicion || v.transicion] || r.transicion || v.transicion)], ['Largo', r.largo_s ? `${Math.round(r.largo_s)} s` : v.largo]]
    .filter(([, x]) => x).map(([k, x]) => `<li><span>${k}</span><b>${esc(x)}</b></li>`).join('');
}
// Comentarios en un segundo exacto: marcas sobre la línea de tiempo, lista (tocar = ir a ese segundo) y un campo que comenta donde está el video.
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
function tcInner(r) {
  const C = r.comments || [], dur = Number(r.duration) || Math.max(1, ...C.map((c) => c.at_s));
  return `<div class="tc-bar" aria-hidden="true">${C.map((c) => `<i style="left:${Math.min(100, c.at_s / dur * 100).toFixed(1)}%" data-act="tc-seek" data-at="${c.at_s}" title="${esc(mmss(c.at_s))} · ${esc(c.text)}"></i>`).join('')}</div>
    ${C.length ? `<ul class="tc-list">${C.map((c) => `<li><span class="tc-av" title="${esc(c.author || 'equipo')}">${esc(initials(c.author && c.author !== 'equipo' ? c.author : 'Equipo'))}</span><span class="tc-c"><button type="button" class="tc-t" data-act="tc-seek" data-at="${c.at_s}">${mmss(c.at_s)}</button>${esc(c.text)}${c.author && c.author !== 'equipo' ? ` <em class="muted">— ${esc(c.author)}</em>` : ''}</span><button type="button" class="tc-x" data-act="tc-del" data-cid="${c.id}" aria-label="Borrar comentario">✕</button></li>`).join('')}</ul>` : ''}
    <div class="tc-add"><input class="input tc-in" maxlength="600" placeholder="Comentar en 0:00" aria-label="Comentario en el segundo actual del video"><button type="button" class="btn sm" data-act="tc-add">Comentar</button></div>`;
}
const tcBlock = (r) => `<div class="tc" data-rid="${r.id}">${tcInner(r)}</div>`;
function tcReel(rid) { for (const c of state.review?.clips || []) { const r = c.reels.find((x) => x.id === rid); if (r) return r; } return null; }
async function tcAdd(box) {
  const rid = Number(box.dataset.rid), input = $('.tc-in', box), text = input.value.trim(), v = box.closest('article')?.querySelector('video');
  if (!text) { input.focus(); return; }
  const at = Math.round((v?.currentTime || 0) * 10) / 10;
  try {
    const c = await api(`/api/reels/${rid}/comments`, { method: 'POST', body: { at_s: at, text } });
    const r = tcReel(rid); if (r) { r.comments = [...(r.comments || []), c].sort((a, b) => a.at_s - b.at_s); box.innerHTML = tcInner(r); }
    toast(`Comentario en el ${mmss(at)}`);
  } catch (err) { fail(err); }
}
// el campo muestra el segundo en el que va a quedar el comentario
const tcTime = (e) => { const i = e.target.closest?.('article')?.querySelector('.tc-in'); if (i) i.placeholder = `Comentar en ${mmss(e.target.currentTime)}`; };
for (const ev of ['timeupdate', 'seeked']) document.addEventListener(ev, tcTime, true);
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList?.contains('tc-in')) { e.preventDefault(); tcAdd(e.target.closest('.tc')); } });
// video que falla (el link firmado de la nube venció con la pantalla abierta): pide uno nuevo una vez y sigue desde el mismo segundo
document.addEventListener('error', (e) => {
  const v = e.target;
  if (!(v instanceof HTMLVideoElement) || !/\/media\//.test(v.getAttribute('src') || '') || v.dataset.reintento) return;
  const t = v.currentTime || 0, src = v.getAttribute('src'), [base, frag] = src.split('#');
  v.dataset.reintento = '1';
  v.src = `${base.split('?')[0]}?r=${Date.now()}${frag ? `#${frag}` : ''}`;
  v.addEventListener('loadedmetadata', () => { if (t > 0) v.currentTime = t; delete v.dataset.reintento; }, { once: true });
}, true);
// «Para aprobar»: cada recorte con su contexto; cada versión se decide sola (aprobar o rechazar) y nada se aprueba sin elegirlo.
// Una versión rechazada lleva su comentario y, si el editor tilda la casilla, se rehace con esos cambios.
const durTxt = (s) => (s ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');
function clipTitle(c) { const r = c.reels.find((x) => x.review === 'pendiente') || c.reels[0]; return String(r?.title || '').replace(/ \/ Versión \d+$/, '') || c.moment?.tema || 'Recorte'; }
function clipCtx(c) {
  const r = c.reels.find((x) => x.review === 'pendiente') || c.reels[0] || {}, pub = r.publico || [c.moment?.publico, c.moment?.comparte].filter(Boolean).join(',');
  return [c.crudo ? `De «${esc(c.crudo)}»` : '', c.barrio ? esc(c.barrio) : '', pub ? `Para ${esc(pubName(pub))}` : '', r.duration ? durTxt(r.duration) : ''].filter(Boolean).join(' · ');
}
// 👍/👎 a la portada de una versión; si la hizo con una foto de referencia, la muestra con su fuente y licencia
function portadaBlock(r0) {
  let rc = r0.recipe; if (typeof rc === 'string') { try { rc = JSON.parse(rc); } catch { rc = null; } }
  const r = { ...r0, recipe: rc }, v = r.portada_voto || '';
  const ref = (!rc?.variables?.portada_estilo || rc.variables.portada_estilo === 'chango') ? r.recipe?.portada?.chango?.referencia : null;
  const url = (u) => (/^https?:\/\//i.test(u || '') ? esc(u) : '');
  // la etiqueta de IA y la foto de referencia son de la portada Chango; si salió otro estilo (o Chango cayó a su respaldo), no van
  const changoSalio = !r.recipe?.variables?.portada_estilo || r.recipe.variables.portada_estilo === 'chango';
  const ia = changoSalio && (r.recipe?.portada?.chango?.fondo_tipo === 'ia' || ref?.fuente === 'IA');
  if (!r.cover && !ref && !ia) return '';
  return `<div class="ap-portada" data-id="${r.id}"><div class="ap-portada-h"><span class="small muted">¿Te gusta la portada?</span>
    <span class="ap-portada-v" role="group" aria-label="Voto a la portada">${[['si', '👍', 'Me gusta'], ['no', '👎', 'No me gusta']].map(([k, e, t]) => `<button type="button" data-act="portada-voto" data-v="${k}" aria-pressed="${v === k}" title="${t}" aria-label="${t}">${e}</button>`).join('')}</span></div>
    ${ia && !url(ref?.imagen_url) ? `<div class="ap-ia"><span class="chip nodot">Generada con IA</span>${ref?.descripcion ? `<span class="small muted">${esc(ref.descripcion)}</span>` : ''}</div>` : ''}
    ${url(ref?.imagen_url) ? `<a class="ap-ref" href="${url(ref.pagina_url) || url(ref.imagen_url)}" target="_blank" rel="noopener noreferrer"><img src="${url(ref.imagen_url)}" alt="Foto de referencia" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none'"><span class="small muted">Foto de referencia${ref.lugar ? `: ${esc(ref.lugar)}` : ''}${ref.fuente || ref.licencia ? `<br>${[ref.fuente, ref.licencia].filter(Boolean).map(esc).join(' · ')}` : ''}</span></a>` : ''}</div>`;
}
// video ya borrado por la limpieza: su portada o la miniatura que se guardó antes de borrarlo, con la etiqueta encima
const goneImg = (r) => (r.cover || r.thumb ? `<img src="/media/${esc(r.cover || r.thumb)}" alt="" loading="lazy">` : '');
const coverOf = (r) => (r.cover ? `<img src="/media/${esc(r.cover)}" alt="" loading="lazy">` : `<video src="${esc(vsrc(r))}#t=0.5" preload="metadata" muted playsinline></video>`);
function aprobarView() {
  const p = state.project, R = state.review || { clips: [], rehaciendo: [], pending: 0, review_mode: p.review_mode };
  const auto = R.review_mode === 'auto';
  const head = `<div class="ap-head"><div><h2 class="h2">Para aprobar <span class="count">${R.pending}</span></h2><p class="muted small">${R.pending ? `${R.pending} ${R.pending === 1 ? 'recorte espera' : 'recortes esperan'} tu decisión. Aprobá o rechazá cada versión: las aprobadas se programan; en las rechazadas indicá qué cambiarías.` : 'No hay recortes esperando.'}</p></div>
    <div class="row"><span class="chip ${auto ? 's-conectada' : 'nodot'}" title="${auto ? 'Lo que el analista aprueba entra solo; lo dudoso siempre espera acá. Un rechazo tuyo la vuelve a manual.' : 'Con 19 de los últimos 20 recortes aprobados pasa a automática.'}">Revisión ${auto ? 'automática' : 'manual'}</span>
    ${isContent() ? '' : `<button class="btn sm" data-act="share-open">${icon('link', 15)} Compartir para aprobar</button>`}</div></div>`;
  const enCamino = (r) => r.redo === 'pedido' || r.redo === 'error';
  const prevs = (c) => { const L = c.reels.filter((r) => r.review === 'rechazado' && !enCamino(r)); return L.length ? `<details class="ap-prev"><summary>${L.length === 1 ? 'Una versión anterior rechazada' : `${L.length} versiones anteriores rechazadas`}</summary>${L.map((r) => `<div class="ap-prev-row">${coverOf(r)}<div><b>${esc(r.title || 'Versión')}</b><p class="small muted">${r.review_note ? `«${esc(r.review_note)}»` : 'Sin comentario'}</p></div></div>`).join('')}</details>` : ''; };
  const version = (r, i) => `
      <article class="ap-ed" data-id="${r.id}">
        <video src="${esc(vsrc(r))}${r.cover ? '' : '#t=0.5'}" ${r.cover ? `poster="/media/${esc(r.cover)}" preload="none"` : 'preload="metadata"'} controls controlslist="nofullscreen" playsinline></video>
        <button type="button" class="btn sm ver-cel" data-act="ver-cel" data-src="${esc(vsrc(r))}" data-cap="${esc(r.caption || '')}">${icon('phone', 15)} Ver en celular</button>
        ${tcBlock(r)}
        ${portadaBlock(r)}
        <div class="ap-ed-h"><b>${esc(r.title || `Versión ${i + 1}`)}</b>${r.duration ? `<span class="small muted">${durTxt(r.duration)}</span>` : ''}</div>
        ${r.redo_pedido ? `<p class="ap-redone">${icon('refresh', 14)} Rehecha: pediste «${esc(r.redo_pedido)}»${r.redo_detail ? `<span>${esc(r.redo_detail)}</span>` : ''}</p>` : ''}
        <label class="field ap-txt">Texto de la publicación<textarea class="input ap-cap-in" rows="3" maxlength="2200" data-orig="${esc(r.caption || '')}">${esc(r.caption || '')}</textarea></label>
        <label class="field ap-txt">Hashtags<input class="input ap-tags-in" maxlength="300" value="${esc(r.hashtags || '')}" data-orig="${esc(r.hashtags || '')}"></label>
        <div class="ap-dec" role="group" aria-label="Decisión sobre esta versión"><button type="button" class="ap-yes" data-act="ap-dec" data-v="aprobar">${icon('check', 16)} Aprobar</button><button type="button" class="ap-nope" data-act="ap-dec" data-v="rechazar">${icon('x', 16)} Rechazar</button></div>
        <div class="ap-no-box" hidden>
          <label class="field">¿Qué cambiarías? <span class="small muted">(escribilo acá o dejá comentarios en el segundo exacto del video)</span><textarea class="input ap-why" rows="2" maxlength="2000" placeholder="Por ejemplo: los subtítulos tapan la cara · en el 1:00, zoom a la cara · del 0:10 al 0:15, cortá"></textarea></label>
          <label class="ap-redo-chk"><input type="checkbox" class="ap-redo"> <span>Rehacer con estos cambios<span class="small muted">Si no la tildás, el comentario queda para aprender y esta versión no se vuelve a editar.</span></span></label>
        </div>
      </article>`;
  const pendCard = (c) => { const P = c.reels.filter((r) => r.review === 'pendiente'), ok = c.reels.filter((r) => r.review === 'aprobado').length;
    return `<section class="card ap-clip" data-clip="${esc(c.clip_id)}" data-n="${P.length}">
    <div class="ap-clip-h"><h2 class="h2">${esc(clipTitle(c))}</h2><p class="small muted">${clipCtx(c)}${ok ? ` · ${ok} ya ${ok === 1 ? 'aprobada' : 'aprobadas'}` : ''}</p></div>
    ${prevs(c)}
    ${c.reels.some(enCamino) ? `<div class="ap-redo-in"><p class="small"><b>Rehaciéndose</b></p>${redoRows(c)}</div>` : ''}
    <div class="ap-eds">${P.map(version).join('')}</div>
    <div class="ap-foot"><span class="small muted ap-sum">Decidí ${P.length === 1 ? 'la versión' : `las ${P.length} versiones`}</span><button class="btn primary" data-act="ap-confirm" disabled>Confirmar</button></div>
  </section>`; };
  // las versiones de un recorte que el editor está rehaciendo (o no pudo): van en su tarjeta de pendientes y, si no queda nada pendiente, en «Rehaciéndose»
  const redoRows = (c) => c.reels.filter(enCamino).map((r) => `
    <div class="ap-prev-row">${coverOf(r)}<div><b>${esc(r.title || clipTitle(c))}</b><p class="small muted">${clipCtx(c)}</p><p class="small">Pediste: «${esc(r.redo_pedido)}»</p>
      ${r.redo === 'error' ? `<p class="banner err small">No se pudo rehacer: ${esc(r.redo_detail)}</p><button class="btn sm" data-act="ap-retry" data-id="${r.id}">${icon('refresh', 14)} Reintentar</button>`
        : r.redo_trabado ? `<p class="banner warn small">Hace más de media hora que la pedimos y no llegó: el editor pudo estar apagado.</p><button class="btn sm" data-act="ap-retry" data-id="${r.id}">${icon('refresh', 14)} Pedirla de nuevo</button>`
        : `<p class="small ap-wip"><span class="spin"></span> El editor la está rehaciendo con tus cambios; cuando esté, vuelve acá.</p>`}</div></div>`).join('');
  const redoCard = (c) => `<section class="card ap-redo-card">${redoRows(c)}</section>`;
  const recCard = (c) => { const ok = c.reels.filter((r) => r.review === 'aprobado'), r = ok[0] || c.reels[0];
    return `<div class="ap-prev-row ap-recent" data-clip="${esc(c.clip_id)}">${coverOf(r)}<div class="grow"><b>${esc(r.title || clipTitle(c))}</b><p class="small muted">${clipCtx(c)} · ${ok.length} ${ok.length === 1 ? 'aprobada' : 'aprobadas'}</p>
      <details class="ap-undo"><summary>Retirar</summary><textarea class="input ap-why" rows="2" maxlength="2000" placeholder="Motivo del retiro"></textarea>
      <label class="ap-redo-chk"><input type="checkbox" class="ap-redo"> Rehacer con estos cambios</label><button class="btn sm" data-act="ap-recent-no">Retirar de la publicación</button></details></div></div>`; };
  const rehac = (R.rehaciendo || []).length ? `<h2 class="h2 ap-sec">Rehaciéndose</h2>${R.rehaciendo.map(redoCard).join('')}` : '';
  const rec = (R.recent || []).length ? `<h2 class="h2 ap-sec">Aprobados en los últimos 7 días</h2><section class="card">${R.recent.map(recCard).join('')}</section>` : '';
  if (!R.clips.length) return `<div class="ap"><section class="card">${head}<p class="muted" style="margin-top:12px">Cuando el editor entregue recortes nuevos, aparecen acá.</p></section>${rehac}${rec}</div>`;
  return `<div class="ap">${head}${R.clips.map(pendCard).join('')}${rehac}${rec}</div>`;
}
// actualiza el resumen y el botón «Confirmar» de un recorte según lo elegido
function apSync(box) {
  const eds = $$('.ap-ed', box), va = eds.filter((e) => e.dataset.dec === 'aprobar').length, no = eds.filter((e) => e.dataset.dec === 'rechazar').length, falta = eds.length - va - no;
  $('.ap-sum', box).textContent = falta ? `Falta decidir ${falta === 1 ? '1 versión' : `${falta} versiones`}` : [va ? `${va} ${va === 1 ? 'aprobada' : 'aprobadas'}` : '', no ? `${no} ${no === 1 ? 'rechazada' : 'rechazadas'}` : ''].filter(Boolean).join(' · ');
  $('[data-act=ap-confirm]', box).disabled = !!falta;
}

// ---------- Memoria: lo que el proyecto va aprendiendo ----------
const MEM_VARS = { gancho: 'Gancho', subtitulos: 'Subtítulos', musica: 'Música', ritmo: 'Ritmo', largo: 'Largo', horario: 'Horario', transicion: 'Transiciones', karaoke: 'Karaoke' };
const MEM_KINDS = { promover: 'Promover', corte: 'Corte', pausa_total: 'Pausa total', rechazo: 'Rechazo', espera: 'Espera', mover: 'Mover plata' };
function memoriaView() {
  const M = state.memory || { decisions: [], comparisons: [], aprendizajes: [], ganadoras: {} };
  const g = M.ganadoras || {};
  const gan = Object.entries(g).map(([k, v]) => `<li><b>${esc(MEM_VARS[k] || k)}</b>: ${k === 'horario' ? Object.entries(v).map(([n, h]) => `${esc(n)} ${esc(h)}`).join(', ') : esc(valorDeVariable(k, v))}</li>`).join('');
  const rows = (M.aprendizajes || []).map((a) => `<tr><td>${esc(MEM_VARS[a.variable] || a.variable)}</td><td>${esc(valorDeVariable(a.variable, a.value))}${a.network ? ` <span class="muted small">(${esc(a.network)})</span>` : ''}</td><td>${fmt(a.wins, 1)} de ${fmt(a.trials, 1)}</td><td>${fmt(a.rate * 100)} %</td></tr>`).join('');
  const cmp = (M.comparisons || []).map((c) => `<article class="card"><div class="card-head"><h3 class="h2">Recorte ${esc(c.clip_id)}</h3><span class="small muted">${esc(String(c.created_at).slice(0, 16))}</span></div>
    <p class="small">Ganó la edición #${c.winner_reel_id} por ${fmt(c.diff, 3)} de puntaje. Receta: ${Object.entries(c.winner_recipe?.variables || {}).map(([k, v]) => `${esc(MEM_VARS[k] || k)} ${esc(valorDeVariable(k, v))}`).join(' · ') || 'sin datos'}</p>
    <p>${esc(c.hypothesis)}</p></article>`).join('');
  const dec = (M.decisions || []).map((d) => `<tr><td class="small muted">${esc(d.at)}</td><td>${esc(MEM_KINDS[d.kind] || d.kind)}</td><td>${esc(d.target)}</td><td>${esc(d.reason)}</td></tr>`).join('');
  return `<div class="ap">
    <section class="card"><h2 class="h2">Lo que está ganando</h2>
      ${gan ? `<ul>${gan}</ul><p class="muted small">Esto es lo que el editor usa al armar las próximas ediciones. Una variable entra con 5 intentos o más.</p>` : '<p class="muted">Todavía no hay nada ganador: hace falta que se aprueben más recortes.</p>'}
    </section>
    <section class="card"><h2 class="h2">Aprendizajes</h2>${rows ? `<table class="list"><thead><tr><th>Variable</th><th>Valor</th><th>Victorias</th><th>Tasa</th></tr></thead><tbody>${rows}</tbody></table><p class="muted small">Una aprobación o un rechazo en Para aprobar pesa 3 veces.</p>` : '<p class="muted">Sin aprendizajes todavía.</p>'}</section>
    <section><h2 class="h2">Comparaciones de recortes</h2>${cmp || '<p class="muted">Cuando las versiones publicadas de un recorte tienen 48 horas de datos, se comparan acá.</p>'}</section>
    <section class="card"><h2 class="h2">Decisiones del agente</h2>${dec ? `<table class="list"><tbody>${dec}</tbody></table>` : '<p class="muted">El agente de marketing todavía no tomó decisiones.</p>'}</section>
  </div>`;
}

// Datos fijos del cálculo (no se tocan desde la pantalla): CPM de Meta en Argentina (mediana jul-2025/jul-2026 según Superads, ver investigación 2026-11-11),
// parte del padrón que Meta reconoce con teléfono o mail, e IVA de servicios digitales del exterior.
const PAUTA_DATOS = { cpm: 3.6, match_pct: 60, iva: 0.21 };
const today = () => localInput(new Date()).slice(0, 10);
function pautaCalc(p, pa) {
  pa = pa || {};
  const from = pa.start_date || today();
  const limit = p.propaganda_until || p.election_date || '';
  let to = pa.end_date || limit;
  if (limit && to > limit) to = limit;
  const days = to ? Math.max(1, Math.round((new Date(to + 'T00:00') - new Date(from + 'T00:00')) / 864e5) + 1) : 30;
  const budget = Number(pa.budget) || 0;
  const net = budget / (1 + PAUTA_DATOS.iva);
  const imps = net / PAUTA_DATOS.cpm * 1000;
  // con el padrón subido se usa la cantidad real de socios con teléfono o mail; si no, una estimación sobre el total
  const base = p.padron_contacts || p.padron || 0;
  const people = Math.round(base * PAUTA_DATOS.match_pct / 100);
  const freq = people ? imps / people : 0;
  const weeks = days / 7;
  return { from, to, limit, days, weeks, budget, net, imps, people, base, real: !!p.padron_contacts, freq, perWeek: freq / Math.max(1, weeks), perDay: budget / days };
}
const pautaVerdict = (f) => f < 3 ? ['poco', 'Poco', 'Con menos de 3 vistas por persona casi nadie la recuerda.']
  : f > 30 ? ['de-mas', 'De más', 'Pasadas las 30 vistas por persona la gente se satura.']
  : f < 8 ? ['justo', 'Justo', 'Alcanza para que la vean, pero queda corto para que se instale el mensaje.']
  : ['bien', 'Bien', 'Cada persona la ve las veces suficientes para recordarla sin cansarse.'];

// Rendimiento: vistas, me gusta e interacciones del período contra el anterior, la curva por día y lo que mejor anduvo.
function perfCard(p) {
  const P = state.perf;
  if (!P) return '';
  const delta = (a, b) => { if (!b) return a ? '<span class="dl up">nuevo</span>' : ''; const d = Math.round(((a - b) / b) * 100); return `<span class="dl ${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${Math.abs(d)} %</span>`; };
  const k = [[`Vistas en ${P.days} días`, P.totals.views, P.previous.views], ['Interacciones', P.totals.interactions, P.previous.interactions], ['Publicaciones', P.totals.posts, P.previous.posts]];
  const S = P.series, max = Math.max(1, ...S.map((x) => x.views)), W = 600, H = 90;
  const pts = S.map((x, i) => [(i / Math.max(1, S.length - 1)) * W, H - (x.views / max) * (H - 8) - 4]);
  const line = pts.map((q, i) => `${i ? 'L' : 'M'}${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');
  return `<section class="card perf">
    <div class="card-head"><h2 class="h2">Rendimiento</h2><div class="seg perf-seg" role="group" aria-label="Período">${[7, 30, 90].map((d) => `<button aria-pressed="${P.days === d}" data-act="perf-days" data-k="${d}">${d} días</button>`).join('')}</div></div>
    ${P.total?.posts ? `<div class="perf-total"><div class="perf-k"><span class="small muted">Vistas totales</span><b class="num" data-count="${P.total.views}">${fmt(P.total.views)}</b><span class="small muted">Todas las cuentas, desde el principio · ${fmt(P.total.posts)} ${P.total.posts === 1 ? 'publicación' : 'publicaciones'}${P.total.sin_medir ? ` · ${fmt(P.total.sin_medir)} sin medir todavía` : ''}</span></div>
      <ul class="perf-redes">${P.total.redes.map((x) => `<li>${netBadge(x.network)}<b class="num">${fmt(x.views)}</b></li>`).join('')}</ul></div>` : ''}
    <div class="perf-kpis">${k.map(([l, v, pv]) => `<div class="perf-k"><span class="small muted">${l}</span><b class="num" data-count="${v}">${fmt(v)}</b>${delta(v, pv)}</div>`).join('')}</div>
    ${P.totals.views ? `<svg class="perf-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Vistas por día"><defs><linearGradient id="pg" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--blue)" stop-opacity=".28"/><stop offset="1" stop-color="var(--blue)" stop-opacity="0"/></linearGradient></defs>
      <path d="${line} L${W},${H} L0,${H} Z" fill="url(#pg)"/><path class="perf-line" d="${line}" fill="none" stroke="var(--blue)" stroke-width="2.2" vector-effect="non-scaling-stroke"/></svg>` : `<p class="small muted">Todavía no hay vistas medidas en estos ${P.days} días.</p>`}
    ${P.best.length && P.best.some((x) => x.views > 0) ? `<h3 class="h3 perf-h">Lo que mejor anduvo</h3><div class="perf-best">${P.best.map((x, i) => `<a class="perf-row" href="#/p/${p.id}/reel/${x.reel_id}"><span class="rk">${i + 1}</span>
      ${x.cover ? `<img src="/media/${esc(x.cover)}" alt="" loading="lazy">` : `<video src="${esc(vsrc(x))}#t=0.8" preload="metadata" muted playsinline></video>`}
      <span class="tt"><b>${esc(x.title)}</b><span class="small muted">${netBadge(x.network)} ${esc(x.who)} · ${fmtDay(x.at)}</span></span>
      <span class="vv"><b class="num">${fmt(x.views)}</b><span class="mps"><span class="small muted">vistas</span>${x.eng ? mpill('rate', x.eng, fmt(x.eng, 1) + ' %') : ''}</span></span></a>`).join('')}</div>` : ''}
  </section>`;
}
// Un solo estado por reel en todas las pantallas (lo mismo que el Tablero)
function reelState(r) {
  if (r.kind === 'crudo') return ['s-crudo', 'Crudo'];
  if (r.clip_id && r.review === 'pendiente') return ['s-pendiente', 'Para aprobar'];
  if (r.clip_id && r.review === 'rechazado') return ['s-error', 'Rechazado'];
  const P = (state.posts || []).filter((x) => x.reel_id === r.id);
  if (P.some((x) => x.status === 'publicado' || x.status === 'publicando')) return ['s-publicado', 'Publicado'];
  if (P.some((x) => x.status === 'programado')) return ['s-programado', 'Programado'];
  return ['s-aprobado', 'Listo'];
}
const reelChip = (r) => { const [c, t] = reelState(r); return `<span class="chip ${c}">${t}</span>`; };
// se reparte solo lo que alguien aprobó (o un reel listo que no pasó por el editor)
const repartible = (r) => r.kind !== 'crudo' && !r.archived_at && (!r.clip_id || r.review === 'aprobado');
// En qué etapa está cada reel: del crudo en el editor hasta publicado (como el tablero de Sequence, pero las etapas las marca ACM solo).
const STAGES = [['editor', 'En el editor'], ['aprobar', 'Para aprobar'], ['listo', 'Listo, sin programar'], ['programado', 'Programado'], ['publicado', 'Publicado'], ['problema', 'Con problemas']];
function pipelineCard(p) {
  const B = state.perf?.pipeline;
  if (!B) return '';
  const card = (r, st) => `<a class="pl-card" href="#/p/${p.id}/${st === 'aprobar' ? 'aprobar' : 'reel/' + r.id}">
    ${r.cover ? `<img src="/media/${esc(r.cover)}" alt="" loading="lazy">` : r.file ? `<video src="${esc(vsrc(r))}#t=0.8" preload="metadata" muted playsinline></video>` : `<span class="pl-ph">${icon('up', 18)}</span>`}
    <span><b>${esc(r.title)}</b><span class="small muted">${st === 'programado' ? `${r.prog} programadas` : st === 'publicado' ? `${r.pub} publicadas${r.prog ? ` · ${r.prog} por salir` : ''}` : esc(r.detail || '')}</span></span></a>`;
  return `<section class="card pl">
    <div class="card-head"><h2 class="h2">Tablero</h2><span class="small muted">En qué etapa está cada video</span></div>
    <div class="pl-cols">${STAGES.map(([k, l]) => `<div class="pl-col s-${k} ${B[k].length ? 'has' : ''}"><div class="pl-h"><span>${l}</span><b>${B[k].length}</b></div>
      ${B[k].slice(0, 5).map((r) => card(r, k)).join('')}${B[k].length > 5 ? `<span class="small muted pl-more">y ${B[k].length - 5} más</span>` : ''}${B[k].length ? '' : '<span class="small muted pl-more">—</span>'}</div>`).join('')}</div>
  </section>`;
}
function resumenView() {
  const p = state.project, A = state.accounts, S = state.posts;
  const c = pautaCalc(p, p.pauta);
  const dE = daysTo(p.election_date), dP = daysTo(p.propaganda_until || p.election_date);
  const live = A.filter((a) => a.status === 'conectada');
  const now = new Date();
  const upcoming = S.filter((x) => x.status === 'programado' && pdate(x.scheduled_at) >= now);
  // franja de los próximos 7 días
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  const dayPosts = (d) => S.filter((x) => sameDay(pdate(x.scheduled_at), d));
  const maxDay = Math.max(1, ...week.map((d) => dayPosts(d).length));
  const v = pautaVerdict(c.freq);
  return `<div class="rs">
  <section class="rs-hero">
    <div class="rs-count"><span class="small">Elección</span><b>${dE === null ? '—' : dE > 0 ? dE : dE === 0 ? 'Hoy' : '✓'}</b><span>${dE === null ? 'cargá la fecha en Ajustes' : dE > 1 ? 'días' : dE === 1 ? 'día' : ''}${p.election_date ? ' · ' + fmtShort(p.election_date) : ''}</span></div>
    <div class="rs-count"><span class="small">Propaganda</span><b>${dP === null ? '—' : dP >= 0 ? dP + 1 : 0}</b><span>${dP !== null && dP >= 0 ? 'días para publicar y pautar' : 'terminó'}${p.propaganda_until ? ' · hasta ' + fmtShort(p.propaganda_until) : ''}</span></div>
    <div class="rs-next"><span class="small">Próximas publicaciones</span>
      ${upcoming.length ? upcoming.slice(0, 3).map((x) => `<div class="rs-next-row">${netBadge(x.network)}<div><b>${esc(x.reel_title)}</b><span>${esc(x.handle ? at(x.handle) : NETS[x.network].name)} · ${fmtDay(x.scheduled_at)} ${fmtTime(x.scheduled_at)}</span></div></div>`).join('')
        : `<p>Nada programado. Subí videos y repartilos.</p><a class="btn sm accent" href="#/p/${p.id}/reels">Ir a Videos</a>`}</div>
  </section>

  <div class="rs-stats">
    <a class="rs-stat" href="#/p/${p.id}/ajustes"><span class="lbl">Padrón</span><b>${p.padron ? fmt(p.padron) : '—'}</b><span class="sub">${p.padron_contacts ? `${fmt(p.padron_contacts)} con teléfono o mail` : 'subí el archivo en Ajustes'}</span></a>
    <a class="rs-stat" href="#/p/${p.id}/cuentas"><span class="lbl">Cuentas conectadas</span><b>${live.length}<small>/${A.length}</small></b><span class="sub nets">${Object.keys(NETS).filter((n) => A.some((a) => a.network === n)).map((n) => netBadge(n)).join('') || 'agregá la primera'}</span></a>
    <a class="rs-stat" href="#/p/${p.id}/reels"><span class="lbl">Videos</span><b>${state.reels.length}</b><span class="sub">${upcoming.length} publicaciones programadas · ${p.published} publicadas</span></a>
    <a class="rs-stat" href="#/p/${p.id}/pauta"><span class="lbl">Pauta</span><b>${c.budget ? usd(c.budget) : '—'}</b><span class="sub">${c.budget ? `cada ${gente(p, false)} la ve ${fmt(c.freq, c.freq < 10 ? 1 : 0)} veces <span class="chip v-${v[0]}">${v[1]}</span>` : 'cargá la inversión'}</span></a>
  </div>

  ${perfCard(p)}
  ${pipelineCard(p)}
  <section class="card">
    <div class="card-head"><h2 class="h2">Próximos 7 días</h2><a class="btn sm" href="#/p/${p.id}/calendario">Abrir calendario</a></div>
    <div class="rs-week">${week.map((d) => { const L = dayPosts(d); const isE = p.election_date && sameDay(d, new Date(p.election_date + 'T00:00')); return `
      <a class="rs-day ${sameDay(d, new Date()) ? 'today' : ''} ${isE ? 'elec' : ''}" href="#/p/${p.id}/calendario" title="${L.length} publicaciones">
        <span class="wd">${d.toLocaleDateString('es-AR', { weekday: 'short' })}</span><span class="dn">${d.getDate()}</span>
        <span class="bar"><i style="height:${(L.length / maxDay) * 100}%"></i></span>
        <span class="n">${L.length || ''}</span>
        <span class="dots">${[...new Set(L.map((x) => x.network))].map((n) => `<i class="nd ${n}"></i>`).join('')}</span>
      </a>`; }).join('')}</div>
  </section>

  <div class="rs-row">
    <section class="card"><div class="card-head"><h2 class="h2">Cuentas</h2><a class="btn sm" href="#/p/${p.id}/cuentas">Ver todas</a></div>
      ${A.length ? `<ul class="rs-acc">${A.slice(0, 6).map((a) => `<li>${netBadge(a.network)}<span class="nm ${a.connected_as ? '' : 'muted'}">${esc(accName(a))}</span><span class="fl">${a.connected_as ? fmt(a.followers) + ' seguidores' : ''}</span><span class="chip s-${a.status}">${ACC_STATUS[a.status]}</span></li>`).join('')}</ul>${A.length > 6 ? `<p class="small muted" style="margin-top:8px">y ${A.length - 6} más</p>` : ''}`
        : `<p class="muted small">Todavía no hay cuentas.</p><button class="btn sm primary" style="margin-top:10px" data-act="new-account">Agregar cuenta</button>`}
    </section>
    <section class="card"><div class="card-head"><h2 class="h2">Videos</h2><a class="btn sm" href="#/p/${p.id}/reels">Ver todos</a></div>
      ${state.reels.length ? `<div class="rs-reels">${state.reels.slice(0, 6).map((r) => `<a href="#/p/${p.id}/reels" title="${esc(r.title)}"><video src="${esc(vsrc(r))}#t=0.5" preload="metadata" muted></video><span>${esc(r.title)}</span><em>${r.posts} publ.</em></a>`).join('')}</div>`
        : `<p class="muted small">Todavía no hay videos.</p><a class="btn sm primary" style="margin-top:10px" href="#/p/${p.id}/reels">Subir videos</a>`}
    </section>
  </div>
  </div>`;
}

function cuentasView() {
  // las cuentas de prueba aisladas van aparte (solo las trae el servidor para los administradores generales)
  const PRUEBA = state.accounts.filter((a) => a.aislada);
  const A = state.accounts.filter((a) => !a.aislada);
  const live = A.filter((a) => a.status === 'conectada').length;
  const side = `<aside class="ac-side">
    <section class="card"><div class="card-head"><h2 class="h2">Agregar cuenta</h2></div>
      <div class="ac-add">${Object.entries(NETS).map(([k, n]) => `<button data-act="add-net" data-net="${k}">${netBadge(k)}<span class="n">${n.name}</span>${icon('plus', 16)}</button>`).join('')}</div>
      <p class="small muted" style="margin-top:10px">El nombre de la cuenta lo trae la conexión.</p></section>
    <section class="card"><div class="card-head"><h2 class="h2">Por red</h2></div>
      <div class="ac-nets">${Object.keys(NETS).map((n) => { const L = A.filter((a) => a.network === n), on = L.filter((a) => a.status === 'conectada'); return `<div>${netBadge(n)}<span class="t">${NETS[n].name}</span><span class="bar"><i style="width:${L.length ? on.length / L.length * 100 : 0}%"></i></span><b>${on.length}/${L.length}</b></div>`; }).join('')}</div>
      <div class="ac-tot"><div><b>${live}</b><span>conectadas</span></div><div><b>${A.filter((a) => a.status === 'error').length}</b><span>con error</span></div><div><b>${fmtK(A.reduce((x, a) => x + (a.connected_as ? a.followers : 0), 0))}</b><span>seguidores</span></div></div></section>
    <p class="note"><b>Cómo se conecta:</b> cada cuenta entra por la vía oficial de su red, con el permiso de su dueño; ACM nunca guarda contraseñas. Los tokens quedan cifrados en el servidor y no se vuelven a mostrar.</p>
  </aside>`;
  // TikTok: lo que ACM programa solo (planificador, Isi) sale con lo que la persona deja elegido acá; «Elegir en cada una» = lo pide la publicación
  const ttAuto = (a) => { let o = {}; try { o = JSON.parse(a.tiktok_opciones || '{}'); } catch {}
    const v = !o.privacy ? '' : o.privacy === 'PUBLIC_TO_EVERYONE' ? (o.allowComment ? 'pub-com' : 'pub') : o.privacy === 'MUTUAL_FOLLOW_FRIENDS' ? 'amigos' : 'yo';
    return `<label class="small muted" style="display:block;margin-top:6px;text-align:left">Lo que sale solo<select class="input sm" data-act="tt-auto" aria-label="Privacidad de lo que ACM publica solo en esta cuenta">${[['', 'Elegir en cada una'], ['pub-com', 'Pública, con comentarios'], ['pub', 'Pública, sin comentarios'], ['amigos', 'Solo amigos'], ['yo', 'Solo yo']].map(([k, t]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${t}</option>`).join('')}</select><span style="display:block">Al elegirla aceptás la <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener noreferrer">Confirmación de uso de música</a> de TikTok.</span></label>`; };
  const fila = (a) => `<tr data-id="${a.id}">
    <td>${a.network === 'tiktok' && a.status === 'conectada'
      ? `<button class="handle handle-btn" data-act="tt-videos" title="Ver los videos de la cuenta">${netBadge(a.network)}<div>${esc(accName(a))}<small>${NETS[a.network].name} · ver videos</small></div></button>`
      : `<div class="handle">${netBadge(a.network)}<div class="${a.connected_as ? '' : 'muted'}">${esc(accName(a))}<small>${NETS[a.network].name}</small></div></div>`}</td>
    ${state.project.publicos?.length ? `<td><select class="input sm ac-pub" data-act="acc-pub" aria-label="Público de la cuenta"><option value="">Cualquiera</option>${state.project.publicos.map((x) => `<option value="${esc(x.clave)}" ${a.publico === x.clave ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></td>` : ''}
    <td class="r num ac-seg">${a.connected_as ? fmt(a.followers) : '—'}${a.network === 'tiktok' && !isContent() ? ttAuto(a) : ''}</td>
    <td><span class="chip s-${a.status}" ${a.status === 'error' ? `title="${esc(a.last_error)}"` : ''}>${ACC_STATUS[a.status] || esc(a.status)}</span></td>
    <td class="small muted ac-cuando">${a.last_checked_at ? new Date(a.last_checked_at).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}</td>
    <td class="r nowrap">${a.manual ? '<button class="btn sm primary" data-act="manual-account">Cargar datos</button>' : `<button class="btn sm ${a.status === 'conectada' ? '' : 'primary'}" data-act="connect-account">${a.status === 'conectada' ? 'Ver conexión' : 'Conectar'}</button>`}
      <button class="icon-btn" data-act="pause-account" title="${a.status === 'pausada' ? 'Reanudar' : 'Pausar'}">${icon(a.status === 'pausada' ? 'play' : 'pause', 16)}</button><button class="icon-btn danger" data-act="del-account" title="Borrar">${icon('trash', 16)}</button></td>
  </tr>`;
  const tabla = (L, conPublico) => `<div class="table-wrap"><table class="list ac-table"><thead><tr><th>Cuenta</th>${conPublico ? '<th>Público</th>' : ''}<th class="r">Seguidores</th><th>Conexión</th><th class="ac-cuando">Última prueba</th><th></th></tr></thead><tbody>${L.map(fila).join('')}</tbody></table></div>`;
  const table = A.length ? tabla(A, state.project.publicos?.length) : `<div class="empty"><h2 class="h2">Sin cuentas todavía</h2><p>Elegí una red a la derecha para agregar la primera.</p></div>`;
  // Cuentas de prueba aisladas: solo administradores generales
  const prueba = isGeneral() ? `<section class="card ac-prueba"><div class="card-head"><div><h2 class="h2">Cuentas de prueba aisladas</h2>
      <p class="small muted">Solo las ven los administradores generales. Se conectan solo con el permiso de su página (ACM no las suma a ningún portfolio comercial), nunca entran en la pauta ni en promociones, no aparecen en los links del dirigente y publican como mucho 1 video por día.</p></div></div>
    <div class="ac-add ac-add-row">${Object.entries(NETS).map(([k, n]) => `<button data-act="add-net-prueba" data-net="${k}">${netBadge(k)}<span class="n">${n.name}</span>${icon('plus', 16)}</button>`).join('')}</div>
    <div class="ac-manual"><div><b>O sin conectar a nada</b><p class="small muted">La cuenta no se conecta a ninguna app (ni la de Sincro ni otra): se sube desde el celular y acá se cargan a mano qué video se subió y sus números.</p></div><button class="btn sm" data-act="add-manual">${icon('plus', 14)} Agregar cuenta a mano</button></div>
    ${PRUEBA.length ? tabla(PRUEBA, false) : '<p class="small muted" style="margin-top:10px">Todavía no hay cuentas de prueba.</p>'}</section>` : '';
  return `<div class="ac"><div class="ac-col"><section class="card ac-main"><div class="card-head"><div><h2 class="h2">Cuentas</h2><p class="small muted">${live} de ${A.length} conectadas</p></div></div>${table}</section>${prueba}</div>${side}</div>`;
}

const tactil = () => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } };
const dropText = (que) => (tactil() ? `<p style="margin-top:8px"><b>Tocá para subir ${que === 'crudos' ? 'un video' : 'videos'}</b></p><p class="small">De la galería o la cámara · podés elegir varios</p>` : `<p style="margin-top:8px"><b>Arrastrá los ${que} acá</b></p>`);
// «hoy 21:30», «ayer 18:05», «vie 20, 12:00»
function cuando(s) {
  if (!s) return ''; const d = s instanceof Date ? s : pdate(String(s).slice(0, 16)), hoy = new Date(); const dd = (a) => a.toDateString();
  const h = d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (dd(d) === dd(hoy)) return `hoy ${h}`; const ay = new Date(hoy); ay.setDate(hoy.getDate() - 1); if (dd(d) === dd(ay)) return `ayer ${h}`;
  return `${d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })}, ${h}`;
}
// en qué va un crudo, en palabras del equipo
function crudoEstado(r) {
  if (r.status === 'error') return ['s-error', 'Con error'];
  if (r.ediciones) {
    const p = [`${r.ediciones} ${r.ediciones === 1 ? 'edición' : 'ediciones'}`];
    if (r.publicadas) p.push(`${r.publicadas} ${r.publicadas === 1 ? 'publicada' : 'publicadas'}`); else if (r.aprobadas) p.push(`${r.aprobadas} ${r.aprobadas === 1 ? 'aprobada' : 'aprobadas'}`); else if (r.pendientes) p.push('esperan aprobación');
    return [r.publicadas ? 's-conectada' : 'nodot', p.join(' · ')];
  }
  if (r.origen === 'drive' && !r.status) return ['nodot', 'Sin editar'];
  return ['nodot', CRUDO_ESTADO[r.status] || 'En el editor'];
}
// ---------- Subir crudos (lo que ve una sombra): solo la subida y en qué va cada crudo, sin números ----------
const CRUDO_ESTADO = { en_cola: 'En cola', transcribiendo: 'Transcribiendo', mirando: 'Mirando el video', buscando_momentos: 'Buscando momentos', editando: 'Editando', revisando: 'Revisando', listo: 'Ediciones listas', sin_momentos: 'Sin momentos para editar', error: 'Con error' };
function crudosView() {
  state.upKind = 'crudo';
  const up = state.uploads.length ? `<div class="up-box"><b>Subiendo ${state.uploads.length} ${state.uploads.length === 1 ? 'archivo' : 'archivos'}…</b><div class="progress"><i id="up-bar"></i></div></div>` : '';
  const fecha = (r) => cuando(new Date(String(r.created_at || '').replace(' ', 'T') + 'Z'));
  const item = (r) => { const [c, t] = crudoEstado(r); return `<li class="cr-item">
      <span class="cr-thumb">${r.cover ? `<img src="/media/${esc(r.cover)}" alt="" loading="lazy">` : `<video src="${esc(vsrc(r))}#t=1" preload="metadata" muted playsinline></video>`}</span>
      <div class="cr-body"><b class="cr-title">${esc(r.descripcion || r.title)}</b>
        <span class="cr-meta">${r.etiqueta ? `<span class="chip nodot">${icon('home', 12)} ${esc(r.etiqueta)}</span>` : ''}${r.publico ? `<span class="chip nodot">Para ${esc(pubName(r.publico))}</span>` : ''}<span class="small muted">${r.origen === 'drive' ? 'De Drive' : 'Subido'} ${esc(fecha(r))}</span></span>
        <span class="chip ${c} cr-state" ${r.status_detail ? `title="${esc(r.status_detail)}"` : ''}>${esc(t)}</span>${r.origen === 'drive' && !r.status && !r.ediciones ? `<button class="btn sm primary" data-act="crudo-empezar" data-id="${r.id}">Empezar a editar</button>` : ''}</div></li>`; };
  const list = state.reels.length ? `<ul class="cr-list">${state.reels.map(item).join('')}</ul>` : '<p class="muted cr-empty">Todavía no subiste crudos. Cuando subas uno, acá vas a ver en qué va.</p>';
  return `<div class="cr-page">
    <label class="cr-band" id="drop"><input type="file" id="reel-input" accept="video/*" multiple hidden>
      <span class="cr-ico">${icon('up', 26)}</span>
      <span class="cr-band-t"><b>${tactil() ? 'Subir un video crudo' : 'Subí un video crudo'}</b><span class="small muted">El video tal como se grabó: vertical, con el celular quieto y sin música de fondo. ${tactil() ? 'De la galería o la cámara; podés elegir varios.' : `Arrastralo acá o elegilo · MP4 o MOV · hasta ${state.storage?.r2 ? '5' : '1'} GB`}</span></span>
      <span class="btn primary cr-band-b">Elegir video</span>
    </label>
    ${up}
    <section class="card cr-mine"><div class="card-head"><h2 class="h2">Tus crudos</h2>${state.reels.length ? `<span class="small muted">${state.reels.length}</span>` : ''}</div>${list}</section>
  </div>`;
}

// ---------- Usuarios ----------
function usersView() {
  const U = state.users || [], P = state.projects, pn = (id) => P.find((p) => p.id === id)?.name || '—';
  const rows = U.map((u) => `<tr data-uid="${u.id}"><td><b>${esc(u.name)}</b><div class="small muted">${esc(u.email)}</div></td>
    <td>${esc(ROLE_NAME[u.role] || u.role)}</td><td>${u.role === 'general' ? '<span class="muted">Todos</span>' : esc(pn(u.project_id))}</td>
    <td class="small muted">${u.last_login_at ? esc(u.last_login_at.slice(0, 16)) : 'Nunca entró'}</td>
    <td class="r nowrap">${u.id === state.me?.id ? '<span class="small muted">Vos</span>' : !isGeneral() && !['editor', 'sombra'].includes(u.role) ? '' : `<button class="btn sm" data-act="user-edit">Editar</button><button class="icon-btn danger" data-act="user-del" title="Borrar">${icon('trash', 16)}</button>`}</td></tr>`).join('');
  const help = isGeneral() ? `<p class="small muted" style="margin-top:12px">Puede haber hasta 3 administradores generales.</p>` : '';
  return `<section class="card">${U.length ? `<div class="table-wrap"><table class="list"><thead><tr><th>Persona</th><th>Rol</th><th>Dirigente</th><th>Última entrada</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Todavía no hay usuarios.</p>'}${help}</section>`;
}
function userDialog(u) {
  const P = state.projects, role = u?.role || (isGeneral() ? 'admin' : 'editor');
  const roles = isGeneral() ? Object.entries(ROLE_NAME) : [['editor', ROLE_NAME.editor], ['sombra', ROLE_NAME.sombra]];
  const d = openDialog(u ? `Editar a ${esc(u.name)}` : (isGeneral() ? 'Nuevo usuario' : 'Nuevo integrante del equipo'), `<form class="form" id="user-form">
    <label class="field">Nombre<input class="input" name="name" required maxlength="80" value="${esc(u?.name || '')}"></label>
    ${u ? `<p class="small muted">${esc(u.email)}</p>` : '<label class="field">Mail<input class="input" name="email" type="email" required autocomplete="off"></label>'}
    <label class="field">Rol<select class="input" name="role">${roles.map(([k, l]) => `<option value="${k}" ${k === role ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    ${isGeneral() ? `<label class="field" id="user-proj">Dirigente<select class="input" name="project_id">${P.map((p) => `<option value="${p.id}" ${p.id === u?.project_id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
    <label class="field">${u ? 'Contraseña nueva <span class="small muted">(vacía = no cambia)</span>' : 'Contraseña <span class="small muted">(mínimo 8; se la pasás vos)</span>'}<input class="input" name="password" type="password" minlength="8" ${u ? '' : 'required'} autocomplete="new-password"></label>
    <p class="small muted" id="user-what"></p>
    <div class="row"><button class="btn primary" type="submit">${u ? 'Guardar' : 'Dar de alta'}</button></div></form>`);
  const f = d.querySelector('form');
  const what = { general: 'Ve y maneja todo, de todos los dirigentes.', admin: 'Maneja todo el proyecto de su dirigente, y nada de los otros.', editor: 'Dice qué video va y cuál no: aprueba, rechaza y comenta cada versión de su dirigente. También sube crudos. No ve números.', sombra: 'Solo sube crudos de su dirigente y mira el calendario. No aprueba ni ve números.' };
  const sync = () => { const r = f.role?.value || 'editor'; const pj = d.querySelector('#user-proj'); if (pj) pj.hidden = r === 'general'; d.querySelector('#user-what').textContent = what[r]; };
  f.role?.addEventListener('change', sync); sync();
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = { name: f.name.value, ...(f.email ? { email: f.email.value } : {}), ...(f.password.value ? { password: f.password.value } : {}) };
    if (f.role) { body.role = f.role.value; if (body.role !== 'general' && f.project_id) body.project_id = Number(f.project_id.value); }
    try { await api(u ? `/api/users/${u.id}` : '/api/users', { method: u ? 'PUT' : 'POST', body }); d.close(); toast(u ? 'Usuario guardado' : 'Usuario dado de alta'); render(); } catch (err) { fail(err); }
  });
}

// Crudo -> momentos -> ediciones. Los momentos salen de las ediciones (clip_id + moment); sin ellos van a «Otras».
function momentOf(r) { try { const m = typeof r.moment === 'string' ? JSON.parse(r.moment || 'null') : r.moment; return m && typeof m === 'object' ? m : null; } catch { return null; } }
function crudoTree(c) {
  const E = state.reels.filter((x) => x.source_id === c.id && x.kind !== 'crudo'), by = new Map(), otras = [];
  for (const e of E) { const m = momentOf(e); if (!e.clip_id || !m) { otras.push(e); continue; } if (!by.has(e.clip_id)) by.set(e.clip_id, { clip_id: e.clip_id, moment: m, eds: [] }); by.get(e.clip_id).eds.push(e); }
  const moments = [...by.values()].sort((a, b) => (a.moment.inicio_s ?? 0) - (b.moment.inicio_s ?? 0));
  for (const m of moments) m.eds.sort((a, b) => a.id - b.id);
  return { moments, otras: otras.sort((a, b) => a.id - b.id), total: E.length };
}
// Nombre de cada edición, calculado al mostrar: «Crudo N / Momento N / Versión N» (N del crudo = su número en el proyecto; momento = orden dentro del crudo; versión = orden dentro del momento)
function nombresEd() {
  const out = new Map(), crudos = state.reels.filter((x) => x.kind === 'crudo').sort((a, b) => a.id - b.id);
  crudos.forEach((c, ci) => {
    const n = Number(/^Crudo (\d+)$/.exec(c.title || '')?.[1] || 0) || ci + 1, T = crudoTree(c);
    T.moments.forEach((m, mi) => m.eds.forEach((e, vi) => out.set(e.id, `Crudo ${n} / Momento ${mi + 1} / Versión ${vi + 1}`)));
  });
  return out;
}
// pone esos nombres en todo lo que se muestra (reels, publicaciones, «Para aprobar», embudo)
function aplicarNombres() {
  if (!state.reels) return;
  const N = nombresEd(); if (!N.size) return;
  for (const r of state.reels) if (N.has(r.id)) r.title = N.get(r.id);
  for (const x of state.posts || []) if (N.has(x.reel_id)) x.reel_title = N.get(x.reel_id);
  const walk = (o, d = 0) => { if (!o || typeof o !== 'object' || d > 6) return; if (Array.isArray(o)) { o.forEach((v) => walk(v, d + 1)); return; }
    if (typeof o.id === 'number' && N.has(o.id) && typeof o.title === 'string') o.title = N.get(o.id); for (const k in o) walk(o[k], d + 1); };
  walk(state.review); walk(state.perf?.pipeline);
}
const REV = { pendiente: ['s-pendiente', 'Pendiente'], aprobado: ['s-aprobado', 'Aprobada'], rechazado: ['s-error', 'Rechazada'] };
const revChip = (r) => { const [c, t] = REV[r.review] || ['nodot', 'Sin revisar']; return `<span class="chip ${c}">${t}</span>`; };
const nTxt = (n, a, b) => `${n} ${n === 1 ? a : b}`;
function crudoCard(r) {
  const gen = state.me?.role === 'general', T = crudoTree(r), st = r.status === 'error' ? 's-error' : 'nodot', fecha = cuando(new Date(String(r.created_at || '').replace(' ', 'T') + 'Z'));
  const href = `#/p/${state.project.id}/reel/${r.id}`, ok = state.reels.filter((x) => x.source_id === r.id && x.review === 'aprobado').length;
  const empezar = r.origen === 'drive' && !r.status && !T.total && !r.archived_at; // de Drive y nunca editado: cualquiera del proyecto lo arranca
  return `<article class="cd ${selOn() && state.sel.has(r.id) ? 'sel' : ''}" data-id="${r.id}">
    <a class="cd-thumb" href="${href}">${r.archived_at ? `${goneImg(r)}<span class="cd-gone${goneImg(r) ? ' over' : ''}">Video borrado</span>` : coverOf(r)}<span class="cd-tag">Crudo</span></a>
    <div class="cd-body">
      <a class="cd-title" href="${href}">${esc(r.descripcion || r.title)}</a>
      <div class="cd-meta">${r.etiqueta ? `<span class="chip nodot">${icon('home', 12)} ${esc(r.etiqueta)}</span>` : ''}<span class="small muted">${r.origen === 'drive' ? 'De Drive' : 'Subido'} ${esc(fecha)}</span></div>
      <div class="cd-meta"><span class="small"><b>${nTxt(T.moments.length, 'momento', 'momentos')}</b> · <b>${nTxt(T.total, 'edición', 'ediciones')}</b>${ok ? ` · ${nTxt(ok, 'aprobada', 'aprobadas')}` : ''}</span></div>
      ${T.total ? `<div class="cd-eds">${T.moments.flatMap((m) => m.eds).concat(T.otras).slice(0, 9).map((e) => `<a class="cd-ed rv-${e.review}" href="#/p/${state.project.id}/reel/${e.id}" title="${esc(e.title)}">${coverOf(e)}</a>`).join('')}${T.total > 9 ? `<span class="small muted">+${T.total - 9}</span>` : ''}</div>` : ''}
    </div>
    <div class="cd-acts" style="--n:${(gen ? 4 : 2) + (empezar ? 1 : 0)}">${empezar ? `<button class="btn sm primary" data-act="crudo-empezar" data-id="${r.id}" title="Lo manda al editor para que arme las versiones">Empezar a editar</button>` : ''}<a class="btn sm" href="${href}">Ver momentos</a><a class="btn sm" href="/api/reels/${r.id}/descargar" download title="Bajar el video original">Descargar</a>${gen ? `<button class="btn sm" data-act="crudo-editar" data-id="${r.id}" title="Si el editor estaba apagado cuando se subió, si quedó trabado o para editarlo de nuevo">Mandar al editor</button><button class="btn sm danger" data-act="crudo-borrar-versiones" data-id="${r.id}" title="Borra todas las ediciones de este crudo para rehacerlas de cero">Borrar versiones</button>` : ''}</div>
    <div class="cd-top"><span class="chip ${st} ${edActivo(r) ? 'ed-live' : ''}" data-st="${r.id}" ${r.status_detail ? `title="${esc(r.status_detail)}"` : ''}>${esc(empezar ? 'Sin editar' : CRUDO_ESTADO[r.status] || 'En el editor')}${edActivo(r) && r.status_detail ? ` · ${esc(r.status_detail)}` : ''}</span></div>${selMark(r)}</article>`;
}
// Seleccionar varios: en ese modo cada tarjeta tiene una casilla (y toda la tarjeta marca/desmarca) en vez del tacho.
const selOn = () => !!state.sel;
const selMark = (r) => selOn() ? `<button type="button" class="sel-hit" data-act="sel-one" aria-label="Seleccionar" aria-pressed="${state.sel.has(r.id)}"><span class="sel-box">${icon('check', 14)}</span></button>`
  : `<button class="icon-btn danger reel-del" data-act="del-reel" title="Borrar ${r.kind === 'crudo' ? 'crudo' : 'video'}" aria-label="Borrar ${r.kind === 'crudo' ? 'crudo' : 'video'}">${icon('trash', 16)}</button>`;
// lo que se ve en el filtro actual: con «Todos», los crudos y los listos que no salen de ningún crudo (las ediciones van dentro de su crudo)
// un listo ya programado o publicado: en Todos no se muestra suelto (y «Seleccionar todo» no lo agarra)
const yaPaso = (r) => ['Programado', 'Publicado'].includes(reelState(r)[1]);
function selVisibles() {
  const ALL = state.reels, F = state.reelFilter || 'todos', ids = new Set(ALL.filter((r) => r.kind === 'crudo').map((r) => r.id));
  return ALL.filter((r) => F === 'crudo' ? r.kind === 'crudo' : F === 'listo' ? r.kind !== 'crudo' : r.kind === 'crudo' || (!ids.has(r.source_id) && !yaPaso(r))).map((r) => r.id);
}
// ids elegidos + las ediciones de cada crudo elegido (es lo que de verdad se borra)
function selAlcance(ids) {
  const set = new Set(ids), crudos = state.reels.filter((r) => set.has(r.id) && r.kind === 'crudo');
  for (const c of crudos) for (const e of state.reels.filter((x) => x.source_id === c.id)) set.add(e.id);
  const R = state.reels.filter((r) => set.has(r.id));
  return { R, crudos: crudos.length, ediciones: R.filter((r) => r.kind !== 'crudo' && crudos.some((c) => c.id === r.source_id)).length, posts: R.reduce((a, r) => a + (r.posts || 0), 0) };
}
function selBar() {
  const n = state.sel.size, V = selVisibles(), todo = V.length > 0 && V.every((i) => state.sel.has(i));
  return `<div class="sel-bar" id="sel-bar"><b>${n === 1 ? '1 seleccionado' : `${n} seleccionados`}</b>
    <button type="button" class="btn sm" data-act="sel-all">${todo ? 'Quitar todo' : 'Seleccionar todo'}</button><span class="spacer"></span>
    <button type="button" class="btn sm danger" data-act="sel-del" ${n ? '' : 'disabled'}>${icon('trash', 14)} Borrar</button><button type="button" class="btn sm" data-act="sel-cancel">Cancelar</button></div>`;
}
function selSync() {
  $$('.rl-main [data-act=sel-one]').forEach((b) => { const card = b.closest('[data-id]'), on = state.sel.has(Number(card.dataset.id)); b.setAttribute('aria-pressed', String(on)); card.classList.toggle('sel', on); });
  const old = $('#sel-bar'); if (old) old.outerHTML = selBar();
}
// Un diálogo para uno o varios: dice cuántos se van (con las ediciones de cada crudo) y que no se deshace.
async function borrarReelsDialog(ids) {
  const A = selAlcance(ids), n = A.R.length;
  if (!n) return false;
  const one = ids.length === 1 ? state.reels.find((r) => r.id === ids[0]) : null;
  const eds = A.crudos ? `<p>${A.ediciones ? `También se borran sus <b>${nTxt(A.ediciones, 'edición', 'ediciones')}</b>.` : 'Ese crudo no tiene ediciones.'}</p>` : '';
  const txt = `${one ? `<p>Se borra <b>${esc(one.descripcion || one.title)}</b> con su video.</p>${eds}` : `<p>Se borran <b>${nTxt(n, 'video', 'videos')}</b> con su video${A.crudos ? ` (${nTxt(A.crudos, 'crudo', 'crudos')} y ${A.ediciones === 1 ? 'su edición' : `sus ${A.ediciones} ediciones`})` : ''}.</p>`}
    <p>${A.posts ? `También se borran sus <b>${nTxt(A.posts, 'publicación', 'publicaciones')}</b> de ACM, las programadas y las ya publicadas (en las redes no se baja nada).` : 'No tienen publicaciones.'}</p>
    <p><b>No se puede deshacer.</b></p>`;
  if (!(await confirmBox(one ? (one.kind === 'crudo' ? 'Borrar crudo' : 'Borrar video') : `Borrar ${nTxt(n, 'video', 'videos')}`, txt))) return false;
  await api(`/api/projects/${state.project.id}/reels/borrar`, { method: 'POST', body: { ids } });
  return true;
}
function reelsView() {
  const ALL = state.reels, F = state.reelFilter || 'todos';
  const R = F === 'todos' ? ALL : ALL.filter((r) => (r.kind || 'listo') === F);
  const up = state.uploads.length ? `<div class="up-box"><b>Subiendo ${state.uploads.length} ${state.uploads.length === 1 ? 'archivo' : 'archivos'}…</b><div class="progress"><i id="up-bar"></i></div></div>` : '';
  const sinRepartir = ALL.filter((r) => r.kind !== 'crudo' && !r.posts).length;
  const kind = state.upKind || 'crudo';
  const side = `<aside class="rl-side">
    <div class="seg seg-cards" role="radiogroup" aria-label="Qué estás subiendo">
      <button type="button" data-act="up-kind" data-k="listo" aria-pressed="${kind === 'listo'}"><b>Listo</b><span>editado, para publicar</span></button>
      <button type="button" data-act="up-kind" data-k="crudo" aria-pressed="${kind === 'crudo'}"><b>Crudo</b><span>sin editar, para editar</span></button>
    </div>
    <label class="drop" id="drop"><input type="file" id="reel-input" accept="video/*" multiple hidden>${icon('up', 28)}<p style="margin-top:8px"><b>Arrastrá los ${kind === 'crudo' ? 'crudos' : 'videos listos'} acá</b></p><p class="small">o tocá para elegirlos · MP4 o MOV, vertical 9:16, varios juntos · hasta ${Math.round((state.storage?.max || 5 * 1024 ** 3) / 1024 ** 3)} GB cada uno</p></label>
    ${up}
    <div class="rl-stats">
      <div><b>${ALL.filter((r) => r.kind !== 'crudo').length}</b><span>listos</span></div>
      <div><b>${ALL.filter((r) => r.kind === 'crudo').length}</b><span>crudos</span></div>
      <div><b>${sinRepartir}</b><span>sin repartir</span></div>
      <div><b>${ALL.reduce((a, r) => a + r.posts, 0)}</b><span>publicaciones</span></div>
    </div>
    <p class="note">${state.accounts.length ? `Con <b>Repartir</b> cada video listo sale en una cuenta por red: el mismo video en dos cuentas de la misma red hace que la red las bloquee. Para más cuentas, subí otra edición del crudo.` : 'Cargá cuentas para poder repartir los videos.'}</p>
  </aside>`;
  const filt = `<div class="kn-chips rl-filter">${[['todos', 'Todos', ALL.length], ['listo', 'Listos', ALL.filter((r) => r.kind !== 'crudo').length], ['crudo', 'Crudos', ALL.filter((r) => r.kind === 'crudo').length]].map(([k, l, n]) => `<button type="button" data-act="reel-filter" data-k="${k}" aria-pressed="${F === k}">${l} <b>${n}</b></button>`).join('')}</div>`;
  const cardListo = (r) => `<article class="reel ${selOn() && state.sel.has(r.id) ? 'sel' : ''}" data-id="${r.id}">
    <a class="reel-link" href="#/p/${state.project.id}/reel/${r.id}" title="Ver en qué cuentas está">${r.archived_at ? `${goneImg(r)}<div class="gone${goneImg(r) ? ' over' : ''}">Video borrado<span>se publicó hace más de ${state.storage?.retentionDays ?? 7} días</span></div>` : `<video src="${esc(vsrc(r))}#t=0.5" preload="metadata" muted playsinline></video>`}<span class="reel-ver">Ver dónde está</span></a>
    <div class="body">
      <input class="title" value="${esc(r.title)}" data-act="reel-title" aria-label="Título">
      <div class="meta">${reelChip(r)}<span>${mb(r.size)}</span></div>
      ${reelNets(r.id)}
      <div class="row" style="gap:6px">
        ${r.clip_id && r.review === 'pendiente' ? `<a class="btn sm accent" href="#/p/${state.project.id}/aprobar">Ir a aprobar</a>` : `<button class="btn sm accent" data-act="distribute" ${state.accounts.length && repartible(r) ? '' : 'disabled'} ${repartible(r) ? '' : 'title="Una versión rechazada no se reparte"'}>Repartir</button>`}
      </div>
    </div>
    ${selMark(r)}</article>`;
  // Todos: cada crudo es una tarjeta con sus ediciones adentro (nunca sueltas); abajo, solo los listos que no salen de ningún crudo.
  // Listos: todos los listos, también las ediciones, para repartirlos. Crudos: solo las tarjetas de crudo.
  const ids = new Set(ALL.filter((r) => r.kind === 'crudo').map((r) => r.id));
  // En Todos, un listo sin crudo que ya se programó o publicó sale de la vista (Gero, 28/12): sigue en Calendario y en el filtro Listos.
  const sueltos = R.filter((r) => r.kind !== 'crudo' && !ids.has(r.source_id)), pasados = F === 'todos' ? sueltos.filter(yaPaso).length : 0;
  const crudos = R.filter((r) => r.kind === 'crudo'), listos = F === 'todos' ? sueltos.filter((r) => !yaPaso(r)) : R.filter((r) => r.kind !== 'crudo');
  const grid = R.length ? `${crudos.length ? `<div class="cd-list">${crudos.map(crudoCard).join('')}</div>` : ''}${listos.length ? `${F === 'todos' && crudos.length ? '<h3 class="h3 cd-sec">Listos sin crudo</h3>' : ''}<div class="reels">${listos.map(cardListo).join('')}</div>` : ''}${pasados ? `<p class="note">${pasados} ${pasados === 1 ? 'video listo ya está programado o publicado' : 'videos listos ya están programados o publicados'}: <a href="#/p/${state.project.id}/calendario">verlos en el Calendario</a>.</p>` : ''}`
    : `<div class="card empty rl-empty"><h2 class="h2">Todavía no hay videos</h2><p>Arrastrá los videos ya editados a la izquierda.</p></div>`;
  if (state.sel && !ALL.length) state.sel = null;
  const top = ALL.length ? `<div class="rl-top">${filt}${selOn() ? '' : `<button type="button" class="btn sm" data-act="sel-start">${icon('check', 14)} Seleccionar</button>`}</div>${selOn() ? selBar() : ''}` : '';
  return `<div class="rl">${side}<div class="rl-main ${selOn() ? 'selmode' : ''}">${top}${grid}</div></div>`;
}

// Una publicación se puede mover (arrastrar a otro día) si todavía no salió y faltan más de 15 minutos.
const LOCK_MS = 15 * 60 * 1000;
const movable = (x) => !isContent() && (x.status === 'programado' || x.status === 'fallido') && pdate(x.scheduled_at) - Date.now() > LOCK_MS;
const viewKey = () => location.hash.split('?')[0] + '|' + (state.calMode || '');
// Proyectos fijados arriba (preferencia de quien usa este navegador).
const pins = () => { try { return JSON.parse(localStorage.getItem('acm.pins') || '[]'); } catch { return []; } };
const isPinned = (id) => pins().includes(id);
const pinnedFirst = (L) => { const P = pins(); return [...L].sort((a, b) => (P.includes(b.id) - P.includes(a.id)) || (P.indexOf(a.id) - P.indexOf(b.id))); };
const calModes = () => `<div class="seg cal-seg" role="group" aria-label="Vista">${[['mes', 'Mes'], ['semana', 'Semana'], ['lista', 'Lista'], ['grilla', 'Grilla']].map(([k, l]) => `<button aria-pressed="${state.calMode === k}" data-act="cal-mode" data-k="${k}">${l}</button>`).join('')}</div>`;
function calendarioView() {
  if (state.calMode === 'grilla') return grillaView();
  if (state.calMode === 'lista') return listaView();
  const p = state.project, S = state.posts;
  const week = state.calMode === 'semana';
  const m = state.calMonth || (state.calMonth = (() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d; })());
  const wk = state.calWeek || (state.calWeek = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; })());
  const first = new Date(m); const start = week ? new Date(wk) : new Date(first); if (!week) start.setDate(1 - ((first.getDay() + 6) % 7)); // semana empieza el lunes
  const last = new Date(m.getFullYear(), m.getMonth() + 1, 0);
  const cells = week ? 7 : Math.ceil(((first.getDay() + 6) % 7 + last.getDate()) / 7) * 7;
  const elec = p.election_date ? new Date(p.election_date + 'T00:00') : null;
  const lim = p.propaganda_until ? new Date(p.propaganda_until + 'T00:00') : null;
  const todayD = new Date(); todayD.setHours(0, 0, 0, 0);
  const days = Array.from({ length: cells }, (_, i) => { const d = new Date(start); d.setDate(start.getDate() + i); return d; });
  const shown = S.filter((x) => { const d = pdate(x.scheduled_at); return week ? d >= days[0] && d < new Date(days[6].getTime() + 86400000) : d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); });
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const title = week
    ? `${days[0].getDate()} ${days[0].getMonth() !== days[6].getMonth() ? days[0].toLocaleDateString('es-AR', { month: 'short' }) + ' ' : ''}– ${days[6].getDate()} ${days[6].toLocaleDateString('es-AR', { month: 'long', year: 'numeric' })}`
    : cap(m.toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }));
  const who = (x) => x.connected_as || (x.handle ? at(x.handle) : NETS[x.network].name);
  const ev = (x) => week
    ? `<button class="cal-ev wk s-${x.status} ${movable(x) ? 'can-move' : ''}" data-act="open-post" data-pid="${x.id}" ${movable(x) ? 'data-drag="1"' : ''} title="${esc(x.reel_title)} · ${esc(who(x))}${movable(x) ? ' · arrastrá para cambiar el día' : ''}">
        <span class="wk-th">${x.reel_cover ? `<img src="/media/${esc(x.reel_cover)}" alt="" loading="lazy" draggable="false">` : `<video src="${esc(vsrcP(x))}#t=0.5" preload="metadata" muted playsinline></video>`}</span>
        <span class="wk-tx"><span class="wk-top"><span class="t">${fmtTime(x.scheduled_at)}</span>${netBadge(x.network)}</span><span class="r">${esc(x.reel_title)}</span><span class="wk-who">${esc(who(x))}</span></span></button>`
    : `<button class="cal-ev s-${x.status} ${movable(x) ? 'can-move' : ''}" data-act="open-post" data-pid="${x.id}" ${movable(x) ? 'data-drag="1"' : ''} title="${esc(x.reel_title)} · ${esc(who(x))}${movable(x) ? ' · arrastrá para cambiar el día' : ''}">${netBadge(x.network)}<span class="t">${fmtTime(x.scheduled_at)}</span><span class="r">${esc(x.reel_title)}</span></button>`;
  return `<section class="card cal ${week ? 'week' : ''}">
    <div class="cal-head">
      <h2 class="h2">${title}</h2>
      <span class="small muted">${shown.length} ${shown.length === 1 ? 'publicación' : 'publicaciones'} ${week ? 'esta semana' : 'este mes'}</span>
      <span class="spacer"></span>
      ${isContent() ? '' : `<button class="btn cal-sync" data-act="ics-open" title="Ver estas publicaciones en Google Calendar, el calendario del celular u Outlook">${icon('cal', 15)} Sincronizar</button>`}
      <span class="cal-nav" role="group" aria-label="Moverse en el calendario"><button class="cal-tb" data-act="cal-prev" aria-label="${week ? 'Semana anterior' : 'Mes anterior'}">${icon('left', 16)}</button><button class="cal-tb" data-act="cal-today">Hoy</button><button class="cal-tb" data-act="cal-next" aria-label="${week ? 'Semana siguiente' : 'Mes siguiente'}">${icon('right', 16)}</button></span>
      ${calModes()}
    </div>
    ${isContent() ? '' : `<p class="cal-hint small muted">${icon('move', 14)} Arrastrá una publicación a otro día para moverla: mantiene la hora. Las que ya salieron o salen en menos de 15 minutos quedan fijas.</p>`}
    <div class="cal-grid">
      ${days.slice(0, 7).map((d) => `<div class="cal-wd ${week && sameDay(d, todayD) ? 'today' : ''}">${d.toLocaleDateString('es-AR', { weekday: 'short' }).replace('.', '')}${week ? ` <b>${d.getDate()}</b>` : ''}</div>`).join('')}
      ${days.map((d) => {
        const L = S.filter((x) => sameDay(pdate(x.scheduled_at), d));
        const out = !week && d.getMonth() !== m.getMonth();
        const isE = elec && sameDay(d, elec), isL = lim && sameDay(d, lim), after = lim && d > lim && !(elec && d >= elec);
        const cls = [out ? 'out' : '', sameDay(d, todayD) ? 'today' : '', isE ? 'elec' : '', after ? 'veda' : '', d < todayD ? 'past' : ''].join(' ');
        const drop = d >= todayD && !after;
        const max = week ? 99 : 3;
        return `<div class="cal-day ${cls}" data-day="${ymd(d)}" ${drop ? 'data-drop="1"' : ''}>
          <div class="cal-dn ${week && !isE && !isL && !(L.filter(movable).length > 1) ? 'empty' : ''}">${week ? '' : `<span>${d.getDate()}</span>`}${isE ? '<em class="tag e">Elección</em>' : isL ? '<em class="tag l">Fin de propaganda</em>' : ''}${L.filter(movable).length > 1 ? `<button class="cal-mvday" data-act="move-day" data-day="${ymd(d)}" title="Mover todo el día a otra fecha" aria-label="Mover todo el día">${icon('move', 13)}</button>` : ''}</div>
          ${L.slice(0, max).map(ev).join('')}
          ${L.length > max ? `<button class="cal-more" data-act="open-day" data-day="${ymd(d)}">+${L.length - max} más</button>` : ''}
        </div>`; }).join('')}
    </div>
    <div class="cal-legend small muted"><span><i class="lgd prog"></i>Programado</span><span><i class="lgd pub"></i>Publicado</span><span><i class="lgd fail"></i>Falló</span><span><i class="lgd publ"></i>Publicándose</span>${lim ? '<span><i class="lgd veda"></i>Sin propaganda</span>' : ''}</div>
  </section>${bestTimesCard()}`;
}
// Mejores franjas según las vistas de lo ya publicado (no se inventa: con pocos datos dice cuántas faltan).
function bestTimesCard() {
  const B = state.best;
  if (!B || !Object.keys(B).length) return '';
  const nets = Object.entries(B).sort((a, b) => b[1].measured - a[1].measured);
  const fmtLift = (x) => { const d = Math.round((x - 1) * 100); return d > 0 ? `+${d} %` : d < 0 ? `${d} %` : 'lo normal'; };
  return `<section class="card best">
    <div class="card-head"><h2 class="h2">Mejores horarios</h2><span class="small muted">Según las vistas de lo publicado. El planificador las usa en cada red donde todavía no aprendió un horario.</span></div>
    <div class="best-grid">${nets.map(([n, x]) => `<div class="best-net n-${esc(n)}">
      <div class="row">${netBadge(n)}<b>${NETS[n]?.name || n}</b><span class="small muted">${x.measured} medidas</span></div>
      ${x.slots.length ? x.slots.slice(0, 5).map((sl, i) => `<div class="best-row ${i === 0 && sl.lift > 1.05 ? 'top' : ''}"><span class="t">${sl.from.slice(0, 2)}–${sl.to.slice(0, 2)} h</span>
        <span class="bar"><i style="width:${Math.min(100, Math.round((sl.lift / Math.max(...x.slots.map((y) => y.lift))) * 100))}%"></i></span><span class="l ${sl.lift > 1.05 ? 'up' : sl.lift < .95 ? 'down' : ''}">${fmtLift(sl.lift)}</span></div>`).join('')
        : `<p class="small muted">${x.missing === 1 ? 'Falta 1 publicación medida' : `Faltan ${x.missing || 'más'} publicaciones medidas`} para decir algo con seguridad.</p>`}
    </div>`).join('')}</div>
  </section>`;
}

// ---------- lista: todas las publicaciones en una tabla, con búsqueda, filtros y orden ----------
const LQ = { q: '', st: '', net: '', asc: true };
function listaView() {
  const nets = [...new Set(state.posts.map((x) => x.network))];
  return `<section class="card cal">
    <div class="cal-head"><h2 class="h2">Lista</h2><span class="small muted" id="lq-n"></span><span class="spacer"></span>${calModes()}</div>
    <div class="lq-bar">
      <input class="input" id="lq-q" type="search" placeholder="Buscar por video o cuenta" value="${esc(LQ.q)}" aria-label="Buscar">
      <select class="input" id="lq-st" aria-label="Estado"><option value="">Todos los estados</option>${Object.entries(POST_ST).map(([k, l]) => `<option value="${k}" ${LQ.st === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="input" id="lq-net" aria-label="Red"><option value="">Todas las redes</option>${nets.map((n) => `<option value="${n}" ${LQ.net === n ? 'selected' : ''}>${NETS[n].name}</option>`).join('')}</select>
      <select class="input" id="lq-sort" aria-label="Orden"><option value="asc" ${LQ.asc ? 'selected' : ''}>Más viejas primero</option><option value="desc" ${LQ.asc ? '' : 'selected'}>Más nuevas primero</option></select>
    </div>
    <div class="lq-wrap"><table class="lq"><thead><tr><th>Cuándo</th><th>Video</th><th>Cuenta</th><th>Estado</th></tr></thead><tbody id="lq-body"></tbody></table></div>
  </section>`;
}
function drawLista() {
  const body = $('#lq-body'); if (!body) return;
  const q = LQ.q.trim().toLowerCase();
  const L = state.posts.filter((x) => (!LQ.st || x.status === LQ.st) && (!LQ.net || x.network === LQ.net)
    && (!q || `${x.reel_title} ${x.handle || ''} ${x.connected_as || ''}`.toLowerCase().includes(q)))
    .sort((a, b) => (LQ.asc ? 1 : -1) * a.scheduled_at.localeCompare(b.scheduled_at));
  $('#lq-n').textContent = `${L.length} de ${state.posts.length}`;
  body.innerHTML = L.slice(0, 400).map((x) => `<tr data-act="open-post" data-pid="${x.id}" tabindex="0"><td><b>${fmtDay(x.scheduled_at)}</b> ${fmtTime(x.scheduled_at)}</td><td>${esc(x.reel_title)}</td>
    <td><span class="lq-acc">${netBadge(x.network)}${esc(x.connected_as || (x.handle ? at(x.handle) : NETS[x.network].name))}</span></td><td><span class="chip s-${x.status}">${POST_ST[x.status] || esc(x.status)}</span></td></tr>`).join('')
    || '<tr><td colspan="4" class="muted">Nada con esos filtros.</td></tr>';
}
function wireLista() {
  if (!$('#lq-body')) return;
  drawLista();
  $('#lq-q').addEventListener('input', (e) => { LQ.q = e.target.value; drawLista(); });
  $('#lq-st').addEventListener('change', (e) => { LQ.st = e.target.value; drawLista(); });
  $('#lq-net').addEventListener('change', (e) => { LQ.net = e.target.value; drawLista(); });
  $('#lq-sort').addEventListener('change', (e) => { LQ.asc = e.target.value === 'asc'; drawLista(); });
  $('#lq-body').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.pid) postDialog([Number(e.target.dataset.pid)]); });
}

// ---------- grilla: cómo se ve el perfil de cada cuenta ----------
// Lo publicado y lo que viene, del más nuevo al más viejo, como en el perfil. Arrastrar un video sobre otro de la misma cuenta los
// intercambia: las horas quedan donde estaban y cambian los videos (el ritmo de publicación no se toca).
function grillaView() {
  const S = state.posts, accs = state.accounts.filter((a) => S.some((x) => x.account_id === a.id));
  const acc = accs.find((a) => a.id === state.gridAccount) || accs.find((a) => a.network === 'instagram') || accs[0];
  const head = `<div class="cal-head"><h2 class="h2">Grilla del perfil</h2><span class="spacer"></span>${calModes()}</div>`;
  if (!acc) return `<section class="card cal">${head}<p class="muted" style="padding:20px">Cuando haya publicaciones programadas, acá ves cómo queda el perfil de cada cuenta.</p></section>`;
  const L = S.filter((x) => x.account_id === acc.id && x.status !== 'bloqueado').sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at));
  const name = acc.connected_as || (acc.handle ? at(acc.handle) : NETS[acc.network].name);
  const tile = (x) => `<button class="gr-tile s-${x.status}" data-act="open-post" data-pid="${x.id}" title="${esc(x.reel_title)}">
      ${x.reel_cover ? `<img src="/media/${esc(x.reel_cover)}" alt="" loading="lazy" draggable="false">` : `<video src="${esc(vsrcP(x))}#t=0.8" preload="metadata" muted playsinline></video>`}
      <span class="gr-badge">${x.status === 'publicado' ? icon('check', 12) : x.status === 'fallido' ? '!' : `${fmtDay(x.scheduled_at)} · ${fmtTime(x.scheduled_at)}`}</span>
      <span class="gr-title">${esc(x.reel_title)}</span></button>`;
  return `<section class="card cal">${head}
    <div class="gr-wrap">
      <div class="gr-accs">${accs.map((a) => `<button class="gr-acc ${a.id === acc.id ? 'on' : ''}" data-act="grid-acc" data-id="${a.id}">${netBadge(a.network)}<span>${esc(a.connected_as || (a.handle ? at(a.handle) : NETS[a.network].name))}</span><b>${S.filter((x) => x.account_id === a.id && x.status === 'programado').length} prog.</b></button>`).join('')}
        <p class="small muted" style="margin-top:10px">Así va a quedar el perfil de cada cuenta, en el celu y en la compu. Tocá un video para ver su publicación; para cambiarle la fecha, usá Mes o Semana.</p></div>
      <div class="phone">
        <div class="ph-screen">
          <div class="ph-status"><span>9:41</span><span class="ph-island"></span><span class="ph-sig"><i></i><i></i><i></i><b></b></span></div>
          <div class="ph-bar"><span class="ph-net">${netBadge(acc.network)}</span><b>${esc(name)}</b><span></span></div>
          <div class="ph-prof">
            <span class="ph-av" style="background:${esc(state.project.color)}">${state.project.photo ? `<img src="/media/${esc(state.project.photo)}" alt="">` : esc(initials(state.project.name))}</span>
            <div class="ph-stats"><div><b>${L.filter((x) => x.status === 'publicado').length}</b><span>publicados</span></div><div><b>${L.filter((x) => x.status === 'programado').length}</b><span>por salir</span></div>${isContent() ? '' : `<div><b>${fmtK(acc.followers || 0)}</b><span>seguidores</span></div>`}</div>
          </div>
          <div class="ph-name"><b>${esc(state.project.name)}</b>${state.project.role ? `<span>${esc(state.project.role)}</span>` : ''}</div>
          <div class="ph-tabs"><span class="on">${icon('grid', 16)}</span><span>${icon('play', 16)}</span><span>${icon('users', 16)}</span></div>
          <div class="ph-scroll"><div class="gr-grid">${L.map(tile).join('') || '<p class="small muted" style="grid-column:1/-1;padding:20px;text-align:center">Sin publicaciones en esta cuenta.</p>'}</div></div>
          <div class="ph-home"></div>
        </div>
      </div>
      <div class="laptop" aria-label="Cómo se ve el perfil en la computadora">
        <div class="lp-screen">
          <div class="lp-bar"><span class="lp-dots"><i></i><i></i><i></i></span><span class="lp-url">${netBadge(acc.network)} ${esc(name)}</span></div>
          <div class="lp-page">
            <div class="lp-prof">
              <span class="ph-av lp-av" style="background:${esc(state.project.color)}">${state.project.photo ? `<img src="/media/${esc(state.project.photo)}" alt="">` : esc(initials(state.project.name))}</span>
              <div class="lp-info"><b>${esc(name)}</b><span class="small muted">${esc(state.project.name)}${state.project.role ? ' · ' + esc(state.project.role) : ''}</span>
                <div class="lp-stats"><span><b>${L.filter((x) => x.status === 'publicado').length}</b> publicados</span><span><b>${L.filter((x) => x.status === 'programado').length}</b> programados</span>${isContent() ? '' : `<span><b>${fmtK(acc.followers || 0)}</b> seguidores</span>`}</div></div>
            </div>
            <div class="lp-grid">${L.map(tile).join('') || '<p class="small muted" style="grid-column:1/-1;padding:20px;text-align:center">Sin publicaciones en esta cuenta.</p>'}</div>
          </div>
        </div>
        <div class="lp-base"></div>
      </div>
    </div></section>`;
}
// ---------- arrastrar publicaciones entre días ----------
// Con el mouse arranca al mover 5 px; en pantallas táctiles, con una pulsación larga (así el dedo sigue pudiendo hacer scroll).
function wireCalDrag() {
  const grid = $('.cal-grid');
  if (!grid) return;
  grid.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('[data-drag]');
    if (!card || e.button > 0) return;
    const post = state.posts.find((x) => x.id === Number(card.dataset.pid));
    if (!post) return;
    const sx = e.clientX, sy = e.clientY, touch = e.pointerType === 'touch';
    let drag = null, over = null, timer = null;
    const begin = () => {
      const r = card.getBoundingClientRect();
      const clone = card.cloneNode(true);
      clone.classList.add('cal-fly');
      Object.assign(clone.style, { width: r.width + 'px', left: r.left + 'px', top: r.top + 'px' });
      clone.removeAttribute('data-act');
      const label = document.createElement('span'); label.className = 'fly-to'; clone.append(label);
      document.body.append(clone);
      card.classList.add('ghost');
      document.body.classList.add('cal-dragging');
      drag = { clone, label, dx: sx - r.left, dy: sy - r.top, from: card.closest('.cal-day') };
      if (touch && navigator.vibrate) navigator.vibrate(12);
    };
    const move = (ev) => {
      if (!drag) {
        if (touch) { if (Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) cancel(); return; }
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
        begin();
      }
      ev.preventDefault();
      // cerca del borde de la ventana, la página se desplaza sola
      const edge = 70, vh = window.innerHeight;
      drag.scroll = ev.clientY > vh - edge ? 14 : ev.clientY < edge ? -14 : 0;
      if (drag.scroll && !drag.raf) { const tick = () => { if (!drag || !drag.scroll) { if (drag) drag.raf = 0; return; } window.scrollBy(0, drag.scroll); drag.raf = requestAnimationFrame(tick); }; drag.raf = requestAnimationFrame(tick); }
      drag.clone.style.left = ev.clientX - drag.dx + 'px';
      drag.clone.style.top = ev.clientY - drag.dy + 'px';
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.cal-day');
      if (el !== over) {
        over?.classList.remove('drop-over', 'drop-no');
        over = el;
        if (over) over.classList.add(over.dataset.drop ? 'drop-over' : 'drop-no');
      }
      drag.label.textContent = over ? (over.dataset.drop ? `→ ${fmtDay(over.dataset.day + ' 12:00')} · ${hhmm(post.scheduled_at)}` : 'No se puede') : '';
    };
    const end = async (ev) => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!drag) return;
      drag.scroll = 0;
      ev.preventDefault();
      // el clic que sigue al soltar no abre la publicación
      card.addEventListener('click', (c) => { c.stopPropagation(); c.preventDefault(); }, { capture: true, once: true });
      over?.classList.remove('drop-over', 'drop-no');
      const target = over && over.dataset.drop && over !== drag.from ? over : null;
      if (!target) return settle(drag, card, drag.from, over && !over.dataset.drop ? 'Ese día no se puede: ya pasó o es veda de propaganda.' : null);
      const when = `${target.dataset.day} ${hhmm(post.scheduled_at)}`;
      if (pdate(when) - Date.now() < LOCK_MS) return settle(drag, card, drag.from, 'A esa hora ya no llega: tiene que faltar más de 15 minutos.');
      await flyTo(drag.clone, target);
      try {
        await api(`/api/posts/${post.id}`, { method: 'PUT', body: { scheduled_at: when } });
        const old = post.scheduled_at;
        post.scheduled_at = when;
        finish(drag, card);
        render();
        toast(`Movida al ${fmtDay(when)} a las ${hhmm(when)}`, false, { label: 'Deshacer', fn: async () => {
          try { await api(`/api/posts/${post.id}`, { method: 'PUT', body: { scheduled_at: old } }); post.scheduled_at = old; render(); toast('Volvió a su día'); } catch (err) { fail(err); }
        } });
      } catch (err) {
        await settle(drag, card, drag.from, err.message);
      }
    };
    const cancel = () => { clearTimeout(timer); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); };
    if (touch) timer = setTimeout(begin, 320);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  });
}
const hhmm = (s) => s.slice(11, 16);
function flyTo(clone, cell) {
  const r = cell.getBoundingClientRect(), exact = cell.classList.contains('gr-tile');
  clone.classList.add('landing');
  clone.style.left = r.left + (exact ? 0 : 6) + 'px';
  clone.style.top = r.top + (exact ? 0 : 34) + 'px';
  return new Promise((ok) => setTimeout(ok, 220));
}
async function settle(drag, card, home, why) {
  await flyTo(drag.clone, home);
  finish(drag, card);
  if (why) toast(why, true);
}
function finish(drag, card) {
  drag.clone.remove();
  card.classList.remove('ghost');
  document.body.classList.remove('cal-dragging');
}
const POST_ST = { programado: 'Programado', publicando: 'Publicando…', publicado: 'Publicado', fallido: 'Falló', bloqueado: 'Bloqueado', borrado: 'Ya no está en la red' };
function postDialog(ids) {
  const L = ids.map((id) => state.posts.find((x) => x.id === id)).filter(Boolean);
  if (!L.length) return;
  const d = openDialog(L.length === 1 ? 'Publicación' : fmtDate(L[0].scheduled_at), L.map((x) => `
    <div class="pd" data-id="${x.id}">
      <video src="${esc(vsrcP(x))}#t=0.5" preload="metadata" controls playsinline></video>
      <div class="pd-info"><b>${esc(x.reel_title)}</b>
        <span class="row small pd-acc">${netBadge(x.network)}${esc(x.handle ? at(x.handle) : NETS[x.network].name + ' sin conectar')}</span>
        <span class="pd-when"><span class="chip s-${x.status}">${POST_ST[x.status] || esc(x.status)}</span><span class="small muted">${x.published_at ? `salió el ${fmtDay(x.published_at)} a las ${fmtTime(x.published_at)}` : `${fmtDate(x.scheduled_at)} · ${fmtTime(x.scheduled_at)}`}</span></span>
        ${x.error ? `<p class="banner err" style="margin:0">${esc(x.error)}</p>` : ''}
        ${x.note ? `<p class="small muted">${esc(x.note)}</p>` : ''}
        ${x.external_url ? `<a class="btn sm" href="${esc(x.external_url)}" target="_blank" rel="noopener noreferrer">Ver en ${NETS[x.network].name} ↗</a>` : ''}
      </div>
      <div class="pd-actions" ${isContent() ? 'hidden' : ''}>
        ${!isContent() && x.network === 'tiktok' && (x.status === 'programado' || x.status === 'fallido') ? `<div class="tt-opts" data-acc="${x.account_id}"><p class="small muted">Cargando la cuenta de TikTok…</p></div>` : ''}
        ${x.status !== 'publicando' && x.status !== 'publicado' ? `<div class="pd-btns">
          <button class="btn danger" data-act="del-post">Quitar</button>
          ${x.status === 'programado' ? `<button class="btn accent" data-act="post-now">Publicar ahora</button>` : ''}
          ${x.status === 'fallido' ? `<button class="btn accent" data-act="post-now">Reintentar</button>` : ''}
        </div>` : ''}
      </div>
    </div>`).join(''));
  d.classList.add('roomy');
  d.classList.add('wide');
  d.addEventListener('close', () => render());
  // TikTok: antes de publicar se muestra la cuenta y se eligen privacidad e interacciones (reglas de TikTok)
  $$('.tt-opts', d).forEach(async (box) => {
    const x = state.posts.find((p) => p.id === Number(box.closest('.pd').dataset.id));
    let o = {}; try { o = x.options ? JSON.parse(x.options) : {}; } catch {}
    try {
      const c = await api(`/api/accounts/${box.dataset.acc}/tiktok`); box.innerHTML = ttForm(c, o);
      // la cuenta y el aviso de música van arriba, al lado del video: así no hace falta bajar
      const info = box.closest('.pd')?.querySelector('.pd-info');
      // la cuenta de TikTok (foto, nombre y @) reemplaza la línea de la cuenta: no se repite el @
      if (info) { const who = $('.tt-who', box), decl = $('.tt-decl', box), acc = $('.pd-acc', info); if (who) { if (acc) acc.replaceWith(who); else info.append(who); } const mode = $('.tt-mode', box); if (mode) info.append(mode); if (decl) info.append(decl); }
      ttWire(box);
    }
    catch (e) { box.innerHTML = `<p class="banner err" style="margin:0">${esc(e.message)}</p>`; }
  });
}

// formulario de publicación en TikTok: cuenta, privacidad (sin elegir), interacciones (apagadas), contenido comercial y declaración
const TT_PRIV = { PUBLIC_TO_EVERYONE: 'Todos', MUTUAL_FOLLOW_FRIENDS: 'Amigos (se siguen mutuamente)', FOLLOWER_OF_CREATOR: 'Seguidores', SELF_ONLY: 'Solo yo' };
function ttForm(c, o = {}) {
  const opts = c ? c.privacyOptions : Object.keys(TT_PRIV);
  const chk = (k, label, off) => `<label class="tt-chk ${off ? 'off' : ''}"><input type="checkbox" data-tt="${k}" ${o[k] && !off ? 'checked' : ''} ${off ? 'disabled' : ''}> ${label}${off ? ' <span class="small muted">(la cuenta lo tiene desactivado)</span>' : ''}</label>`;
  const draft = o.mode === 'borrador', nm = 'ttmode-' + Math.random().toString(36).slice(2, 8);
  return `<div class="tt-box">
    <div class="tt-direct" ${draft ? 'hidden' : ''}>
    ${c ? `<div class="tt-who">${c.avatar ? `<img src="${esc(c.avatar)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}<div><b>${esc(c.nickname)}</b><span class="small muted">@${esc(c.username)} · se publica en esta cuenta de TikTok</span></div></div>` : ''}
    <label class="field">¿Quién puede ver este video?<select class="select" data-tt="privacy" required>
      <option value="" ${o.privacy ? '' : 'selected'} disabled>Elegí la privacidad</option>
      ${opts.map((v) => `<option value="${v}" ${o.privacy === v ? 'selected' : ''}>${TT_PRIV[v] || v}</option>`).join('')}</select></label>
    <div class="tt-row">${chk('allowComment', 'Permitir comentarios', c?.commentDisabled)}${chk('allowDuet', 'Permitir dúos', c?.duetDisabled)}${chk('allowStitch', 'Permitir stitch', c?.stitchDisabled)}</div>
    <label class="tt-chk"><input type="checkbox" data-tt="commercial" ${o.brandOrganic || o.brandContent ? 'checked' : ''}> Es contenido comercial (promociona una marca, producto o servicio)</label>
    <div class="tt-brand" ${o.brandOrganic || o.brandContent ? '' : 'hidden'}>
      <label class="tt-chk"><input type="checkbox" data-tt="brandOrganic" ${o.brandOrganic ? 'checked' : ''}> Tu marca: se etiqueta como «Contenido promocional»</label>
      <label class="tt-chk"><input type="checkbox" data-tt="brandContent" ${o.brandContent ? 'checked' : ''}> Contenido de marca de un tercero: se etiqueta como «Colaboración pagada»</label>
    </div>
    <p class="small muted tt-decl"></p>
    </div>
  </div>`;
}
function ttWire(box) {
  const scope = box.closest('.pd') || box; // en Publicación, la cuenta, el modo y el aviso van arriba, fuera del recuadro
  const decl = () => {
    const bc = $('[data-tt=brandContent]', box)?.checked;
    $('.tt-decl', box.closest('.pd') || box).innerHTML = `Al publicar, aceptás ${bc ? 'la <a href="https://www.tiktok.com/legal/page/global/bc-policy/en" target="_blank" rel="noopener noreferrer">Política de contenido de marca</a> y ' : ''}la <a href="https://www.tiktok.com/legal/page/global/music-usage-confirmation/en" target="_blank" rel="noopener noreferrer">Confirmación de uso de música</a> de TikTok.`;
    $('.tt-brand', box).hidden = !$('[data-tt=commercial]', box).checked;
    const d = $('[data-tt=mode][value=borrador]', scope)?.checked; $('.tt-direct', box).hidden = !!d;
    $('[data-tt=privacy]', box).required = !d; // en borrador la privacidad se elige en la app de TikTok
    const priv = $('[data-tt=privacy]', box), selfOnly = [...priv.options].find((op) => op.value === 'SELF_ONLY');
    if (selfOnly) selfOnly.disabled = !!bc; // TikTok no permite contenido de marca en privado
  };
  scope.addEventListener('change', decl); decl();
}
// lee el formulario; devuelve null y avisa si falta algo
function ttRead(box) {
  if (!box) return {};
  const v = (k) => $(`[data-tt=${k}]`, box);
  if ($('[data-tt=mode][value=borrador]', box.closest('.pd') || box)?.checked) return { mode: 'borrador' };
  if (!v('privacy')) { toast('No se pudo cargar la cuenta de TikTok: revisá la conexión', true); return null; }
  const o = { privacy: v('privacy').value, allowComment: v('allowComment').checked, allowDuet: v('allowDuet').checked, allowStitch: v('allowStitch').checked,
    brandOrganic: v('commercial').checked && v('brandOrganic').checked, brandContent: v('commercial').checked && v('brandContent').checked };
  if (!o.privacy) { toast('Elegí quién puede ver el video en TikTok', true); v('privacy').focus(); return null; }
  if (v('commercial').checked && !o.brandOrganic && !o.brandContent) { toast('Indicá si el contenido comercial es de tu marca o de un tercero', true); return null; }
  return o;
}

function pautaView() {
  const p = state.project, pa = p.pauta || {};
  if (!p.padron) return `<div class="card empty"><h2 class="h2">Falta el padrón</h2><p>Subí el padrón en Ajustes para calcular a cuántos ${gente(p)} llega la pauta.</p><a class="btn primary" href="#/p/${p.id}/ajustes">Ir a Ajustes</a></div>`;
  const c = pautaCalc(p, pa);
  return `<div class="pz2">
    <aside class="card pz-ctl" id="pauta-form">
      <h2 class="h2">Inversión</h2>
      <label class="field">Cuánto invertir (USD, con IVA)<span class="pz-money2"><span>USD</span><input type="number" min="0" step="50" name="budget" value="${pa.budget || ''}" placeholder="3000"></span></label>
      <div class="two"><label class="field">Desde<input class="input" type="date" name="start_date" value="${esc(c.from)}"></label>
      <label class="field">Hasta<input class="input" type="date" name="end_date" value="${esc(c.to)}" ${c.limit ? `max="${esc(c.limit)}"` : ''}></label></div>
      <div id="pauta-datos">${pautaDatos(p, c)}</div>
    </aside>
    <div class="pz-main" id="pauta-out">${pautaOut(p, c)}</div>
  </div>
  <section class="card" id="pauta-tabla">${pautaTabla(p, c)}</section>
  ${isGeneral() ? adsCard(p) : ''}
  ${isGeneral() ? adsNetCards(p) : ''}`;
}
// TikTok Ads y Google Ads: credenciales de pauta del proyecto, "Probar conexión" y, si una red rechazó un anuncio, «Reactivar»
function adsNetCards(p) {
  const html = adsNetCardsAll(p);
  // sin pauta en una red, su tarjeta no aparece (en política TikTok no acepta)
  return [['tiktok', 'ads-tt-card'], ['youtube', 'ads-youtube-card']].reduce((h, [n, id]) => (p.ads_networks?.[n] === false ? h.replace(new RegExp(`<section class="card ads" id="${id}">[\\s\\S]*?</section>`), '') : h), html);
}
function adsNetCardsAll(p) {
  const a = p.ads || {}, bl = p.ads_blocked || {};
  const inp = (net, k, label, ph = '', secret = false) => {
    const f = (a[net] || {})[k] || {};
    return `<label class="field">${label}<input class="input ${secret ? 'masked' : ''}" data-adsx="${net}" data-k="${k}" autocomplete="off" ${secret ? `placeholder="${f.set ? 'Guardado · pegá uno nuevo para cambiarlo' : esc(ph)}"` : `value="${esc(f.value || '')}" placeholder="${esc(ph)}"`}></label>`;
  };
  const blocked = (net, t) => bl[net] ? `<p class="banner err">${t} rechazó un anuncio y la red está bloqueada: no se le reparte plata. ${esc(bl[net].reason || '')} <button class="btn sm" data-act="ads-unblock" data-net="${net}">Reactivar</button></p>` : '';
  return `<section class="card ads" id="ads-tt-card">
    <div class="card-head"><div><h2 class="h2">TikTok Ads</h2><p class="small muted">Spark Ads: el ciclo promociona el video ya publicado en la cuenta de TikTok vinculada, con presupuesto diario y fecha de fin en la propia red.</p></div>
      ${a.ok?.tiktok ? '<span class="chip s-conectada">Datos completos</span>' : ''}</div>
    ${blocked('tiktok', 'TikTok')}
    <div class="two">${inp('tiktok', 'ttAdvertiserId', 'ID del anunciante', '7000000000000')}${inp('tiktok', 'ttAccessToken', 'Token de acceso (Marketing API)', 'Access token', true)}</div>
    <div class="two">${inp('tiktok', 'ttBcId', 'ID del Business Center', '')}${inp('tiktok', 'ttIdentityId', 'Identidad (cuenta de TikTok vinculada)', '')}</div>
    <div class="row"><button class="btn primary sm" data-act="ads-save-net" data-net="tiktok">Guardar y probar conexión</button></div>
  </section>
  <section class="card ads" id="ads-youtube-card">
    <div class="card-head"><div><h2 class="h2">Google Ads · YouTube Shorts</h2><p class="small muted">El Short ya publicado sale como anuncio de video; el padrón viaja como lista de Customer Match (solo huellas). Cada Short lleva su propia campaña con presupuesto diario y fecha de fin.</p></div>
      ${a.ok?.youtube ? '<span class="chip s-conectada">Datos completos</span>' : ''}</div>
    ${blocked('youtube', 'YouTube')}
    <div class="two">${inp('youtube', 'gCustomerId', 'ID de cliente de Google Ads', '123-456-7890')}${inp('youtube', 'gLoginCustomerId', 'ID de la cuenta administradora (opcional)', '')}</div>
    <div class="two">${inp('youtube', 'gDeveloperToken', 'Token de desarrollador', 'Developer token', true)}${inp('youtube', 'gRefreshToken', 'Token de renovación (alcance adwords)', 'Refresh token', true)}</div>
    <div class="two">${inp('youtube', 'gClientId', 'ID de cliente OAuth (si no, el de ACM)', '')}${inp('youtube', 'gClientSecret', 'Secreto OAuth (si no, el de ACM)', '', true)}</div>
    <div class="row"><button class="btn primary sm" data-act="ads-save-net" data-net="youtube">Guardar y probar conexión</button></div>
  </section>
  ${bl.meta ? `<p class="banner err">Meta rechazó un anuncio y la red está bloqueada. ${esc(bl.meta.reason || '')} <button class="btn sm" data-act="ads-unblock" data-net="meta">Reactivar</button></p>` : ''}`;
}
function adsCard(p) {
  const a = p.ads || {};
  const ok = !!p.ads_name;
  const mgr = a.adAccountId ? `https://adsmanager.facebook.com/adsmanager/manage/campaigns?act=${encodeURIComponent(a.adAccountId)}${p.ads_campaign_id ? '&selected_campaign_ids=' + encodeURIComponent(p.ads_campaign_id) : ''}` : '';
  const step = (n, done, title, body) => `<div class="ads-step ${done ? 'done' : ''}"><span class="dot">${done ? icon('check', 14) : n}</span><div><b>${title}</b>${body}</div></div>`;
  return `<section class="card ads" id="ads-card">
    <div class="card-head"><div class="row" style="gap:10px"><span class="net facebook">${NETS.facebook.svg}</span><div><h2 class="h2">Meta Ads</h2><p class="small muted">La pauta sale de ACM: el padrón como público y la campaña creada en pausa para que la revises.</p></div></div>
      ${ok ? `<span class="chip s-conectada">${esc(p.ads_name)} · ${esc(p.ads_currency)}</span>` : ''}</div>
    ${p.ads_error ? `<p class="banner err">${esc(p.ads_error)}</p>` : ''}
    <div class="ads-grid">
      ${step(1, ok, 'Conectá la cuenta publicitaria', `
        ${state.oauth?.meta?.ads ? `<div class="row" style="margin:6px 0 10px"><button class="btn net-btn facebook" data-act="ads-meta"><span class="net-ico">${NETS.facebook.svg}</span> ${ok ? 'Cambiar con Facebook' : 'Conectar con Facebook'}</button><span class="small muted">Elegís la cuenta en Facebook y queda conectada. O cargala a mano:</span></div>` : ''}
        <p class="small muted">En Configuración del negocio, Cuentas publicitarias, copiá el ID (act_…). Asignala al usuario del sistema y generá un token con <code>ads_management</code> y <code>ads_read</code>.</p>
        <div class="two"><label class="field">ID de la cuenta publicitaria<input class="input" data-ads="adAccountId" value="${esc(a.adAccountId)}" placeholder="act_1234567890"></label>
        <label class="field">Token<input class="input masked" data-ads="accessToken" autocomplete="off" placeholder="${a.token ? 'Guardado · pegá uno nuevo para cambiarlo' : 'EAA…'}"></label></div>
        ${ok && p.ads_currency !== 'USD' ? `<label class="field">Cotización del dólar (${esc(p.ads_currency)} por USD)<input class="input" type="number" min="0" data-ads="rate" value="${p.ads_rate || ''}" placeholder="1200"></label>` : ''}
        <label class="check"><input type="checkbox" data-ads="political" ${p.ads_political ? 'checked' : ''}> Anuncios sobre elecciones o política (Meta pide verificar al anunciante y el «Pagado por»)</label>
        <div class="row"><button class="btn primary sm" data-act="ads-save">Guardar y probar</button><a class="btn sm" href="https://business.facebook.com/settings/ad-accounts" target="_blank" rel="noopener noreferrer">Abrir Cuentas publicitarias ↗</a></div>`)}
      ${step(2, !!p.ads_audience_id, 'Subí el padrón como público', `
        <p class="small muted">${p.ads_audience_id ? `Público creado con ${fmt(p.ads_audience_count)} contactos el ${fmtDay(p.ads_at)}. Meta tarda unas horas en cruzarlo con sus usuarios.` : `Se mandan las huellas de ${fmt(p.padron_contacts)} teléfonos y mails; Meta las cruza con sus usuarios. Ni nombres ni DNI.`}</p>
        <button class="btn sm ${p.ads_audience_id ? '' : 'primary'}" data-act="ads-audience" ${ok && p.padron_contacts ? '' : 'disabled'}>${p.ads_audience_id ? 'Volver a subir' : 'Subir padrón a Meta'}</button>`)}
      ${step(3, !!p.ads_campaign_id, 'Creá la campaña en pausa', `
        <p class="small muted">${p.ads_campaign_id ? `Campaña creada con ${p.ads_ads} ${p.ads_ads === 1 ? 'anuncio' : 'anuncios'}. Revisala en el Administrador de anuncios y prendela desde ahí.` : 'Alcance sobre el público del padrón, con el monto y las fechas de arriba (sin IVA, que Meta factura aparte), tope de vistas por semana y un anuncio por cada video ya publicado en Instagram.'}</p>
        <div class="row"><button class="btn sm ${p.ads_campaign_id ? '' : 'accent'}" data-act="ads-campaign" ${p.ads_audience_id && p.pauta?.budget ? '' : 'disabled'}>${p.ads_campaign_id ? 'Crear otra' : 'Crear campaña en pausa'}</button>
        ${mgr ? `<a class="btn sm" href="${esc(mgr)}" target="_blank" rel="noopener noreferrer">Abrir el Administrador de anuncios ↗</a>` : ''}</div>`)}
    </div>
  </section>`;
}
function pautaDatos(p, c) {
  return `<dl class="pz-dl">
    <div><dt>CPM de Meta</dt><dd>USD ${fmt(PAUTA_DATOS.cpm, 1)}</dd></div>
    <div><dt>Padrón</dt><dd>${fmt(p.padron)}</dd></div>
    <div><dt>Con teléfono o mail</dt><dd>${p.padron_contacts ? fmt(p.padron_contacts) : 'sin archivo'}</dd></div>
    <div><dt>Meta reconoce</dt><dd>${PAUTA_DATOS.match_pct} %</dd></div>
    <div><dt>IVA incluido</dt><dd>${PAUTA_DATOS.iva * 100} %</dd></div>
    <div><dt>Período</dt><dd>${fmt(c.days)} días</dd></div>
    <div><dt>Propaganda hasta</dt><dd>${c.limit ? fmtShort(c.limit) : '—'}</dd></div>
  </dl>`;
}
function pautaWeeks(c) {
  const wk = Math.max(1, Math.ceil(c.days / 7));
  let cum = 0;
  return Array.from({ length: wk }, (_, i) => {
    const d0 = new Date(c.from + 'T00:00'); d0.setDate(d0.getDate() + i * 7);
    const dd = Math.min(7, c.days - i * 7);
    const d1 = new Date(d0); d1.setDate(d0.getDate() + dd - 1);
    const budget = c.budget * dd / c.days, net = budget / (1 + PAUTA_DATOS.iva), imps = net / PAUTA_DATOS.cpm * 1000;
    const per = c.people ? imps / c.people : 0; cum += per;
    return { i, d0, d1, dd, budget, net, iva: budget - net, imps, per, cum };
  });
}
function pautaOut(p, c) {
  const v = pautaVerdict(c.freq), has = c.budget > 0;
  const W = pautaWeeks(c);
  const max = Math.max(c.freq, 8) * 1.1;
  const VW = 760, H = 220, padB = 2, bw = VW / W.length;
  const y = (val) => H - padB - (val / max) * (H - padB - 14);
  const refY = y(8);
  return `<section class="pz-big">
      <div><span class="lbl">${gente(p).replace(/^./, (x) => x.toUpperCase())} alcanzados</span><b>${fmt(c.people)}</b><span class="sub">${c.real ? 'de los contactos del padrón' : 'estimado sobre el padrón'}</span></div>
      <div><span class="lbl">Veces que la ve cada uno</span><b>${has ? fmt(c.freq, c.freq < 10 ? 1 : 0) : '—'}</b><span class="sub">${has ? `${fmt(c.perWeek, 1)} por semana <span class="chip v-${v[0]}">${v[1]}</span>` : 'cargá la inversión'}</span></div>
      <div><span class="lbl">Vistas en total</span><b>${has ? fmtK(c.imps) : '—'}</b><span class="sub">en ${fmt(c.days)} días</span></div>
      <div><span class="lbl">Por día</span><b>${has ? usd(c.perDay) : '—'}</b><span class="sub">${has ? `${usd(c.perDay * 7)} por semana` : ''}</span></div>
    </section>
    <section class="card pz-chart-card">
      <div class="card-head"><h2 class="h2">Vistas por ${gente(state.project, false)}, acumuladas</h2><span class="small muted">${has ? v[2] : 'Poné un monto para ver la curva.'}</span></div>
      <svg class="pz-chart" viewBox="0 0 ${VW} ${H}" preserveAspectRatio="none" role="img" aria-label="Vistas por ${gente(state.project, false)} acumuladas por semana">
        <line class="axis" x1="0" x2="${VW}" y1="${H - padB}" y2="${H - padB}"/>
        <line class="ref" x1="0" x2="${VW}" y1="${refY}" y2="${refY}"/>
        ${W.map((w) => `<g class="pz-bar"><rect x="${w.i * bw + bw * 0.2}" y="${y(w.cum)}" width="${bw * 0.6}" height="${Math.max(has ? 2 : 0, H - padB - y(w.cum))}" rx="4"/><rect class="hit" x="${w.i * bw}" y="0" width="${bw}" height="${H - padB}"><title>${fmtShort(ymd(w.d0))} al ${fmtShort(ymd(w.d1))}: ${fmt(w.cum, 1)} vistas por ${gente(state.project, false)} acumuladas</title></rect></g>`).join('')}
      </svg>
      <div class="pz-xl" style="grid-template-columns:repeat(${W.length},1fr)">${(() => { const k = Math.ceil(W.length / 12); return W.map((w) => (w.i % k === 0 || w.i === W.length - 1) && !(w.i !== W.length - 1 && W.length - 1 - w.i < k / 2) ? `<span>${has ? `<b>${fmt(w.cum, 1)}</b>` : ''}${w.d0.getDate()}/${w.d0.getMonth() + 1}</span>` : '<span></span>').join(''); })()}</div>
      <p class="pz-ref-t">- - - 8 vistas: el mensaje se instala</p>
    </section>`;
}
function pautaTabla(p, c) {
  const W = pautaWeeks(c), has = c.budget > 0;
  const n = (x, d = 0) => has ? fmt(x, d) : '—', u = (x) => has ? usd(x) : '—';
  return `<div class="card-head"><h2 class="h2">Detalle semana a semana</h2><span class="small muted">La inversión se reparte pareja entre los días · ${fmt(c.people)} ${gente()} alcanzados</span></div>
  <div class="table-wrap"><table class="list pz-table">
    <thead><tr><th>Semana</th><th class="r">Días</th><th class="r">Inversión</th><th class="r">Pauta</th><th class="r">IVA</th><th class="r">Vistas</th><th class="r">Vistas por ${gente(state.project, false)}</th><th class="r">Acumulado por ${gente(state.project, false)}</th></tr></thead>
    <tbody>${W.filter((w, i) => state.pzAll || W.length <= 10 || i < 8).map((w) => `<tr><td>${fmtShort(ymd(w.d0))} – ${fmtShort(ymd(w.d1))}</td><td class="r num">${w.dd}</td><td class="r num">${u(w.budget)}</td><td class="r num">${u(w.net)}</td><td class="r num">${u(w.iva)}</td><td class="r num">${n(w.imps)}</td><td class="r num">${n(w.per, 1)}</td><td class="r num">${n(w.cum, 1)}</td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td><td class="r num">${c.days}</td><td class="r num">${u(c.budget)}</td><td class="r num">${u(c.net)}</td><td class="r num">${u(c.budget - c.net)}</td><td class="r num">${n(c.imps)}</td><td class="r num">${n(c.freq, 1)}</td><td class="r num">${n(c.freq, 1)}</td></tr></tfoot>
  </table></div>
  ${W.length > 10 ? `<button class="btn sm" data-act="pz-all" style="margin-top:10px">${state.pzAll ? 'Ver menos' : `Ver las ${W.length} semanas`}</button>` : ''}
  <p class="small muted" style="margin-top:12px">Es solo la plata que cobra Meta por mostrar los videos; la plataforma va aparte. TikTok no acepta propaganda política paga. Meta exige verificar al anunciante y mostrar quién paga.</p>`;
}


const mb = (b) => b >= 1048576 ? `${fmt(b / 1048576, 1)} MB` : `${fmt(b / 1024)} KB`;
// redes donde está un reel, para la tarjeta: un ícono por cuenta con su estado
function reelNets(rid) {
  const P = state.posts.filter((x) => x.reel_id === rid);
  if (!P.length) return `<a class="reel-nets none" href="#/p/${state.project.id}/reel/${rid}">Sin repartir todavía</a>`;
  const pub = P.filter((x) => x.status === 'publicado').length;
  return `<a class="reel-nets" href="#/p/${state.project.id}/reel/${rid}" title="Ver en qué cuentas está">${P.slice(0, 6).map((x) => `<span class="rn s-${x.status}">${netBadge(x.network)}</span>`).join('')}${P.length > 6 ? `<span class="small muted">+${P.length - 6}</span>` : ''}<span class="small">${pub} de ${P.length} publicadas</span></a>`;
}

// ---------- detalle de un reel: en qué cuentas está y cómo le fue ----------
function reelDetailView() {
  const p = state.project, r = state.reels.find((x) => x.id === state.sub);
  if (!r) return `<div class="card empty"><h2 class="h2">Ese video ya no está</h2><a class="btn" href="#/p/${p.id}/reels">Volver a Videos</a></div>`;
  const P = state.posts.filter((x) => x.reel_id === r.id).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
  const redes = new Set(P.map((x) => x.network));
  const libres = state.accounts.filter((a) => !redes.has(a.network));
  const n = (st) => P.filter((x) => x.status === st).length;
  const rows = P.map((x) => `<tr data-id="${x.id}">
      <td><span class="row" style="gap:8px">${netBadge(x.network)}<span><b>${esc((() => { const a = state.accounts.find((y) => y.id === x.account_id); return a ? accName(a) : x.handle ? at(x.handle) : NETS[x.network].name; })())}</b><br><span class="small muted">${NETS[x.network].name}</span></span></span></td>
      <td><span class="chip s-${x.status}">${POST_ST[x.status] || esc(x.status)}</span>${x.error ? `<p class="small err-t">${esc(x.error)}</p>` : ''}</td>
      <td class="small nowrap">${x.published_at ? `${fmtDay(x.published_at)} · ${fmtTime(x.published_at)}` : `${fmtDay(x.scheduled_at)} · ${fmtTime(x.scheduled_at)}`}</td>
      <td class="r nowrap">${x.external_url ? `<a class="btn sm" href="${esc(x.external_url)}" target="_blank" rel="noopener noreferrer">${icon('ext', 15)} Ver en ${NETS[x.network].name}</a>` : `<button class="btn sm" data-act="open-post" data-pid="${x.id}">Ver publicación</button>`}</td>
    </tr>`).join('');
  return `<div class="rd">
    <aside class="card rd-side">
      <div class="rd-acts"><a class="btn sm rd-back" href="#/p/${p.id}/reels" ${r.kind === 'crudo' ? 'data-act="volver-crudos"' : ''}>${icon('left', 16)} ${r.kind === 'crudo' ? 'Volver a crudos' : 'Volver a videos'}</a>${r.archived_at ? '' : `<a class="btn sm" href="/api/reels/${r.id}/descargar" download title="Bajar el video original">${icon('up', 15)} Descargar</a>`}</div>
      ${r.archived_at ? `${goneImg(r) ? `<div class="gone-pic">${goneImg(r)}</div>` : ''}<div class="gone tall${goneImg(r) ? ' after' : ''}">Video borrado del almacenamiento<span>Quedan el texto y las publicaciones. Para volver a usarlo, subilo de nuevo.</span></div>` : `<video src="${esc(vsrc(r))}#t=0.5" preload="metadata" controls playsinline></video>`}
      <h2 class="h2">${esc(r.title)}</h2>
      ${r.kind === 'crudo' ? '' : portadaBlock(r)}
      <p class="small muted">${reelState(r)[1]} · ${mb(r.size)} · subido el ${fmtDate(r.created_at)}</p>
      ${r.kind === 'crudo' ? `<div class="rd-form-side">${reelForm(r)}</div>` : ''}
      ${r.kind === 'crudo' || r.archived_at ? '' : `<div class="row" data-id="${r.id}"><button class="btn accent" data-act="distribute" ${state.accounts.length && libres.length && repartible(r) ? '' : 'disabled'}>${libres.length ? 'Repartir en más cuentas' : 'Ya está en todas las redes'}</button></div>`}
    </aside>
    <div class="stack">
      ${r.kind === 'crudo' ? crudoInfo(r) : reelForm(r)}
      ${r.kind === 'crudo' ? '' : `<div class="rd-stats card"><div><b>${P.length}</b><span>cuentas</span></div><div><b>${n('publicado')}</b><span>publicadas</span></div><div><b>${n('programado') + n('publicando')}</b><span>programadas</span></div><div><b>${n('fallido')}</b><span>con error</span></div></div>
      <section class="card"><div class="card-head"><h2 class="h2">Dónde está este video</h2></div>
        ${P.length ? `<div class="table-wrap"><table class="list rd-table"><thead><tr><th>Cuenta</th><th>Estado</th><th>Cuándo</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : '<p class="muted">Todavía no está en ninguna cuenta. Tocá <b>Repartir</b>.</p>'}
      </section>
      ${libres.length ? `<section class="card"><h2 class="h2">Donde todavía puede salir</h2><p class="small muted">Una cuenta por red. Las redes donde ya está quedan cerradas para este video.</p><div class="rd-free">${libres.map((a) => `<span class="chip nodot">${netBadge(a.network)} ${esc(accName(a))}</span>`).join('')}</div></section>` : ''}`}
    </div>
  </div>`;
}

// texto del reel: título, descripción, hashtags, si es listo o crudo y de qué crudo sale
function reelForm(r) {
  const crudos = state.reels.filter((x) => x.kind === 'crudo' && x.id !== r.id);
  const pub = state.posts.some((x) => x.reel_id === r.id);
  return `<section class="card"><form class="form rf" id="reel-form" data-id="${r.id}">
    <div class="card-head"><h2 class="h2">Texto del video</h2><span class="small muted" id="rf-state"></span></div>
    <label class="field">Título<input class="input" name="title" required maxlength="120" value="${esc(r.title)}"></label>
    <label class="field">Descripción<textarea class="textarea" name="caption" rows="5" maxlength="2200" placeholder="Lo que acompaña al video en la publicación">${esc(r.caption)}</textarea></label>
    <label class="field">Hashtags<input class="input" name="hashtags" value="${esc(r.hashtags)}" placeholder="#ListaAzul #Socios #Elecciones2026"><span class="hint">Separados por espacio. Se agregan al final de la descripción.</span></label>
    <div class="two"><label class="field">Tipo<select class="select" name="kind" ${pub ? 'disabled title="Ya tiene publicaciones"' : ''}><option value="listo" ${r.kind !== 'crudo' ? 'selected' : ''}>Listo para publicar</option><option value="crudo" ${r.kind === 'crudo' ? 'selected' : ''}>Crudo (para editar)</option></select></label>
    ${r.kind === 'crudo' ? '' : `<label class="field">Edición de<select class="select" name="source_id"><option value="">Ningún crudo</option>${crudos.map((c) => `<option value="${c.id}" ${r.source_id === c.id ? 'selected' : ''}>${esc(c.title)}</option>`).join('')}</select></label>`}</div>
    ${r.kind === 'crudo' ? '' : `<div class="rf-prev"><span class="small muted">Así sale en las redes</span><p id="rf-prev"></p></div>`}
    <div class="row"><span class="spacer"></span><button class="btn primary" type="submit">Guardar</button></div>
  </form></section>`;
}
function crudoInfo(r) {
  const T = crudoTree(r), pid = state.project.id;
  const ed = (e) => `<div class="cm-ed">
      <video src="${esc(vsrc(e))}${e.cover ? '' : '#t=0.5'}" ${e.cover ? `poster="/media/${esc(e.cover)}" preload="none"` : 'preload="metadata"'} controls controlslist="nofullscreen" playsinline></video>
      <span class="cm-ed-h"><b>${esc(e.title)}</b>${revChip(e)}</span>${e.duration ? `<span class="small muted">${durTxt(e.duration)}</span>` : ''}
      <div class="ed-acts"><button type="button" class="btn sm ver-cel" data-act="ver-cel" data-src="${esc(vsrc(e))}" data-cap="${esc(e.caption || '')}">${icon('phone', 15)} Ver en celular</button><a class="btn sm" href="#/p/${pid}/reel/${e.id}">${icon('ext', 15)} Abrir</a></div></div>`;
  const block = (head, sub, eds) => `<section class="card cm"><div class="cm-h">${head}${sub ? `<p class="small muted">${sub}</p>` : ''}</div><div class="cm-eds">${eds.map(ed).join('')}</div></section>`;
  const q = r.buscar ? `<p class="small"><b>Qué buscamos:</b> ${esc(r.buscar)}</p>` : '';
  // arriba: en qué va y lo que el equipo escribió al subirlo (el título y el video ya están a la izquierda)
  const enCurso = edActivo(r), cuenta = T.total ? `${nTxt(T.moments.length, 'momento', 'momentos')} · ${nTxt(T.total, 'edición', 'ediciones')}` : '';
  const fila = (k, v) => (v ? `<div class="ci-row"><span>${k}</span><p>${v}</p></div>` : '');
  const filas = [fila('De qué es', esc(r.descripcion || '')), fila('Qué buscamos', esc(r.buscar || '')), fila('Dónde', esc(r.etiqueta || '')), fila('Para', r.publico ? esc(pubName(r.publico)) : '')].join('');
  const top = !filas ? '' : `<section class="card ci">
    ${filas}
  </section>`;
  const mo = T.moments.map((m, i) => { const x = m.moment, ini = x.inicio_s, fin = x.fin_s, rng = ini != null && fin != null ? ` · ${mmss(ini)}–${mmss(fin)}` : '';
    return block(`<h2 class="h2">Momento ${i + 1}${rng}${x.tema ? ` · ${esc(x.tema)}` : ''}</h2>`, [x.motivo ? esc(x.motivo) : '', x.publico ? `Para ${esc(pubName([x.publico, x.comparte].filter(Boolean).join(',')))}` : ''].filter(Boolean).join(' · '), m.eds); }).join('');
  const ot = T.otras.length ? block('<h2 class="h2">Otras</h2>', 'Ediciones sin momento asignado.', T.otras) : '';
  return `${top}${mo}${ot}${T.total ? '' : '<section class="card"><p class="muted">Todavía no hay ediciones. Cuando el editor las entregue aparecen acá, por momento. También podés subir un video como <b>Listo</b> y elegir «Edición de» este crudo.</p></section>'}`;
}
const tagsOf = (v) => [...new Set(String(v || '').split(/[\s,]+/).map((t) => t.replace(/^#+/, '').trim()).filter(Boolean).map((t) => '#' + t))].join(' ');
function reelPreview(f) {
  const out = $('#rf-prev'); if (!out) return;
  const cap = f.caption.value.trim(), extra = tagsOf(f.hashtags.value).split(' ').filter((t) => t && !cap.toLowerCase().includes(t.toLowerCase())).join(' ');
  out.innerHTML = esc([cap || f.title.value, extra].filter(Boolean).join('\n\n')).replace(/\n/g, '<br>').replace(/(#[\wáéíóúñü]+)/gi, '<span class="htag">$1</span>');
}

// ---------- campañas: el presupuesto grande repartido en campañas chicas ----------
const cusd = (n) => 'USD ' + fmt(n);
function campanasView() {
  const p = state.project, D = state.camps || { total: 0, campaigns: [] }, C = D.campaigns;
  const asignado = C.reduce((s, c) => s + c.budget, 0), gastado = C.reduce((s, c) => s + (c.spent || 0), 0);
  const libre = Math.max(0, D.total - asignado);
  const pct = (v) => D.total ? Math.min(100, v / D.total * 100) : 0;
  const colors = ['#2f6bff', '#13a37f', '#f29a1f', '#c2459a', '#7a5cff', '#0fa3c4', '#d9534f', '#6b8e23'];
  const accById = Object.fromEntries(state.accounts.map((a) => [a.id, a])), reelById = Object.fromEntries(state.reels.map((r) => [r.id, r]));
  const bar = `<div class="cg-bar" aria-label="Reparto del presupuesto">${C.map((c, i) => `<i style="width:${pct(c.budget)}%;background:${colors[i % colors.length]}" title="${esc(c.name)} · ${cusd(c.budget)}"></i>`).join('')}</div>
    <div class="cg-legend">${C.map((c, i) => `<span><i style="background:${colors[i % colors.length]}"></i>${esc(c.name)} · ${cusd(c.budget)}</span>`).join('')}${libre ? `<span><i class="free"></i>Sin asignar · ${cusd(libre)}</span>` : ''}</div>`;
  const card = (c, i) => {
    const g = c.budget ? Math.min(100, (c.spent || 0) / c.budget * 100) : 0;
    return `<article class="card cg-card" data-id="${c.id}" style="--c:${colors[i % colors.length]}">
      <div class="cg-top"><h3>${esc(c.name)}</h3><span class="spacer"></span>${c.meta_campaign_id ? `<span class="chip s-conectada">En Meta · ${c.meta_ads} ${c.meta_ads === 1 ? 'anuncio' : 'anuncios'}</span>` : '<span class="chip nodot">Solo en ACM</span>'}
        <button class="icon-btn" data-act="camp-edit" title="Editar">${icon('edit', 16)}</button><button class="icon-btn danger" data-act="camp-del" title="Borrar">${icon('trash', 16)}</button></div>
      <p class="small muted">${c.start_date || c.end_date ? `${c.start_date ? fmtShort(c.start_date) : 'hoy'} → ${c.end_date ? fmtShort(c.end_date) : 'fin de campaña'}` : 'Sin fechas: usa las de la pauta'}${c.notes ? ' · ' + esc(c.notes) : ''}</p>
      <div class="cg-money"><div><b>${cusd(c.budget)}</b><span>presupuesto</span></div><div><b>${cusd(c.spent || 0)}</b><span>gastado${c.spent_at ? ' al ' + fmtShort(c.spent_at) : ''}</span></div><div><b>${fmtK(c.impressions || 0)}</b><span>impresiones</span></div><div><b>${fmtK(c.reach || 0)}</b><span>personas</span></div></div>
      <div class="cg-spend"><i style="width:${g}%"></i></div>
      <div class="cg-who">
        <div><span class="lbl">Cuentas</span>${(() => { const A = c.accounts.map((id) => accById[id]).filter(Boolean); return A.length
          ? `<span class="cg-icons" title="${esc(A.map(accName).join(' · '))}">${A.map((a) => netBadge(a.network)).join('')}</span><span class="small">${A.length === 1 ? esc(accName(A[0])) : `${A.length} cuentas`}</span>`
          : '<span class="small">Todas las de Instagram</span>'; })()}</div>
        <div><span class="lbl">Videos</span>${(() => { const R = c.reels.map((id) => reelById[id]).filter(Boolean); return R.length
          ? `<span class="cg-thumbs">${R.slice(0, 4).map((r) => `<a href="#/p/${p.id}/reel/${r.id}" title="${esc(r.title)}"><video src="${esc(vsrc(r))}#t=0.5" preload="metadata" muted playsinline></video></a>`).join('')}</span><span class="small">${R.length === 1 ? esc(R[0].title) : `${R.length} videos`}</span>`
          : '<span class="small">Todos los publicados</span>'; })()}</div>
      </div>
      ${c.error ? `<p class="banner err">${esc(c.error)}</p>` : ''}
      ${c.meta_campaign_id ? '' : `<div class="row cg-foot"><button class="btn sm accent" data-act="camp-meta">Crear en Meta (en pausa)</button></div>`}
    </article>`;
  };
  return `<div class="cg">
    <section class="card cg-head">
      <div class="cg-total"><label class="field">Presupuesto total (USD, con IVA)<span class="pz-money2"><span>USD</span><input type="number" min="0" step="100" id="cg-total" value="${D.total || ''}" placeholder="10000"></span></label>
        <p class="small muted">Lo que el cliente quiere invertir en toda la campaña. Es el mismo número de Pauta.</p></div>
      <div class="cg-nums"><div><b>${cusd(asignado)}</b><span>asignado a ${C.length} ${C.length === 1 ? 'campaña' : 'campañas'}</span></div><div><b>${cusd(libre)}</b><span>sin asignar</span></div><div><b>${cusd(gastado)}</b><span>gastado (${D.total ? fmt(gastado / D.total * 100, 1) : 0} %)</span></div></div>
      ${D.total ? bar : ''}
      <div class="row"><button class="btn primary" data-act="camp-new" ${D.total ? '' : 'disabled'}>${icon('plus')} Nueva campaña</button>${C.some((c) => c.meta_campaign_id) ? `<button class="btn" data-act="camp-spend">Actualizar gasto desde Meta</button>` : ''}${D.total ? '' : '<span class="small muted">Primero poné el presupuesto total.</span>'}</div>
    </section>
    ${C.length ? `<div class="cg-list">${C.map(card).join('')}</div>` : `<div class="card empty"><h2 class="h2">Sin campañas todavía</h2><p>Partí el presupuesto en campañas chicas: cada una con sus cuentas, sus videos y su plata. Por ejemplo «Socios jóvenes» con los videos de TikTok y «Interior» con los de Facebook.</p></div>`}
  </div>`;
}
function campDialog(c) {
  const p = state.project, D = state.camps, otras = D.campaigns.filter((x) => x.id !== c?.id).reduce((s, x) => s + x.budget, 0);
  const libre = Math.max(0, D.total - otras);
  const d = openDialog(c ? 'Editar campaña' : 'Nueva campaña', `<form class="form" id="camp-form">
    <label class="field">Nombre<input class="input" name="name" required maxlength="80" value="${esc(c?.name)}" placeholder="Socios jóvenes"></label>
    <label class="field">Presupuesto (USD, con IVA) · quedan ${cusd(libre)}<input class="input" type="number" name="budget" min="1" max="${libre}" step="10" required value="${c?.budget || ''}"></label>
    <div class="two"><label class="field">Desde<input class="input" type="date" name="start_date" value="${esc(c?.start_date)}"></label><label class="field">Hasta<input class="input" type="date" name="end_date" value="${esc(c?.end_date)}" ${p.propaganda_until ? `max="${esc(p.propaganda_until)}"` : ''}></label></div>
    <b class="small">Cuentas (ninguna = todas las de Instagram)</b>
    <div class="acc-pick">${state.accounts.map((a) => `<label><input type="checkbox" name="acc" value="${a.id}" ${c?.accounts.includes(a.id) ? 'checked' : ''}>${netBadge(a.network)}${esc(accName(a))}</label>`).join('') || '<p class="small muted">No hay cuentas.</p>'}</div>
    <b class="small">Videos (ninguno = todos los publicados)</b>
    <div class="acc-pick">${state.reels.map((r) => `<label><input type="checkbox" name="reel" value="${r.id}" ${c?.reels.includes(r.id) ? 'checked' : ''}>${esc(r.title)}</label>`).join('') || '<p class="small muted">No hay videos.</p>'}</div>
    <label class="field">Notas<input class="input" name="notes" maxlength="300" value="${esc(c?.notes)}" placeholder="A quién apunta, qué mensaje"></label>
    <p class="err" id="camp-err"></p>
  </form>`, `<button class="btn" data-close>Cancelar</button><button class="btn primary" form="camp-form" type="submit">${c ? 'Guardar' : 'Crear campaña'}</button>`);
  $('#camp-form', d).addEventListener('submit', async (e) => {
    e.preventDefault(); const f = e.target;
    const body = { name: f.name.value.trim(), budget: Number(f.budget.value), start_date: f.start_date.value, end_date: f.end_date.value, notes: f.notes.value.trim(),
      accounts: $$('[name=acc]:checked', f).map((x) => Number(x.value)), reels: $$('[name=reel]:checked', f).map((x) => Number(x.value)) };
    try { await api(c ? `/api/campaigns/${c.id}` : `/api/projects/${p.id}/campaigns`, { method: c ? 'PUT' : 'POST', body }); d.close(); toast(c ? 'Campaña guardada' : 'Campaña creada'); render(); }
    catch (err) { $('#camp-err', d).textContent = err.message; }
  });
}

// ---------- preguntale a la investigación (agente con Claude) ----------
const ASK = { pid: null, turns: [], busy: false };
function askCard() {
  return `<section class="card ask" id="ask">
    <div class="card-head"><div><h2 class="h2">Preguntale a la investigación</h2><p class="small muted">Claude lee las fichas de abajo y te responde en texto, citando de qué ficha sale cada dato.</p></div></div>
    <div class="ask-log" id="ask-log"></div>
    ${state.agent ? `<form class="kn-row" id="ask-form"><input class="input" name="q" placeholder="${esc(`¿Qué temas le convienen a ${state.project.name} y cómo contarlos?`)}" autocomplete="off" maxlength="2000"><button class="btn primary" type="submit">Preguntar</button></form>`
      : (isGeneral() ? '<p class="banner">Falta la clave de Claude en el servidor (ANTHROPIC_API_KEY). Mientras tanto, podés filtrar las fichas de abajo.</p>' : '<p class="banner">Las preguntas no están disponibles por ahora. Podés filtrar las fichas de abajo.</p>')}
  </section>`;
}
// convierte lo poco de markdown que pueda venir en texto prolijo (ya escapado): **negrita**, títulos y viñetas
const prosa = (h) => h.replace(/^#{1,6}\s*(.+)$/gm, '<b>$1</b>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ').replace(/(^|\s)\*(\S[^*\n]*?)\*(?=\s|[.,;:]|$)/g, '$1$2');
function askDraw() {
  const log = $('#ask-log'); if (!log) return;
  log.innerHTML = ASK.turns.map((t) => t.role === 'user' ? `<div class="ask-q">${esc(t.content)}</div>`
    : `<div class="ask-a ${t.error ? 'err' : ''}">${prosa(esc(t.content)).replace(/\[(\d+)\]/g, (m, n) => { const s = t.sources?.find((x) => x.n === Number(n)); return s ? `<a href="${/^https?:/.test(s.source || '') ? esc(s.source) : '#'}" target="_blank" rel="noopener noreferrer" class="cite" title="${esc(s.title)}">${n}</a>` : m; }).replace(/\n/g, '<br>')}
      ${t.sources?.length ? `<div class="ask-src">${t.sources.map((s) => `<span><b>${s.n}</b> ${esc(s.title)}</span>`).join('')}</div>` : ''}</div>`).join('') + (ASK.busy ? '<div class="ask-a muted">Leyendo las fichas…</div>' : '');
  log.scrollTop = log.scrollHeight;
}
async function askSend(e) {
  e.preventDefault(); const q = e.target.q.value.trim(); if (!q || ASK.busy) return;
  const history = ASK.turns.filter((t) => !t.error).map(({ role, content }) => ({ role, content }));
  ASK.turns.push({ role: 'user', content: q }); ASK.busy = true; e.target.q.value = ''; askDraw();
  try { const r = await api(`/api/projects/${state.project.id}/knowledge/ask`, { method: 'POST', body: { question: q, history } }); ASK.turns.push({ role: 'assistant', content: r.answer + (r.truncated ? '\n(La respuesta quedó cortada.)' : ''), sources: r.sources }); }
  catch (err) { ASK.turns.pop(); ASK.turns.push({ role: 'user', content: q }, { role: 'assistant', content: err.message, error: true }); }
  ASK.busy = false; askDraw();
}

// ---------- investigación (fichas con búsqueda por significado) ----------
const K = { q: '', kind: '', handle: '', data: null, pid: null };
const CONF = { alta: 'Confianza alta', media: 'Confianza media', baja: 'Sin confirmar' };
function investigacionView() {
  return `${askCard()}<div class="kn">
    <form class="card kn-search" id="kn-form">
      <div class="card-head"><div><h2 class="h2">Fichas</h2><p class="small muted">Filtrá las fichas por palabra o tema. No usa Claude: solo busca.</p></div></div>
      <div class="kn-row"><input class="input" name="q" placeholder="Un tema, un barrio, una persona…" value="${esc(K.q)}" autocomplete="off">
      <button class="btn" type="submit">Filtrar</button></div>
      <div class="kn-chips" id="kn-chips"></div>
    </form>
    <div class="kn-grid"><section id="kn-list" class="kn-list"><div class="card muted small">Cargando…</div></section>
    <aside class="kn-side" id="kn-side"></aside></div>
  </div>`;
}
async function knLoad() {
  const pid = state.project.id;
  if (K.pid !== pid) Object.assign(K, { q: '', kind: '', handle: '', pid });
  const qs = new URLSearchParams({ q: K.q, kind: K.kind, handle: K.handle, limit: '60' });
  const seq = (K.seq = (K.seq || 0) + 1); // solo pinta la última respuesta si se cruzan dos búsquedas
  const meta = $('.kn-meta'); if (meta) meta.textContent = 'Buscando…';
  let d, o, rf; try { [d, o, rf] = await Promise.all([api(`/api/projects/${pid}/knowledge?${qs}`), api(`/api/projects/${pid}/knowledge/outliers?${new URLSearchParams({ handle: K.handle, limit: '6' })}`).catch(() => []), api(`/api/projects/${pid}/refs`).catch(() => [])]); } catch (e) { return fail(e); }
  if (seq !== K.seq) return;
  K.data = d; K.outliers = o; K.refs = rf; knDraw();
}
function knDraw() {
  const D = K.data, list = $('#kn-list'); if (!D || !list) return;
  const names = D.kindNames || {};
  const total = D.kinds.reduce((s, k) => s + k.n, 0);
  $('#kn-chips').innerHTML = `<button type="button" data-act="kn-kind" data-k="" aria-pressed="${!K.kind}">Todo <b>${fmt(total)}</b></button>` +
    D.kinds.sort((a, b) => b.n - a.n).map((k) => `<button type="button" data-act="kn-kind" data-k="${esc(k.kind)}" aria-pressed="${K.kind === k.kind}">${esc(names[k.kind] || k.kind)} <b>${fmt(k.n)}</b></button>`).join('') +
    (K.handle ? `<button type="button" data-act="kn-handle" data-h="" aria-pressed="true">${esc(at(K.handle))} ✕</button>` : '');
  const mode = D.mode === 'significado' ? 'ordenado por significado' : D.mode === 'palabras' ? 'por palabras (el modelo todavía no cargó)' : 'lo más reciente';
  list.innerHTML = !total ? `<div class="card empty"><h2 class="h2">Sin investigación todavía</h2><p>Importá un JSON con fichas (tipo, titulo, texto, fuente) o cuentas de Instagram.</p></div>`
    : `<p class="small muted kn-meta">${fmt(D.items.length)} resultados · ${mode}${D.pending ? ` · ${fmt(D.pending)} fichas calculando su vector` : ''}</p>` +
    (D.items.length ? D.items.map(knCard).join('') : '<div class="card muted">Nada parecido. Probá con otras palabras.</div>');
  const A = D.accounts || [];
  const O = K.outliers || [];
  const outCard = O.length ? `<div class="card kn-out"><h2 class="h2">Lo que mejor les funcionó</h2><p class="small muted">Publicaciones con el doble o más de las interacciones normales de su cuenta${K.handle ? ` (${esc(at(K.handle))})` : ''}.</p>
    ${O.map((x) => `<a class="kn-o" ${/^https?:\/\//i.test(x.url || '') ? `href="${esc(x.url)}" target="_blank" rel="noopener noreferrer"` : ''}><span class="kn-score">×${x.score.toLocaleString('es-AR', { maximumFractionDigits: 1 })}</span>
      <span><b>${esc(at(x.handle))}</b> <span class="small muted">· ${esc(x.type || '')} · ${esc(x.date || '')}</span><span class="kn-ot">${esc(x.text)}</span>
      <span class="mps">${mpill('likes', x.eng, fmtK(x.eng) + ' interacciones')}<span class="small muted">lo normal: ${fmtK(x.median)}</span></span></span></a>`).join('')}</div>` : '';
  $('#kn-side').innerHTML = refsCard() + outCard + `<div class="card"><h2 class="h2">Cuentas relevadas</h2><p class="small muted">Publicaciones leídas de Instagram. Tocá una para ver solo esa. Se releen solas cada 6 horas con una cuenta de Instagram conectada del proyecto, y si una publica algo que rinde 3× o más lo normal, te aviso por Telegram.</p>
    <button class="btn sm" data-act="watch-run" style="margin:4px 0 10px">${icon('refresh', 15)} Actualizar ahora</button>
    <div class="kn-acc">${A.map((a) => `<button data-act="kn-handle" data-h="${esc(a.handle)}" class="${K.handle === a.handle ? 'sel' : ''}"><b>${esc(at(a.handle))}</b><span>${fmt(a.followers)} seguidores · ${fmt(a.posts)} publ.</span><span>${fmt(a.avg_eng)} interacciones prom. · ${a.followers ? fmt(a.avg_eng / a.followers * 100, 1) : 0} %</span></button>`).join('') || '<p class="small muted">Ninguna todavía.</p>'}</div></div>
    ${isGeneral() ? `<div class="card"><h2 class="h2">Importar</h2><p class="small muted">JSON con <code>items</code> (fichas) y/o <code>instagram</code> (cuentas con sus publicaciones).</p>
    <label class="btn">${icon('up')} Elegir archivo<input type="file" id="kn-file" accept=".json,application/json" hidden></label>
    <p class="small muted" style="margin-top:10px">Búsqueda: ${D.model.ready ? 'modelo listo' : D.model.present ? 'el modelo carga con la primera búsqueda' : 'sin modelo, solo por palabras'} (${esc(D.model.model)})</p></div>` : ''}`;
  $('#kn-file')?.addEventListener('change', knImport);
  $('#ref-form').addEventListener('submit', refAdd);
}
// Referencias para el editor: reels de otros que marcamos como inspiración, con qué tomar de cada uno.
const NET_NAME = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', facebook: 'Facebook', x: 'X', otra: 'Link' };
function refsCard() {
  const R = K.refs || [];
  return `<div class="card refs"><h2 class="h2">Referencias para el editor</h2><p class="small muted">Videos de otros que te gustan y qué tomar de cada uno. El editor los lee antes de editar.</p>
    <form id="ref-form" class="ref-form"><input class="input" name="url" type="url" required placeholder="https://www.instagram.com/reel/…" aria-label="Link del reel">
      <input class="input" name="note" maxlength="300" placeholder="Qué tomar: el ritmo, cómo arranca, los subtítulos…" aria-label="Qué tomar"><button class="btn sm primary" type="submit">Agregar</button></form>
    ${R.length ? `<ul class="ref-list">${R.map((r) => `<li><span class="chip nodot">${esc(NET_NAME[r.network] || 'Link')}</span><span class="ref-b">${/^https?:\/\//i.test(r.url) ? `<a href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url.replace(/^https?:\/\/(www\.)?/i, '').slice(0, 48))}</a>` : esc(r.url)}${r.note ? `<span class="small muted">${esc(r.note)}</span>` : ''}</span><button type="button" class="tc-x" data-act="ref-del" data-rid="${r.id}" aria-label="Quitar referencia">✕</button></li>`).join('')}</ul>` : '<p class="small muted">Ninguna todavía.</p>'}</div>`;
}
async function refAdd(e) {
  e.preventDefault();
  const f = e.target, b = f.querySelector('button'); b.disabled = true;
  try {
    await api(`/api/projects/${state.project.id}/refs`, { method: 'POST', body: { url: f.url.value.trim(), note: f.note.value.trim() } });
    K.refs = await api(`/api/projects/${state.project.id}/refs`); toast('Referencia agregada'); knDraw();
  } catch (err) { b.disabled = false; fail(err); }
}
function knCard(x) {
  const d = x.data || {};
  return `<article class="card kn-card ${x.kind === 'publicacion' ? 'kn-pub' : ''}">
    <div class="kn-top"><span class="chip kn-k-${esc(x.kind)}">${esc((K.data.kindNames || {})[x.kind] || x.kind)}</span>${x.confidence ? `<span class="chip conf-${esc(x.confidence)}">${CONF[x.confidence] || esc(x.confidence)}</span>` : ''}${x.date ? `<span class="small muted">${esc(x.date)}</span>` : ''}<span class="spacer"></span>${x.score != null ? `<span class="small muted" title="Parecido con lo que buscaste">${Math.round(Math.min(1, x.score) * 100)} %</span>` : ''}<button class="icon-btn" data-act="kn-del" data-id="${x.id}" title="Borrar ficha">${icon('trash', 16)}</button></div>
    <h3>${esc(x.title)}</h3>
    <p class="kn-text">${esc(x.text)}</p>
    ${x.kind === 'publicacion' ? `<div class="mps">${mpill('likes', d.likes)}${mpill('comments', d.comments)}${mpill('rate', d.rate, fmt((d.rate || 0) * 100, 1) + ' % de sus seguidores')}</div>` : ''}
    ${x.source ? (/^https?:/.test(x.source) ? `<a class="small" href="${esc(x.source)}" target="_blank" rel="noopener noreferrer">${esc(x.source.replace(/^https?:\/\/(www\.)?/, '').slice(0, 70))} ↗</a>` : `<span class="small muted">${esc(x.source)}</span>`) : ''}
  </article>`;
}
async function knImport(e) {
  const f = e.target.files[0]; if (!f) return;
  let body; try { body = JSON.parse(await f.text()); } catch { return toast('El archivo no es un JSON válido', true); }
  try { const r = await api(`/api/projects/${state.project.id}/knowledge/import`, { method: 'POST', body }); toast(`Se sumaron ${r.added} fichas y ${r.posts} publicaciones`); knLoad(); } catch (err) { fail(err); }
}

// ---------- Comentarios: lo que comentan en nuestros reels y respuestas automáticas por palabra clave ----------
function comentariosView() {
  const I = state.inbox || { rules: [], items: [] };
  const rules = `<section class="card"><div class="card-head"><h2 class="h2">Respuestas automáticas</h2></div>
    <p class="small muted">Si alguien comenta la palabra en un video de Instagram, le llega un mensaje privado (y si querés, una respuesta pública). Da igual mayúsculas o tildes. <code>{usuario}</code> pone su @. Cada regla arranca apagada: mandar mensajes necesita el permiso de mensajes de Meta.</p>
    <form id="ar-form" class="ar-form">
      <input class="input" name="keyword" maxlength="40" required placeholder="Palabra clave, por ejemplo PROPUESTAS" aria-label="Palabra clave">
      <textarea class="input" name="dm" rows="3" maxlength="900" placeholder="Mensaje privado: ¡Hola {usuario}! Acá tenés las propuestas: https://…" aria-label="Mensaje privado"></textarea>
      <input class="input" name="public_reply" maxlength="300" placeholder="Respuesta pública (opcional): Te mandamos un mensaje 📩" aria-label="Respuesta pública">
      <button class="btn primary" type="submit">Agregar regla</button></form>
    ${I.rules.length ? `<ul class="ar-list">${I.rules.map((r) => `<li data-arid="${r.id}">
      <label class="switch" title="${r.active ? 'Activa' : 'Apagada'}"><input type="checkbox" data-act="ar-toggle" ${r.active ? 'checked' : ''} aria-label="Activar ${esc(r.keyword)}"><span></span></label>
      <div class="ar-b"><b>${esc(r.keyword)}</b>${r.dm ? `<span class="small">✉ ${esc(r.dm)}</span>` : ''}${r.public_reply ? `<span class="small">💬 ${esc(r.public_reply)}</span>` : ''}<span class="small muted">${r.hits ? `${fmt(r.hits)} ${r.hits === 1 ? 'respuesta' : 'respuestas'}` : 'Todavía no respondió'}</span></div>
      <button type="button" class="tc-x" data-act="ar-del" aria-label="Borrar regla">✕</button></li>`).join('')}</ul>` : ''}</section>`;
  const list = `<section class="card"><div class="card-head"><h2 class="h2">Últimos comentarios</h2><button class="btn sm" data-act="inbox-run">${icon('refresh', 15)} Leer ahora</button></div>
    <p class="small muted">De los videos publicados en Instagram en las últimas 2 semanas. Se leen solos cada 10 minutos mientras haya una regla activa.</p>
    ${I.items.length ? `<ul class="ib-list">${I.items.map((x) => `<li><div><b>@${esc(x.username || '—')}</b> <span class="small muted">· ${esc(fmtDate(x.at))}${x.reel ? ` · ${esc(x.reel)}` : ''}</span></div><p>${esc(x.text)}</p>
      ${x.replied ? `<span class="chip s-conectada">Respondido: ${esc(x.replied.replace('+', ' y '))}</span>` : x.error ? `<span class="chip s-error" title="${esc(x.error)}">No se pudo responder</span>` : ''}</li>`).join('')}</ul>`
      : '<p class="muted small">Todavía no leímos comentarios.</p>'}</section>`;
  return `<div class="grid g2" style="align-items:start">${rules}${list}</div>`;
}
function ajustesView() {
  const p = state.project;
  return `<div class="grid g2 aj" style="align-items:start">
  ${projectSettings(p)}
  <div class="stack">
    ${marcaCard(p)}
    ${publicosCard(p)}
    <section class="card"><div class="card-head"><div><h2 class="h2">Padrón</h2><p class="small muted">Con el padrón, la pauta le llega solo a los ${gente(p)} que votan.</p></div>${p.padron_file ? `<button class="btn sm danger" data-act="del-padron">Quitar</button>` : ''}</div>
      ${p.padron_file ? `<div class="pad-ok">${icon('file', 22)}<div><b>${esc(p.padron_file)}</b><span class="small muted">subido el ${fmtDate(p.padron_at)}</span></div></div>
        <div class="pad-nums"><div><b>${fmt(p.padron)}</b><span>${gente(p)}</span></div><div><b>${fmt(p.padron_phones)}</b><span>con teléfono</span></div><div><b>${fmt(p.padron_emails)}</b><span>con mail</span></div><div><b>${fmt(p.padron_contacts)}</b><span>contactables</span></div></div>` : ''}
      <label class="drop pad-drop" id="pad-drop"><input type="file" id="pad-input" accept=".csv,.xlsx,.txt" hidden>${icon('up', 26)}
        <p style="margin-top:6px"><b>${p.padron_file ? 'Soltá otro archivo para reemplazarlo' : 'Tirá el padrón acá'}</b> o tocá para elegirlo</p>
        <p class="small">Excel (.xlsx) o CSV. Se detectan solas las columnas de teléfono y mail.</p></label>
      <p class="small muted" style="margin-top:12px">Del archivo no se guardan nombres ni DNI: solo cuántos ${gente(p)} hay y la huella cifrada de cada teléfono y mail. El archivo no queda en el servidor.</p>
    </section>
    ${isGeneral() ? `<section class="card aj-danger"><div><h2 class="h2">Borrar proyecto</h2><p class="muted small">Se borran sus cuentas, videos, publicaciones y el padrón. No se puede deshacer.</p></div><button class="btn danger" data-act="del-project">${icon('trash')} Borrar ${esc(p.name)}</button></section>` : ''}
  </div></div>`;
}
// al cambiar un color: la vista previa de la marca y el avatar del proyecto lo muestran en el momento
function swatchChanged(box) {
  const v = box.querySelector('input[type=hidden]').value, n = box.querySelector('input[type=hidden]').name;
  if ((n === 'acento' || n === 'texto') && $('#marca-prev')) pintarMarcaPrev();
  if (n === 'color' && $('#aj-av')) $('#aj-av').style.background = v;
}
// la palabra que se dice va sobre un recuadro de acento; la letra es la elegida o, sin elegir, negro o blanco según el fondo
function pintarMarcaPrev() {
  const el = $('#marca-prev'); if (!el) return;
  const ac = $('#marca-card [name=acento]')?.value || '', tx = $('#marca-card [name=texto]')?.value || '';
  el.style.background = ac; el.style.color = tx || (ac ? letraAuto(ac) : '');
}
const letraAuto = (h) => { const n = parseInt(h.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.6 ? '#000' : '#fff'; };
// colores para elegir con un toque (y uno a mano)
const SWATCHES = ['#ff5a1f', '#e5484d', '#f5a524', '#c6e85a', '#30a46c', '#12a594', '#0090ff', '#3e63dd', '#8e4ec6', '#d6409f', '#121316'];
function swatchPicker(name, value, { none = '' } = {}) {
  const v = String(value || '').toLowerCase(), custom = v && !SWATCHES.includes(v);
  return `<div class="swatches" data-swatches><input type="hidden" name="${name}" value="${esc(v)}">
    ${none ? `<button type="button" class="sw sw-none" data-act="swatch" data-v="" aria-pressed="${!v}" title="${esc(none)}"><span>${esc(none)}</span></button>` : ''}
    ${SWATCHES.map((c) => `<button type="button" class="sw" data-act="swatch" data-v="${c}" style="--c:${c}" aria-pressed="${v === c}" aria-label="Color ${c}"></button>`).join('')}
    <label class="sw sw-custom" title="Otro color" aria-pressed="${custom}" style="${custom ? `--c:${esc(v)}` : ''}"><input type="color" value="${esc(v || '#ff5a1f')}" aria-label="Otro color">${icon('plus', 14)}</label></div>`;
}
function projectSettings(p) {
  const nets = p.ads_networks || { meta: true, youtube: true, tiktok: true };
  return `<section class="card"><form class="form aj-form" id="project-form">
    <div class="aj-who">
      <span class="aj-av" id="aj-av" style="background:${esc(p.color)}">${p.photo ? `<img src="/media/${esc(p.photo)}" alt="">` : esc(initials(p.name))}</span>
      <div><h2 class="h2">Datos del proyecto</h2><label class="btn sm aj-photo">Cambiar foto<input type="file" name="photo" accept="image/*" hidden></label></div>
    </div>
    <label class="field">Nombre del dirigente o candidato<input class="input" name="name" required value="${esc(p.name)}" placeholder="Nombre y apellido"></label>
    <div class="two"><label class="field">Cargo o lista<input class="input" name="role" value="${esc(p.role)}" placeholder="Presidente · Lista 1"></label>
    <label class="field">Institución<input class="input" name="org" value="${esc(p.org)}" placeholder="Club Atlético Independiente"></label></div>
    <div class="two"><label class="field">Fecha de la elección<input class="input" type="date" name="election_date" value="${esc(p.election_date)}"></label>
    <label class="field">Último día de propaganda<input class="input" type="date" name="propaganda_until" value="${esc(p.propaganda_until)}"><span class="hint">Después de ese día no se publica ni se pauta</span></label></div>
    <div class="field">Color del proyecto${swatchPicker('color', p.color || '#ff5a1f')}<span class="hint">Identifica al proyecto en el panel</span></div>
    <div class="aj-sep">Portadas</div>
    <label class="field">Territorio<input class="input" name="territorio" maxlength="200" value="${esc(p.territorio || '')}" placeholder="San Isidro, Buenos Aires"><span class="hint">Opcional: se deduce de la investigación; completalo solo para corregirlo</span></label>
    <div class="field">Foto del dirigente<div class="row" style="gap:10px;flex-wrap:wrap">
      <label class="btn sm">${p.tiene_foto_dirigente ? 'Cambiar foto' : 'Subir foto'}<input type="file" id="foto-dir" accept="image/*" hidden></label>
      ${p.tiene_foto_dirigente ? '<span class="chip s-conectada">Cargada</span><button type="button" class="btn sm danger" data-act="foto-dir-del">Quitar</button>' : '<span class="small muted">Sin foto</span>'}</div>
      <span class="hint">Sirve para reconocerlo en el video. Se achica sola a menos de 300 KB (JPG, PNG o WebP, hasta 15 MB).</span></div>
    <div class="aj-sep">Material</div>
    <label class="field">Carpeta de Drive con crudos<input class="input" name="drive_carpeta" value="${p.drive_carpeta ? `https://drive.google.com/drive/folders/${esc(p.drive_carpeta)}` : ''}" placeholder="https://drive.google.com/drive/folders/…"><span class="hint" id="aj-drive">Los videos que suban ahí (y en sus subcarpetas) entran como crudos, sin mandarse al editor.</span></label>
    <label class="field">Carpeta de Drive con videos editados<input class="input" name="drive_editados" value="${p.drive_editados ? `https://drive.google.com/drive/folders/${esc(p.drive_editados)}` : ''}" placeholder="https://drive.google.com/drive/folders/…"><span class="hint" id="aj-drive-ed">Cada video entra terminado, para aprobar. Va una copia para cada público, así todas las cuentas suben todos los videos.</span></label>
    <div class="aj-sep">Campaña</div>
    <label class="field">Tipo de proyecto<select class="input" name="kind">${[['club', 'Club o institución'], ['politica', 'Política'], ['comercial', 'Comercial']].map(([v, t]) => `<option value="${v}" ${(p.kind || 'club') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <div class="field">Revisión de recortes<input type="hidden" name="review_mode" value="${p.review_mode === 'auto' ? 'auto' : 'manual'}">
      <div class="seg seg-cards" role="group">${[['manual', 'Manual', 'Cada recorte espera que alguien lo apruebe'], ['auto', 'Automática', 'Lo que el analista aprueba entra solo; lo dudoso espera']].map(([k, t, d]) => `<button type="button" data-act="aj-review" data-v="${k}" aria-pressed="${(p.review_mode === 'auto' ? 'auto' : 'manual') === k}">${t}<span>${d}</span></button>`).join('')}</div></div>
    <div class="field">Redes con pauta<div class="aj-nets">${[['meta', 'Meta'], ['youtube', 'YouTube'], ['tiktok', 'TikTok']].map(([k, t]) => `<label class="aj-net"><input type="checkbox" name="ads_${k}" ${nets[k] ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div><span class="hint">En un proyecto político TikTok no acepta pauta</span></div>
    <div class="aj-foot"><button class="btn primary" type="submit">Guardar cambios</button></div>
  </form></section>`;
}
// Marca de los videos: el color de la palabra clave del subtítulo y el largo máximo, con una vista previa
function marcaCard(p) {
  const acento = p.marca?.acento || '', texto = p.marca?.texto || '', fuente = p.marca?.fuente || '', largo = String(p.marca?.largo_max_s ?? '');
  return `<section class="card" id="marca-card"><div class="card-head"><div><h2 class="h2">Marca de los videos</h2><p class="small muted">Cómo salen las ediciones de este proyecto.</p></div></div>
    <div class="aj-marca">
      <div class="aj-prev" aria-hidden="true"><span class="aj-prev-sub">VOLVÉ <b id="marca-prev" style="padding:0 .25em;border-radius:.2em;${acento ? `background:${esc(acento)};color:${esc(texto || letraAuto(acento))}` : ''}">GUSTAVO</b></span></div>
      <div class="form">
        <div class="field">Color de la palabra clave${swatchPicker('acento', acento, { none: 'El del editor' })}</div>
        <div class="field">Letra sobre el recuadro${swatchPicker('texto', texto, { none: 'Automático (negro o blanco)' })}</div>
        <label class="field">Fuente de los subtítulos<select class="input" name="fuente">${[['', 'La del editor'], ['bootzy', 'Bootzy']].map(([v, t]) => `<option value="${v}" ${fuente === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <div class="field">Largo máximo<input type="hidden" id="marca-largo" value="${esc(largo)}"><div class="seg" role="group">${[['', 'Sin tope'], ['30', '30 s'], ['45', '45 s'], ['60', '60 s']].map(([v, l]) => `<button type="button" data-act="aj-largo" data-v="${v}" aria-pressed="${largo === v}">${l}</button>`).join('')}</div><span class="hint">Sin tope, las ediciones llegan hasta 90 s</span></div>
      </div>
    </div>
    <div class="aj-foot"><button type="button" class="btn primary" data-act="marca-save">Guardar marca</button></div>
  </section>`;
}
// Públicos objetivo: cada cuenta le habla a uno y el editor etiqueta cada fragmento del crudo con el suyo.
function publicosCard(p) {
  const L = p.publicos?.length ? p.publicos : [{ nombre: '', descripcion: '' }];
  return `<section class="card" id="pub-card"><div class="card-head"><div><h2 class="h2">Públicos</h2><p class="small muted">Cada cuenta le habla a uno. El editor etiqueta cada fragmento del crudo con su público y ACM lo reparte solo a esas cuentas.</p></div></div>
    <div class="form" id="pub-list">${L.map((x) => pubRow(x)).join('')}</div>
    <div class="row" style="margin-top:12px"><button type="button" class="btn sm" data-act="pub-add">${icon('plus', 15)} Agregar público</button><button type="button" class="btn sm primary" data-act="pub-save">Guardar públicos</button></div>
  </section>`;
}
// opciones de edición (las mismas del editor): cada público marca las que usa; sin marcar = todas
const ESTILO = { ritmo: ['Ritmo', { rapido: 'Rápido', normal: 'Normal', lento: 'Lento' }], largo: ['Largo', { corto: 'Corto', medio: 'Medio', completo: 'Completo' }], subtitulos: ['Estilo de subtítulos', { recuadro: 'Recuadro', placa: 'Placa', minimo: 'Mínimo', frase: 'Frase', grande: 'Grande', chango: 'Chango' }], karaoke: ['Modo karaoke (la palabra que se dice se pinta)', { si: 'Con karaoke', no: 'Sin karaoke' }], musica: ['Música', { energico: 'Enérgica', calido: 'Cálida', sin: 'Sin música' }], gancho: ['Arranque', { directo: 'Directo', pregunta: 'Pregunta', adelanto: 'Adelanto' }], transicion: ['Transiciones (efecto y sonido en los cortes)', { seco: 'Seco', zoom: 'Zoom', destello: 'Destello', barrido: 'Barrido', glitch: 'Glitch' }] };
// el estilo con el que arranca cada tipo de público (el mismo del servidor); después lo ajustan las aprobaciones de ese público
const ESTILO_POR_TIPO = {
  jovenes: { ritmo: ['rapido'], largo: ['corto', 'medio'], subtitulos: ['recuadro', 'chango', 'grande'], musica: ['energico'], gancho: ['pregunta', 'directo'] },
  adultos: { ritmo: ['normal', 'rapido'], largo: ['medio'], subtitulos: ['frase', 'grande'], musica: ['calido', 'energico'], gancho: ['directo', 'adelanto'] },
  mayores: { ritmo: ['normal', 'lento'], largo: ['medio', 'completo'], subtitulos: ['grande', 'frase'], musica: ['calido', 'sin'], gancho: ['directo'] },
};
const TIPOS = [['', 'Elegir a mano'], ['jovenes', 'Jóvenes (18 a 34)'], ['adultos', 'Adultos (35 a 54)'], ['mayores', 'Mayores (55 o más)']];
const pubRow = (x = {}) => `<div class="pub-row"><input class="input" data-pub="nombre" maxlength="40" placeholder="Nombre (ej.: Mayores)" value="${esc(x.nombre || '')}"><select class="input" data-act="pub-tipo" data-pub="tipo" aria-label="Tipo de público">${TIPOS.map(([k, l]) => `<option value="${k}" ${(x.tipo || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select><textarea class="input" data-pub="descripcion" rows="2" maxlength="400" placeholder="A quién le habla, tono y qué fragmentos le sirven">${esc(x.descripcion || '')}</textarea><button type="button" class="icon-btn danger" data-act="pub-del" title="Quitar">${icon('trash', 15)}</button>
  <details class="pub-estilo"${!x.tipo && Object.keys(x.estilo || {}).length ? ' open' : ''}><summary>Estilo de edición <span class="small muted">(arranca con el del tipo; las aprobaciones de este público eligen lo que más funciona dentro de esto)</span></summary>${Object.entries(ESTILO).map(([d, [l, ops]]) => `<div class="pub-dim" data-dim="${d}"><span>${l}</span>${Object.entries(ops).map(([k, n]) => `<label><input type="checkbox" value="${k}" ${((x.estilo?.[d] || []).map((e) => (e === 'karaoke' && d === 'subtitulos' ? 'recuadro' : e))).includes(k) ? 'checked' : ''}> ${n}</label>`).join('')}</div>`).join('')}</details></div>`;
const pubName = (k) => String(k || '').split(',').filter(Boolean).map((c) => state.project?.publicos?.find((x) => x.clave === c)?.nombre || c).join(' y '); // una edición compartida: «Vecinos y Barrios»
function projectForm(p = {}) {
  return `<form class="form" id="project-form">
    <label class="field">Nombre del dirigente o candidato<input class="input" name="name" required value="${esc(p.name)}" placeholder="Nombre y apellido"></label>
    <div class="two"><label class="field">Cargo o lista<input class="input" name="role" value="${esc(p.role)}" placeholder="Presidente · Lista 1"></label>
    <label class="field">Institución<input class="input" name="org" value="${esc(p.org)}" placeholder="Club Atlético Independiente"></label></div>
    <div class="two"><label class="field">Fecha de la elección<input class="input" type="date" name="election_date" value="${esc(p.election_date)}"></label>
    <label class="field">Fecha máxima de propaganda<input class="input" type="date" name="propaganda_until" value="${esc(p.propaganda_until)}"><span class="hint">Último día en que se publica y se pauta</span></label></div>
    ${p.id ? '' : `<label class="field">Personas en el padrón<input class="input" type="number" min="0" name="padron" value="" placeholder="65000"><span class="hint">Después podés subir el archivo en Ajustes</span></label>`}
    <div class="two"><label class="field">Color<input class="input" type="color" name="color" value="${esc(p.color || '#ff5a1f')}" style="padding:4px"></label>
    <label class="field">Foto<input class="input" type="file" name="photo" accept="image/*" style="padding:8px"></label></div>
    <div class="two"><label class="field">Tipo de proyecto<select class="input" name="kind">${[['club', 'Club o institución'], ['politica', 'Política'], ['comercial', 'Comercial']].map(([v, t]) => `<option value="${v}" ${(p.kind || 'club') === v ? 'selected' : ''}>${t}</option>`).join('')}</select><span class="hint">En política TikTok no acepta pauta</span></label>
    <label class="field">Revisión de recortes<select class="input" name="review_mode"><option value="manual" ${p.review_mode === 'auto' ? '' : 'selected'}>Manual: apruebo yo</option><option value="auto" ${p.review_mode === 'auto' ? 'selected' : ''}>Automática</option></select></label></div>
    <div class="field">Redes con pauta<div class="row" style="gap:16px;flex-wrap:wrap">${[['meta', 'Meta'], ['youtube', 'YouTube'], ['tiktok', 'TikTok']].map(([k, t]) => `<label class="row" style="gap:6px"><input type="checkbox" name="ads_${k}" ${(p.ads_networks || { meta: true, youtube: true, tiktok: true })[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div></div>
    ${p.id ? `<label class="field">Modo demostración<select class="input" name="demo"><option value="0" ${p.demo ? '' : 'selected'}>No: publica y pauta de verdad</option><option value="1" ${p.demo ? 'selected' : ''}>Sí: se ve completo pero no publica ni pauta nada</option></select></label>` : ''}
    ${p.id ? `<div class="field">Puntaje de cada publicación<div class="two">${[['target_reach_per_usd', 'Personas del público por dólar'], ['impressions_per_usd', 'Impresiones por dólar'], ['completion', 'Cuánto del video se ve'], ['engagement', 'Interacción (me gusta, comentarios, compartidos)']].map(([k, t]) => `<label class="field">${t}<input class="input" type="number" min="0" step="0.05" name="w_${k}" value="${esc((p.score_weights || {})[k] ?? '')}"></label>`).join('')}</div><span class="hint">Cuánto pesa cada cosa al puntuar un video. Sin gasto solo cuentan los dos últimos. El agente no los cambia.</span></div>` : ''}
    <label class="field">Notas<textarea class="textarea" name="notes" rows="3" placeholder="Tono, temas, lo que nunca diría…">${esc(p.notes)}</textarea></label>
    <div class="row"><span class="spacer"></span><button class="btn primary" type="submit">${p.id ? 'Guardar' : 'Crear proyecto'}</button></div>
  </form>`;
}

// ---------- diálogos ----------
// Videos de una cuenta de TikTok conectada (Display API, permiso video.list). La API de TikTok no deja borrar ni editar
// videos publicados: cada tarjeta lleva al video en TikTok para hacerlo ahí y, si salió de ACM, al video en ACM.
async function ttVideosDialog(a) {
  const d = openDialog(`Videos de ${esc(accName(a))}`, '<p class="muted"><span class="spin"></span> Trayendo los videos de TikTok…</p>');
  d.classList.add('wide');
  const db = d.querySelector('.db');
  const n = (x) => (x == null ? '—' : fmtK(x));
  try {
    const vids = await api(`/api/accounts/${a.id}/tiktok/videos`);
    const tot = (k) => vids.reduce((t, v) => t + (v[k] || 0), 0);
    // TikTok solo lista los videos públicos: los que ACM publicó en privado (o que todavía procesa) se suman desde ACM
    const listed = new Set(vids.map((v) => v.id));
    const mine = state.posts.filter((p) => p.account_id === a.id && p.status === 'publicado' && !listed.has(p.network_video_id || '-'))
      .sort((x, y) => String(y.published_at).localeCompare(String(x.published_at)));
    const profile = `https://www.tiktok.com/@${encodeURIComponent(String(a.connected_as || a.handle || '').replace(/^@/, ''))}`;
    const day = (iso) => { const d = new Date(iso); return d.getFullYear() === new Date().getFullYear() ? fmtDay(iso) : d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }); };
    const mineCards = mine.map((p) => `<article class="ttv">
          <div class="ttv-cover"><video src="${esc(vsrcP(p))}#t=0.5" preload="metadata" muted playsinline></video></div>
          <div class="ttv-body">
            <p class="ttv-title">${esc(p.reel_title || 'Sin título')}</p>
            <p class="small muted ttv-meta">${p.published_at ? `<span>${day(p.published_at)}</span>` : ''}<span class="chip s-pendiente">Privado · salió de ACM</span></p>
            <p class="small muted ttv-priv">TikTok no da los números de los videos privados.</p>
            <div class="ttv-act">
              <a class="btn sm net-btn tiktok" href="${esc(profile)}" target="_blank" rel="noopener noreferrer"><span class="net-ico">${NETS.tiktok.svg}</span> Abrir en TikTok</a>
              <a class="btn sm accent" href="#/p/${state.project.id}/reel/${p.reel_id}" data-close>Ver en ACM</a>
            </div>
          </div></article>`).join('');
    db.innerHTML = !vids.length && !mine.length ? '<p class="muted">La cuenta todavía no tiene videos.</p>' : `
      <div class="ttv-sum"><div><b>${vids.length + mine.length}</b><span>videos</span></div><div><b>${fmtK(tot('views'))}</b><span>vistas</span></div><div><b>${fmtK(tot('likes'))}</b><span>likes</span></div><div><b>${fmtK(tot('comments'))}</b><span>comentarios</span></div></div>
      <div class="ttv-grid">${mineCards}${vids.map((v) => {
        const post = state.posts.find((p) => p.account_id === a.id && p.network_video_id === v.id);
        return `<article class="ttv">
          <a class="ttv-cover" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${v.cover ? `<img src="${esc(v.cover)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}${v.duration ? `<span class="ttv-dur">${Math.round(v.duration)} s</span>` : ''}</a>
          <div class="ttv-body">
            <p class="ttv-title">${esc(v.title || 'Sin título')}</p>
            <p class="small muted ttv-meta">${v.at ? `<span>${day(v.at)}</span>` : ''}${post ? '<span class="chip s-conectada">salió de ACM</span>' : ''}</p>
            <div class="ttv-stats"><span title="Vistas">${icon('eye', 14)} ${n(v.views)}</span><span title="Likes">${icon('heart', 14)} ${n(v.likes)}</span><span title="Comentarios">${icon('chat', 14)} ${n(v.comments)}</span><span title="Compartidos">${icon('share', 14)} ${n(v.shares)}</span></div>
            <div class="ttv-act">
              <a class="btn sm net-btn tiktok" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer" title="Abre el video en TikTok: ahí, con los tres puntos, se borra o se le cambia la privacidad"><span class="net-ico">${NETS.tiktok.svg}</span> Abrir en TikTok</a>
              ${post ? `<a class="btn sm accent" href="#/p/${state.project.id}/reel/${post.reel_id}" data-close>Ver en ACM</a>` : ''}
            </div>
          </div></article>`;
      }).join('')}</div>
      <p class="small muted ttv-note">TikTok no permite borrar ni cambiar videos publicados desde otras apps. «Abrir en TikTok» te lleva al video: ahí, con los tres puntos, lo borrás o le cambiás la privacidad. Para cambiar el video en sí, editá el video en ACM y publicalo de nuevo.</p>`;
  } catch (e) {
    const scope = /scope|autoriz/i.test(e.message);
    db.innerHTML = `<p class="banner err" style="margin:0">${esc(scope ? 'La cuenta no le dio a ACM permiso para ver sus videos: volvé a conectarla con TikTok (Ver conexión → Conectar con TikTok) y aceptá todos los permisos.' : e.message)}</p>`;
  }
}
function openDialog(title, body, foot = '') {
  const d = document.createElement('dialog');
  d.innerHTML = `<div class="dh"><h2 class="h2">${title}</h2><button class="icon-btn" data-close aria-label="Cerrar">${icon('x')}</button></div><div class="db">${body}</div>${foot ? `<div class="df">${foot}</div>` : ''}`;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
  d.showModal();
  return d;
}
// Links para que el dirigente (u otra persona) apruebe desde el celular sin entrar a ACM.
async function shareDialog() {
  const pid = state.project.id;
  const list = async () => {
    const L = await api(`/api/projects/${pid}/shares`);
    return L.length ? L.map((l) => `<div class="sh-row" data-id="${l.id}">
      <div><b>${esc(l.label || (l.can === 'revisar' ? 'Para aprobar' : 'Solo mirar'))}</b>
        <span class="small muted">${l.can === 'revisar' ? 'Aprueba o pide cambios' : 'Solo mira'}${l.calendar ? ' · ve el calendario' : ''}${l.report ? ' · ve el informe' : ''}${l.has_code ? ' · con código' : ''}${l.expires_at ? ` · vence ${fmtDay(l.expires_at)}` : ''}${l.last_seen_at ? ` · lo abrieron ${fmtDay(l.last_seen_at)}` : ' · todavía no lo abrieron'}</span></div>
      <button class="btn sm" data-copy="${esc(location.origin + l.path)}">${icon('link', 14)} Copiar</button><button class="btn sm danger" data-revoke="${l.id}">Desactivar</button></div>`).join('') : '<p class="small muted">Todavía no hay links.</p>';
  };
  const d = openDialog('Compartir para aprobar', `
    <form id="sh-form" class="sh-form">
      <p class="small muted">La persona abre el link en el navegador, sin cuenta: ve los recortes que esperan y, si querés, lo que viene en el calendario. Desde el link nunca se publica ni se programa nada.</p>
      <label class="field">Para quién <input class="input" name="label" maxlength="80" placeholder="Por ejemplo: Juan (candidato)"></label>
      <div class="field">Puede <div class="seg" role="group"><button type="button" aria-pressed="true" data-can="revisar">Aprobar o pedir cambios</button><button type="button" aria-pressed="false" data-can="ver">Solo mirar</button></div></div>
      <label class="small"><input type="checkbox" name="calendar" checked> Que vea el calendario de lo que viene</label>
      <label class="small"><input type="checkbox" name="report"> Que vea el informe: lo publicado en los últimos 30 días, las vistas y lo que mejor anduvo</label>
      <div class="grid2"><label class="field">Código (opcional) <input class="input" name="code" minlength="6" maxlength="40" autocomplete="off" placeholder="Sin código (mínimo 6)"></label>
      <label class="field">Vence <select class="input" name="days"><option value="7">En 7 días</option><option value="30" selected>En 30 días</option><option value="0">Nunca</option></select></label></div>
      <button class="btn primary">Crear link</button>
    </form>
    <h3 class="h2" style="margin-top:18px">Links activos</h3><div id="sh-list"><p class="small muted">Cargando…</p></div>`);
  const refresh = async () => { d.querySelector('#sh-list').innerHTML = await list(); };
  let can = 'revisar';
  d.querySelectorAll('[data-can]').forEach((b) => b.addEventListener('click', () => { can = b.dataset.can; d.querySelectorAll('[data-can]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
  d.querySelector('#sh-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const l = await api(`/api/projects/${pid}/shares`, { method: 'POST', body: { label: f.label.value.trim(), can, calendar: f.calendar.checked, report: f.report.checked, code: f.code.value.trim(), days: Number(f.days.value) } });
      const url = location.origin + l.path;
      try { await navigator.clipboard.writeText(url); toast('Link creado y copiado'); } catch { toast('Link creado'); }
      f.reset(); await refresh();
    } catch (err) { fail(err); }
  });
  d.addEventListener('click', async (e) => {
    const c = e.target.closest('[data-copy]'), r = e.target.closest('[data-revoke]');
    if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); toast('Link copiado'); } catch { toast(c.dataset.copy); } }
    if (r && await confirmBox('Desactivar link', 'Quien lo tenga ya no va a poder abrirlo.', 'Desactivar')) { await api(`/api/shares/${r.dataset.revoke}`, { method: 'DELETE' }); refresh(); }
  });
  refresh();
}
// Suscripción .ics: el calendario del proyecto en Google Calendar, Apple o Outlook (se actualiza solo, cada hora más o menos).
async function icsDialog(nuevo) {
  const pid = state.project.id;
  let r;
  try { r = await api(`/api/projects/${pid}/ics`, { method: 'POST', body: { nuevo: !!nuevo } }); } catch (err) { return fail(err); }
  const url = location.origin + r.path;
  const d = openDialog('Sincronizar con tu calendario', `
    <p class="muted small">Con este link las publicaciones de «${esc(state.project.name)}» aparecen en tu calendario y se actualizan solas (Google Calendar las relee cada algunas horas). Cualquiera con el link puede verlas: no lo compartas.</p>
    <div class="row" style="margin:12px 0"><input class="input" readonly value="${esc(url)}" style="flex:1" aria-label="Link del calendario"><button class="btn" data-copy-ics>${icon('link', 14)} Copiar</button></div>
    <ul class="small muted" style="padding-left:18px;display:grid;gap:4px">
      <li><b>Google Calendar</b>: Otros calendarios → + → Desde URL → pegar el link.</li>
      <li><b>iPhone</b>: Ajustes → Calendario → Cuentas → Añadir cuenta → Otra → Añadir calendario suscrito.</li>
      <li><b>Outlook</b>: Agregar calendario → Suscribirse desde la Web.</li>
    </ul>`, `<button class="btn danger" data-ics-off>Desactivar link</button><button class="btn" data-ics-new>Cambiar link</button><button class="btn primary" data-close>Listo</button>`);
  d.querySelector('[data-copy-ics]').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Link copiado'); } catch { d.querySelector('input').select(); } };
  d.querySelector('[data-ics-new]').onclick = async () => { if (await confirmBox('Cambiar link', 'El link anterior deja de andar: hay que volver a agregar el nuevo en el calendario.', 'Cambiar')) { d.close(); icsDialog(true); } };
  d.querySelector('[data-ics-off]').onclick = async () => { if (await confirmBox('Desactivar link', 'El calendario deja de recibir las publicaciones.', 'Desactivar')) { await api(`/api/projects/${pid}/ics`, { method: 'DELETE' }); d.close(); toast('Link desactivado'); } };
}
// Correr un día entero (por ejemplo, se suspende un acto): todas las que se pueden mover van a otra fecha con la misma hora.
function moveDayDialog(day) {
  const L = state.posts.filter((x) => x.scheduled_at.startsWith(day) && movable(x));
  const today = ymd(new Date());
  const d = openDialog(`Mover el ${fmtDay(day + ' 12:00')}`, `
    <p class="muted small">Se mueven las ${L.length} publicaciones que todavía no salieron, cada una con su misma hora. Si alguna no puede ir ese día, no se mueve ninguna y te digo por qué.</p>
    <ul class="small" style="padding-left:18px;margin:10px 0">${L.map((x) => `<li><b>${fmtTime(x.scheduled_at)}</b> · ${esc(x.reel_title)} · ${NETS[x.network].name}</li>`).join('')}</ul>
    <label class="field">Al día <input class="input" type="date" name="to" min="${today}" value="${ymd(new Date(pdate(day + ' 12:00').getTime() + 864e5))}"></label>`,
    `<button class="btn" data-close>Cancelar</button><button class="btn primary" data-go>Mover</button>`);
  d.querySelector('[data-go]').onclick = async (e) => {
    const to = d.querySelector('[name=to]').value;
    e.target.disabled = true;
    try {
      const r = await api(`/api/projects/${state.project.id}/posts/move-day`, { method: 'POST', body: { from: day, to } });
      for (const m of r.moved) { const p = state.posts.find((x) => x.id === m.id); if (p) p.scheduled_at = m.to; }
      d.close(); render();
      toast(`${r.moved.length} publicaciones movidas al ${fmtDay(to + ' 12:00')}`, false, { label: 'Deshacer', fn: async () => {
        try { for (const m of r.moved) await api(`/api/posts/${m.id}`, { method: 'PUT', body: { scheduled_at: m.from } }); await loadProject(state.project.id); render(); toast('Volvieron a su día'); } catch (err) { fail(err); }
      } });
    } catch (err) { e.target.disabled = false; fail(err); }
  };
}
// ---------- buscador global (⌘K / Ctrl+K) ----------
function paletteOpen() {
  if ($('dialog.pal')) return;
  const d = document.createElement('dialog'); d.className = 'pal';
  d.innerHTML = `<div class="pal-in">${icon('search', 18)}<input id="pal-q" placeholder="Buscar proyectos, videos o cuentas… o ir a una pestaña" autocomplete="off" aria-label="Buscar"><kbd>Esc</kbd></div><div class="pal-res" id="pal-res" role="listbox"></div>`;
  document.body.append(d); d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.showModal();
  const input = d.querySelector('#pal-q'), box = d.querySelector('#pal-res');
  let items = [], sel = 0, seq = 0;
  const p = state.project && location.hash.startsWith(`#/p/${state.project.id}`) ? state.project : null;
  const goTo = p ? TABS.map(([k, l]) => ({ g: `Ir a · ${p.name}`, t: l, href: `#/p/${p.id}/${k}` })) : [];
  const draw = () => {
    box.innerHTML = items.length ? items.map((it, i) => `${i === 0 || items[i - 1].g !== it.g ? `<p class="pal-g">${esc(it.g)}</p>` : ''}<a class="pal-it ${i === sel ? 'on' : ''}" href="${esc(it.href)}" role="option" data-i="${i}"><b>${esc(it.t)}</b>${it.s ? `<span class="small muted">${esc(it.s)}</span>` : ''}</a>`).join('') : `<p class="small muted pal-g">${input.value.trim().length < 2 ? 'Escribí al menos 2 letras' : 'Nada encontrado'}</p>`;
    box.querySelector('.pal-it.on')?.scrollIntoView({ block: 'nearest' });
  };
  const search = async () => {
    const q = input.value.trim(), my = ++seq;
    const local = goTo.filter((it) => !q || it.t.toLowerCase().includes(q.toLowerCase()));
    if (q.length < 2) { items = local; sel = 0; draw(); return; }
    let r; try { r = await api(`/api/search?q=${encodeURIComponent(q)}`); } catch { r = { projects: [], reels: [], accounts: [] }; }
    if (my !== seq) return;
    items = [...local,
      ...r.projects.map((x) => ({ g: 'Proyectos', t: x.name, s: [x.role, x.org].filter(Boolean).join(' · '), href: `#/p/${x.id}` })),
      ...r.reels.map((x) => ({ g: 'Videos', t: x.title, s: `${x.project}${x.kind === 'crudo' ? ' · crudo' : ''}`, href: `#/p/${x.project_id}/reel/${x.id}` })),
      ...r.accounts.map((x) => ({ g: 'Cuentas', t: x.connected_as || at(x.handle), s: `${NETS[x.network]?.name || x.network} · ${x.project}`, href: `#/p/${x.project_id}/cuentas` }))];
    sel = 0; draw();
  };
  input.addEventListener('input', search);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); draw(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); draw(); }
    else if (e.key === 'Enter' && items[sel]) { e.preventDefault(); location.hash = items[sel].href.slice(1); d.close(); }
  });
  box.addEventListener('click', () => setTimeout(() => d.close(), 0));
  search(); input.focus();
}
// pestañas: muestra la activa y marca con un degradé el lado donde quedan más
function tabsFit() {
  for (const n of $$('.tabs')) {
    const a = $('a.active', n); if (a && (a.offsetLeft < n.scrollLeft || a.offsetLeft + a.offsetWidth > n.scrollLeft + n.clientWidth)) n.scrollLeft = a.offsetLeft - 24;
    const mark = () => { n.classList.toggle('more-l', n.scrollLeft > 4); n.classList.toggle('more-r', n.scrollLeft + n.clientWidth < n.scrollWidth - 4); };
    if (!n.dataset.fit) { n.dataset.fit = '1'; n.addEventListener('scroll', mark, { passive: true }); }
    mark();
  }
}
let tabsQ = false;
new MutationObserver(() => { if (!tabsQ) { tabsQ = true; requestAnimationFrame(() => { tabsQ = false; tabsFit(); }); } }).observe(document.body, { childList: true, subtree: true });
addEventListener('resize', () => tabsFit());
document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && state.authed && !isContent()) { e.preventDefault(); paletteOpen(); } });
// «Conectar con Facebook»: Facebook Login for Business con el SDK de Meta (se carga recién al tocar el botón).
// El diálogo devuelve un código; el servidor lo canjea por sincro-wa. Si se autorizaron varias páginas o cuentas, se elige y se repite.
let fbLoading = null;
function fbSdk(appId) {
  return (fbLoading ??= new Promise((resolve, reject) => {
    window.fbAsyncInit = () => { window.FB.init({ appId, autoLogAppEvents: false, xfbml: false, version: 'v23.0' }); resolve(window.FB); };
    const s = document.createElement('script');
    s.src = 'https://connect.facebook.net/es_LA/sdk.js'; s.async = true; s.defer = true; s.crossOrigin = 'anonymous';
    s.onerror = () => { fbLoading = null; reject(new Error('No se pudo abrir Facebook. Revisá que el navegador no lo bloquee y probá de nuevo.')); };
    document.body.append(s);
  }));
}
async function fbCode(configId) {
  const fb = await fbSdk(state.oauth.meta.appId);
  return new Promise((resolve, reject) => fb.login((r) => (r?.authResponse?.code ? resolve(r.authResponse.code) : reject(Object.assign(new Error('Se cerró la ventana de Facebook sin conectar.'), { cancelled: true }))),
    { config_id: configId, response_type: 'code', override_default_response_type: true }));
}
function chooseBox(title, text, options) {
  return new Promise((res) => {
    const d = openDialog(title, `<p class="muted">${esc(text)}</p><div class="stack" style="display:grid;gap:8px;margin-top:12px">${options.map((o, i) => `<button class="btn" data-pick="${i}" style="justify-content:flex-start">${esc(o.label)}${o.sub ? ` <span class="small muted">${esc(o.sub)}</span>` : ''}</button>`).join('')}</div>`, '<button class="btn" data-close>Cancelar</button>');
    d.querySelectorAll('[data-pick]').forEach((b) => { b.onclick = () => { res(options[Number(b.dataset.pick)]); d.close(); }; });
    d.addEventListener('close', () => res(null));
  });
}
// abre Facebook, manda el código y, si hay que elegir, pregunta y vuelve a abrir (cada código sirve una sola vez)
async function fbConnect(configId, url, pickKey) {
  let pick;
  for (let i = 0; i < 2; i++) {
    const code = await fbCode(configId);
    try { return await api(url, { method: 'POST', body: { code, ...(pick ? { [pickKey]: pick } : {}) } }); }
    catch (e) {
      if (e.status !== 409 || !e.data?.choose || pick) throw e;
      const opts = e.data.options.map((o) => ({ id: o.id, label: o.nombre || o.id, sub: e.data.choose === 'pagina' ? (o.instagram ? '@' + o.instagram : 'sin Instagram') : [o.id, o.moneda].filter(Boolean).join(' · ') }));
      const c = await chooseBox(e.data.choose === 'pagina' ? 'Elegí la página' : 'Elegí la cuenta publicitaria', e.data.error + ' Facebook se abre una vez más para confirmar.', opts);
      if (!c) throw Object.assign(new Error('Conexión cancelada.'), { cancelled: true });
      pick = c.id;
    }
  }
}
function confirmBox(title, text, okLabel = 'Borrar') {
  return new Promise((res) => {
    const d = openDialog(title, `<p class="muted">${text}</p>`, `<button class="btn" data-close>Cancelar</button><button class="btn danger" data-ok>${okLabel}</button>`);
    d.querySelector('[data-ok]').onclick = () => { res(true); d.close(); };
    d.addEventListener('close', () => res(false));
  });
}

// pide un texto (p. ej. una clave): devuelve lo escrito, o null si cancela
function promptBox(title, text, okLabel = 'Aceptar', { type = 'text' } = {}) {
  return new Promise((res) => {
    let hecho = false;
    const d = openDialog(title, `<p class="muted">${text}</p><input class="input" data-in type="${type === 'password' ? 'password' : 'text'}" autocomplete="off">`, `<button class="btn" data-close>Cancelar</button><button class="btn accent" data-ok>${okLabel}</button>`);
    const inp = d.querySelector('[data-in]'), ok = () => { hecho = true; res(inp.value); d.close(); };
    d.querySelector('[data-ok]').onclick = ok;
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    d.addEventListener('close', () => { if (!hecho) res(null); });
    setTimeout(() => inp.focus(), 0);
  });
}

// los interruptores de pauta viajan como un solo campo JSON; al cambiar el tipo vuelven a su valor por defecto (en política, TikTok apagado)
function projectFormData(form) {
  const fd = new FormData(form);
  fd.set('ads_networks', JSON.stringify(Object.fromEntries(['meta', 'youtube', 'tiktok'].map((k) => [k, !!form.querySelector(`[name=ads_${k}]`)?.checked]))));
  for (const k of ['meta', 'youtube', 'tiktok']) fd.delete(`ads_${k}`);
  const wk = ['target_reach_per_usd', 'impressions_per_usd', 'completion', 'engagement'];
  if (wk.some((k) => form.querySelector(`[name=w_${k}]`))) fd.set('score_weights', JSON.stringify(Object.fromEntries(wk.map((k) => [k, Number(form.querySelector(`[name=w_${k}]`)?.value) || 0]))));
  for (const k of wk) fd.delete(`w_${k}`);
  return fd;
}
function wireKindDefaults(form) {
  form.querySelector('[name=kind]')?.addEventListener('change', (e) => { const t = form.querySelector('[name=ads_tiktok]'); if (t) t.checked = e.target.value !== 'politica'; });
}
function newProjectDialog() {
  const d = openDialog('Nuevo proyecto', projectForm());
  wireKindDefaults(d.querySelector('form'));
  d.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try { const p = await api('/api/projects', { method: 'POST', body: projectFormData(e.target) }); d.close(); toast('Proyecto creado'); location.hash = `#/p/${p.id}/cuentas`; } catch (err) { fail(err); }
  });
}
function addAccountDialog() {
  const d = openDialog('Agregar cuenta', `<p class="muted small" style="margin-bottom:14px">Elegí la red. El nombre de la cuenta lo trae la conexión.</p>
    <div class="net-pick">${Object.entries(NETS).map(([k, n]) => `<button type="button" data-net="${k}">${netBadge(k)}<span>${n.name}</span></button>`).join('')}</div>`);
  d.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-net]'); if (!b) return;
    try { const acc = await api(`/api/projects/${state.project.id}/accounts`, { method: 'POST', body: { network: b.dataset.net } }); d.close(); await render(); connectPanel(acc); }
    catch (err) { fail(err); }
  });
}

// ---------- conexión de una cuenta (como las integraciones de Efaysto) ----------
const SYSTEM_USERS = { label: 'Abrir Usuarios del sistema', url: 'https://business.facebook.com/settings/system-users' };
const META_PERMS = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts', 'instagram_basic', 'instagram_content_publish', 'instagram_manage_comments', 'read_insights', 'instagram_manage_insights', 'business_management'];
const FIELD_DEF = {
  pageId: { label: 'ID de la Página de Facebook' },
  pageAccessToken: { label: 'Token de la Página', secret: true },
  instagramBusinessId: { label: 'ID de Instagram', hint: 'opcional, se completa solo al probar' },
  clientKey: { label: 'Client key' },
  clientSecret: { label: 'Client secret', secret: true },
  accessToken: { label: 'Token de acceso', secret: true },
  refreshToken: { label: 'Token de renovación', secret: true },
  clientId: { label: 'ID de cliente de OAuth' },
};
const CONNECT_STEPS = {
  instagram: [
    { title: 'Pasá Instagram a cuenta Profesional y vinculala a una Página', body: ['La cuenta tiene que ser Profesional (Empresa o Creador) y estar vinculada a una Página de Facebook.', 'En Meta Business Suite entrá a Configuración, después Cuentas de Instagram, y conectá la cuenta. Si la cuenta es de otra persona, que te dé acceso como socio desde su Business.'], links: [{ label: 'Abrir Meta Business Suite', url: 'https://business.facebook.com/latest/settings/instagram_accounts' }] },
    { title: 'Generá el token de la Página', body: ['En Configuración del negocio entrá a Usuarios, después Usuarios del sistema. Creá uno con rol Administrador (o usá el que ya tenés) y asignale la Página y la cuenta de Instagram.', 'Tocá «Generar token» con estos permisos. Ese token no vence.'], links: [SYSTEM_USERS], chips: META_PERMS, fields: ['pageAccessToken'] },
    { title: 'Copiá el ID de la Página', body: ['Está en la Página, en Información, sección Transparencia. También en Business Suite, Configuración, Páginas.', 'El ID de Instagram se completa solo cuando probás la conexión.'], fields: ['pageId', 'instagramBusinessId'] },
    { title: 'Probá la conexión', body: ['Guardá y probá. ACM le pregunta a Meta a qué cuenta entra y trae el usuario y los seguidores reales.'], test: true },
  ],
  facebook: [
    { title: 'Tené acceso a la Página', body: ['La Página tiene que estar en tu Business de Meta, propia o compartida como socio.'], links: [{ label: 'Abrir Páginas del negocio', url: 'https://business.facebook.com/settings/pages' }] },
    { title: 'Generá el token de la Página', body: ['En Usuarios del sistema asignale la Página al usuario y tocá «Generar token» con estos permisos. Ese token no vence.'], links: [SYSTEM_USERS], chips: META_PERMS.filter((p) => !p.startsWith('instagram')), fields: ['pageAccessToken'] },
    { title: 'Copiá el ID de la Página', body: ['Está en la Página, en Información, sección Transparencia.'], fields: ['pageId'] },
    { title: 'Probá la conexión', body: ['Guardá y probá. ACM trae el nombre de la Página y sus seguidores.'], test: true },
  ],
  tiktok: [
    { title: 'Creá la app en TikTok for Developers', body: ['Entrá a developers.tiktok.com, creá una app y agregale los productos Login Kit, Content Posting API (Direct Post y Upload) y Display API.', 'Pedí los permisos que siguen. Hasta que TikTok apruebe la app, lo que se publica sale como privado.'], links: [{ label: 'Abrir TikTok for Developers', url: 'https://developers.tiktok.com/apps/' }], chips: ['user.info.basic', 'user.info.profile', 'user.info.stats', 'video.publish', 'video.upload', 'video.list'] },
    { title: 'Copiá las claves de la app', body: ['En la app, en Credenciales, copiá el Client key y el Client secret.'], fields: ['clientKey', 'clientSecret'] },
    { title: 'Autorizá la cuenta y pegá los tokens', body: ['Con la cuenta de TikTok abierta, autorizá la app (Login Kit). TikTok devuelve un token de acceso (dura 24 horas) y uno de renovación (dura un año).', 'Con los dos, ACM renueva el de acceso solo.'], fields: ['accessToken', 'refreshToken'] },
    { title: 'Probá la conexión', body: ['Guardá y probá. ACM trae el usuario y los seguidores.'], note: 'TikTok no acepta pauta política: en esta red el alcance es solo orgánico.', test: true },
  ],
  youtube: [
    { title: 'Creá el proyecto en Google Cloud', body: ['En console.cloud.google.com creá un proyecto y activá la API «YouTube Data API v3».'], links: [{ label: 'Abrir la API de YouTube', url: 'https://console.cloud.google.com/apis/library/youtube.googleapis.com' }] },
    { title: 'Creá el cliente de OAuth', body: ['En Credenciales creá un «ID de cliente de OAuth» de tipo Aplicación web. Agregá https://developers.google.com/oauthplayground como URI de redireccionamiento.', 'Copiá el ID de cliente y el secreto.'], links: [{ label: 'Abrir Credenciales', url: 'https://console.cloud.google.com/apis/credentials' }], fields: ['clientId', 'clientSecret'] },
    { title: 'Autorizá el canal y sacá el token de renovación', body: ['En OAuth Playground, en la rueda de configuración, marcá «Use your own OAuth credentials» y pegá el ID y el secreto.', 'Autorizá estos permisos con la cuenta de Google del canal y canjeá el código: copiá el «Refresh token».'], links: [{ label: 'Abrir OAuth Playground', url: 'https://developers.google.com/oauthplayground' }], chips: ['youtube.upload', 'youtube.readonly'], fields: ['refreshToken'] },
    { title: 'Probá la conexión', body: ['Guardá y probá. ACM trae el canal y sus suscriptores.'], test: true },
  ],
};

// ---------- Cuentas a mano (sin ninguna conexión): alta y carga de lo que se subió desde el celular ----------
function manualNuevaDialog() {
  const d = openDialog('Agregar cuenta a mano', `<form class="form" id="mn-form">
    <p class="small muted">No se conecta a ninguna app: ACM no publica ni lee nada de esta cuenta. Se sube desde el celular y los números se cargan acá.</p>
    <label class="field">Red<select class="input" name="network">${Object.entries(NETS).map(([k, n]) => `<option value="${k}">${n.name}</option>`).join('')}</select></label>
    <label class="field">Cuenta<input class="input" name="handle" required maxlength="80" placeholder="@usuario"></label>
    <label class="field">Seguidores hoy<input class="input" name="followers" type="number" min="0" placeholder="3500"></label>
    <div class="row" style="justify-content:flex-end"><button class="btn primary">Agregar</button></div></form>`);
  $('#mn-form', d).addEventListener('submit', async (e) => {
    e.preventDefault(); const f = new FormData(e.target);
    try { await api(`/api/projects/${state.project.id}/accounts`, { method: 'POST', body: { network: f.get('network'), handle: f.get('handle'), followers: f.get('followers'), manual: true } }); d.close(); toast('Cuenta agregada: cargale los videos que subas'); render(); }
    catch (err) { fail(err); }
  });
}
async function manualDatosDialog(id) {
  let x;
  try { x = await api(`/api/accounts/${id}/manual`); } catch (err) { fail(err); return; }
  const a = x.account, ahora = new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
  const num = (n, v) => `<input class="input sm" type="number" min="0" name="${n}" value="${v ?? ''}" aria-label="${n}">`;
  const filas = x.posts.length ? `<div class="table-wrap"><table class="list"><thead><tr><th>Video</th><th>Subido</th><th class="r">Vistas</th><th class="r">Me gusta</th><th class="r">Coment.</th><th class="r">Compart.</th><th></th></tr></thead><tbody>
    ${x.posts.map((p) => `<tr data-pid="${p.id}"><td>${p.external_url ? `<a href="${esc(p.external_url)}" target="_blank" rel="noopener noreferrer">${esc(p.title)}</a>` : esc(p.title)}</td><td class="small muted">${esc(String(p.published_at).slice(0, 16))}</td>
      <td class="r">${num('views', p.views)}</td><td class="r">${num('likes', p.likes)}</td><td class="r">${num('comments', p.comments)}</td><td class="r">${num('shares', p.shares)}</td>
      <td class="r"><button class="btn sm" data-mp="${p.id}">Guardar</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="small muted">Todavía no cargaste ningún video.</p>';
  const d = openDialog(`${esc(NETS[a.network].name)} · ${esc(a.connected_as || '@' + a.handle)} (a mano)`, `
    <form class="form" id="mf-seg"><div class="row"><label class="field" style="flex:1">Seguidores hoy<input class="input" name="followers" type="number" min="0" value="${a.followers || ''}"></label><button class="btn sm">Guardar seguidores</button></div></form>
    <h3 class="h3" style="margin-top:14px">Videos subidos</h3>${filas}
    <h3 class="h3" style="margin-top:14px">Cargar un video que se subió</h3>
    ${x.libres.length ? `<form class="form" id="mf-new">
      <label class="field">Cuál de los videos de ACM<select class="input" name="reel_id" required>${x.libres.map((r) => `<option value="${r.id}">${esc(r.title)}</option>`).join('')}</select></label>
      <div class="two"><label class="field">Cuándo se subió<input class="input" type="datetime-local" name="published_at" value="${ahora}" required></label><label class="field">Link de la publicación<input class="input" name="url" placeholder="https://www.instagram.com/reel/…"></label></div>
      <div class="two"><label class="field">Vistas${num('views')}</label><label class="field">Me gusta${num('likes')}</label></div>
      <div class="two"><label class="field">Comentarios${num('comments')}</label><label class="field">Compartidos${num('shares')}</label></div>
      <div class="row" style="justify-content:flex-end"><button class="btn primary">Cargar</button></div></form>` : '<p class="small muted">No hay videos aprobados libres para esta red: aprobá más en Para aprobar.</p>'}`);
  const recargar = () => { d.close(); manualDatosDialog(id); };
  $('#mf-seg', d).addEventListener('submit', async (e) => { e.preventDefault(); try { await api(`/api/accounts/${id}`, { method: 'PUT', body: { followers: new FormData(e.target).get('followers') } }); toast('Seguidores guardados'); render(); } catch (err) { fail(err); } });
  $('#mf-new', d)?.addEventListener('submit', async (e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); try { await api(`/api/accounts/${id}/manual`, { method: 'POST', body: { ...f, published_at: String(f.published_at).replace('T', ' ') } }); toast('Video cargado'); recargar(); } catch (err) { fail(err); } });
  d.querySelectorAll('[data-mp]').forEach((b) => b.addEventListener('click', async () => {
    const tr = b.closest('tr'), body = Object.fromEntries(['views', 'likes', 'comments', 'shares'].map((k) => [k, $(`[name=${k}]`, tr).value]));
    try { await api(`/api/posts/${b.dataset.mp}/manual`, { method: 'POST', body }); toast('Números guardados'); } catch (err) { fail(err); }
  }));
}
function connectPanel(acc) {
  const steps = CONNECT_STEPS[acc.network];
  let a = acc, active = 0, busy = '';
  const values = {}, shown = new Set();
  const host = document.createElement('div');
  host.className = 'cp-host';
  document.body.append(host);
  const close = () => { host.remove(); document.removeEventListener('keydown', onKey); render(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  const fieldDone = (k) => (a.fields[k]?.set || a.fields[k]?.value || values[k]);
  const stepDone = (i) => steps[i].test ? a.status === 'conectada' : steps[i].fields ? steps[i].fields.filter((k) => k !== 'instagramBusinessId').every(fieldDone) : i < active || a.status === 'conectada';
  const dirty = () => Object.values(values).some((v) => v !== undefined);
  // conectar con un clic: TikTok y YouTube (la red vuelve a ACM) e Instagram y Facebook (diálogo de Meta), si el servidor tiene la app cargada
  const ONE = { tiktok: 'Conectar con TikTok', youtube: 'Conectar con Google', instagram: 'Conectar con Facebook', facebook: 'Conectar con Facebook' };
  const isMeta = ['instagram', 'facebook'].includes(a.network);
  const ready = () => isMeta ? !!state.oauth?.meta?.pages : !!state.oauth?.[a.network];
  const quick = () => !ONE[a.network] || !ready() ? '' : isMeta ? `<div class="cp-quick">
    <div><b>${a.status === 'conectada' ? 'Volver a conectar' : 'La forma rápida'}</b><p class="small muted">Se abre Facebook, elegís la página${a.network === 'instagram' ? ' que tiene vinculado el Instagram' : ''} y queda conectada. No hace falta copiar nada.</p></div>
    <button class="btn net-btn facebook" data-cp="meta" ${busy ? 'disabled' : ''}><span class="net-ico">${NETS.facebook.svg}</span> ${busy === 'meta' ? 'Conectando…' : ONE[a.network]}</button></div>
    <p class="small muted cp-or">o seguí los pasos para conectarla a mano</p>` : `<div class="cp-quick">
    <div><b>${a.status === 'conectada' ? 'Volver a conectar' : 'La forma rápida'}</b><p class="small muted">Te lleva a ${a.network === 'tiktok' ? 'TikTok' : 'Google'}, autorizás con la cuenta${a.network === 'youtube' ? ' dueña del canal' : ''} y volvés acá conectado. No hace falta copiar nada.</p></div>
    <button class="btn net-btn ${a.network}" data-cp="oauth" ${busy ? 'disabled' : ''}><span class="net-ico">${NETS[a.network].svg}</span> ${busy === 'oauth' ? 'Abriendo…' : ONE[a.network]}</button></div>
    <p class="small muted cp-or">o seguí los pasos para conectarla a mano</p>`;
  if (state.oauth === undefined) api('/api/oauth').then((o) => { state.oauth = o; draw(); }).catch(() => { state.oauth = null; });

  const draw = () => {
    const s = steps[active];
    const banner = busy === 'probar' ? '' : a.status === 'conectada' ? `<p class="banner ok">Conectada como <b>${esc(a.connected_as)}</b>.</p>` : a.status === 'error' && a.last_error ? `<p class="banner err"><b>La última prueba falló.</b> ${esc(a.last_error)}</p>` : '';
    host.innerHTML = `<div class="cp-scrim" data-cp="close"></div>
    <aside class="cp" role="dialog" aria-modal="true" aria-label="Conectar ${esc(accName(a))}">
      <header class="cp-h">${netBadge(a.network)}<div class="t"><h2 class="h2">${a.connected_as ? esc(a.connected_as) : 'Conectar cuenta de ' + NETS[a.network].name}</h2><p class="small muted">${NETS[a.network].name}</p></div><button class="btn sm ghost" data-cp="close">Cerrar</button></header>
      <div class="cp-body">${banner}
        ${quick()}
        <div class="cp-cols">
          <ol class="cp-steps">${steps.map((st, i) => `<li class="${i === active ? 'on' : ''} ${stepDone(i) && i !== active ? 'done' : ''}"><button data-cp="go" data-i="${i}"><span class="dot">${stepDone(i) && i !== active ? icon('check', 14) : i + 1}</span><span class="st">${esc(st.title)}</span></button></li>`).join('')}</ol>
          <section class="cp-detail">
            <p class="small muted">Paso ${active + 1} de ${steps.length}</p>
            <h3>${esc(s.title)}</h3>
            <div class="cp-content">
              ${s.body.map((p) => `<p>${esc(p)}</p>`).join('')}
              ${s.chips ? `<ul class="cp-chips">${s.chips.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
              ${s.links ? `<div class="row">${s.links.map((l) => `<a class="btn sm" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join('')}</div>` : ''}
              ${(s.fields || []).map((k) => { const f = FIELD_DEF[k], cur = a.fields[k] || {}; return `<label class="field">${esc(f.label)}${f.hint ? ` <span class="hint">(${esc(f.hint)})</span>` : ''}
                <span class="row"><input class="input ${f.secret && !shown.has(k) ? 'masked' : ''}" data-k="${k}" autocomplete="off" spellcheck="false" value="${esc(values[k] ?? (f.secret ? '' : cur.value || ''))}" placeholder="${f.secret && cur.set ? 'Guardado · pegá uno nuevo para cambiarlo' : ''}">
                ${f.secret ? `<button type="button" class="btn sm" data-cp="show" data-k="${k}">${shown.has(k) ? 'Ocultar' : 'Mostrar'}</button>` : ''}</span></label>`; }).join('')}
              ${s.note ? `<p class="cp-note">${esc(s.note)}</p>` : ''}
              ${s.test ? `<div class="row"><button class="btn primary" data-cp="test" ${busy ? 'disabled' : ''}>${busy === 'probar' ? '<span class="spin"></span> Probando…' : 'Probar conexión'}</button>${a.status === 'conectada' ? `<span class="res-ok">Conectada como ${esc(a.connected_as)} · ${fmt(a.followers)} seguidores</span>` : ''}</div>
                ${a.status === 'error' && a.last_error ? `<p class="banner err" style="margin:0">${esc(a.last_error)}</p>` : ''}` : ''}
            </div>
            <div class="cp-nav"><button class="btn sm" data-cp="go" data-i="${active - 1}" ${active === 0 ? 'disabled' : ''}>Anterior</button><button class="btn sm primary" data-cp="go" data-i="${active + 1}" ${active === steps.length - 1 ? 'disabled' : ''}>Siguiente paso</button></div>
          </section>
        </div>
      </div>
      <footer class="cp-f"><button class="btn danger" data-cp="disconnect" ${busy || !(a.connected_as || Object.values(a.fields).some((f) => f.set || f.value)) ? 'disabled' : ''}>Desconectar</button><span class="spacer"></span>
        <button class="btn" data-cp="save" ${busy || !dirty() ? 'disabled' : ''}>${busy === 'guardar' ? 'Guardando…' : 'Guardar'}</button>
        <button class="btn primary" data-cp="test" ${busy ? 'disabled' : ''}>${busy === 'probar' ? 'Probando…' : 'Probar conexión'}</button></footer>
    </aside>`;
  };
  const payload = () => Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined));
  host.addEventListener('input', (e) => {
    const k = e.target.dataset.k; if (!k) return;
    values[k] = e.target.value;
    const save = host.querySelector('[data-cp=save]'); if (save) save.disabled = false;
  });
  host.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-cp]'); if (!b || b.disabled) return;
    const act = b.dataset.cp;
    if (act === 'close') return close();
    if (act === 'go') { active = Math.max(0, Math.min(steps.length - 1, Number(b.dataset.i))); return draw(); }
    if (act === 'show') { const k = b.dataset.k; shown.has(k) ? shown.delete(k) : shown.add(k); return draw(); }
    try {
      if (act === 'oauth') { busy = 'oauth'; draw(); const r = await api(`/api/accounts/${a.id}/oauth`, { method: 'POST' }); location.href = r.url; return; }
      if (act === 'meta') {
        busy = 'meta'; draw();
        try { a = await fbConnect(state.oauth.meta.pages, `/api/accounts/${a.id}/meta`, 'pageId'); active = steps.length - 1; toast(`Conectada como ${a.connected_as}`); }
        catch (err) { if (!err.cancelled) throw err; toast(err.message); }
      }
      if (act === 'save') { busy = 'guardar'; draw(); a = await api(`/api/accounts/${a.id}/connection`, { method: 'PUT', body: payload() }); for (const k in values) delete values[k]; toast('Datos guardados'); }
      if (act === 'test') {
        busy = 'probar'; active = steps.length - 1; draw();
        a = await api(`/api/accounts/${a.id}/test`, { method: 'POST', body: payload() });
        for (const k in values) delete values[k];
        toast(a.status === 'conectada' ? `Conectada como ${a.connected_as}` : 'La prueba falló', a.status !== 'conectada');
      }
      if (act === 'disconnect') {
        busy = 'x';
        if (await confirmBox('Desconectar cuenta', 'Se borran los datos de conexión guardados. La cuenta y sus publicaciones quedan.', 'Desconectar')) { a = await api(`/api/accounts/${a.id}/connection`, { method: 'DELETE' }); active = 0; toast('Cuenta desconectada'); }
      }
    } catch (err) { fail(err); }
    busy = ''; draw();
  });
  draw();
}

function distributeDialog(reel) {
  const A = state.accounts.filter((a) => a.status !== 'pausada');
  // redes donde el reel ya está: quedan cerradas (el mismo video en dos cuentas de una red las hace bloquear)
  const ya = Object.fromEntries(state.posts.filter((x) => x.reel_id === reel.id).map((x) => [x.network, state.accounts.find((a) => a.id === x.account_id)]));
  const first = {}; A.forEach((a) => { if (!ya[a.network] && a.status === 'conectada' && !first[a.network]) first[a.network] = a.id; });
  const start = new Date(); start.setDate(start.getDate() + (start.getHours() >= 18 ? 1 : 0)); start.setHours(19, 0, 0, 0);
  const d = openDialog('Repartir video', `<form class="form" id="dist-form">
    <p class="muted small">«${esc(reel.title)}» sale en <b>una cuenta por red</b>, con horarios separados. El mismo video en dos cuentas de la misma red hace que la red las bloquee: para más cuentas, subí otra edición del crudo.</p>
    <div class="row"><b class="small">Cuentas</b><span class="spacer"></span><button type="button" class="btn sm ghost" data-none>Ninguna</button></div>
    <div class="acc-pick">${A.map((a) => ya[a.network] ? `<label class="off"><input type="checkbox" disabled>${netBadge(a.network)}${esc(accName(a))}<span class="spacer"></span><span class="small muted">${ya[a.network].id === a.id ? 'ya está acá' : `ya está en ${esc(accName(ya[a.network]))}`}</span></label>`
      : `<label><input type="checkbox" name="acc" value="${a.id}" data-net="${a.network}" ${first[a.network] === a.id ? 'checked' : ''}>${netBadge(a.network)}${esc(accName(a))}<span class="spacer"></span><span class="small muted">${ACC_STATUS[a.status]}</span></label>`).join('') || '<p class="small muted">No hay cuentas activas.</p>'}</div>
    ${A.some((a) => a.network === 'tiktok') ? `<div class="tt-dist" hidden><b class="small">TikTok</b>${ttForm(null)}</div>` : ''}
    ${A.some((a) => a.status !== 'conectada') ? '<p class="hint" style="margin-top:-6px">Las cuentas sin conectar no vienen tildadas: si las elegís, conectalas antes de la hora o esa publicación falla.</p>' : ''}
    <label class="field">Texto de la publicación<textarea class="textarea" name="caption" rows="3" placeholder="El texto que acompaña al video, con sus #hashtags">${esc(reel.caption || '')}</textarea><span class="hint">Se guarda en el video y sale igual en todas las cuentas${reel.hashtags ? `, con ${esc(reel.hashtags)} al final` : ''}</span></label>
    <div class="two"><label class="field">Primera publicación<input class="input" type="datetime-local" name="start" value="${localInput(start)}" ${state.project.propaganda_until ? `max="${state.project.propaganda_until}T23:59"` : ''} required></label>
    <label class="field">Separación entre cuentas<select class="select" name="gap"><option value="20">20 minutos</option><option value="45" selected>45 minutos</option><option value="90">1 h 30</option><option value="180">3 horas</option><option value="1440">1 día</option></select></label></div>
    <div class="row"><span class="spacer"></span><button class="btn" type="button" data-close>Cancelar</button><button class="btn accent" type="submit">Programar</button></div>
  </form>`);
  d.classList.add('roomy');
  const f = d.querySelector('form');
  const ttBox = d.querySelector('.tt-dist');
  const ttIds = new Set(A.filter((a) => a.network === 'tiktok').map((a) => a.id));
  // sin TikTok elegido, la privacidad (obligatoria) no puede trabar «Programar»: oculta deja de ser required
  const ttShow = () => { if (!ttBox) return; ttBox.hidden = !$$('[name=acc]:checked', f).some((c) => ttIds.has(Number(c.value)));
    const borrador = $('[data-tt=mode][value=borrador]', ttBox)?.checked; // en borrador la privacidad se elige en la app de TikTok
    $$('[data-tt=privacy]', ttBox).forEach((e) => { e.required = !ttBox.hidden && !borrador; }); };
  if (ttBox) { ttWire(ttBox); f.addEventListener('change', ttShow); ttShow(); }
  // al tildar una cuenta se destilda la otra de la misma red
  f.addEventListener('change', (e) => { const c = e.target; if (c.name === 'acc' && c.checked) $$(`[name=acc][data-net="${c.dataset.net}"]`, f).forEach((o) => { if (o !== c) o.checked = false; }); });
  d.querySelector('[data-none]').onclick = () => { $$('[name=acc]', f).forEach((c) => (c.checked = false)); ttShow?.(); };
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ids = $$('[name=acc]:checked', f).map((c) => Number(c.value));
    if (!ids.length) return toast('Elegí al menos una cuenta', true);
    const ttOpts = ids.some((i) => ttIds.has(i)) ? ttRead(ttBox) : undefined;
    if (ttOpts === null) return;
    // mezcla el orden para que las cuentas no salgan siempre en la misma secuencia
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const t0 = new Date(f.start.value), gap = Number(f.gap.value);
    const lim = state.project.propaganda_until;
    const items = ids.map((id, i) => { const t = new Date(t0.getTime() + i * gap * 6e4); return { reel_id: reel.id, account_id: id, scheduled_at: localInput(t).replace('T', ' '), ...(ttIds.has(id) ? { options: ttOpts } : {}) }; });
    if (lim && items.some((x) => x.scheduled_at.slice(0, 10) > lim)) return toast(`Algunas publicaciones caen después del ${fmtShort(lim)}, la fecha máxima de propaganda. Empezá antes o separalas menos.`, true);
    try { if (f.caption.value !== (reel.caption || '')) await api(`/api/reels/${reel.id}`, { method: 'PUT', body: { caption: f.caption.value } });
      await api(`/api/projects/${state.project.id}/posts`, { method: 'POST', body: items }); d.close(); toast(`Programado en ${items.length} ${items.length === 1 ? 'cuenta' : 'cuentas'}`); render(); } catch (err) { fail(err); }
  });
}

// ---------- subida de reels ----------
// duración y medidas que lee el navegador: con R2 el servidor no ve el archivo
const videoMeta = (f) => new Promise((ok) => { const v = document.createElement('video'); const u = URL.createObjectURL(f); const end = (m) => { URL.revokeObjectURL(u); ok(m); };
  v.preload = 'metadata'; v.onloadedmetadata = () => end({ duration: v.duration, width: v.videoWidth, height: v.videoHeight }); v.onerror = () => end({}); setTimeout(() => end({}), 8000); v.src = u; });
async function uploadToR2(files) {
  const kind = state.upKind || 'crudo', pid = state.project.id;
  state.uploads = files; render();
  try {
    const links = await api(`/api/projects/${pid}/reels/uploads`, { method: 'POST', body: { files: files.map((f) => ({ name: f.name, size: f.size, type: f.type || 'video/mp4' })) } });
    const total = files.reduce((a, f) => a + f.size, 0), sent = files.map(() => 0);
    const bar = () => { const b = $('#up-bar'); if (b) b.style.width = (sent.reduce((a, x) => a + x, 0) / total * 100) + '%'; };
    const putOne = (f, l, i) => new Promise((ok, ko) => { const x = new XMLHttpRequest(); x.open('PUT', l.url); x.setRequestHeader('Content-Type', f.type || 'video/mp4');
      x.upload.onprogress = (e) => { sent[i] = e.loaded; bar(); }; x.onload = () => (x.status < 300 ? ok() : ko(new Error(`«${f.name}» no se pudo subir (${x.status})`))); x.onerror = () => ko(new Error(`Se cortó la subida de «${f.name}»`)); x.send(f); });
    // de a 3 a la vez: más rápido sin saturar la conexión
    const metas = await Promise.all(files.map(videoMeta));
    for (let i = 0; i < files.length; i += 3) await Promise.all(files.slice(i, i + 3).map((f, k) => putOne(f, links[i + k], i + k)));
    await api(`/api/projects/${pid}/reels/complete`, { method: 'POST', body: { kind, etiqueta: kind === 'crudo' ? state.upEtiqueta || '' : '', descripcion: kind === 'crudo' ? state.upDescripcion || '' : '', buscar: kind === 'crudo' ? state.upBuscar || '' : '', publico: kind === 'crudo' ? state.upPublico || '' : '', items: files.map((f, i) => ({ key: links[i].key, name: f.name, ...metas[i] })) } });
    toast(`${files.length} ${kind === 'crudo' ? (files.length === 1 ? 'crudo subido' : 'crudos subidos') : (files.length === 1 ? 'video listo subido' : 'videos listos subidos')}`);
  } catch (err) { falloSubida(err); }
  state.uploads = []; render();
}
// Antes de subir crudos: dónde se grabó, para qué público, de qué es y qué buscar (todo opcional: suman, no traban)
function crudoDatos(files) {
  return new Promise((resolve) => {
    const usados = [...new Set((state.reels || []).map((r) => r.etiqueta).filter(Boolean))].slice(0, 20), P = state.project?.publicos || [];
    const n = files.length, d = openDialog(n === 1 ? 'Antes de subir el video' : `Antes de subir los ${n} videos`, `<form class="form cr-ask" id="cr-ask">
      <p class="small muted">Todas las preguntas son opcionales: si las completás, el editor hace mejores recortes.</p>
      <label class="field"><span class="cr-lbl">¿Dónde se grabó?</span><input class="input" name="etiqueta" maxlength="30" placeholder="Barrio o lugar, ej.: Beccar" autocomplete="off" list="barrios-ask" value="${esc(state.upEtiqueta || '')}"><span class="hint">Sale como etiqueta en el video.</span></label>
      <datalist id="barrios-ask">${usados.map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
      ${P.length ? `<div class="field"><span class="cr-lbl">¿Para qué público es?</span><div class="cr-pubs">${[['', 'Cualquiera'], ...P.map((x) => [x.clave, x.nombre])].map(([k, l]) => `<label class="aj-net"><input type="radio" name="publico" value="${esc(k)}" ${(state.upPublico || '') === k ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div><span class="hint">El editor prioriza recortes para ese público.</span></div>` : ''}
      <label class="field"><span class="cr-lbl">¿De qué es el video?</span><input class="input" name="descripcion" maxlength="200" placeholder="Caminando por Beccar, saludando vecinos" autocomplete="off" value="${esc(state.upDescripcion || '')}"><span class="hint">Con una línea alcanza.</span></label>
      <label class="field"><span class="cr-lbl">¿Qué buscamos adentro?</span><textarea class="input" name="buscar" rows="3" maxlength="300" placeholder="Cuando saluda a la señora del kiosco; si habla de las veredas">${esc(state.upBuscar || '')}</textarea><span class="hint">El editor mira el video y trata de encontrarlo.</span></label>
      <div class="row cr-ask-b"><button type="button" class="btn" data-skip>Subir sin completar</button><button class="btn primary" type="submit">Subir</button></div></form>`);
    let done = false; const fin = (v) => { if (!done) { done = true; resolve(v); } d.close(); };
    d.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); const f = e.target; fin({ etiqueta: f.etiqueta.value.trim(), publico: f.publico?.value || '', descripcion: f.descripcion.value.trim(), buscar: f.buscar.value.trim() }); });
    d.querySelector('[data-skip]').addEventListener('click', () => fin({ etiqueta: '', publico: '', descripcion: '', buscar: '' }));
    d.addEventListener('close', () => { if (!done) { done = true; resolve(null); } }); // cerrar = no subir
    setTimeout(() => d.querySelector('[name=etiqueta]')?.focus(), 50);
  });
}
async function uploadReels(files) {
  files = [...files].filter((f) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name));
  if (!files.length) return toast('Elegí archivos de video', true);
  if ((state.upKind || 'crudo') === 'crudo') { const x = await crudoDatos(files); if (!x) return; state.upEtiqueta = x.etiqueta; state.upPublico = x.publico; state.upDescripcion = x.descripcion; state.upBuscar = x.buscar; }
  files = [...files].filter((f) => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name));
  if (!files.length) return toast('Elegí archivos de video', true);
  const max = state.storage?.max || 1024 ** 3;
  const big = files.find((f) => f.size > max); if (big) return toast(`«${big.name}» pesa más de ${Math.round(max / 1024 ** 3)} GB`, true);
  if (state.storage?.r2) return uploadToR2(files);
  return uploadEnPartes(files);
}
// Una subida que falla se muestra en una ventana (un cartel que se va solo pasa desapercibido mientras se espera)
function falloSubida(err) {
  const d = openDialog('No se pudo subir', `<p>${esc(err?.message || 'Algo falló')}</p><p class="small muted">No quedó nada a medias: probá de nuevo. Si se repite, avisá con este mensaje.</p>`, '<button class="btn primary" data-close>Entendido</button>');
  return d;
}
// Sin R2: cada video viaja en partes de 8 MB (el proxy corta los pedidos largos); cada parte se reintenta y la subida sigue desde lo recibido
async function uploadEnPartes(files) {
  const kind = state.upKind || 'crudo', pid = state.project.id, PARTE = 8 * 1024 * 1024;
  const total = files.reduce((a, f) => a + f.size, 0); let hecho = 0;
  const bar = (n) => { const b = $('#up-bar'); if (b) b.style.width = ((hecho + n) / total * 100) + '%'; };
  const putParte = (id, desde, blob) => new Promise((ok, ko) => { const x = new XMLHttpRequest(); x.open('PUT', `/api/projects/${pid}/reels/partes/${id}?desde=${desde}`); x.setRequestHeader('Content-Type', 'application/octet-stream');
    x.upload.onprogress = (e) => bar(desde + e.loaded); x.timeout = 10 * 60e3;
    x.onload = () => { let j = {}; try { j = JSON.parse(x.responseText); } catch {} if (x.status < 300) ok(j.recibido); else if (x.status === 409 && Number.isFinite(j.recibido)) ok(j.recibido); else ko(Object.assign(new Error(j.error || `El servidor respondió ${x.status}`), { definitivo: x.status === 404 || x.status === 400 })); };
    x.onerror = () => ko(new Error('Se cortó la conexión')); x.ontimeout = () => ko(new Error('La conexión está muy lenta')); x.send(blob); });
  state.uploads = files; render();
  try {
    const ids = [];
    for (const f of files) {
      const { id } = await api(`/api/projects/${pid}/reels/partes`, { method: 'POST', body: { name: f.name, size: f.size } });
      let desde = 0, fallas = 0;
      while (desde < f.size) {
        try { desde = await putParte(id, desde, f.slice(desde, Math.min(desde + PARTE, f.size))); fallas = 0; }
        catch (e) { if (e.definitivo || ++fallas > 5) throw new Error(`«${f.name}»: ${e.message}`); await new Promise((r) => setTimeout(r, 2000 * fallas)); }
      }
      hecho += f.size; ids.push(id);
    }
    const body = { ids, kind }; if (kind === 'crudo') Object.assign(body, { etiqueta: state.upEtiqueta || '', publico: state.upPublico || '', descripcion: state.upDescripcion || '', buscar: state.upBuscar || '' });
    await api(`/api/projects/${pid}/reels/partes/fin`, { method: 'POST', body });
    toast(`${files.length} ${kind === 'crudo' ? (files.length === 1 ? 'crudo subido' : 'crudos subidos') : (files.length === 1 ? 'video listo subido' : 'videos listos subidos')}`);
  } catch (err) { falloSubida(err); }
  state.uploads = []; render();
}

// ---------- eventos ----------

// ---------- «El editor está trabajando»: franja + sondeo liviano ----------
const ED_PASOS = [['transcribiendo', 'Transcribir'], ['mirando', 'Mirar'], ['buscando_momentos', 'Elegir momentos'], ['editando', 'Editar'], ['revisando', 'Revisar']];
const ED_FINAL = ['listo', 'sin_momentos', 'error'];
const edActivo = (r) => !!r && !!r.status && !ED_FINAL.includes(r.status);
const edCrudos = () => (state.reels || []).filter((r) => r.kind === 'crudo' && !r.archived_at && edActivo(r));
function hace(s) {
  const t = Date.parse(String(s || '').replace(' ', 'T') + 'Z'); if (!t) return '';
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  return m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`;
}
// Gero (24/11) pidió sacar la franja: el estado ya se ve en la tarjeta del crudo y se actualiza sola; queda el sondeo y el aviso al terminar
const FRANJA_EDITOR = false;
function edBand() {
  const L = edCrudos(); if (!FRANJA_EDITOR || !L.length) return '';
  return `<section class="ed-band" aria-live="polite">${L.map((r) => {
    const i = ED_PASOS.findIndex(([k]) => k === r.status), nombre = esc(r.descripcion || r.title || 'Crudo');
    const t = !isContent() ? `<a href="#/p/${state.project.id}/reel/${r.id}">«${nombre}»</a>` : `«${nombre}»`;
    const det = r.status_detail ? ` ${esc(r.status_detail)}` : '', cuando = hace(r.status_at);
    return `<div class="ed-row" data-ed="${r.id}"><span class="ed-pulse" aria-hidden="true"></span>
      <div class="ed-txt"><b>El editor está trabajando</b> · ${t} · <span class="ed-st">${esc(CRUDO_ESTADO[r.status] || 'En el editor')}${det}</span>${cuando ? ` · <span class="muted">${cuando}</span>` : ''}</div>
      <ol class="ed-steps">${ED_PASOS.map(([k, l], j) => `<li class="${j < i ? 'done' : j === i ? 'on' : ''}">${l}</li>`).join('')}</ol></div>`;
  }).join('')}</section>`;
}
function edPintar() {
  const b = $('#ed-band'); if (b) { const h = edBand(); if (b.innerHTML !== h) b.innerHTML = h; }
  // chips de las tarjetas y del detalle, en el lugar
  for (const r of state.reels || []) {
    if (r.kind !== 'crudo') continue;
    const txt = (CRUDO_ESTADO[r.status] || 'En el editor') + (edActivo(r) && r.status_detail ? ` · ${r.status_detail}` : '');
    document.querySelectorAll(`[data-st="${r.id}"], [data-st-d="${r.id}"]`).forEach((c) => {
      if (c.textContent !== (c.hasAttribute('data-st-d') ? CRUDO_ESTADO[r.status] || 'En el editor' : txt)) c.textContent = c.hasAttribute('data-st-d') ? CRUDO_ESTADO[r.status] || 'En el editor' : txt;
      c.classList.toggle('ed-live', edActivo(r)); c.classList.toggle('s-error', r.status === 'error'); c.classList.toggle('nodot', r.status !== 'error');
      if (r.status_detail) c.title = r.status_detail; else c.removeAttribute('title');
    });
    const d = document.querySelector(`[data-st-det="${r.id}"]`); if (d) { d.textContent = r.status_detail || ''; d.hidden = !r.status_detail; }
  }
}
let edTimer = null, edBusy = false;
async function edTick() {
  if (edBusy || document.visibilityState !== 'visible' || !state.authed || !state.project || route().view !== 'project' || !edCrudos().length) return;
  edBusy = true;
  const pid = state.project.id;
  try {
    const L = await api(`/api/projects/${pid}/editor-estado`);
    if (!state.project || state.project.id !== pid) return;
    const fin = [];
    for (const x of L) {
      const r = state.reels.find((y) => y.id === x.id); if (!r) continue;
      const antes = edActivo(r);
      Object.assign(r, { status: x.status, status_detail: x.status_detail, status_at: x.status_at });
      if (antes && ED_FINAL.includes(x.status)) fin.push(x);
    }
    edPintar();
    if (fin.length) await edTerminaron(fin, pid);
  } catch (e) { /* sin red: se reintenta en el próximo ciclo */ } finally { edBusy = false; }
}
async function edTerminaron(fin, pid) {
  const aprueba = !isContent() || isEditor();
  try {
    const [p, R] = await Promise.all([api(`/api/projects/${pid}`), api(`/api/projects/${pid}/reels`)]);
    if (state.project?.id !== pid) return;
    state.project = p; state.reels = R; aplicarNombres();
  } catch {}
  for (const x of fin) {
    const nom = `«${x.title}»`;
    if (x.status === 'listo') toast(`Ediciones listas de ${nom}: ${aprueba ? `${x.pendientes} para aprobar` : nTxt(x.ediciones, 'edición', 'ediciones')}`, false, { label: 'Ver', fn: () => { const h = aprueba ? `#/p/${pid}/aprobar` : isContent() ? `#/p/${pid}/crudos` : `#/p/${pid}/reel/${x.id}`; if (location.hash === h) render(); else location.hash = h; } });
    else if (x.status === 'sin_momentos') toast(`El editor no encontró momentos para editar en ${nom}${x.status_detail ? `: ${x.status_detail}` : ''}`);
    else toast(`El editor no pudo con ${nom}${x.status_detail ? `: ${x.status_detail}` : ''}`, true);
  }
  // contadores: Para aprobar (pestaña y barra lateral), Subir crudos, tarjetas
  const n = state.project.review_pending || 0;
  document.querySelectorAll(`.tabs a[href$="/aprobar"] .count, .side a[href="#/p/${pid}"] .count`).forEach((c) => { c.textContent = n; });
  for (const x of fin) { const r = state.reels.find((y) => y.id === x.id), c = document.querySelector(`.cd[data-id="${x.id}"]`); if (r && c && !selOn()) { const t = document.createElement('div'); t.innerHTML = crudoCard(r); c.replaceWith(t.firstElementChild); } }
  edPintar();
}
function edArrancar() {
  if (!edTimer) { edTimer = setInterval(edTick, 8000); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') edTick(); }); }
}

function afterRender(r) {
  edArrancar(r);
  if (r.view === 'project' && r.tab === 'comentarios') {
    $('#ar-form').addEventListener('submit', async (e) => {
      e.preventDefault(); const f = e.target, b = f.querySelector('button[type=submit]'); b.disabled = true;
      try { await api(`/api/projects/${state.project.id}/autoreplies`, { method: 'POST', body: { keyword: f.keyword.value, dm: f.dm.value, public_reply: f.public_reply.value } }); toast('Regla agregada, apagada: activala cuando quieras'); render(); }
      catch (err) { b.disabled = false; fail(err); }
    });
    $$('[data-act="ar-toggle"]').forEach((i) => i.addEventListener('change', async () => {
      try { await api(`/api/autoreplies/${Number(i.closest('[data-arid]').dataset.arid)}`, { method: 'PUT', body: { active: i.checked } }); toast(i.checked ? 'Regla activa' : 'Regla apagada'); }
      catch (err) { i.checked = !i.checked; fail(err); }
    }));
  }
  if (r.view === 'project' && r.tab === 'investigacion') {
    knLoad();
    if (ASK.pid !== state.project.id) Object.assign(ASK, { pid: state.project.id, turns: [] });
    askDraw(); $('#ask-form')?.addEventListener('submit', askSend);
    $('#kn-form').addEventListener('submit', (e) => { e.preventDefault(); K.q = e.target.q.value.trim(); knLoad(); });
  }
  const rf = $('#reel-form');
  if (rf) {
    reelPreview(rf); rf.addEventListener('input', () => { reelPreview(rf); $('#rf-state').textContent = 'Sin guardar'; });
    rf.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = { title: rf.title.value.trim(), caption: rf.caption.value, hashtags: rf.hashtags.value };
      if (!rf.kind.disabled) body.kind = rf.kind.value;
      if (rf.source_id) body.source_id = rf.source_id.value || null;
      try { await api(`/api/reels/${rf.dataset.id}`, { method: 'PUT', body }); toast('Video guardado'); render(); } catch (err) { fail(err); }
    });
  }
  const ct = $('#cg-total');
  if (ct) { ct.addEventListener('change', () => { (async () => { try { state.project.pauta = await api(`/api/projects/${state.project.id}/pauta`, { method: 'PUT', body: { ...(state.project.pauta || {}), budget: Number(ct.value) || 0 } }); render(); } catch (e) { fail(e); } })(); }); }
  state.lastView = viewKey();
  document.querySelectorAll('.perf [data-count]').forEach((el) => { const end = Number(el.dataset.count) || 0, t0 = performance.now(); if (matchMedia('(prefers-reduced-motion: reduce)').matches || !end) return; const st = (t) => { const k = Math.min(1, (t - t0) / 800), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(Math.round(end * e)); if (k < 1) requestAnimationFrame(st); }; requestAnimationFrame(st); });
  $('main.page.enter')?.querySelectorAll(':scope > *, :scope > * > .card, :scope > * > section').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 8)));
  wireCalDrag();
  wireLista();
  const drop = $('#drop');
  if (drop) {
    $('#reel-input').addEventListener('change', (e) => uploadReels(e.target.files));
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', (e) => uploadReels(e.dataTransfer.files));
  }
  $$('.sw-custom input').forEach((inp) => inp.addEventListener('input', () => {
    const box = inp.closest('[data-swatches]'), lab = inp.closest('.sw-custom'); box.querySelector('input[type=hidden]').value = inp.value;
    box.querySelectorAll('.sw').forEach((b) => b.setAttribute('aria-pressed', String(b === lab))); lab.style.setProperty('--c', inp.value); swatchChanged(box);
  }));
  $('#foto-dir')?.addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const fd = new FormData(); fd.append('foto', f);
    try { await api(`/api/projects/${state.project.id}/foto-dirigente`, { method: 'PUT', body: fd }); toast('Foto guardada'); await loadProject(state.project.id); render(); } catch (err) { fail(err); }
  });
  $('#project-form [name=photo]')?.addEventListener('change', (e) => { const f = e.target.files[0]; if (f) $('#aj-av').innerHTML = `<img src="${URL.createObjectURL(f)}" alt="">`; });
  if ($('#aj-drive') && state.me?.role === 'general') api(`/api/projects/${state.project.id}/drive`).then((d) => {
    const h = $('#aj-drive'); if (!h) return;
    h.textContent = !d.listo ? 'Falta cargar en el servidor la cuenta de servicio de Google (ACM_DRIVE_SA).'
      : `Compartí la carpeta como lector con ${d.email}. Los videos (no las fotos) entran como crudos cada 5 minutos, sin mandarse al editor.${d.carpeta ? ` Traídos: ${d.importados}.` : ''}${d.errores.length ? ` Con error: ${d.errores.map((e) => `${e.nombre} (${e.error})`).join('; ')}.` : ''}`;
    const e2 = $('#aj-drive-ed');
    if (e2 && d.carpeta_editados) e2.textContent += ` Traídos: ${d.editados}.${d.editados_errores.length ? ` Con error: ${d.editados_errores.map((e) => `${e.nombre} (${e.error})`).join('; ')}.` : ''}`;
  }).catch(() => {});
  const pf = $('#project-form');
  if (pf && r.view === 'project') wireKindDefaults(pf);
  if (pf && r.view === 'project') pf.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = projectFormData(pf); if (!fd.get('photo')?.size) fd.delete('photo');
    try { await api(`/api/projects/${state.project.id}`, { method: 'PUT', body: fd }); toast('Guardado'); render(); } catch (err) { fail(err); }
  });
  const pd = $('#pad-drop');
  if (pd) {
    const send = async (f) => {
      if (!f) return;
      const fd = new FormData(); fd.append('file', f);
      pd.classList.add('over'); pd.querySelector('b').textContent = 'Leyendo el padrón…';
      try { const r = await api(`/api/projects/${state.project.id}/padron`, { method: 'POST', body: fd }); toast(`Padrón cargado: ${fmt(r.padron)} ${gente()}, ${fmt(r.padron_contacts)} contactables`); if (!r.columns.phone && !r.columns.email) toast('No encontré columnas de teléfono ni de mail', true); }
      catch (err) { fail(err); }
      render();
    };
    $('#pad-input').addEventListener('change', (e) => send(e.target.files[0]));
    ['dragenter', 'dragover'].forEach((ev) => pd.addEventListener(ev, (e) => { e.preventDefault(); pd.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => pd.addEventListener(ev, (e) => { e.preventDefault(); pd.classList.remove('over'); }));
    pd.addEventListener('drop', (e) => send(e.dataTransfer.files[0]));
  }
  const pform = $('#pauta-form');
  if (pform) {
    let timer;
    const read = () => ({ budget: Number(pform.querySelector('[name=budget]').value) || 0, start_date: pform.querySelector('[name=start_date]').value, end_date: pform.querySelector('[name=end_date]').value });
    const update = () => {
      const pa = read();
      const c = pautaCalc(state.project, pa);
      $('#pauta-out').innerHTML = pautaOut(state.project, c); $('#pauta-tabla').innerHTML = pautaTabla(state.project, c); $('#pauta-datos').innerHTML = pautaDatos(state.project, c);
      clearTimeout(timer); timer = setTimeout(() => api(`/api/projects/${state.project.id}/pauta`, { method: 'PUT', body: pa }).then((x) => (state.project.pauta = x)).catch(fail), 500);
    };
    pform.addEventListener('input', update);
  }
}

document.addEventListener('click', (e) => {
  const g = e.target.closest('[data-act=ld-go]'); if (!g || state.authed) return;
  e.preventDefault(); document.getElementById(g.dataset.to)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act=pw-toggle]'); if (!b) return;
  const i = $('#pw'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; b.textContent = show ? 'Ocultar' : 'Ver';
});
document.addEventListener('submit', async (e) => {
  if (e.target.id !== 'login-form') return;
  e.preventDefault();
  try { await api('/api/login', { method: 'POST', body: { email: $('#em').value, password: $('#pw').value } }); const s = await api('/api/session'); state.authed = s.ok; state.me = s.user; if (location.hash === '#/entrar') history.replaceState(null, '', location.pathname); render(); }
  catch (err) { $('#login-err').textContent = err.message; }
});

document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = Number(el.closest('[data-id]')?.dataset.id);
  if (el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  try {
    switch (act) {
      case 'menu': $('.side').classList.toggle('open'); $('.scrim').classList.toggle('open'); break;
      case 'logout': await api('/api/logout', { method: 'POST' }); state.authed = false; state.me = null; location.hash = ''; render(); break;
      case 'new-project': newProjectDialog(); break;
      case 'user-new': userDialog(); break;
      case 'swatch': {
        const box = el.closest('[data-swatches]'); box.querySelector('input[type=hidden]').value = el.dataset.v;
        box.querySelectorAll('.sw').forEach((b) => b.setAttribute('aria-pressed', String(b === el))); swatchChanged(box); break; }
      case 'foto-dir-del': await api(`/api/projects/${state.project.id}/foto-dirigente`, { method: 'DELETE' }); toast('Foto quitada'); await loadProject(state.project.id); render(); break;
      case 'portada-voto': {
        const box = el.closest('.ap-portada'), id = Number(box.dataset.id), nuevo = el.getAttribute('aria-pressed') === 'true' ? null : el.dataset.v;
        await api(`/api/reels/${id}/portada`, { method: 'POST', body: { voto: nuevo } });
        $$('button[data-act=portada-voto]', box).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === nuevo)));
        const r = [...(state.review?.clips || []), ...(state.review?.rehaciendo || []), ...(state.review?.recent || [])].flatMap((c) => c.reels).find((x) => x.id === id); if (r) r.portada_voto = nuevo || '';
        const re = state.reels?.find((x) => x.id === id); if (re) re.portada_voto = nuevo || '';
        break; }
      case 'aj-review': case 'aj-largo': {
        const seg = el.closest('.seg'); seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
        (act === 'aj-review' ? el.closest('.field').querySelector('[name=review_mode]') : $('#marca-largo')).value = el.dataset.v; break; }
      case 'marca-save': {
        const ac = $('#marca-card [name=acento]').value, lg = $('#marca-largo').value; const tx = $('#marca-card [name=texto]').value, fu = $('#marca-card [name=fuente]').value; const marca = { ...(ac ? { acento: ac } : {}), ...(tx ? { texto: tx } : {}), ...(fu ? { fuente: fu } : {}), ...(lg ? { largo_max_s: Number(lg) } : {}) };
        await api(`/api/projects/${state.project.id}`, { method: 'PUT', body: { marca } }); toast('Marca guardada'); render(); break; }
      case 'pub-add': if ($$('#pub-list .pub-row').length >= 6) { toast('Hasta 6 públicos', true); break; } $('#pub-list').insertAdjacentHTML('beforeend', pubRow()); break;
      case 'pub-del': el.closest('.pub-row').remove(); break;
      case 'pub-save': {
        const publicos = $$('#pub-list .pub-row').map((r) => ({ nombre: $('[data-pub=nombre]', r).value.trim(), descripcion: $('[data-pub=descripcion]', r).value.trim(), tipo: $('[data-pub=tipo]', r).value, estilo: Object.fromEntries($$('.pub-dim', r).map((g) => [g.dataset.dim, $$('input:checked', g).map((i) => i.value)])) })).filter((x) => x.nombre);
        await api(`/api/projects/${state.project.id}`, { method: 'PUT', body: { publicos } }); toast('Públicos guardados'); render(); break; }
      case 'user-edit': userDialog(state.users.find((u) => u.id === Number(el.closest('[data-uid]').dataset.uid))); break;
      case 'user-del': { const u = state.users.find((x) => x.id === Number(el.closest('[data-uid]').dataset.uid)); if (await confirmBox('Borrar usuario', `${esc(u.name)} ya no va a poder entrar a ACM.`)) { await api(`/api/users/${u.id}`, { method: 'DELETE' }); toast('Usuario borrado'); render(); } break; }
      case 'new-account': addAccountDialog(); break;
      case 'add-net': { const acc = await api(`/api/projects/${state.project.id}/accounts`, { method: 'POST', body: { network: el.dataset.net } }); await render(); connectPanel(acc); break; }
      case 'add-manual': manualNuevaDialog(); break;
      case 'manual-account': manualDatosDialog(id); break;
      case 'add-net-prueba': { const acc = await api(`/api/projects/${state.project.id}/accounts`, { method: 'POST', body: { network: el.dataset.net, aislada: true } }); await render(); connectPanel(acc); break; }
      case 'cal-prev': case 'cal-next': case 'cal-today': {
        if (state.calMode === 'semana') {
          const t = new Date(); t.setHours(0, 0, 0, 0); t.setDate(t.getDate() - ((t.getDay() + 6) % 7));
          const w = new Date(state.calWeek || t); if (act !== 'cal-today') w.setDate(w.getDate() + (act === 'cal-next' ? 7 : -7));
          state.calWeek = act === 'cal-today' ? t : w;
          state.calMonth = new Date(state.calWeek.getFullYear(), state.calWeek.getMonth(), 1);
        } else {
          const m = state.calMonth || new Date();
          state.calMonth = act === 'cal-today' ? new Date(new Date().getFullYear(), new Date().getMonth(), 1) : new Date(m.getFullYear(), m.getMonth() + (act === 'cal-next' ? 1 : -1), 1);
        }
        render(); break; }
      case 'cal-mode': state.calMode = el.dataset.k; try { localStorage.setItem('acm.calMode', state.calMode); } catch {} render(); break;
      case 'open-post': postDialog([Number(el.dataset.pid)]); break;
      case 'share-open': shareDialog(); break;
      case 'ics-open': icsDialog(); break;
      case 'grid-acc': state.gridAccount = id; render(); break;
      case 'watch-run': { el.disabled = true; el.textContent = 'Releyendo…'; try { const r = await api('/api/watch/run', { method: 'POST' }); toast(r.refreshed ? `Releídas ${r.refreshed} cuentas${r.alerts ? ` · ${r.alerts} ${r.alerts === 1 ? 'aviso' : 'avisos'} de algo que explota` : ''}${r.errors.length ? ` · ${r.errors.length} con error` : ''}` : (r.errors[0] || 'No hay cuentas para releer: hace falta una cuenta de Instagram conectada en el proyecto'), !r.refreshed); knLoad(); } catch (err) { fail(err); } el.disabled = false; break; }
      case 'pin': { e.preventDefault(); const pid = Number(el.dataset.pin); const P = pins(); const next = P.includes(pid) ? P.filter((x) => x !== pid) : [...P, pid]; try { localStorage.setItem('acm.pins', JSON.stringify(next)); } catch {} render(); break; }
      case 'palette': paletteOpen(); break;
      case 'perf-days': state.perfDays = Number(el.dataset.k); render(); break;
      case 'move-day': moveDayDialog(el.dataset.day); break;
      case 'camp-new': campDialog(); break;
      case 'up-kind': state.upKind = el.dataset.k; render(); break;
      case 'ver-cel': { // el video a pantalla completa pero vertical, como en el celular (la pantalla completa del navegador lo deja acostado en la compu)
        document.querySelectorAll('video').forEach((v) => v.pause());
        const d = document.createElement('dialog'); d.className = 'cel-dlg';
        // encima, lo que pone la app de reels (genérico, sin marca de ninguna red): botones a la derecha y cuenta + texto abajo, para ver qué tapa
        const P = state.project || {}, cuenta = String(P.name || 'cuenta').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
        // íconos como los de Instagram (SVG propios, sin dependencias)
        const IG = {
          home: '<path d="M9.005 16.545a2.997 2.997 0 0 1 2.997-2.997A2.997 2.997 0 0 1 15 16.545V22h7V11.543L12 2 2 11.543V22h7.005Z" fill="currentColor" stroke="currentColor" stroke-linejoin="round"/>',
          search: '<path d="M19 10.5A8.5 8.5 0 1 1 10.5 2a8.5 8.5 0 0 1 8.5 8.5Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16.511 16.511 22 22" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2"/>',
          plus: '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 8v8M8 12h8" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2"/>',
          reels: '<rect x="2.5" y="2.5" width="19" height="19" rx="5.3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2.5 7.5h19M8 2.5l2.8 5M13.5 2.5l3 5" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2"/><path d="M9.8 17.3a.9.9 0 0 1-.45-.79v-4.1a.9.9 0 0 1 1.36-.79l3.55 2.05a.9.9 0 0 1 0 1.58l-3.55 2.05a.9.9 0 0 1-.91 0Z" fill="currentColor"/>',
          heart: '<path d="M16.792 3.904A4.989 4.989 0 0 1 21.5 9.122c0 3.072-2.652 4.959-5.197 7.222-2.512 2.243-3.865 3.469-4.303 3.652-.295-.218-1.24-1.014-4.28-3.652C5.151 14.081 2.5 12.194 2.5 9.122a4.989 4.989 0 0 1 4.708-5.218 4.21 4.21 0 0 1 3.675 1.941c.84 1.175.98 1.763 1.12 1.763s.278-.588 1.11-1.766a4.17 4.17 0 0 1 3.679-1.938Z" fill="none" stroke="currentColor" stroke-width="2"/>',
          chat: '<path d="M20.656 17.008a9.993 9.993 0 1 0-3.59 3.615L22 22Z" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"/>',
          send: '<path d="M22 3 9.218 10.083" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"/><path d="M11.698 20.334 22 3.001H2l7.218 7.083 2.48 10.25Z" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"/>',
          dots: '<circle cx="12" cy="5" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="19" r="1.7" fill="currentColor"/>',
          camera: '<path d="M7 4h2l1-1.5h4L15 4h2a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4Z" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="2"/>',
          note: '<path d="M9 18V5.5l10-2V16M9 18a2.6 2.6 0 1 1-5.2 0A2.6 2.6 0 0 1 9 18Zm10-2a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0Z" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="2"/>',
        };
        const ig = (k, sz) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" aria-hidden="true">${IG[k]}</svg>`;
        const avt = (cls) => `<span class="${cls}">${P.photo ? `<img src="/media/${esc(P.photo)}" alt="">` : esc((P.name || '?').slice(0, 1).toUpperCase())}</span>`;
        const btn = (k, n) => `<span class="cel-b">${ig(k, k === 'dots' ? 26 : 28)}<small>${n || ''}</small></span>`;
        d.innerHTML = `<button class="icon-btn cel-close" data-close aria-label="Cerrar">${icon('x')}</button><div class="cel-frame"><div class="cel-scr">
          <div class="cel-vid">
            <video src="${esc(el.dataset.src)}" autoplay loop playsinline></video>
            <div class="cel-ui" aria-hidden="true">
              <div class="cel-top"><div class="cel-sb"><b>9:41</b><i class="cel-isl"></i><span class="ph-sig"><i></i><i></i><i></i><b></b></span></div>
                <div class="cel-hd"><b>Reels</b>${ig('camera', 26)}</div></div>
              <div class="cel-side">${btn('heart', '1.284')}${btn('chat', '96')}${btn('send', '412')}${btn('dots', '')}<span class="cel-disc">${P.photo ? `<img src="/media/${esc(P.photo)}" alt="">` : ''}</span></div>
              <div class="cel-foot"><div class="cel-acc">${avt('cel-av')}<b>${esc(cuenta)}</b><span class="cel-follow">Seguir</span></div>
                <p class="cel-cap">${esc(el.dataset.cap || '')}</p><span class="cel-mus">${ig('note', 13)} Audio original</span></div>
              <div class="cel-prog"><i></i></div>
            </div>
            <button type="button" class="cel-play" aria-label="Pausa"></button>
          </div>
          <div class="cel-nav" aria-hidden="true">${ig('home', 26)}${ig('search', 26)}${ig('plus', 26)}${ig('reels', 26)}${avt('cel-me')}</div><i class="cel-bar"></i></div></div>`;
        const pg = d.querySelector('.cel-prog i'); d.querySelector('video').addEventListener('timeupdate', (e) => { const t = e.target; if (t.duration) pg.style.width = `${(t.currentTime / t.duration) * 100}%`; });
        const v = d.querySelector('video'); d.querySelector('.cel-play').addEventListener('click', () => (v.paused ? v.play() : v.pause()));
        document.body.append(d); d.addEventListener('close', () => d.remove());
        d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
        d.showModal(); break;
      }
      case 'volver-crudos': state.reelFilter = 'crudo'; break; // sigue el enlace a la pestaña
      case 'reel-filter': state.reelFilter = el.dataset.k; render(); break;
      case 'camp-edit': campDialog(state.camps.campaigns.find((c) => c.id === id)); break;
      case 'camp-del': if (await confirmBox('Borrar campaña', 'Se borra de ACM. Si ya estaba creada en Meta, allá queda en pausa.')) { await api(`/api/campaigns/${id}`, { method: 'DELETE' }); render(); } break;
      case 'camp-meta': el.disabled = true; el.textContent = 'Creando…'; try { await api(`/api/campaigns/${id}/meta`, { method: 'POST' }); toast('Campaña creada en Meta, en pausa'); } catch (err) { fail(err); } render(); break;
      case 'camp-spend': el.disabled = true; el.textContent = 'Consultando…'; try { const r = await api(`/api/projects/${state.project.id}/campaigns/spend`, { method: 'POST' }); toast(r.errors?.length ? `Actualizadas ${r.updated}; ${r.errors.length} con error` : `Gasto actualizado (${r.updated})`, !!r.errors?.length); } catch (err) { fail(err); } render(); break;
      case 'kn-kind': K.kind = el.dataset.k; knLoad(); break;
      case 'kn-handle': K.handle = K.handle === el.dataset.h ? '' : el.dataset.h; K.kind = K.handle ? 'publicacion' : ''; knLoad(); break;
      case 'kn-del': if (await confirmBox('Borrar ficha', 'La ficha se borra de la investigación del proyecto.', 'Borrar')) { await api(`/api/knowledge/${el.dataset.id}`, { method: 'DELETE' }); knLoad(); } break;
      case 'ads-meta': {
        el.disabled = true;
        try { await fbConnect(state.oauth.meta.ads, `/api/projects/${state.project.id}/ads/meta`, 'accountId'); toast('Cuenta publicitaria conectada'); }
        catch (err) { if (!err.cancelled) fail(err); else toast(err.message); }
        await loadProject(state.project.id); render(); break; }
      case 'ads-save': {
        const box = $('#ads-card'), body = {};
        $$('[data-ads]', box).forEach((i) => { const k = i.dataset.ads; if (i.type === 'checkbox') body[k] = i.checked; else if (i.value || k !== 'accessToken') body[k] = i.value; });
        el.disabled = true; el.textContent = 'Probando…';
        await api(`/api/projects/${state.project.id}/ads`, { method: 'PUT', body });
        try { await api(`/api/projects/${state.project.id}/ads/test`, { method: 'POST' }); toast('Cuenta publicitaria conectada'); } catch (err) { fail(err); }
        render(); break; }
      case 'ads-save-net': {
        const net = el.dataset.net, body = {};
        $$(`[data-adsx="${net}"]`).forEach((i) => { if (i.value || !i.classList.contains('masked')) body[i.dataset.k] = i.value; });
        el.disabled = true; el.textContent = 'Probando…';
        try {
          await api(`/api/projects/${state.project.id}/ads`, { method: 'PUT', body });
          await api(`/api/projects/${state.project.id}/ads/test`, { method: 'POST', body: { network: net } });
          toast(net === 'tiktok' ? 'TikTok Ads conectado' : 'Google Ads conectado');
        } catch (err) { fail(err); }
        render(); break; }
      case 'ads-unblock':
        try { await api(`/api/projects/${state.project.id}/ads/unblock`, { method: 'POST', body: { network: el.dataset.net } }); toast('Red reactivada'); } catch (err) { fail(err); }
        render(); break;
      case 'ads-audience': el.disabled = true; el.textContent = 'Subiendo…'; try { await api(`/api/projects/${state.project.id}/ads/audience`, { method: 'POST' }); toast('Padrón subido a Meta'); } catch (err) { fail(err); } render(); break;
      case 'ads-campaign': el.disabled = true; el.textContent = 'Creando…'; try { await api(`/api/projects/${state.project.id}/ads/campaign`, { method: 'POST' }); toast('Campaña creada en pausa'); } catch (err) { fail(err); } render(); break;
      case 'lab-kind': state.lab.kind = el.dataset.k; state.lab.sel = null; render(); break;
      case 'lab-open': state.lab.sel = Number(el.dataset.rid); render(); break;
      case 'lab-banco-sel': state.lab.bancoSel = Number(el.dataset.rid); render(); break;
      case 'lab-banco': { state.lab.running = true; render(); try { const r = await api('/api/lab/banco', { method: 'POST' }); state.lab.bancoSel = r.run?.id; toast(r.ok === r.total ? `Pasaron los ${r.total} casos` : `Pasaron ${r.ok} de ${r.total}`, r.ok !== r.total); } catch (err) { fail(err); } state.lab.running = false; render(); break; }
      case 'post-now': { const box = el.closest('.pd')?.querySelector('.tt-opts'); const options = box ? ttRead(box) : undefined; if (options === null) break; el.disabled = true; el.textContent = 'Publicando…'; await api(`/api/posts/${id}/now`, { method: 'POST', body: options ? { options } : {} }); toast('Se está publicando: en un rato cambia el estado'); el.closest('dialog')?.close(); break; }
      case 'open-day': postDialog(state.posts.filter((x) => ymd(pdate(x.scheduled_at)) === el.dataset.day).map((x) => x.id)); break;
      case 'del-padron': if (await confirmBox('Quitar padrón', `Se borran las huellas de teléfonos y mails. El número de ${gente()} queda.`, 'Quitar')) { await api(`/api/projects/${state.project.id}/padron`, { method: 'DELETE' }); toast('Padrón quitado'); render(); } break;
      case 'connect-account': connectPanel(state.accounts.find((a) => a.id === id)); break;
      case 'tt-videos': ttVideosDialog(state.accounts.find((a) => a.id === id)); break;
      case 'pause-account': { const a = state.accounts.find((x) => x.id === id); await api(`/api/accounts/${id}`, { method: 'PUT', body: { status: a.status === 'pausada' ? 'activa' : 'pausada' } }); toast(a.status === 'pausada' ? 'Cuenta reanudada' : 'Cuenta pausada: no recibe publicaciones nuevas'); render(); break; }
      case 'del-account': if (await confirmBox('Borrar cuenta', 'Se quitan también sus publicaciones programadas.')) { await api(`/api/accounts/${id}`, { method: 'DELETE' }); render(); } break;
      case 'del-reel': if (await borrarReelsDialog([id])) render(); break;
      case 'sel-start': state.sel = new Set(); render(); break;
      case 'sel-cancel': state.sel = null; render(); break;
      case 'sel-one': state.sel.has(id) ? state.sel.delete(id) : state.sel.add(id); selSync(); break;
      case 'sel-all': { const V = selVisibles(), todo = V.every((i) => state.sel.has(i)); V.forEach((i) => (todo ? state.sel.delete(i) : state.sel.add(i))); selSync(); break; }
      case 'sel-del': if (state.sel.size && await borrarReelsDialog([...state.sel])) { state.sel = null; toast('Videos borrados'); render(); } break;
      case 'pz-all': state.pzAll = !state.pzAll; render(); break;
      case 'ap-dec': {
        const ed = el.closest('.ap-ed'); ed.dataset.dec = el.dataset.v;
        $$('.ap-dec button', ed).forEach((b) => b.setAttribute('aria-pressed', String(b === el)));
        $('.ap-no-box', ed).hidden = el.dataset.v !== 'rechazar'; if (el.dataset.v === 'rechazar') $('.ap-why', ed).focus();
        apSync(el.closest('.ap-clip')); break; }
      case 'ap-confirm': {
        const box = el.closest('.ap-clip'), clip = box.dataset.clip, eds = $$('.ap-ed', box);
        // rechazar sin escribir vale si la versión tiene comentarios en la línea de tiempo (son el motivo)
        const conMarcas = (e) => ((tcReel(Number(e.dataset.id)) || {}).comments || []).length > 0;
        const falta = eds.find((e) => e.dataset.dec === 'rechazar' && !$('.ap-why', e).value.trim() && !conMarcas(e));
        if (falta) { toast('Indicá qué cambiarías: escribilo o dejá un comentario en el segundo exacto del video', true); $('.ap-why', falta).focus(); break; }
        el.disabled = true;
        try {
          // primero el texto corregido de las que van
          for (const e of eds.filter((x) => x.dataset.dec === 'aprobar')) {
            const cap = $('.ap-cap-in', e), tg = $('.ap-tags-in', e);
            if (cap.value !== cap.dataset.orig || tg.value !== tg.dataset.orig) await api(`/api/reels/${e.dataset.id}`, { method: 'PUT', body: { caption: cap.value, hashtags: tg.value } });
          }
          const decisiones = eds.map((e) => ({ id: Number(e.dataset.id), decision: e.dataset.dec, ...(e.dataset.dec === 'rechazar' ? { comentario: $('.ap-why', e).value.trim(), rehacer: $('.ap-redo', e).checked } : {}) }));
          const r = await api(`/api/clips/${encodeURIComponent(clip)}/review`, { method: 'POST', body: { decisiones } });
          const pr = r.programado || {};
          toast(pr.publicaciones ? `Listo: sale en ${pr.cuentas} ${pr.cuentas === 1 ? 'cuenta' : 'cuentas'} (${pr.publicaciones} publicaciones), la primera ${fmtDay(pr.primera)} ${fmtTime(pr.primera)}` : decisiones.some((d) => d.decision === 'aprobar') ? 'Aprobado: se programa cuando haya cuentas conectadas para su público' : 'Listo, quedó anotado');
          if (r.rehaciendo) toast(`${r.rehaciendo === 1 ? 'La versión vuelve' : 'Las versiones vuelven'} a editarse con tus cambios`);
          if (r.review_mode !== state.review?.review_mode) toast(r.review_mode === 'auto' ? 'La revisión pasó a automática: 19 de los últimos 20 aprobados' : 'La revisión volvió a manual');
        } catch (err) { fail(err); el.disabled = false; break; }
        render(); break; }
      case 'ap-recent-no': {
        const row = el.closest('.ap-recent'), why = $('.ap-why', row).value.trim();
        if (!why) { toast('Indicá el motivo del retiro', true); $('.ap-why', row).focus(); break; }
        const c = (state.review?.recent || []).find((x) => x.clip_id === row.dataset.clip);
        const decisiones = c.reels.filter((x) => x.review === 'aprobado').map((x) => ({ id: x.id, decision: 'rechazar', comentario: why, rehacer: $('.ap-redo', row).checked }));
        el.disabled = true;
        try { await api(`/api/clips/${encodeURIComponent(row.dataset.clip)}/review`, { method: 'POST', body: { decisiones } }); toast('Retirada: lo programado no se publica'); } catch (err) { fail(err); }
        render(); break; }
      case 'crudo-borrar-versiones': {
        if (!(await confirmBox('Borrar versiones', 'Se borran TODAS las ediciones de este crudo (y lo que tengan programado). El crudo queda. No se deshace.', 'Borrar todas'))) break;
        const clave = await promptBox('Borrar versiones', 'Escribí la clave para confirmar.', 'Borrar', { type: 'password' });
        if (clave == null) break;
        el.disabled = true;
        try { const r = await api(`/api/reels/${el.dataset.id}/borrar-versiones`, { method: 'POST', body: { clave } }); toast(`${r.borrados} ${r.borrados === 1 ? 'versión borrada' : 'versiones borradas'}`); await loadProject(state.project.id); } catch (err) { fail(err); }
        render(); break; }
      case 'crudo-empezar': {
        el.disabled = true;
        try { await api(`/api/reels/${el.dataset.id}/empezar-edicion`, { method: 'POST' }); toast('Mandado al editor'); await loadProject(state.project.id); } catch (err) { fail(err); }
        render(); break; }
      case 'crudo-editar': {
        const clave = await promptBox('Mandar al editor', 'Escribí la clave para mandarlo al editor.', 'Mandar', { type: 'password' });
        if (clave == null) break;
        el.disabled = true;
        try { await api(`/api/reels/${el.dataset.id}/editar`, { method: 'POST', body: { clave } }); toast('Mandado al editor'); await loadProject(state.project.id); } catch (err) { fail(err); }
        render(); break; }
      case 'ap-retry': {
        el.disabled = true;
        try { await api(`/api/reels/${el.dataset.id}/rehacer`, { method: 'POST', body: {} }); toast('Se la pedimos de nuevo al editor'); } catch (err) { fail(err); }
        render(); break; }
      case 'tc-add': tcAdd(el.closest('.tc')); break;
      case 'inbox-run': {
        el.disabled = true;
        try { const r = await api('/api/inbox/run', { method: 'POST' }); toast(`${fmt(r.read)} comentarios nuevos · ${fmt(r.replied)} respondidos${r.errors.length ? ` · ${r.errors.length} con error` : ''}`, !!r.errors.length); } catch (err) { fail(err); }
        render(); break; }
      case 'ar-del': if (await confirmBox('Borrar regla', 'Deja de responder a esa palabra.', 'Borrar')) { await api(`/api/autoreplies/${Number(el.closest('[data-arid]').dataset.arid)}`, { method: 'DELETE' }); render(); } break;
      case 'ref-del': await api(`/api/refs/${Number(el.dataset.rid)}`, { method: 'DELETE' }); K.refs = (K.refs || []).filter((r) => r.id !== Number(el.dataset.rid)); knDraw(); break;
      case 'tc-seek': { const v = el.closest('article')?.querySelector('video'); if (v) { v.currentTime = Number(el.dataset.at); v.play().catch(() => {}); } break; }
      case 'tc-del': {
        const box = el.closest('.tc'), r = tcReel(Number(box.dataset.rid)), cid = Number(el.dataset.cid);
        await api(`/api/reel-comments/${cid}`, { method: 'DELETE' });
        if (r) { r.comments = r.comments.filter((c) => c.id !== cid); box.innerHTML = tcInner(r); }
        break; }
      case 'distribute': distributeDialog(state.reels.find((x) => x.id === id)); break;
      case 'del-post': {
        const old = state.posts.find((x) => x.id === id);
        await api(`/api/posts/${id}`, { method: 'DELETE' });
        state.posts = state.posts.filter((x) => x.id !== id);
        const box = el.closest('.pd'); const dlg = el.closest('dialog'); box?.remove(); if (dlg && !dlg.querySelector('.pd')) dlg.close(); render();
        // un borrado por error se recupera: se vuelve a programar igual (pasa otra vez por todas las reglas)
        if (old && (old.status === 'programado' || old.status === 'fallido')) toast('Publicación borrada', false, { label: 'Deshacer', fn: async () => {
          try {
            await api(`/api/projects/${old.project_id}/posts`, { method: 'POST', body: [{ reel_id: old.reel_id, account_id: old.account_id, scheduled_at: old.scheduled_at, ...(old.options ? { options: JSON.parse(old.options) } : {}) }] });
            await loadProject(old.project_id); render(); toast('Volvió al calendario');
          } catch (err) { fail(err); }
        } });
        break; }
      case 'del-project': if (await confirmBox('Borrar proyecto', `Se borra «${esc(state.project.name)}» con todas sus cuentas, videos y publicaciones.`)) { await api(`/api/projects/${state.project.id}`, { method: 'DELETE' }); location.hash = ''; toast('Proyecto borrado'); } break;
    }
  } catch (err) { fail(err); }
});

document.addEventListener('change', async (e) => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const id = Number(el.closest('[data-id]')?.dataset.id);
  try {
    if (el.dataset.act === 'post-status') { await api(`/api/posts/${id}`, { method: 'PUT', body: { status: el.value } }); const x = state.posts.find((y) => y.id === id); if (x) x.status = el.value; toast('Publicación actualizada'); if (!el.closest('dialog')) render(); }
    if (el.dataset.act === 'pub-tipo') { const e = ESTILO_POR_TIPO[el.value]; if (e) $$('.pub-dim', el.closest('.pub-row')).forEach((g) => $$('input', g).forEach((i) => { i.checked = (e[g.dataset.dim] || []).includes(i.value); })); return; }
    if (el.dataset.act === 'tt-auto') {
      const o = { '': null, 'pub-com': { privacy: 'PUBLIC_TO_EVERYONE', allowComment: true }, pub: { privacy: 'PUBLIC_TO_EVERYONE' }, amigos: { privacy: 'MUTUAL_FOLLOW_FRIENDS', allowComment: true }, yo: { privacy: 'SELF_ONLY' } }[el.value];
      const r = await api(`/api/accounts/${id}`, { method: 'PUT', body: { tiktok_opciones: o } }); const x = state.accounts.find((y) => y.id === id); if (x) x.tiktok_opciones = r.tiktok_opciones;
      toast(o ? 'Listo: lo que ACM programe solo en esta cuenta sale así' : 'Cada publicación de TikTok va a pedir la privacidad'); return;
    }
    if (el.dataset.act === 'acc-pub') { await api(`/api/accounts/${id}`, { method: 'PUT', body: { publico: el.value } }); const x = state.accounts.find((y) => y.id === id); if (x) x.publico = el.value; toast(el.value ? `Ahora le habla a ${pubName(el.value)}` : 'Recibe de cualquier público'); }
    if (el.dataset.act === 'reel-title' && el.value.trim()) { await api(`/api/reels/${id}`, { method: 'PUT', body: { title: el.value.trim() } }); toast('Título guardado'); }
  } catch (err) { fail(err); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-act=reel-title]')) e.target.blur(); });

setInterval(() => { if (state.authed && !document.querySelector('dialog, .cp-host') && state.posts.some((x) => x.status === 'publicando' || (x.status === 'programado' && pdate(x.scheduled_at) <= new Date()))) render(); }, 15000);
window.addEventListener('hashchange', () => { state.sel = null; $('.side')?.classList.remove('open'); render(); window.scrollTo(0, 0); });
// vuelta de «Conectar con TikTok / Google»: el servidor manda ?conexion=ok|error en la dirección
{ const q = new URLSearchParams(location.search); const c = q.get('conexion');
  if (c) { history.replaceState(null, '', location.pathname + location.hash); setTimeout(() => toast(c === 'ok' ? `Cuenta conectada: ${q.get('cuenta') || ''}` : `No se pudo conectar. ${q.get('motivo') || ''}`, c !== 'ok'), 600); } }
api('/api/session').then((s) => { state.authed = s.ok; state.me = s.user; render(); }).catch(() => render());
