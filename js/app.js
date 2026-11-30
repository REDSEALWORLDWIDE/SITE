'use strict';

/* ============================================================
   OPTUM Admin — navigation + router
   ============================================================ */

const NAV = [
    ['dashboard', 'Dashboard'],
    ['users', 'Users'],
    ['assets', 'Asset moderation'],
    ['catalog', 'Catalog'],
    ['copier', 'Asset copier'],
    ['games', 'Games & servers'],
    ['reports', 'Reports'],
    ['chat', 'Chat log'],
    ['forum', 'Forum images'],
    ['thumbnails', 'Thumbnails'],
    ['guests', 'Guests'],
    ['twofactor', 'Two-factor'],
    ['bans', 'Bans'],
    ['staff', 'Staff'],
    ['groups', 'Groups'],
    ['economy', 'Economy'],
    ['promos', 'Promo codes'],
    ['audit', 'Audit log'],
    ['settings', 'Settings']
];

let activeTimers = [];

function schedule(fn, ms) {
    const id = setTimeout(fn, ms);
    activeTimers.push(id);
    return id;
}

function clearTimers() {
    activeTimers.forEach(clearTimeout);
    activeTimers = [];
}

function go(route) {
    location.hash = '#/' + route;
}

function currentRoute() {
    return location.hash.replace(/^#\/?/, '') || 'dashboard';
}

const THEMES = [
    ['light', 'Light 2013'],
    ['dark', 'Dark'],
    ['midnight', 'Midnight Blue'],
    ['compact', 'Compact']
];

function getTheme() {
    try {
        const saved = localStorage.getItem('optum_admin_theme');
        return THEMES.some(([id]) => id === saved) ? saved : 'light';
    } catch (e) { return 'light'; }
}

function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('optum_admin_theme', theme); } catch (e) {}
}

function navCounts() {
    const c = Store.counts();
    return {
        assets: c.pendingAssets,
        reports: c.openReports,
        chat: c.flaggedChat,
        thumbnails: c.pendingThumbs,
        forum: c.pendingForum,
        bans: c.activeBans
    };
}

function renderNavLinks(route) {
    const list = document.getElementById('navList');
    if (!list) return;

    const counts = navCounts();

    list.innerHTML = NAV.map(([id, label], i) => {
        const sep = id === 'bans' && i > 0 ? '<div class="nav-sep"></div>' : '';
        const n = counts[id];
        return `${sep}<a href="#/${id}" class="${id === route ? 'active' : ''}">
            <span>${esc(label)}</span>
            ${n !== undefined ? `<span class="nav-count">${n}</span>` : ''}
        </a>`;
    }).join('');
}

function renderNav(route) {
    const nav = document.getElementById('adminNav');
    if (!nav) return;

    nav.innerHTML = `
        <div class="nav-tools">
            <label class="theme-picker">
                <span>Theme</span>
                <select id="themeSelect" class="select">${THEMES.map(([id, label]) =>
                    `<option value="${id}"${id === getTheme() ? ' selected' : ''}>${esc(label)}</option>`
                ).join('')}</select>
            </label>
        </div>
        <div class="nav-list" id="navList"></div>`;

    const picker = nav.querySelector('#themeSelect');
    picker.addEventListener('change', () => setTheme(picker.value));

    renderNavLinks(route);
}

function refreshPage() {
    renderRoute();
}

function renderRoute() {
    clearTimers();

    const route = currentRoute();
    const main = document.getElementById('main');
    const navRoute = route.startsWith('user/') ? 'users' : route;

    try {
        const view = route.startsWith('user/')
            ? Views.userAccount(Number(route.split('/')[1]))
            : route.startsWith('catalog/')
                ? Views.catalogItem(Number(route.split('/')[1]))
                : (Views[route] || Views.dashboard)();

        main.innerHTML = `
            <div class="page-head">
                <h2>${esc(view.title)}</h2>
                <div class="page-actions"><a class="btn" href="optum-general/index.html">Back to Optum</a>${view.actions ? ' ' + view.actions.trim() : ''}</div>
            </div>
            ${view.subtitle ? `<p class="page-sub">${esc(view.subtitle)}</p>` : ''}
            ${view.html}`;

        renderNav(navRoute);
        if (view.init) view.init(main);
    } catch (err) {
        console.error(err);
        main.innerHTML = `<div class="banner">Failed to render <b>${esc(route)}</b>: ${esc(err.message)}</div>`;
    }

    window.scrollTo(0, 0);
}

/* ============================================================
   Admin session gate
   ============================================================ */

let appState = 'boot';

function currentAdmin() {
    if (Api.configured) return Api.session;
    return Store.user(1) || null;
}

function renderSessionHeader() {
    const admin = currentAdmin();
    const nameEl = document.getElementById('sessionName');
    const rankEl = document.getElementById('sessionRank');
    const pill = document.getElementById('modePill');

    if (nameEl) nameEl.textContent = admin ? admin.name : 'Guest';
    if (rankEl) {
        rankEl.textContent = admin ? admin.rank : 'No access';
        rankEl.classList.toggle('rank-owner', !!admin && (admin.rank === 'Owner' || admin.rank === 'Co-Owner'));
    }

    if (pill) {
        pill.hidden = false;
        pill.textContent = Api.configured ? 'LIVE' : 'DEMO';
        pill.className = 'mode-pill ' + (Api.configured ? 'is-live' : 'is-demo');
        pill.title = Api.configured
            ? 'Connected to ' + Api.rawBase + (admin ? ' · ' + admin.name + ' (' + admin.rank + ')' : '')
            : 'SITE LINK HERE is not set — data is stored in this browser';
    }
}

function renderGate(opts) {
    appState = 'blocked';
    const nav = document.getElementById('adminNav');
    if (nav) nav.innerHTML = '';

    const modalRoot = document.getElementById('modal-root');
    if (modalRoot) modalRoot.innerHTML = '';

    const main = document.getElementById('main');
    const siteBtn = Api.base
        ? `<a class="btn btn-blue" href="${esc(Api.base)}" target="_blank" rel="noopener">Open Optum site</a>`
        : '';

    main.innerHTML = `
        <div class="gate">
            <div class="gate-box">
                <h2>${esc(opts.title)}</h2>
                <p>${esc(opts.message)}</p>
                ${opts.hint ? `<p class="small muted">${esc(opts.hint)}</p>` : ''}
                <div class="gate-actions">
                    ${siteBtn}
                    <button class="btn" id="gateRetry">${esc(opts.retryLabel || 'Try again')}</button>
                </div>
                ${Api.base ? `<div class="gate-url">${esc(Api.base + API_ROUTES.session)}</div>` : ''}
            </div>
        </div>`;

    const btn = main.querySelector('#gateRetry');
    if (btn) btn.onclick = () => boot();
    window.scrollTo(0, 0);
}

async function boot() {
    Api.init();
    renderSessionHeader();

    if (!Api.configured) {
        appState = 'ready';
        document.body.dataset.mode = 'demo';
        renderRoute();
        return;
    }

    document.body.dataset.mode = 'live';
    appState = 'boot';

    const nav = document.getElementById('adminNav');
    if (nav) nav.innerHTML = '';
    document.getElementById('main').innerHTML = `
        <div class="boot-state">
            <span class="boot-spinner"></span>
            <p>Checking administrator access…</p>
            <p class="small muted">${esc(Api.base)}</p>
        </div>`;

    try {
        await Api.checkSession();
        renderSessionHeader();
        appState = 'ready';
        renderRoute();
    } catch (err) {
        Api.lastError = err;
        if (err.isAuth) Api.session = null;
        renderSessionHeader();

        if (err.isAuth) {
            renderGate({
                title: 'Access denied',
                message: err.status === 403
                    ? 'This account does not have administrator access.'
                    : 'You are not signed in to the Optum site.',
                hint: 'Sign in on the Optum site as an administrator, then try again.'
            });
        } else {
            renderGate({
                title: 'Server unreachable',
                message: err.message,
                hint: 'Check SITE_LINK in js/api.js and make sure the server allows this panel origin (CORS with credentials).'
            });
        }
    }
}

/* Shared error handling for background server calls. */
function handleApiError(err, fallback) {
    if (!err) return false;

    if (err.isAuth) {
        Api.session = null;
        Api.usersLoaded = false;
        renderSessionHeader();
        renderGate({
            title: 'Session expired',
            message: err.message || 'Your administrator session is no longer valid.',
            hint: 'Sign in again on the Optum site, then retry.'
        });
        return true;
    }

    toast(err.message || fallback || 'Server request failed', 'error');
    return false;
}

document.addEventListener('DOMContentLoaded', () => {
    if (!location.hash) location.hash = '#/dashboard';
    window.addEventListener('hashchange', () => {
        if (appState === 'ready') renderRoute();
    });
    boot();
});
