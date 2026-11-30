'use strict';

/* ============================================================
   OPTUM Admin — Games, Servers, Thumbnails, Forum, Reports, Chat
   ============================================================ */

function fmtUptime(mins) {
    const m = Math.max(0, Number(mins) || 0);
    if (m < 60) return m + 'm';
    const h = Math.floor(m / 60);
    const d = Math.floor(h / 24);
    if (h < 24) return h + 'h ' + (m % 60) + 'm';
    return d + 'd ' + (h % 24) + 'h';
}

function placeCell(g) {
    return `<div class="cell-user">${gameThumb(g)}<div>
        <div class="cell-title">${esc(g.name)}</div>
        <div class="cell-sub">Place ${g.placeId}</div>
    </div></div>`;
}

/* ============================================================
   Games & servers
   ============================================================ */

Views.games = function () {
    const games = Store.data.games;
    const servers = Store.data.servers;
    const online = games.filter(g => g.status === 'Online').length;
    const players = servers.reduce((s, x) => s + x.players, 0);
    const capacity = servers.reduce((s, x) => s + x.maxPlayers, 0);

    return {
        title: 'Games & servers',
        subtitle: 'Places, live servers and player counts across the site.',
        html: `
            ${statsRow([
                { label: 'Games', value: fmtNum(games.length), delta: `${online} online` },
                { label: 'Live servers', value: fmtNum(servers.length), delta: 'across all regions' },
                { label: 'Players', value: fmtNum(players), delta: `${Math.round((players / Math.max(1, capacity)) * 100)}% of capacity` },
                { label: 'Visits', value: fmtNum(games.reduce((s, g) => s + g.visits, 0)), delta: 'all time' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Games</h3><span class="panel-link">${online} running</span></div>
                <div id="games-list"></div>
            </div>
            <div class="panel">
                <div class="panel-head"><h3>Servers</h3><span class="panel-link">${servers.length} jobs</span></div>
                <div id="servers-list"></div>
            </div>`,
        init(root) {
            const gameList = ListView({
                rows: games,
                pageSize: 8,
                searchKeys: ['name', 'creator', 'placeId'],
                searchPlaceholder: 'Search games…',
                empty: 'No games yet. Places are registered automatically when they go live.',
                filters: [
                    { key: 'status', label: 'Status', options: opts(['Online', 'Maintenance', 'Closed']), match: (g, v) => g.status === v }
                ],
                columns: [
                    { key: 'name', label: 'Game', render: g => placeCell(g) },
                    { key: 'creator', label: 'Creator' },
                    { key: 'players', label: 'Players', render: g => `<b>${fmtNum(g.players)}</b>` },
                    { key: 'servers', label: 'Servers', render: g => fmtNum(g.servers) },
                    { key: 'visits', label: 'Visits', render: g => fmtNum(g.visits) },
                    { key: 'updated', label: 'Updated', render: g => timeAgo(g.updated) },
                    { key: 'status', label: 'Status', render: g => badge(g.status, toneFor(g.status)) },
                    {
                        label: 'Actions', sortable: false,
                        render: g => `<button class="btn btn-xs" data-act="manage" data-id="${g.id}">Manage</button>
                            <button class="btn btn-xs" data-act="restart" data-id="${g.id}">Restart</button>`
                    }
                ],
                onAction(act, id) {
                    const g = Store.game(id);
                    if (!g) return;

                    if (act === 'manage') openGameModal(g);

                    if (act === 'restart') {
                        confirmDialog({
                            title: 'Restart servers',
                            message: `Restart every server of <b>${esc(g.name)}</b>? Players will be reconnected automatically.`,
                            confirmText: 'Restart',
                            tone: 'danger',
                            onConfirm() {
                                Store.data.servers
                                    .filter(s => s.gameId === g.id)
                                    .forEach(s => { s.status = 'Restarting'; s.players = 0; s.uptime = 0; });
                                Store.log('Restarted servers', g.name, 'All jobs');
                                Store.save();
                                toast('Servers restarting for ' + g.name, 'success');
                                refreshPage();
                            }
                        });
                    }
                }
            });
            root.querySelector('#games-list').appendChild(gameList.el);

            const serverList = ListView({
                rows: servers,
                pageSize: 10,
                searchKeys: ['gameName', 'jobId', 'region'],
                searchPlaceholder: 'Search servers…',
                empty: 'No servers running. A server appears when a game goes online.',
                filters: [
                    { key: 'status', label: 'Status', options: opts(['Online', 'Restarting']), match: (s, v) => s.status === v },
                    { key: 'region', label: 'Region', options: opts(['US-East', 'US-West', 'EU-West', 'EU-Central', 'Asia-SE', 'SA-East']), match: (s, v) => s.region === v }
                ],
                columns: [
                    { key: 'jobId', label: 'Job', className: 'mono', render: s => '#' + esc(s.jobId) },
                    { key: 'gameName', label: 'Game' },
                    { key: 'region', label: 'Region' },
                    { key: 'players', label: 'Players', render: s => `${s.players} / ${s.maxPlayers}` },
                    { key: 'uptime', label: 'Uptime', render: s => fmtUptime(s.uptime) },
                    { key: 'status', label: 'Status', render: s => badge(s.status, toneFor(s.status)) },
                    {
                        label: '', sortable: false,
                        render: s => `<button class="btn btn-xs" data-act="restart" data-id="${s.id}">Restart</button>`
                    }
                ],
                onAction(act, id) {
                    if (act !== 'restart') return;
                    const s = Store.data.servers.find(x => x.id === id);
                    if (!s) return;
                    s.status = 'Restarting';
                    s.players = 0;
                    s.uptime = 0;
                    Store.log('Restarted server', s.gameName, 'Job #' + s.jobId);
                    Store.save();
                    toast('Server #' + s.jobId + ' restarting', 'success');
                    refreshPage();
                }
            });
            root.querySelector('#servers-list').appendChild(serverList.el);
        }
    };
};

function openGameModal(g) {
    const isNew = !g;
    const body = `
        <div class="form-grid">
            <label class="field full"><span>Game name</span><input data-f="name" value="${g ? esc(g.name) : ''}" placeholder="e.g. Sword Fights on the Heights"></label>
            <label class="field"><span>Creator</span><input data-f="creator" value="${g ? esc(g.creator) : 'User'}"></label>
            <label class="field"><span>Status</span><select data-f="status">${options(['Online', 'Maintenance', 'Closed'], g ? g.status : 'Online')}</select></label>
            <label class="field"><span>Place ID</span><input type="number" data-f="placeId" value="${g ? g.placeId : ''}" ${g ? 'disabled' : ''}></label>
            <label class="field"><span>Visits</span><input type="number" min="0" data-f="visits" value="${g ? g.visits : 0}"></label>
        </div>
        ${g ? `<p class="small muted" style="margin-top:8px">${g.servers} server(s) · ${fmtNum(g.players)} players online · last updated ${timeAgo(g.updated)}</p>` : ''}`;

    openModal({
        title: isNew ? 'New game' : 'Manage game',
        body,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${isNew ? 'Create game' : 'Save changes'}</button>`,
        onMount(modal, close) {
            modal.querySelector('[data-save]').onclick = () => {
                const name = modal.querySelector('[data-f="name"]').value.trim();
                if (!name) { toast('Game name is required', 'error'); return; }

                const status = modal.querySelector('[data-f="status"]').value;
                const creator = modal.querySelector('[data-f="creator"]').value.trim() || 'User';
                const visits = Math.max(0, Number(modal.querySelector('[data-f="visits"]').value) || 0);

                if (isNew) {
                    const id = Store.nextId('games');
                    const now = new Date().toISOString();
                    Store.data.games.push({
                        id,
                        name,
                        creator,
                        placeId: 1000000 + rint(10000, 999999),
                        visits,
                        players: 0,
                        servers: status === 'Online' ? 1 : 0,
                        status,
                        updated: now
                    });
                    Store.data.thumbnails.push({
                        id: Store.nextId('thumbnails'),
                        gameId: id,
                        gameName: name,
                        state: 'Queued',
                        resolution: '420x230',
                        updated: now
                    });
                    if (status === 'Online') {
                        Store.data.servers.push({
                            id: Store.nextId('servers'),
                            gameId: id,
                            gameName: name,
                            jobId: hex(8),
                            players: 0,
                            maxPlayers: 40,
                            region: 'US-East',
                            uptime: 0,
                            status: 'Online'
                        });
                    }
                    Store.log('Created game', name, status);
                } else {
                    g.name = name;
                    g.creator = creator;
                    g.status = status;
                    g.visits = visits;
                    g.updated = new Date().toISOString();
                    Store.log('Updated game', name, status);
                }

                Store.save();
                close();
                toast(isNew ? 'Game created' : 'Game saved', 'success');
                refreshPage();
            };
        }
    });
}

/* ============================================================
   Thumbnails
   ============================================================ */

Views.thumbnails = function () {
    const thumbs = Store.data.thumbnails;
    const ready = thumbs.filter(t => t.state === 'Ready').length;
    const queued = thumbs.filter(t => t.state === 'Queued' || t.state === 'Processing').length;
    const failed = thumbs.filter(t => t.state === 'Failed').length;

    return {
        title: 'Thumbnails',
        subtitle: 'Game thumbnail render queue. Regenerate images after a place update.',
        actions: `<button class="btn" data-header-act="regen-all">Regenerate all</button>`,
        html: `
            ${statsRow([
                { label: 'Thumbnails', value: fmtNum(thumbs.length), delta: 'tracked games' },
                { label: 'Ready', value: fmtNum(ready), delta: 'served from CDN' },
                { label: 'In queue', value: fmtNum(queued), delta: 'render pending' },
                { label: 'Failed', value: fmtNum(failed), delta: 'needs a retry' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Render queue</h3><span class="panel-link">${queued} waiting</span></div>
                <div class="panel-body">
                    ${thumbs.length ? `<div class="tile-grid">
                        ${thumbs.map(t => {
                            const g = Store.game(t.gameId) || { name: t.gameName };
                            const h = hueFor(g.name);
                            return `<div class="tile" data-thumb="${t.id}">
                                <div class="tile-preview" style="background:linear-gradient(135deg,hsl(${h},32%,52%),hsl(${h},38%,28%))">
                                    <span class="tile-preview-text">${esc(initials(g.name))}</span>
                                    <span class="tile-state">${badge(t.state, toneFor(t.state))}</span>
                                </div>
                                <div class="tile-body">
                                    <div class="tile-title" title="${esc(g.name)}">${esc(g.name)}</div>
                                    <div class="tile-meta"><span>${esc(t.resolution)}</span><span>${timeAgo(t.updated)}</span></div>
                                    <div class="tile-actions">
                                        <button class="btn btn-xs" data-thumb-act="regen" data-id="${t.id}">Regenerate</button>
                                        ${t.state === 'Failed' ? `<button class="btn btn-xs btn-primary" data-thumb-act="retry" data-id="${t.id}">Retry</button>` : ''}
                                    </div>
                                </div>
                            </div>`;
                        }).join('')}
                    </div>` : `<div class="empty-state">
                        <div class="empty-title">No thumbnails yet</div>
                        <div class="empty-text">Add a game and its thumbnail will be queued automatically.</div>
                    </div>`}
                </div>
            </div>`,
        init(root) {
            root.addEventListener('click', e => {
                const btn = e.target.closest('[data-thumb-act]');
                if (!btn) return;

                const t = Store.data.thumbnails.find(x => x.id === Number(btn.dataset.id));
                if (!t) return;

                t.state = 'Ready';
                t.updated = new Date().toISOString();
                Store.log('Regenerated thumbnail', t.gameName, t.resolution);
                Store.save();
                toast('Thumbnail regenerated for ' + t.gameName, 'success');
                refreshPage();
            });

            root.querySelector('[data-header-act="regen-all"]').onclick = () => {
                if (!thumbs.length) { toast('No thumbnails to regenerate', 'error'); return; }
                confirmDialog({
                    title: 'Regenerate all thumbnails',
                    message: `Queue a fresh render for all ${thumbs.length} games? This may take a few minutes.`,
                    confirmText: 'Regenerate',
                    tone: 'primary',
                    onConfirm() {
                        const now = new Date().toISOString();
                        Store.data.thumbnails.forEach(t => { t.state = 'Ready'; t.updated = now; });
                        Store.log('Regenerated thumbnails', 'All games', thumbs.length + ' thumbnails');
                        Store.save();
                        toast('All thumbnails regenerated', 'success');
                        refreshPage();
                    }
                });
            };
        }
    };
};

/* ============================================================
   Forum images
   ============================================================ */

Views.forum = function () {
    const forum = Store.data.forum;
    const pending = forum.filter(f => f.status === 'Pending').length;
    const approved = forum.filter(f => f.status === 'Approved').length;
    const removed = forum.filter(f => f.status === 'Removed').length;

    return {
        title: 'Forum images',
        subtitle: 'Images attached to forum posts. Approve, reject or remove attachments.',
        html: `
            ${statsRow([
                { label: 'Attachments', value: fmtNum(forum.length), delta: 'all threads' },
                { label: 'Pending', value: fmtNum(pending), delta: 'awaiting review' },
                { label: 'Approved', value: fmtNum(approved), delta: 'visible in posts' },
                { label: 'Removed', value: fmtNum(removed), delta: 'hidden from forum' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Attachments</h3><span class="panel-link">${pending} waiting</span></div>
                <div id="forum-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: forum,
                initialFilters: { status: 'Pending' },
                searchKeys: ['title', 'thread', 'author'],
                searchPlaceholder: 'Search attachments…',
                empty: 'No forum attachments in this view.',
                filters: [
                    { key: 'status', label: 'Status', options: opts(['Pending', 'Approved', 'Removed']), match: (f, v) => f.status === v },
                    { key: 'thread', label: 'Thread', options: opts(['Trading Post', 'Show off your build', 'Help & Support', 'Off Topic', 'Clans & Groups', 'Site Feedback']), match: (f, v) => f.thread === v }
                ],
                columns: [
                    {
                        key: 'title', label: 'Attachment',
                        render: f => `<div class="cell-user">${assetThumb({ type: 'Decal' })}<div>
                            <div class="cell-title">${esc(f.title)}</div>
                            <div class="cell-sub">${esc(f.thread)} · #${f.id}</div>
                        </div></div>`
                    },
                    { key: 'author', label: 'Author' },
                    { key: 'uploaded', label: 'Uploaded', render: f => `<span title="${fmtDateTime(f.uploaded)}">${timeAgo(f.uploaded)}</span>` },
                    { key: 'reports', label: 'Reports', render: f => f.reports ? badge(f.reports + ' report' + (f.reports === 1 ? '' : 's'), 'red') : '<span class="muted">—</span>' },
                    { key: 'status', label: 'Status', render: f => badge(f.status, toneFor(f.status)) },
                    {
                        label: 'Actions', sortable: false,
                        render: f => f.status === 'Pending'
                            ? `<button class="btn btn-xs btn-success" data-act="approve" data-id="${f.id}">Approve</button>
                               <button class="btn btn-xs btn-danger" data-act="remove" data-id="${f.id}">Reject</button>`
                            : f.status === 'Approved'
                                ? `<button class="btn btn-xs btn-danger" data-act="remove" data-id="${f.id}">Remove</button>`
                                : `<button class="btn btn-xs" data-act="restore" data-id="${f.id}">Restore</button>`
                    }
                ],
                bulkActions: [
                    { label: 'Approve selected', act: 'approve', tone: 'success' },
                    { label: 'Remove selected', act: 'remove', tone: 'danger' }
                ],
                selectable: true,
                onAction(act, id) {
                    const f = Store.data.forum.find(x => x.id === id);
                    if (!f) return;

                    if (act === 'approve' || act === 'restore') {
                        f.status = 'Approved';
                        Store.log('Approved forum image', f.title, f.thread);
                    }
                    if (act === 'remove') {
                        f.status = 'Removed';
                        Store.log('Removed forum image', f.title, f.thread);
                    }

                    Store.save();
                    toast('Attachment ' + (f.status === 'Approved' ? 'approved' : 'removed'), 'success');
                    refreshPage();
                },
                onBulk(act, ids) {
                    const status = act === 'approve' ? 'Approved' : 'Removed';
                    ids.forEach(id => {
                        const f = Store.data.forum.find(x => x.id === id);
                        if (f) f.status = status;
                    });
                    Store.log(status === 'Approved' ? 'Approved forum images' : 'Removed forum images', ids.length + ' attachments', 'Bulk moderation');
                    Store.save();
                    toast(ids.length + ' attachment(s) updated', 'success');
                    refreshPage();
                }
            });

            root.querySelector('#forum-list').appendChild(list.el);
        }
    };
};

/* ============================================================
   Reports
   ============================================================ */

Views.reports = function () {
    const reports = Store.data.reports;
    const open = reports.filter(r => r.status === 'Open').length;
    const review = reports.filter(r => r.status === 'In Review').length;
    const resolved = reports.filter(r => r.status === 'Resolved').length;

    return {
        title: 'Reports',
        subtitle: 'Player reports for users, assets, games and forum posts.',
        html: `
            ${statsRow([
                { label: 'Open reports', value: fmtNum(open), delta: 'unclaimed' },
                { label: 'In review', value: fmtNum(review), delta: 'assigned to staff' },
                { label: 'Resolved', value: fmtNum(resolved), delta: 'last 30 days' },
                { label: 'Avg. response', value: '42m', delta: 'first reply' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Report queue</h3><span class="panel-link">${open + review} active</span></div>
                <div id="reports-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: reports,
                pageSize: 10,
                initialFilters: { status: 'Open' },
                searchKeys: ['target', 'reporter', 'reason', 'details'],
                searchPlaceholder: 'Search reports…',
                empty: 'No reports in this view.',
                filters: [
                    { key: 'status', label: 'Status', options: opts(['Open', 'In Review', 'Resolved', 'Dismissed']), match: (r, v) => r.status === v },
                    { key: 'type', label: 'Type', options: opts(['User', 'Asset', 'Game', 'Forum']), match: (r, v) => r.type === v },
                    { key: 'priority', label: 'Priority', options: opts(['Low', 'Normal', 'High', 'Critical']), match: (r, v) => r.priority === v }
                ],
                columns: [
                    { key: 'id', label: 'ID', className: 'mono', render: r => '#' + r.id },
                    { key: 'type', label: 'Type', render: r => badge(r.type, toneFor(r.type)) },
                    { key: 'target', label: 'Target', render: r => `<div class="cell-title">${esc(r.target)}</div><div class="cell-sub">${esc(r.reason)}</div>` },
                    { key: 'reporter', label: 'Reporter' },
                    { key: 'priority', label: 'Priority', render: r => badge(r.priority, toneFor(r.priority)) },
                    { key: 'date', label: 'Reported', render: r => `<span title="${fmtDateTime(r.date)}">${timeAgo(r.date)}</span>` },
                    { key: 'status', label: 'Status', render: r => badge(r.status, toneFor(r.status)) },
                    {
                        label: 'Actions', sortable: false,
                        render: r => `<button class="btn btn-xs" data-act="view" data-id="${r.id}">Open</button>
                            ${r.status === 'Open' || r.status === 'In Review'
                                ? `<button class="btn btn-xs btn-success" data-act="resolve" data-id="${r.id}">Resolve</button>`
                                : ''}`
                    }
                ],
                bulkActions: [
                    { label: 'Resolve selected', act: 'resolve', tone: 'success' },
                    { label: 'Dismiss selected', act: 'dismiss' }
                ],
                selectable: true,
                onAction(act, id) {
                    const r = Store.data.reports.find(x => x.id === id);
                    if (!r) return;

                    if (act === 'view') openReportModal(r);

                    if (act === 'resolve') {
                        r.status = 'Resolved';
                        Store.log('Resolved report', '#' + r.id, r.reason);
                        Store.save();
                        toast('Report #' + r.id + ' resolved', 'success');
                        refreshPage();
                    }
                },
                onBulk(act, ids) {
                    const status = act === 'resolve' ? 'Resolved' : 'Dismissed';
                    ids.forEach(id => {
                        const r = Store.data.reports.find(x => x.id === id);
                        if (r) r.status = status;
                    });
                    Store.log(status === 'Resolved' ? 'Resolved reports' : 'Dismissed reports', ids.length + ' reports', 'Bulk action');
                    Store.save();
                    toast(ids.length + ' report(s) updated', 'success');
                    refreshPage();
                }
            });

            root.querySelector('#reports-list').appendChild(list.el);
        }
    };
};

function openReportModal(r) {
    const body = `
        <div class="kv-grid">
            <div><span>Report</span><b>#${r.id} · ${esc(r.type)}</b></div>
            <div><span>Target</span><b>${esc(r.target)}</b></div>
            <div><span>Reporter</span><b>${esc(r.reporter)}</b></div>
            <div><span>Reported</span><b>${fmtDateTime(r.date)}</b></div>
            <div><span>Reason</span><b>${esc(r.reason)}</b></div>
            <div><span>Priority</span><b>${esc(r.priority)}</b></div>
        </div>
        <div class="banner banner-info" style="margin-top:10px">${esc(r.details)}</div>
        <label class="field" style="margin-top:10px"><span>Moderator note</span>
            <textarea data-note placeholder="Add context for the next moderator…"></textarea></label>`;

    openModal({
        title: 'Report #' + r.id,
        subtitle: r.status,
        body,
        footer: `<button class="btn" data-close>Close</button>
                 <span style="flex:1"></span>
                 ${r.type === 'User' ? `<button class="btn btn-danger" data-ban>Ban user</button>` : ''}
                 <button class="btn" data-review>Mark in review</button>
                 <button class="btn btn-success" data-resolve>Resolve</button>`,
        onMount(modal, close) {
            modal.querySelector('[data-review]').onclick = () => {
                r.status = 'In Review';
                Store.log('Reviewing report', '#' + r.id, r.reason);
                Store.save();
                close();
                toast('Report marked in review', 'success');
                refreshPage();
            };

            modal.querySelector('[data-resolve]').onclick = () => {
                const note = modal.querySelector('[data-note]').value.trim();
                r.status = 'Resolved';
                Store.log('Resolved report', '#' + r.id, note || r.reason);
                Store.save();
                close();
                toast('Report resolved', 'success');
                refreshPage();
            };

            const banBtn = modal.querySelector('[data-ban]');
            if (banBtn) {
                banBtn.onclick = () => {
                    const u = Store.data.users.find(x => x.name === r.target);
                    if (!u) { toast('Linked account not found', 'error'); return; }
                    close();
                    openBanModal(u);
                };
            }
        }
    });
}

/* ============================================================
   Chat log
   ============================================================ */

Views.chat = function () {
    const chat = Store.data.chat;
    const flagged = chat.filter(c => c.flagged).length;
    const today = chat.filter(c => Date.now() - new Date(c.time).getTime() < 86400000).length;

    return {
        title: 'Chat log',
        subtitle: 'Recent in-game chat. Flagged messages are caught by the auto-filter.',
        html: `
            ${statsRow([
                { label: 'Messages', value: fmtNum(chat.length), delta: 'last 72 hours' },
                { label: 'Flagged', value: fmtNum(flagged), delta: 'auto-filter hits' },
                { label: 'Today', value: fmtNum(today), delta: 'messages logged' },
                { label: 'Filter', value: Store.data.settings.autoFilter ? 'On' : 'Off', delta: 'chat moderation' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Message log</h3><a class="panel-link" href="#/settings">Filter settings →</a></div>
                <div id="chat-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: chat,
                pageSize: 14,
                selectable: true,
                initialFilters: { flagged: 'yes' },
                searchKeys: ['user', 'message', 'place'],
                searchPlaceholder: 'Search chat…',
                empty: 'No chat messages in this view.',
                filters: [
                    { key: 'flagged', label: 'Filter', options: [{ value: 'yes', label: 'Flagged only' }, { value: 'no', label: 'Clean only' }], match: (c, v) => v === 'yes' ? c.flagged : !c.flagged },
                    { key: 'channel', label: 'Channel', options: opts(['Public', 'System']), match: (c, v) => c.channel === v }
                ],
                columns: [
                    { key: 'user', label: 'User', render: c => `<div class="cell-title">${esc(c.user)}</div><div class="cell-sub">${esc(c.channel)}</div>` },
                    {
                        key: 'message', label: 'Message',
                        render: c => `<span class="${c.flagged ? 'link-red' : ''}">${esc(c.message)}</span>`
                    },
                    { key: 'place', label: 'Place' },
                    { key: 'time', label: 'Time', render: c => `<span title="${fmtDateTime(c.time)}">${timeAgo(c.time)}</span>` },
                    { key: 'flagged', label: 'Flag', render: c => c.flagged ? badge('Flagged', 'red') : '<span class="muted">—</span>' },
                    {
                        label: 'Actions', sortable: false,
                        render: c => `<button class="btn btn-xs" data-act="view" data-id="${c.id}">View</button>
                            <button class="btn btn-xs btn-danger" data-act="delete" data-id="${c.id}">Delete</button>`
                    }
                ],
                bulkActions: [
                    { label: 'Delete selected', act: 'delete', tone: 'danger' }
                ],
                onAction(act, id) {
                    const c = Store.data.chat.find(x => x.id === id);
                    if (!c) return;

                    if (act === 'view') openChatModal(c);

                    if (act === 'delete') {
                        Store.data.chat = Store.data.chat.filter(x => x.id !== id);
                        Store.log('Deleted chat message', c.user, c.message);
                        Store.save();
                        toast('Message deleted', 'success');
                        refreshPage();
                    }
                },
                onBulk(act, ids) {
                    if (act !== 'delete') return;
                    ids.forEach(id => {
                        const c = Store.data.chat.find(x => x.id === id);
                        if (c) Store.log('Deleted chat message', c.user, c.message);
                    });
                    Store.data.chat = Store.data.chat.filter(x => !ids.includes(x.id));
                    Store.save();
                    toast(ids.length + ' message(s) deleted', 'success');
                    refreshPage();
                }
            });

            root.querySelector('#chat-list').appendChild(list.el);
        }
    };
};

function openChatModal(c) {
    const body = `
        <div class="kv-grid">
            <div><span>User</span><b>${esc(c.user)}</b></div>
            <div><span>Place</span><b>${esc(c.place)}</b></div>
            <div><span>Channel</span><b>${esc(c.channel)}</b></div>
            <div><span>Sent</span><b>${fmtDateTime(c.time)}</b></div>
        </div>
        <div class="chat-quote ${c.flagged ? 'flagged' : ''}">${esc(c.message)}</div>
        ${c.flagged ? '<p class="small" style="color:#a51c30;margin-top:6px">This message matched the auto-filter.</p>' : ''}`;

    openModal({
        title: 'Chat message',
        body,
        footer: `<button class="btn" data-close>Close</button>
                 <span style="flex:1"></span>
                 <button class="btn" data-warn>Warn user</button>
                 <button class="btn btn-danger" data-ban>Ban user</button>
                 <button class="btn btn-danger" data-delete>Delete message</button>`,
        onMount(modal, close) {
            const user = Store.data.users.find(u => u.name === c.user);

            modal.querySelector('[data-warn]').onclick = () => {
                if (user) {
                    user.status = 'Warning';
                    Store.log('Warned user', c.user, 'Chat: ' + c.message);
                    Store.save();
                }
                close();
                toast(c.user + ' warned', 'success');
                refreshPage();
            };

            modal.querySelector('[data-ban]').onclick = () => {
                close();
                if (user) openBanModal(user);
                else toast('Linked account not found', 'error');
            };

            modal.querySelector('[data-delete]').onclick = () => {
                Store.data.chat = Store.data.chat.filter(x => x.id !== c.id);
                Store.log('Deleted chat message', c.user, c.message);
                Store.save();
                close();
                toast('Message deleted', 'success');
                refreshPage();
            };
        }
    });
}
