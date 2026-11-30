'use strict';

/* ============================================================
   OPTUM Admin — Groups, Economy, Promos, Audit, Settings
   ============================================================ */

/* ============================================================
   Groups
   ============================================================ */

Views.groups = function () {
    const groups = Store.data.groups;
    const locked = groups.filter(g => g.status === 'Locked').length;
    const members = groups.reduce((s, g) => s + g.members, 0);

    return {
        title: 'Groups',
        subtitle: 'Player-created groups, ownership and member counts.',
        actions: `<button class="btn btn-primary" data-header-act="new-group">New group</button>`,
        html: `
            ${statsRow([
                { label: 'Groups', value: fmtNum(groups.length), delta: 'all time' },
                { label: 'Members', value: fmtNum(members), delta: 'across all groups' },
                { label: 'Locked', value: fmtNum(locked), delta: 'frozen by staff' },
                { label: 'Largest group', value: fmtNum(Math.max(...groups.map(g => g.members), 0)), delta: 'members' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Group list</h3><span class="panel-link">${groups.length} groups</span></div>
                <div id="groups-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: groups,
                searchKeys: ['name', 'owner'],
                searchPlaceholder: 'Search groups…',
                empty: 'No groups yet. Use “New group” to create the first one.',
                filters: [
                    { key: 'status', label: 'Status', options: opts(['Open', 'Locked']), match: (g, v) => g.status === v }
                ],
                columns: [
                    {
                        key: 'name', label: 'Group',
                        render: g => `<div class="cell-user"><span class="avatar" style="background:hsl(${hueFor(g.name)},35%,45%)">${esc(initials(g.name))}</span>
                            <div><div class="cell-title">${esc(g.name)}</div><div class="cell-sub">Group ${g.id} · created ${fmtDate(g.created)}</div></div></div>`
                    },
                    { key: 'owner', label: 'Owner' },
                    { key: 'members', label: 'Members', render: g => fmtNum(g.members) },
                    { key: 'status', label: 'Status', render: g => badge(g.status, toneFor(g.status)) },
                    {
                        label: 'Actions', sortable: false,
                        render: g => `<button class="btn btn-xs" data-act="view" data-id="${g.id}">View</button>
                            <button class="btn btn-xs ${g.status === 'Locked' ? 'btn-success' : ''}" data-act="toggle" data-id="${g.id}">${g.status === 'Locked' ? 'Unlock' : 'Lock'}</button>
                            <button class="btn btn-xs btn-danger" data-act="delete" data-id="${g.id}">Delete</button>`
                    }
                ],
                onAction(act, id) {
                    const g = Store.data.groups.find(x => x.id === id);
                    if (!g) return;

                    if (act === 'view') {
                        openModal({
                            title: 'Group details',
                            body: `
                                <div class="profile-head">
                                    <span class="avatar avatar-lg" style="background:hsl(${hueFor(g.name)},35%,45%)">${esc(initials(g.name))}</span>
                                    <div>
                                        <div class="profile-name">${esc(g.name)}</div>
                                        <div class="profile-sub">Owned by ${esc(g.owner)}</div>
                                        <div class="profile-badges">${badge(g.status, toneFor(g.status))} ${badge(fmtNum(g.members) + ' members', 'gray')}</div>
                                    </div>
                                </div>
                                <div class="kv-grid">
                                    <div><span>Group ID</span><b>${g.id}</b></div>
                                    <div><span>Created</span><b>${fmtDate(g.created)}</b></div>
                                    <div><span>Members</span><b>${fmtNum(g.members)}</b></div>
                                    <div><span>Owner</span><b>${esc(g.owner)}</b></div>
                                </div>`,
                            footer: `<button class="btn" data-close>Close</button>`
                        });
                    }

                    if (act === 'toggle') {
                        g.status = g.status === 'Locked' ? 'Open' : 'Locked';
                        Store.log(g.status === 'Locked' ? 'Locked group' : 'Unlocked group', g.name, '');
                        Store.save();
                        toast(g.name + ' ' + (g.status === 'Locked' ? 'locked' : 'unlocked'), 'success');
                        refreshPage();
                    }

                    if (act === 'delete') {
                        confirmDialog({
                            title: 'Delete group',
                            message: `Delete <b>${esc(g.name)}</b> and remove all ${fmtNum(g.members)} members? This cannot be undone.`,
                            confirmText: 'Delete group',
                            onConfirm() {
                                Store.data.groups = Store.data.groups.filter(x => x.id !== id);
                                Store.log('Deleted group', g.name, fmtNum(g.members) + ' members');
                                Store.save();
                                toast('Group deleted', 'success');
                                refreshPage();
                            }
                        });
                    }
                }
            });

            root.querySelector('#groups-list').appendChild(list.el);

            root.querySelector('[data-header-act="new-group"]').onclick = () => {
                openModal({
                    title: 'New group',
                    body: `<div class="form-grid one">
                        <label class="field"><span>Group name</span><input data-f="name" placeholder="e.g. Sword Fighters Clan"></label>
                        <label class="field"><span>Owner</span><input data-f="owner" value="User"></label>
                        <label class="field"><span>Status</span><select data-f="status">${options(['Open', 'Locked'], 'Open')}</select></label>
                    </div>`,
                    footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-create>Create group</button>`,
                    onMount(modal, close) {
                        modal.querySelector('[data-create]').onclick = () => {
                            const name = modal.querySelector('[data-f="name"]').value.trim();
                            if (!name) { toast('Group name is required', 'error'); return; }
                            Store.data.groups.push({
                                id: Store.nextId('groups'),
                                name,
                                owner: modal.querySelector('[data-f="owner"]').value.trim() || 'User',
                                members: 0,
                                status: modal.querySelector('[data-f="status"]').value,
                                created: new Date().toISOString()
                            });
                            Store.log('Created group', name, '');
                            Store.save();
                            close();
                            toast('Group created', 'success');
                            refreshPage();
                        };
                    }
                });
            };
        }
    };
};

/* ============================================================
   Economy
   ============================================================ */

Views.economy = function () {
    const d = Store.data;
    const tx = d.tx;
    const days = d.metrics.days;
    const labels = days.map(x => x.label);
    const revenue = days.map(x => x.revenue);
    const totalRevenue = revenue.reduce((a, b) => a + b, 0);
    const pending = tx.filter(t => t.status === 'Pending').length;
    const robux = d.users.reduce((s, u) => s + u.robux, 0);
    const tix = d.users.reduce((s, u) => s + u.tix, 0);
    const s = d.settings;

    return {
        title: 'Economy',
        subtitle: 'Transactions, currency supply and marketplace settings.',
        html: `
            ${statsRow([
                { label: 'Revenue (14d)', value: 'R$ ' + fmtNum(totalRevenue), delta: 'gross sales' },
                { label: 'Transactions', value: fmtNum(tx.length), delta: `${pending} pending` },
                { label: 'Robux in circulation', value: fmtNum(robux), delta: 'all accounts' },
                { label: 'Tickets in circulation', value: fmtNum(tix), delta: 'all accounts' }
            ])}

            <div class="grid-2">
                <div class="panel">
                    <div class="panel-head"><h3>Revenue — last 14 days</h3><span class="panel-link">R$ ${fmtNum(totalRevenue)}</span></div>
                    <div class="panel-body">${barChart(revenue, labels)}</div>
                </div>
                <div class="panel">
                    <div class="panel-head"><h3>Market settings</h3></div>
                    <div class="panel-body">
                        <div class="form-grid">
                            <label class="field"><span>Daily tickets</span><input type="number" min="0" data-s="dailyTix" value="${s.dailyTix}"></label>
                            <label class="field"><span>Signup bonus (R$)</span><input type="number" min="0" data-s="signupBonus" value="${s.signupBonus}"></label>
                            <label class="field"><span>Market tax (%)</span><input type="number" min="0" max="90" data-s="marketTax" value="${s.marketTax}"></label>
                            <label class="field"><span>Robux per USD</span><input type="number" min="1" data-s="robuxPerUsd" value="${s.robuxPerUsd}"></label>
                        </div>
                        <button class="btn btn-primary" style="margin-top:9px" data-save-econ>Save settings</button>
                    </div>
                </div>
            </div>

            <div class="panel">
                <div class="panel-head"><h3>Transactions</h3><span class="panel-link">${tx.length} records</span></div>
                <div id="tx-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: tx,
                pageSize: 10,
                searchKeys: ['user', 'item', 'type'],
                searchPlaceholder: 'Search transactions…',
                empty: 'No transactions yet. Purchases and payouts will appear here.',
                filters: [
                    { key: 'type', label: 'Type', options: opts(['Purchase', 'Sale', 'Payout', 'Refund', 'Promo']), match: (t, v) => t.type === v },
                    { key: 'status', label: 'Status', options: opts(['Completed', 'Pending']), match: (t, v) => t.status === v },
                    { key: 'currency', label: 'Currency', options: opts(['R$', 'Tix']), match: (t, v) => t.currency === v }
                ],
                columns: [
                    { key: 'id', label: 'ID', className: 'mono', render: t => '#' + t.id },
                    { key: 'user', label: 'User' },
                    { key: 'type', label: 'Type', render: t => badge(t.type, t.type === 'Refund' ? 'red' : t.type === 'Payout' ? 'purple' : 'blue') },
                    { key: 'item', label: 'Item' },
                    { key: 'amount', label: 'Amount', className: 'nowrap', render: t => `<b>${esc(t.currency)} ${fmtNum(t.amount)}</b>` },
                    { key: 'date', label: 'Date', render: t => `<span title="${fmtDateTime(t.date)}">${timeAgo(t.date)}</span>` },
                    { key: 'status', label: 'Status', render: t => badge(t.status, toneFor(t.status)) }
                ]
            });

            root.querySelector('#tx-list').appendChild(list.el);

            root.querySelector('[data-save-econ]').onclick = () => {
                s.dailyTix = Math.max(0, Number(root.querySelector('[data-s="dailyTix"]').value) || 0);
                s.signupBonus = Math.max(0, Number(root.querySelector('[data-s="signupBonus"]').value) || 0);
                s.marketTax = Math.min(90, Math.max(0, Number(root.querySelector('[data-s="marketTax"]').value) || 0));
                s.robuxPerUsd = Math.max(1, Number(root.querySelector('[data-s="robuxPerUsd"]').value) || 1);
                Store.log('Changed settings', 'Economy', `Daily tix ${s.dailyTix}, bonus ${s.signupBonus}, tax ${s.marketTax}%, R$/USD ${s.robuxPerUsd}`);
                Store.save();
                toast('Economy settings saved', 'success');
                refreshPage();
            };
        }
    };
};

/* ============================================================
   Promo codes
   ============================================================ */

Views.promos = function () {
    const promos = Store.data.promos;
    const active = promos.filter(p => p.active).length;
    const redemptions = promos.reduce((s, p) => s + p.uses, 0);

    return {
        title: 'Promo codes',
        subtitle: 'Reward codes, usage limits and expiry dates.',
        actions: `<button class="btn btn-primary" data-header-act="new-promo">New promo code</button>`,
        html: `
            ${statsRow([
                { label: 'Promo codes', value: fmtNum(promos.length), delta: `${active} active` },
                { label: 'Redemptions', value: fmtNum(redemptions), delta: 'all time' },
                { label: 'Active codes', value: fmtNum(active), delta: 'redeemable now' },
                { label: 'Expired', value: fmtNum(promos.length - active), delta: 'no longer valid' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Codes</h3><span class="panel-link">${active} active</span></div>
                <div id="promos-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: promos,
                searchKeys: ['code', 'reward'],
                searchPlaceholder: 'Search codes…',
                empty: 'No promo codes yet. Use “New promo code” to create one.',
                filters: [
                    { key: 'active', label: 'State', options: [{ value: 'yes', label: 'Active' }, { value: 'no', label: 'Inactive' }], match: (p, v) => v === 'yes' ? p.active : !p.active }
                ],
                columns: [
                    { key: 'code', label: 'Code', render: p => `<span class="mono" style="font-size:11.5px;font-weight:bold">${esc(p.code)}</span>` },
                    { key: 'reward', label: 'Reward' },
                    {
                        key: 'uses', label: 'Uses',
                        render: p => `${fmtNum(p.uses)} / ${fmtNum(p.maxUses)} ${progress(Math.round((p.uses / Math.max(1, p.maxUses)) * 100))}`
                    },
                    { key: 'expires', label: 'Expires', render: p => p.active ? `<span title="${fmtDateTime(p.expires)}">${timeAgo(p.expires)}</span>` : fmtDate(p.expires) },
                    { key: 'active', label: 'State', render: p => p.active ? badge('Active', 'green') : badge('Inactive', 'gray') },
                    {
                        label: 'Actions', sortable: false,
                        render: p => `<button class="btn btn-xs" data-act="copy" data-id="${p.id}">Copy</button>
                            <button class="btn btn-xs ${p.active ? '' : 'btn-success'}" data-act="toggle" data-id="${p.id}">${p.active ? 'Disable' : 'Enable'}</button>
                            <button class="btn btn-xs btn-danger" data-act="delete" data-id="${p.id}">Delete</button>`
                    }
                ],
                onAction(act, id) {
                    const p = Store.data.promos.find(x => x.id === id);
                    if (!p) return;

                    if (act === 'copy') {
                        const text = p.code;
                        if (navigator.clipboard && navigator.clipboard.writeText) {
                            navigator.clipboard.writeText(text).then(
                                () => toast('Copied ' + text, 'success'),
                                () => toast(text, 'info')
                            );
                        } else {
                            toast(text, 'info');
                        }
                    }

                    if (act === 'toggle') {
                        p.active = !p.active;
                        Store.log(p.active ? 'Enabled promo code' : 'Disabled promo code', p.code, p.reward);
                        Store.save();
                        toast(p.code + (p.active ? ' enabled' : ' disabled'), 'success');
                        refreshPage();
                    }

                    if (act === 'delete') {
                        confirmDialog({
                            title: 'Delete promo code',
                            message: `Delete <b>${esc(p.code)}</b>? Players will no longer be able to redeem it.`,
                            confirmText: 'Delete',
                            onConfirm() {
                                Store.data.promos = Store.data.promos.filter(x => x.id !== id);
                                Store.log('Deleted promo code', p.code, p.reward);
                                Store.save();
                                toast('Promo code deleted', 'success');
                                refreshPage();
                            }
                        });
                    }
                }
            });

            root.querySelector('#promos-list').appendChild(list.el);

            root.querySelector('[data-header-act="new-promo"]').onclick = () => {
                openModal({
                    title: 'New promo code',
                    body: `<div class="form-grid">
                        <label class="field full"><span>Code</span><input data-f="code" placeholder="e.g. SUMMER2016" style="text-transform:uppercase"></label>
                        <label class="field"><span>Reward</span><input data-f="reward" placeholder="e.g. 500 Tix"></label>
                        <label class="field"><span>Max uses</span><input type="number" min="1" data-f="maxUses" value="100"></label>
                        <label class="field"><span>Expires</span><input type="date" data-f="expires"></label>
                        <label class="field"><span>State</span><select data-f="active">${options(['Active', 'Inactive'], 'Active')}</select></label>
                    </div>`,
                    footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-create>Create code</button>`,
                    onMount(modal, close) {
                        modal.querySelector('[data-create]').onclick = () => {
                            const code = modal.querySelector('[data-f="code"]').value.trim().toUpperCase();
                            const reward = modal.querySelector('[data-f="reward"]').value.trim();
                            if (!code) { toast('Code is required', 'error'); return; }
                            if (Store.data.promos.some(p => p.code.toUpperCase() === code)) {
                                toast('That code already exists', 'error');
                                return;
                            }
                            if (!reward) { toast('Reward is required', 'error'); return; }

                            const dateVal = modal.querySelector('[data-f="expires"]').value;
                            const expires = dateVal ? new Date(dateVal + 'T23:59:59').toISOString() : daysAhead(30);

                            Store.data.promos.push({
                                id: Store.nextId('promos'),
                                code,
                                reward,
                                uses: 0,
                                maxUses: Math.max(1, Number(modal.querySelector('[data-f="maxUses"]').value) || 100),
                                expires,
                                active: modal.querySelector('[data-f="active"]').value === 'Active'
                            });
                            Store.log('Created promo code', code, reward);
                            Store.save();
                            close();
                            toast('Promo code created', 'success');
                            refreshPage();
                        };
                    }
                });
            };
        }
    };
};

/* ============================================================
   Audit log
   ============================================================ */

Views.audit = function () {
    const audit = Store.data.audit;
    const admins = Array.from(new Set(audit.map(a => a.admin)));
    const today = audit.filter(a => Date.now() - new Date(a.time).getTime() < 86400000).length;

    return {
        title: 'Audit log',
        subtitle: 'Every moderation and configuration action, newest first.',
        actions: `<button class="btn" data-header-act="export">Export JSON</button>`,
        html: `
            ${statsRow([
                { label: 'Entries', value: fmtNum(audit.length), delta: 'last 400 kept' },
                { label: 'Today', value: fmtNum(today), delta: 'actions logged' },
                { label: 'Staff active', value: fmtNum(admins.length), delta: 'in this log' },
                { label: 'Retention', value: '400', delta: 'most recent entries' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Activity</h3><span class="panel-link">newest first</span></div>
                <div id="audit-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: audit,
                pageSize: 15,
                searchKeys: ['admin', 'action', 'target', 'details'],
                searchPlaceholder: 'Search audit log…',
                empty: 'No admin actions yet. Everything you do in the panel is logged here.',
                filters: [
                    { key: 'admin', label: 'Admin', options: opts(admins), match: (a, v) => a.admin === v }
                ],
                columns: [
                    { key: 'time', label: 'Time', className: 'nowrap', render: a => `<span title="${fmtDateTime(a.time)}">${timeAgo(a.time)}</span>` },
                    { key: 'admin', label: 'Admin', render: a => `<b>${esc(a.admin)}</b>` },
                    { key: 'action', label: 'Action' },
                    { key: 'target', label: 'Target' },
                    { key: 'details', label: 'Details', render: a => `<span class="muted">${esc(a.details || '—')}</span>` },
                    { key: 'ip', label: 'IP', className: 'mono' }
                ]
            });

            root.querySelector('#audit-list').appendChild(list.el);

            root.querySelector('[data-header-act="export"]').onclick = () => {
                downloadFile('optum-audit-log.json', JSON.stringify(Store.data.audit, null, 2));
                toast('Audit log exported', 'success');
            };
        }
    };
};

/* ============================================================
   Settings
   ============================================================ */

Views.settings = function () {
    const s = Store.data.settings;

    return {
        title: 'Settings',
        subtitle: 'Site configuration, moderation policy and panel maintenance.',
        html: `
            <div class="panel">
                <div class="panel-head">
                    <h3>Server connection</h3>
                    <span class="panel-link">${Api.configured ? 'Live server' : 'Demo mode'}</span>
                </div>
                <div class="panel-body">
                    <div class="kv-grid kv-grid-3">
                        <div><span>Site link</span><b>${esc(Api.rawBase)}</b></div>
                        <div><span>Mode</span><b>${Api.configured ? 'Live server' : 'Local demo'}</b></div>
                        <div><span>Admin session</span><b>${Api.session ? esc(Api.session.name + ' · ' + Api.session.rank) : (Api.configured ? 'Not connected' : 'Local owner')}</b></div>
                        <div><span>Users source</span><b>${Api.usersLoaded ? 'Optum server' : 'This browser'}</b></div>
                        <div><span>Last sync</span><b>${Api.lastSync ? timeAgo(Api.lastSync) : '—'}</b></div>
                        <div><span>Session endpoint</span><b>${esc(API_ROUTES.session)}</b></div>
                    </div>
                    <p class="small muted" style="margin-top:8px">${Api.configured
                        ? `Connected to <b>${esc(Api.rawBase)}</b>. Change <code>SITE_LINK</code> in <code>js/api.js</code> to point the panel at another server.`
                        : `Set <code>SITE_LINK</code> in <code>js/api.js</code> (currently <b>${esc(Api.rawBase)}</b>) to check admin sessions and load real users from the Optum server.`}</p>
                    <div class="btn-row">
                        <button class="btn btn-blue" data-test-api>Test connection</button>
                        <button class="btn" data-reload-users>Reload users</button>
                    </div>
                </div>
            </div>

            <div class="grid-2">
                <div class="panel">
                    <div class="panel-head"><h3>Site</h3></div>
                    <div class="panel-body">
                        <div class="form-grid one">
                            <label class="field"><span>Site name</span><input data-s="siteName" value="${esc(s.siteName)}"></label>
                            <label class="field"><span>Tagline</span><input data-s="tagline" value="${esc(s.tagline)}"></label>
                        </div>
                        <div class="switch-row" style="margin-top:8px">
                            <div><span class="switch-label">Maintenance mode</span>
                                <span class="switch-hint">Only staff can access the site.</span></div>
                            <label class="switch"><input type="checkbox" data-s="maintenance"${s.maintenance ? ' checked' : ''}><span></span></label>
                        </div>
                        <div class="switch-row">
                            <div><span class="switch-label">Allow signups</span>
                                <span class="switch-hint">New accounts can be created.</span></div>
                            <label class="switch"><input type="checkbox" data-s="signups"${s.signups ? ' checked' : ''}><span></span></label>
                        </div>
                        <div class="switch-row">
                            <div><span class="switch-label">Allow guests</span>
                                <span class="switch-hint">Temporary sessions when signups are closed.</span></div>
                            <label class="switch"><input type="checkbox" data-s="guestsAllowed"${s.guestsAllowed ? ' checked' : ''}><span></span></label>
                        </div>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Moderation</h3></div>
                    <div class="panel-body">
                        <div class="switch-row">
                            <div><span class="switch-label">Auto-filter chat</span>
                                <span class="switch-hint">Block messages containing banned words.</span></div>
                            <label class="switch"><input type="checkbox" data-s="autoFilter"${s.autoFilter ? ' checked' : ''}><span></span></label>
                        </div>
                        <div class="switch-row">
                            <div><span class="switch-label">Require asset approval</span>
                                <span class="switch-hint">New uploads stay hidden until reviewed.</span></div>
                            <label class="switch"><input type="checkbox" data-s="requireAssetApproval"${s.requireAssetApproval ? ' checked' : ''}><span></span></label>
                        </div>
                        <div class="form-grid" style="margin-top:8px">
                            <label class="field"><span>Reports before auto-hide</span><input type="number" min="1" data-s="maxReports" value="${s.maxReports}"></label>
                        </div>
                        <label class="field" style="margin-top:8px"><span>Banned words (one per line)</span>
                            <textarea data-s="bannedWords" rows="4">${esc(s.bannedWords)}</textarea></label>
                    </div>
                </div>
            </div>

            <div class="grid-2">
                <div class="panel">
                    <div class="panel-head"><h3>Integrations</h3></div>
                    <div class="panel-body">
                        <div class="form-grid one">
                            <label class="field"><span>Discord webhook</span><input data-s="discordWebhook" value="${esc(s.discordWebhook)}" placeholder="https://discord.com/api/webhooks/…"></label>
                            <label class="field"><span>Status page webhook</span><input data-s="statusWebhook" value="${esc(s.statusWebhook)}" placeholder="https://…"></label>
                        </div>
                        <p class="small muted" style="margin-top:7px">Webhooks are stored locally in this demo panel. Wire them to your backend to send real alerts.</p>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Danger zone</h3></div>
                    <div class="panel-body">
                        <div class="danger-zone">
                            <h3>${Api.configured ? 'Reset local cache' : 'Reset demo data'}</h3>
                            <p>${Api.configured
                                ? 'Live server mode: this only clears the data cached in this browser. Nothing is deleted from the Optum server.'
                                : 'Restores every section to the original seeded dataset. All changes made in this panel are lost.'}</p>
                            <button class="btn btn-danger" data-reset>${Api.configured ? 'Clear local cache' : 'Reset all data'}</button>
                        </div>
                        <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">
                            <button class="btn" data-export>Export database</button>
                            <button class="btn" data-clear-audit>Clear audit log</button>
                        </div>
                    </div>
                </div>
            </div>

            <div class="panel">
                <div class="panel-head"><h3>Save</h3><span class="panel-link">changes are logged</span></div>
                <div class="panel-body">
                    <button class="btn btn-primary" data-save>Save all settings</button>
                    <span class="small muted" style="margin-left:8px">Some settings need a page reload to apply.</span>
                </div>
            </div>`,
        init(root) {
            const get = key => root.querySelector(`[data-s="${key}"]`);

            const testBtn = root.querySelector('[data-test-api]');
            if (testBtn) testBtn.onclick = async () => {
                if (!Api.configured) {
                    toast('SITE LINK HERE is not set in js/api.js', 'info');
                    return;
                }
                testBtn.disabled = true;
                try {
                    await Api.checkSession();
                    await Api.loadUsers();
                    toast('Connected to ' + Api.rawBase, 'success');
                    refreshPage();
                } catch (err) {
                    handleApiError(err, 'Connection test failed');
                } finally {
                    testBtn.disabled = false;
                }
            };

            const reloadBtn = root.querySelector('[data-reload-users]');
            if (reloadBtn) reloadBtn.onclick = async () => {
                if (!Api.configured) {
                    toast('Demo mode — there is no server to load from', 'info');
                    return;
                }
                reloadBtn.disabled = true;
                try {
                    Store.data.users = await Api.loadUsers();
                    toast('Users reloaded from the server', 'success');
                    refreshPage();
                } catch (err) {
                    handleApiError(err, 'Could not load users');
                } finally {
                    reloadBtn.disabled = false;
                }
            };

            root.querySelector('[data-save]').onclick = () => {
                s.siteName = get('siteName').value.trim() || 'OPTUM';
                s.tagline = get('tagline').value.trim();
                s.maintenance = get('maintenance').checked;
                s.signups = get('signups').checked;
                s.guestsAllowed = get('guestsAllowed').checked;
                s.autoFilter = get('autoFilter').checked;
                s.requireAssetApproval = get('requireAssetApproval').checked;
                s.maxReports = Math.max(1, Number(get('maxReports').value) || 3);
                s.bannedWords = get('bannedWords').value;
                s.discordWebhook = get('discordWebhook').value.trim();
                s.statusWebhook = get('statusWebhook').value.trim();

                Store.log('Changed settings', 'Site settings', 'Full configuration saved');
                Store.save();
                toast('Settings saved', 'success');
                refreshPage();
            };

            root.querySelector('[data-reset]').onclick = () => {
                confirmDialog({
                    title: 'Reset all data',
                    message: 'Restore the original demo dataset? Every change you made in this panel will be lost.',
                    confirmText: 'Reset everything',
                    onConfirm() {
                        Store.reset();
                        toast('Demo data restored', 'success');
                        refreshPage();
                    }
                });
            };

            root.querySelector('[data-export]').onclick = () => {
                downloadFile('optum-admin-db.json', JSON.stringify(Store.data, null, 2));
                toast('Database exported', 'success');
            };

            root.querySelector('[data-clear-audit]').onclick = () => {
                confirmDialog({
                    title: 'Clear audit log',
                    message: 'Delete every audit entry? This cannot be undone.',
                    confirmText: 'Clear log',
                    onConfirm() {
                        Store.data.audit = [];
                        Store.save();
                        toast('Audit log cleared', 'success');
                        refreshPage();
                    }
                });
            };
        }
    };
};
