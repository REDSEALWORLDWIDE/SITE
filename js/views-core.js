'use strict';

/* ============================================================
   OPTUM Admin — shared bits, Dashboard, Users, Bans, Guests
   ============================================================ */

const Views = {};

const PERMS = [
    ['users.manage', 'Manage users'],
    ['users.ban', 'Ban users'],
    ['assets.moderate', 'Moderate assets'],
    ['catalog.manage', 'Manage catalog'],
    ['games.manage', 'Manage games'],
    ['reports.handle', 'Handle reports'],
    ['chat.moderate', 'Moderate chat'],
    ['forum.moderate', 'Moderate forum'],
    ['economy.manage', 'Manage economy'],
    ['settings.manage', 'Change settings'],
    ['staff.manage', 'Manage staff']
];

function defaultPerms(rank) {
    if (rank === 'Owner' || rank === 'Co-Owner') return PERMS.map(p => p[0]);
    if (rank === 'Head Administrator' || rank === 'Senior Administrator' || rank === 'Administrator') {
        return PERMS.filter(p => p[0] !== 'staff.manage').map(p => p[0]);
    }
    if (rank === 'Senior Moderator' || rank === 'Moderator' || rank === 'Trial Moderator') {
        return ['users.ban', 'assets.moderate', 'reports.handle', 'chat.moderate', 'forum.moderate'];
    }
    return [];
}

function assetThumb(a, size) {
    const cls = 'asset-' + String(a.type || '').toLowerCase();
    return `<span class="asset-thumb ${cls} ${size || ''}">${esc(String(a.type || '?')[0])}</span>`;
}

function userCell(u) {
    return `<div class="cell-user">${avatar(u)}<div>
        <div class="cell-title">${esc(u.name)}</div>
        <div class="cell-sub">ID ${u.id} · ${esc(u.email)}</div>
    </div></div>`;
}

function gameThumb(g, size) {
    const h = hueFor(g.name);
    return `<span class="asset-thumb ${size || ''}" style="background:linear-gradient(135deg,hsl(${h},35%,55%),hsl(${h},40%,32%))">${esc(initials(g.name))}</span>`;
}

function hueFor(str) {
    let h = 0;
    for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360;
    return h;
}

function queueItem(label, count, href) {
    return `<a class="queue-item" href="${href}">
        <span class="q-label">${esc(label)}</span>
        <span><span class="q-count">${count}</span> <span class="q-arrow">›</span></span>
    </a>`;
}

function opts(list) {
    return list.map(v => ({ value: v, label: v }));
}

/* Quick-action buttons for the dashboard */
function quickAction(key, label, hint, tone) {
    return `<button type="button" class="quick-action${tone ? ' qa-' + tone : ''}" data-qa="${key}">
        <b>${esc(label)}</b>
        <small>${esc(hint)}</small>
    </button>`;
}

function banUser(u, reason, type, expires, note) {
    if (Api.configured && !Api.can('users.ban')) {
        toast('Your rank cannot ban users', 'error');
        return;
    }

    const previous = { status: u.status, online: u.online, lastOnline: u.lastOnline };

    u.status = 'Banned';
    u.online = false;
    u.lastOnline = new Date().toISOString();

    const ban = {
        id: Store.nextId('bans'),
        userId: u.id,
        userName: u.name,
        type: type || 'Account',
        reason: reason || 'No reason given',
        note: note || '',
        by: (Api.session && Api.session.name) || 'User',
        date: new Date().toISOString(),
        expires: expires || null,
        active: true
    };
    Store.data.bans.unshift(ban);
    Store.log('Banned user', u.name, (reason || '') + (note ? ' — ' + note : ''));

    if (Api.configured) {
        Api.banUser(u.id, {
            reason: reason || 'No reason given',
            type: type || 'Account',
            expires: expires || null,
            note: note || ''
        }).catch(err => {
            u.status = previous.status;
            u.online = previous.online;
            u.lastOnline = previous.lastOnline;
            Store.data.bans = Store.data.bans.filter(b => b.id !== ban.id);
            Store.save();
            handleApiError(err, 'Ban was not saved on the server');
            refreshPage();
        });
    }
}

function unbanUser(u, silent) {
    if (Api.configured && !Api.can('users.ban')) {
        toast('Your rank cannot unban users', 'error');
        return;
    }

    const previousStatus = u.status;
    const activeBans = Store.data.bans.filter(b => b.userId === u.id && b.active);

    u.status = 'Active';
    activeBans.forEach(b => { b.active = false; });
    Store.log('Lifted ban', u.name, 'Ban lifted by admin');
    Store.save();

    if (Api.configured) {
        Api.unbanUser(u.id).catch(err => {
            u.status = previousStatus;
            activeBans.forEach(b => { b.active = true; });
            Store.save();
            handleApiError(err, 'Unban was not saved on the server');
            refreshPage();
        });
    }

    if (!silent) {
        toast(u.name + ' unbanned', 'success');
        refreshPage();
    }
}

/* ============================================================
   Dashboard
   ============================================================ */

Views.dashboard = function () {
    const d = Store.data;
    const c = Store.counts();
    const s = d.settings;
    const today = d.metrics.days[d.metrics.days.length - 1];
    const labels = d.metrics.days.map(x => x.label);
    const signups = d.metrics.days.map(x => x.signups);
    const visits = d.metrics.days.map(x => x.visits);
    const hasSignups = signups.some(v => v > 0);
    const hasVisits = visits.some(v => v > 0);
    const staff = d.users.filter(u => u.rank !== 'Player').length;
    const recent = d.audit.slice(0, 7);

    const emptyState = (title, text) => `<div class="empty-state">
        <div class="empty-title">${esc(title)}</div>
        <div class="empty-text">${esc(text)}</div>
    </div>`;

    const html = `
        ${statsRow([
            { label: 'Total accounts', value: fmtNum(d.users.length), delta: 'owner account only' },
            { label: 'Staff members', value: fmtNum(staff), delta: 'moderator and above' },
            { label: 'Revenue today', value: 'R$ ' + fmtNum(today.revenue), delta: 'no sales yet' },
            { label: 'Moderation queue', value: fmtNum(c.pendingAssets + c.openReports), delta: `${c.openReports} reports · ${c.pendingAssets} assets` }
        ])}

        <div class="panel quick-panel">
            <div class="panel-head"><h3>Quick actions</h3><span class="panel-link">Common admin tasks</span></div>
            <div class="panel-body">
                <div class="quick-actions">
                    ${quickAction('new-user', 'Create user', 'Add a new account', 'pink')}
                    ${quickAction('new-item', 'New catalog item', 'Upload and price an item', 'blue')}
                    ${quickAction('upload-asset', 'Upload asset', 'Send to moderation', 'green')}
                    ${quickAction('new-promo', 'Promo code', 'Create a reward code', 'amber')}
                    ${quickAction('reports', 'Review reports', 'Handle open reports', 'red')}
                    ${quickAction('new-ban', 'Manage bans', 'Open the ban list', 'red')}
                    ${quickAction('settings', 'Site settings', 'Configure the panel', 'gray')}
                </div>
            </div>
        </div>

        <div class="grid-2">
            <div class="panel">
                <div class="panel-head"><h3>New accounts — last 14 days</h3><span class="panel-link">${fmtNum(signups.reduce((a, b) => a + b, 0))} total</span></div>
                <div class="panel-body">
                    ${hasSignups ? barChart(signups, labels) : emptyState('No signups yet', 'New account activity will appear here once players register.')}
                </div>
            </div>
            <div class="panel">
                <div class="panel-head"><h3>Visits — last 14 days</h3><span class="panel-link">${fmtNum(visits.reduce((a, b) => a + b, 0))} total</span></div>
                <div class="panel-body">
                    ${hasVisits ? barChart(visits, labels) : emptyState('No visits yet', 'Traffic statistics will appear here once the site goes live.')}
                </div>
            </div>
        </div>

        <div class="grid-2">
            <div class="panel">
                <div class="panel-head"><h3>Moderation queue</h3><a class="panel-link" href="#/reports">Open reports →</a></div>
                <div class="panel-body">
                    ${queueItem('Pending assets', c.pendingAssets, '#/assets')}
                    ${queueItem('Open reports', c.openReports, '#/reports')}
                    ${queueItem('Flagged chat messages', c.flaggedChat, '#/chat')}
                    ${queueItem('Thumbnails in queue', c.pendingThumbs, '#/thumbnails')}
                    ${queueItem('Forum images awaiting review', c.pendingForum, '#/forum')}
                </div>
            </div>
            <div class="panel">
                <div class="panel-head"><h3>Recent admin activity</h3><a class="panel-link" href="#/audit">Full log →</a></div>
                <div class="panel-body">
                    ${recent.length ? `<div class="activity-list">
                        ${recent.map(a => `<div class="activity-item">
                            <div class="activity-icon">${esc(String(a.action || '?')[0])}</div>
                            <div class="activity-text"><b>${esc(a.admin)}</b> ${esc(String(a.action).toLowerCase())} <b>${esc(a.target)}</b>
                                <div class="cell-sub">${esc(a.details)}</div>
                            </div>
                            <div class="activity-time">${timeAgo(a.time)}</div>
                        </div>`).join('')}
                    </div>` : emptyState('No activity yet', 'Actions you take in the panel will be recorded here.')}
                </div>
            </div>
        </div>

        <div class="panel">
            <div class="panel-head"><h3>Site status</h3><a class="panel-link" href="#/settings">Settings →</a></div>
            <div class="panel-body">
                <div class="kv-grid kv-grid-3">
                    <div><span>Site mode</span><b>${s.maintenance ? 'Maintenance' : 'Live'}</b></div>
                    <div><span>Signups</span><b>${s.signups ? 'Open' : 'Closed'}</b></div>
                    <div><span>Guests</span><b>${s.guestsAllowed ? 'Allowed' : 'Blocked'}</b></div>
                    <div><span>Asset approval</span><b>${s.requireAssetApproval ? 'Required' : 'Automatic'}</b></div>
                    <div><span>Staff 2FA</span><b>${s.require2FA ? 'Required' : 'Optional'}</b></div>
                    <div><span>Chat filter</span><b>${s.autoFilter ? 'Enabled' : 'Disabled'}</b></div>
                </div>
            </div>
        </div>`;

    return {
        title: 'Dashboard',
        subtitle: 'Site health, moderation load and economy at a glance.',
        html,
        init(root) {
            const routes = {
                'new-promo': 'promos',
                'reports': 'reports',
                'new-ban': 'bans',
                'settings': 'settings'
            };
            root.querySelectorAll('[data-qa]').forEach(btn => {
                btn.onclick = () => {
                    const act = btn.dataset.qa;
                    if (act === 'new-user') openCreateUserModal();
                    else if (act === 'new-item') openItemModal(null);
                    else if (act === 'upload-asset') openUploadAssetModal();
                    else if (routes[act]) go(routes[act]);
                };
            });
        }
    };
};

/* ============================================================
   Users
   ============================================================ */

Views.users = function () {
    const users = Store.data.users;
    const online = users.filter(isOnline).length;
    const banned = users.filter(u => u.status === 'Banned').length;
    const staff = users.filter(u => u.rank !== 'Player').length;

    const canBan = Api.can('users.ban');
    const canGrant = Api.can('users.economy');

    return {
        title: 'Users',
        subtitle: 'Accounts, ranks, balances and account status.',
        actions: Api.can('users.create')
            ? `<button class="btn btn-primary" data-header-act="create-user">Create user</button>`
            : '',
        html: `
            ${statsRow([
                { label: 'Total accounts', value: fmtNum(users.length), delta: 'all time' },
                { label: 'Online now', value: fmtNum(online), delta: 'active sessions' },
                { label: 'Banned', value: fmtNum(banned), delta: 'account + IP' },
                { label: 'Staff', value: fmtNum(staff), delta: 'moderators and above' }
            ])}
            ${usersSyncBar()}
            <div class="panel">
                <div class="panel-head"><h3>User list</h3><a class="panel-link" href="#/bans">Ban list →</a></div>
                <div id="users-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: users,
                selectable: true,
                searchKeys: ['name', 'email', 'ip'],
                searchPlaceholder: 'Search users…',
                empty: 'No users yet. Use “Create user” to add the first account.',
                filters: [
                    { key: 'rank', label: 'Rank', options: opts(RANKS), match: (u, v) => u.rank === v },
                    { key: 'status', label: 'Status', options: opts(['Active', 'Banned', 'Warning', 'Locked']), match: (u, v) => u.status === v }
                ],
                columns: [
                    { key: 'name', label: 'User', render: u => userCell(u) },
                    { key: 'rank', label: 'Rank', render: u => badge(u.rank, toneFor(u.rank)) },
                    { key: 'status', label: 'Status', render: u => badge(u.status, toneFor(u.status)) + (isOnline(u) ? ' ' + badge('Online', 'green') : '') },
                    { key: 'robux', label: 'Robux', className: 'nowrap', render: u => 'R$ ' + fmtNum(u.robux) },
                    { key: 'tix', label: 'Tickets', className: 'nowrap', render: u => fmtNum(u.tix) },
                    { key: 'lastOnline', label: 'Last online', render: u => `<span title="${fmtDateTime(u.lastOnline)}">${timeAgo(u.lastOnline)}</span>` },
                    {
                        label: 'Actions', sortable: false, render: u => `
                            <button class="btn btn-xs" data-act="view" data-id="${u.id}">View</button>
                            ${canBan
                                ? (u.status === 'Banned'
                                    ? `<button class="btn btn-xs btn-success" data-act="unban" data-id="${u.id}">Unban</button>`
                                    : `<button class="btn btn-xs btn-danger" data-act="ban" data-id="${u.id}">Ban</button>`)
                                : ''}`
                    }
                ],
                bulkActions: [
                    canBan ? { label: 'Ban selected', act: 'ban', tone: 'danger' } : null,
                    canBan ? { label: 'Unban selected', act: 'unban', tone: 'success' } : null,
                    canGrant ? { label: 'Grant R$ 1,000', act: 'grant' } : null
                ].filter(Boolean),
                onAction(act, id) {
                    const u = Store.user(id);
                    if (!u) return;
                    if (act === 'view') go('user/' + id);
                    if (act === 'ban') openBanModal(u);
                    if (act === 'unban') unbanUser(u);
                },
                onBulk(act, ids) {
                    if (act === 'ban') {
                        confirmDialog({
                            title: 'Ban selected users',
                            message: `Ban ${ids.length} account(s) for 7 days?`,
                            confirmText: 'Ban',
                            onConfirm() {
                                ids.forEach(id => {
                                    const u = Store.user(id);
                                    if (u && u.status !== 'Banned') banUser(u, 'Bulk action by admin', 'Account', new Date(Date.now() + 7 * 86400000).toISOString());
                                });
                                Store.save();
                                toast(ids.length + ' user(s) banned', 'success');
                                refreshPage();
                            }
                        });
                    }
                    if (act === 'unban') {
                        ids.forEach(id => {
                            const u = Store.user(id);
                            if (u) unbanUser(u, true);
                        });
                        toast(ids.length + ' user(s) unbanned', 'success');
                        refreshPage();
                    }
                    if (act === 'grant') {
                        if (!Api.can('users.economy')) { toast('Your rank cannot grant Robux', 'error'); return; }
                        ids.forEach(id => {
                            const u = Store.user(id);
                            if (!u) return;
                            u.robux += 1000;
                            if (Api.configured) {
                                Api.updateUser(u.id, { robux: u.robux })
                                    .catch(err => toast('Grant for ' + u.name + ' failed: ' + err.message, 'error'));
                            }
                        });
                        Store.log('Granted Robux', ids.length + ' users', '1,000 R$ each');
                        Store.save();
                        toast('Granted R$ 1,000 to ' + ids.length + ' user(s)', 'success');
                        refreshPage();
                    }
                },
                onRowClick(id) {
                    go('user/' + id);
                }
            });

            root.querySelector('#users-list').appendChild(list.el);
            const createBtn = root.querySelector('[data-header-act="create-user"]');
            if (createBtn) createBtn.onclick = openCreateUserModal;

            const syncBtn = root.querySelector('[data-sync-reload]');
            if (syncBtn) syncBtn.onclick = () => loadRemoteUsers(root, true);

            if (Api.configured && !Api.usersLoaded) loadRemoteUsers(root);
        }
    };
};

/* ============================================================
   Remote users
   ============================================================ */

function usersSyncBar() {
    if (!Api.configured) {
        return `<div class="sync-bar is-demo">
            <span class="sync-dot"></span>
            <span>Demo mode — set <code>SITE_LINK</code> in <code>js/api.js</code> to load users from the Optum server.</span>
        </div>`;
    }

    const text = Api.usersLoaded
        ? 'Users loaded from the Optum server' + (Api.lastSync ? ' · ' + timeAgo(Api.lastSync) : '')
        : 'Loading users from the Optum server…';

    return `<div class="sync-bar" data-users-sync>
        <span class="sync-dot"></span>
        <span data-sync-text>${esc(text)}</span>
        <button class="btn btn-xs" data-sync-reload>Refresh</button>
    </div>`;
}

async function loadRemoteUsers(root, manual) {
    const bar = root.querySelector('[data-users-sync]');
    const text = bar && bar.querySelector('[data-sync-text]');

    if (bar) { bar.classList.add('is-loading'); bar.classList.remove('is-error'); }
    if (text) text.textContent = 'Loading users from the Optum server…';

    try {
        Store.data.users = await Api.loadUsers();
        if (manual) toast('Users reloaded from the server', 'success');
        refreshPage();
    } catch (err) {
        if (bar) { bar.classList.remove('is-loading'); bar.classList.add('is-error'); }
        if (text) text.textContent = 'Could not load users: ' + err.message;
        handleApiError(err, 'Could not load users');
    }
}

function openBanModal(u) {
    const body = `
        <div class="form-grid one">
            <label class="field"><span>User</span><input value="${esc(u.name)}" disabled></label>
            <label class="field"><span>Reason</span><select data-f="reason">${options(BAN_REASONS, BAN_REASONS[0])}</select></label>
            <div class="form-grid">
                <label class="field"><span>Type</span><select data-f="type">${options(['Account', 'IP'], 'Account')}</select></label>
                <label class="field"><span>Duration</span><select data-f="duration">${options(['1 hour', '1 day', '7 days', '30 days', 'Permanent'], '7 days')}</select></label>
            </div>
        </div>`;

    openModal({
        title: 'Ban user',
        subtitle: u.name,
        body,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-danger" data-confirm>Ban user</button>`,
        onMount(modal, close) {
            modal.querySelector('[data-confirm]').onclick = () => {
                const reason = modal.querySelector('[data-f="reason"]').value;
                const type = modal.querySelector('[data-f="type"]').value;
                const dur = modal.querySelector('[data-f="duration"]').value;
                const map = { '1 hour': 1 / 24, '1 day': 1, '7 days': 7, '30 days': 30, 'Permanent': null };
                const days = map[dur];
                const expires = days == null ? null : new Date(Date.now() + days * 86400000).toISOString();

                banUser(u, reason, type, expires);
                close();
                toast(u.name + ' banned', 'success');
                refreshPage();
            };
        }
    });
}

function openCreateUserModal() {
    const body = `
        <div class="form-grid">
            <label class="field full"><span>Username</span><input data-f="name" placeholder="e.g. Builder2013"></label>
            <label class="field full"><span>Email</span><input data-f="email" placeholder="user@optum.gg"></label>
            <label class="field"><span>Rank</span><select data-f="rank">${options(RANKS.slice().reverse().filter(r => r !== 'Owner'), 'Player')}</select></label>
            <label class="field"><span>Status</span><select data-f="status">${options(['Active', 'Warning', 'Locked'], 'Active')}</select></label>
            <label class="field"><span>Robux</span><input type="number" min="0" data-f="robux" value="0"></label>
            <label class="field"><span>Tickets</span><input type="number" min="0" data-f="tix" value="0"></label>
        </div>`;

    openModal({
        title: 'Create user',
        body,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-create>Create account</button>`,
        onMount(modal, close) {
            const createBtn = modal.querySelector('[data-create]');

            createBtn.onclick = async () => {
                const name = modal.querySelector('[data-f="name"]').value.trim();
                const email = modal.querySelector('[data-f="email"]').value.trim();
                if (!name) { toast('Username is required', 'error'); return; }
                if (Store.data.users.some(x => x.name.toLowerCase() === name.toLowerCase())) {
                    toast('That username is already taken', 'error');
                    return;
                }
                if (Api.configured && !Api.can('users.create')) {
                    toast('Your rank cannot create accounts', 'error');
                    return;
                }

                const payload = {
                    name,
                    email: email || name.toLowerCase().replace(/[^a-z0-9]/g, '') + '@optum.gg',
                    rank: modal.querySelector('[data-f="rank"]').value,
                    status: modal.querySelector('[data-f="status"]').value,
                    robux: Math.max(0, Number(modal.querySelector('[data-f="robux"]').value) || 0),
                    tix: Math.max(0, Number(modal.querySelector('[data-f="tix"]').value) || 0)
                };

                if (Api.configured) {
                    createBtn.disabled = true;
                    try {
                        const created = await Api.createUser(payload);
                        Store.data.users.push(created);
                        Store.log('Created user', created.name, 'New account');
                        Store.save();
                        close();
                        toast('Created ' + created.name, 'success');
                        refreshPage();
                    } catch (err) {
                        createBtn.disabled = false;
                        handleApiError(err, 'Could not create user');
                    }
                    return;
                }

                const id = Store.nextId('users');
                const now = new Date().toISOString();
                Store.data.users.push({
                    id,
                    name: payload.name,
                    email: payload.email,
                    rank: payload.rank,
                    status: payload.status,
                    robux: payload.robux,
                    tix: payload.tix,
                    bc: 'None',
                    created: now,
                    online: false,
                    lastOnline: now,
                    ip: '192.168.' + rint(0, 4) + '.' + rint(2, 250),
                    color: COLORS[id % COLORS.length],
                    twoFA: { enabled: false, method: 'App', since: now, codes: 0 }
                });
                Store.log('Created user', name, 'New account');
                Store.save();
                close();
                toast('Created ' + name, 'success');
                refreshPage();
            };
        }
    });
}

/* ============================================================
   Bans
   ============================================================ */

Views.bans = function () {
    const bans = Store.data.bans;
    const active = bans.filter(b => b.active);
    const permanent = active.filter(b => !b.expires).length;

    return {
        title: 'Bans',
        subtitle: 'Account and IP bans, with expiry and audit trail.',
        actions: `<button class="btn btn-danger" data-header-act="new-ban">New ban</button>`,
        html: `
            ${statsRow([
                { label: 'Active bans', value: fmtNum(active.length), delta: 'currently enforced' },
                { label: 'Permanent', value: fmtNum(permanent), delta: 'no expiry' },
                { label: 'Lifted / expired', value: fmtNum(bans.length - active.length), delta: 'historical' },
                { label: 'Total records', value: fmtNum(bans.length), delta: 'all time' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Ban records</h3><span class="panel-link">${fmtNum(active.length)} active</span></div>
                <div id="bans-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: bans.slice().sort((a, b) => new Date(b.date) - new Date(a.date)),
                searchKeys: ['userName', 'reason', 'by'],
                searchPlaceholder: 'Search bans…',
                empty: 'No bans yet. Bans issued from the Users page appear here.',
                filters: [
                    { key: 'state', label: 'State', options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Lifted' }], match: (b, v) => v === 'active' ? b.active : !b.active },
                    { key: 'type', label: 'Type', options: opts(['Account', 'IP']), match: (b, v) => b.type === v }
                ],
                columns: [
                    { key: 'userName', label: 'User', render: b => `<div class="cell-title">${esc(b.userName)}</div><div class="cell-sub">ID ${b.userId}</div>` },
                    { key: 'type', label: 'Type', render: b => badge(b.type, toneFor(b.type)) },
                    { key: 'reason', label: 'Reason' },
                    { key: 'by', label: 'Banned by' },
                    { key: 'date', label: 'Date', render: b => fmtDate(b.date) },
                    { key: 'expires', label: 'Expires', render: b => b.expires ? `<span title="${fmtDateTime(b.expires)}">${timeAgo(b.expires)}</span>` : badge('Permanent', 'red') },
                    { key: 'active', label: 'State', render: b => b.active ? badge('Active', 'red') : badge('Lifted', 'gray') },
                    { label: '', sortable: false, render: b => b.active ? `<button class="btn btn-xs btn-success" data-act="lift" data-id="${b.id}">Lift</button>` : '<span class="muted">—</span>' }
                ],
                onAction(act, id) {
                    if (act !== 'lift') return;
                    const ban = Store.data.bans.find(b => b.id === id);
                    if (!ban) return;
                    confirmDialog({
                        title: 'Lift ban',
                        message: `Lift the ban on <b>${esc(ban.userName)}</b>?`,
                        confirmText: 'Lift ban',
                        tone: 'success',
                        onConfirm() {
                            ban.active = false;
                            const u = Store.user(ban.userId);
                            if (u && !Store.data.bans.some(x => x.userId === u.id && x.active)) u.status = 'Active';
                            Store.log('Lifted ban', ban.userName, ban.reason);
                            Store.save();
                            toast('Ban lifted', 'success');
                            refreshPage();
                        }
                    });
                }
            });
            root.querySelector('#bans-list').appendChild(list.el);

            root.querySelector('[data-header-act="new-ban"]').onclick = () => {
                const players = Store.data.users.filter(u => u.rank !== 'Owner');
                if (!players.length) { toast('Create a user account first', 'error'); return; }
                const body = `
                    <div class="form-grid one">
                        <label class="field"><span>User</span><select data-f="userId">${players.map(u => `<option value="${u.id}">${esc(u.name)}</option>`).join('')}</select></label>
                        <label class="field"><span>Reason</span><select data-f="reason">${options(BAN_REASONS, BAN_REASONS[0])}</select></label>
                        <div class="form-grid">
                            <label class="field"><span>Type</span><select data-f="type">${options(['Account', 'IP'], 'Account')}</select></label>
                            <label class="field"><span>Duration</span><select data-f="duration">${options(['1 day', '7 days', '30 days', 'Permanent'], '7 days')}</select></label>
                        </div>
                    </div>`;
                openModal({
                    title: 'New ban',
                    body,
                    footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-danger" data-confirm>Create ban</button>`,
                    onMount(modal, close) {
                        modal.querySelector('[data-confirm]').onclick = () => {
                            const u = Store.user(modal.querySelector('[data-f="userId"]').value);
                            if (!u) return;
                            const dur = modal.querySelector('[data-f="duration"]').value;
                            const map = { '1 day': 1, '7 days': 7, '30 days': 30, 'Permanent': null };
                            const days = map[dur];
                            banUser(u, modal.querySelector('[data-f="reason"]').value, modal.querySelector('[data-f="type"]').value,
                                days == null ? null : new Date(Date.now() + days * 86400000).toISOString());
                            close();
                            toast(u.name + ' banned', 'success');
                            refreshPage();
                        };
                    }
                });
            };
        }
    };
};

/* ============================================================
   Guests
   ============================================================ */

Views.guests = function () {
    const guests = Store.data.guests;

    return {
        title: 'Guests',
        subtitle: 'Legacy guest sessions. Guests cannot trade, chat or join groups.',
        html: `
            <div class="banner banner-info">
                Guest accounts are temporary sessions created when signups are closed. Converting a guest creates a full account and keeps their place history.
            </div>
            ${statsRow([
                { label: 'Guest sessions', value: fmtNum(guests.length), delta: 'currently tracked' },
                { label: 'Unique IPs', value: fmtNum(new Set(guests.map(g => g.ip)).size), delta: 'last 24h' },
                { label: 'Converted this week', value: '3', delta: 'guest → account' },
                { label: 'Guests allowed', value: Store.data.settings.guestsAllowed ? 'Yes' : 'No', delta: 'site setting' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Guest sessions</h3><a class="panel-link" href="#/settings">Guest settings →</a></div>
                <div id="guests-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: guests,
                searchKeys: ['name', 'place', 'ip'],
                searchPlaceholder: 'Search guests…',
                empty: 'No guest sessions right now.',
                columns: [
                    { key: 'name', label: 'Guest', render: g => `<div class="cell-user"><span class="avatar" style="background:#8b949c">G</span><div><div class="cell-title">${esc(g.name)}</div><div class="cell-sub">session ${g.id}</div></div></div>` },
                    { key: 'place', label: 'Place' },
                    { key: 'ip', label: 'IP', className: 'mono' },
                    { key: 'joined', label: 'Joined', render: g => timeAgo(g.joined) },
                    { key: 'lastSeen', label: 'Last seen', render: g => timeAgo(g.lastSeen) },
                    {
                        label: 'Actions', sortable: false, render: g => `
                            <button class="btn btn-xs btn-primary" data-act="convert" data-id="${g.id}">Convert</button>
                            <button class="btn btn-xs" data-act="kick" data-id="${g.id}">Kick</button>`
                    }
                ],
                onAction(act, id) {
                    const g = Store.data.guests.find(x => x.id === id);
                    if (!g) return;

                    if (act === 'kick') {
                        Store.data.guests = Store.data.guests.filter(x => x.id !== id);
                        Store.log('Kicked guest', g.name, g.place);
                        Store.save();
                        toast(g.name + ' disconnected', 'success');
                        refreshPage();
                    }

                    if (act === 'convert') {
                        openModal({
                            title: 'Convert guest',
                            subtitle: g.name,
                            body: `<div class="form-grid one">
                                <label class="field"><span>New username</span><input data-f="name" value="${esc(g.name.replace(/\s+/g, ''))}"></label>
                                <label class="field"><span>Email</span><input data-f="email" placeholder="user@optum.gg"></label>
                            </div>`,
                            footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-convert>Create account</button>`,
                            onMount(modal, close) {
                                modal.querySelector('[data-convert]').onclick = () => {
                                    const name = modal.querySelector('[data-f="name"]').value.trim();
                                    if (!name) { toast('Username is required', 'error'); return; }
                                    if (Store.data.users.some(u => u.name.toLowerCase() === name.toLowerCase())) {
                                        toast('That username is taken', 'error');
                                        return;
                                    }
                                    const uid = Store.nextId('users');
                                    const now = new Date().toISOString();
                                    Store.data.users.push({
                                        id: uid, name,
                                        email: modal.querySelector('[data-f="email"]').value.trim() || name.toLowerCase() + '@optum.gg',
                                        rank: 'Player', status: 'Active', robux: 0, tix: 0, bc: 'None',
                                        created: now, online: false, lastOnline: now, ip: g.ip,
                                        color: COLORS[uid % COLORS.length],
                                        twoFA: { enabled: false, method: 'App', since: now, codes: 0 }
                                    });
                                    Store.data.guests = Store.data.guests.filter(x => x.id !== id);
                                    Store.log('Converted guest', g.name, 'New account: ' + name);
                                    Store.save();
                                    close();
                                    toast('Created account ' + name, 'success');
                                    refreshPage();
                                };
                            }
                        });
                    }
                }
            });
            root.querySelector('#guests-list').appendChild(list.el);
        }
    };
};
