'use strict';

/* ============================================================
   OPTUM Admin — Account Summary page
   Route: #/user/<id>
   ============================================================ */

function userStatusLabel(u) {
    return u.status === 'Active' ? 'OK' : u.status;
}

/* True when the signed-in admin may edit accounts (always true in demo mode). */
function canEditUser() {
    return !Api.configured || Api.can('users.edit');
}

/* Applies a profile change locally and mirrors it to the server when connected. */
function saveUserPatch(u, patch, logAction, logDetail) {
    Object.assign(u, patch);
    Store.log(logAction, u.name, logDetail || '');
    Store.save();

    if (Api.configured) {
        Api.updateUser(u.id, patch).catch(err => {
            toast('Server rejected the change: ' + err.message, 'error');
        });
    }
}

function userItemCount(u) {
    const inv = (u.inventory || []).length;
    const assets = Store.data.assets.filter(a => a.creator === u.name).length;
    const catalog = Store.data.catalog.filter(i => i.creator === u.name).length;
    return inv + assets + catalog;
}

function userPlaceCount(u) {
    return Store.data.games.filter(g => g.creator === u.name).length;
}

function renameUserReferences(u, newName) {
    const old = u.name;
    u.name = newName;

    Store.data.bans.forEach(b => { if (b.userId === u.id) b.userName = newName; });
    (Store.data.warnings || []).forEach(w => { if (w.userId === u.id) w.userName = newName; });
    Store.data.chat.forEach(c => { if (c.user === old) c.user = newName; });
    Store.data.reports.forEach(r => { if (r.type === 'User' && r.target === old) r.target = newName; });
    Store.data.games.forEach(g => { if (g.creator === old) g.creator = newName; });
    Store.data.assets.forEach(a => { if (a.creator === old) a.creator = newName; });
    Store.data.catalog.forEach(i => { if (i.creator === old) i.creator = newName; });
    Store.data.groups.forEach(g => { if (g.owner === old) g.owner = newName; });

    return old;
}

function punishmentState(p) {
    if (p.kind === 'Warning') return p.raw.active === false ? 'Removed' : 'Active';
    if (!p.raw.active) return 'Lifted';
    if (p.raw.expires && new Date(p.raw.expires).getTime() < Date.now()) return 'Expired';
    return 'Active';
}

function syncModerationStatus(u) {
    const hasBan = Store.data.bans.some(b => b.userId === u.id && b.active);
    const hasWarning = (Store.data.warnings || []).some(w => w.userId === u.id && w.active !== false);

    if (hasBan) u.status = 'Banned';
    else if (hasWarning) u.status = 'Warning';
    else if (u.status === 'Banned' || u.status === 'Warning') u.status = 'Active';
}

function collectPunishments(u) {
    const bans = Store.data.bans
        .filter(b => b.userId === u.id)
        .map(b => ({ kind: 'Ban', raw: b, date: b.date }));

    const warnings = (Store.data.warnings || [])
        .filter(w => w.userId === u.id)
        .map(w => ({ kind: 'Warning', raw: w, date: w.date }));

    return bans.concat(warnings).sort((a, b) => new Date(b.date) - new Date(a.date));
}

/* ============================================================
   Account page
   ============================================================ */

Views.userAccount = function (id) {
    const u = Store.user(id);

    if (!u) {
        return {
            title: 'Account not found',
            subtitle: 'No account exists with that ID.',
            html: `<div class="banner">User #${esc(id)} does not exist. <a href="#/users">Back to users</a></div>`,
            init() {}
        };
    }

    const punishments = collectPunishments(u);
    const reports = Store.data.reports.filter(r => r.type === 'User' && r.target === u.name);
    const inventory = u.inventory || [];
    const items = userItemCount(u);
    const places = userPlaceCount(u);
    const friends = u.friends || 0;
    const location = u.location || (isOnline(u) ? 'Website' : 'Offline');
    const statusOk = u.status === 'Active';

    const punishmentRows = punishments.length ? punishments.map(p => {
        const state = punishmentState(p);
        const active = state === 'Active';
        const expiration = p.kind === 'Ban'
            ? (p.raw.expires ? fmtDateTime(p.raw.expires) : 'Never')
            : '—';

        const action = active
            ? (p.kind === 'Ban'
                ? `<button class="btn btn-xs btn-success" data-punish-act="lift" data-id="${p.raw.id}">Lift</button>`
                : `<button class="btn btn-xs" data-punish-act="remove-warning" data-id="${p.raw.id}">Remove</button>`)
            : `<span class="muted">${esc(state)}</span>`;

        return `<tr>
            <td class="mono">#${p.raw.id}</td>
            <td>${badge(p.kind, p.kind === 'Ban' ? 'red' : 'amber')}</td>
            <td>${esc(p.raw.by || 'User')}</td>
            <td>${fmtDateTime(p.raw.date)}</td>
            <td>${expiration}</td>
            <td>${action}</td>
        </tr>`;
    }).join('') : '<tr><td colspan="6" class="empty">None.</td></tr>';

    const reportRows = reports.length ? reports.map(r => `<tr>
        <td class="mono">#${r.id}</td>
        <td>${esc(r.reason)}</td>
        <td>${badge(r.status, toneFor(r.status))}</td>
        <td>${fmtDateTime(r.date)}</td>
        <td><button class="btn btn-xs" data-report-open="${r.id}">Open</button></td>
    </tr>`).join('') : '<tr><td colspan="5" class="empty">None.</td></tr>';

    const inventoryRows = inventory.length ? inventory.map(item => `<tr>
        <td class="mono">${item.assetId}</td>
        <td>${esc(item.name)}</td>
        <td>${esc(item.type)}</td>
        <td><button class="btn btn-xs" data-remove-asset="${item.assetId}">Remove</button></td>
    </tr>`).join('') : '<tr><td colspan="4" class="empty">None.</td></tr>';

    const html = `
        <div class="account-layout">
            <div class="account-col">

                <div class="panel">
                    <div class="panel-head"><h3>Account Summary</h3><span class="panel-link">ID ${u.id}</span></div>
                    <div class="panel-body">
                        <div class="summary-list">
                            <div class="summary-row"><span>User Name:</span><b>${esc(u.name)}</b></div>
                            <div class="summary-row"><span>Moderation Status:</span><b class="${statusOk ? 'status-ok' : 'status-bad'}">${esc(userStatusLabel(u))}</b></div>
                            <div class="summary-row"><span>Rank:</span><b>${esc(u.rank)}</b></div>
                            <div class="summary-row"><span>Builders Club Member:</span><b>${u.bc !== 'None' ? 'Yes' : 'No'}</b></div>
                            <div class="summary-row"><span>Builders Club Type:</span><b>${esc(u.bc || 'None')}</b></div>
                            <div class="summary-row"><span>Builders Club Expiration Date:</span><b>${u.bcExpires ? fmtDate(u.bcExpires) : 'N/A'}</b></div>
                            <div class="summary-row"><span>ROBUX:</span><b>${fmtNum(u.robux)}</b></div>
                            <div class="summary-row"><span>Tickets:</span><b>${fmtNum(u.tix)}</b></div>
                            <div class="summary-row"><span>Current Location:</span><b>[ ${esc(location)} ]</b></div>
                            <div class="summary-row"><span>Joined:</span><b>${fmtDateTime(u.created)}</b></div>
                            <div class="summary-row"><span>Last Online:</span><b>${fmtDateTime(u.lastOnline)}</b></div>
                            <div class="summary-row"><span>Items / Places / Friends:</span><b>${items} / ${places} / ${friends}</b></div>
                            <div class="summary-row"><span>Two-factor:</span><b>${u.twoFA && u.twoFA.enabled ? 'On (' + esc(u.twoFA.method) + ')' : 'Off'}</b></div>
                        </div>

                        <div class="summary-avatar">
                            ${avatar(u, 'avatar-lg')}
                            <div class="cell-sub">${esc(u.name)}</div>
                        </div>

                        <div class="user-links">
                            <a href="#" data-demo-link="User homepage">User homepage</a>
                            <a href="#" data-demo-link="Customer Service page">Customer Service page</a>
                            <a href="#" data-demo-link="Inventory">Inventory</a>
                        </div>

                        <div class="summary-search">
                            <div class="inline-form">
                                <label class="field"><span>User ID</span><input data-search-id placeholder="e.g. 1"></label>
                                <button class="btn btn-blue" data-search-id-btn>Search</button>
                            </div>
                            <div class="inline-form">
                                <label class="field"><span>User Name</span><input data-search-name placeholder="e.g. User"></label>
                                <button class="btn btn-blue" data-search-name-btn>Search</button>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Punishments</h3><span class="panel-link">${punishments.length} record${punishments.length === 1 ? '' : 's'}</span></div>
                    <div class="panel-body flush">
                        <table class="data-table table-blue">
                            <thead><tr><th>ID</th><th>Action</th><th>Moderator</th><th>Created</th><th>Expiration</th><th></th></tr></thead>
                            <tbody>${punishmentRows}</tbody>
                        </table>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Ban</h3></div>
                    <div class="panel-body">
                        <div class="form-grid one">
                            <label class="field"><span>Reason</span>
                                <select data-ban-reason>${options(['Unspecified', ...BAN_REASONS], 'Unspecified')}</select>
                            </label>
                            <label class="field"><span>Days (empty = forever)</span>
                                <input type="number" min="1" data-ban-days placeholder="Forever">
                            </label>
                            <label class="field"><span>Note</span>
                                <textarea data-ban-note placeholder="Optional internal note…"></textarea>
                            </label>
                        </div>
                        <div class="btn-row"><button class="btn btn-blue" data-ban-user>Ban user</button></div>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Warn</h3></div>
                    <div class="panel-body">
                        <label class="field"><span>Warning note</span>
                            <textarea data-warn-note placeholder="Reason shown to the user…"></textarea>
                        </label>
                        <div class="btn-row"><button class="btn btn-blue" data-warn-user>Warn user</button></div>
                    </div>
                </div>

            </div>

            <div class="account-col">

                <div class="panel">
                    <div class="panel-head"><h3>Update User</h3></div>
                    <div class="panel-body">
                        <div class="inline-form">
                            <label class="field"><span>User Name</span><input data-rename value="${esc(u.name)}"></label>
                            <button class="btn btn-blue" data-rename-btn>Rename</button>
                        </div>

                        <label class="field" style="margin-top:8px"><span>User Blurb</span>
                            <textarea data-blurb>${esc(u.blurb || '')}</textarea>
                        </label>
                        <div class="btn-row"><button class="btn btn-blue" data-save-blurb>Save blurb</button></div>

                        <div class="inline-form" style="margin-top:8px">
                            <label class="field"><span>Status</span><input data-status value="${esc(u.profileStatus || '')}"></label>
                            <button class="btn btn-blue" data-save-status>Save status</button>
                        </div>

                        <div class="btn-row">
                            <button class="btn btn-xs" data-scrub-name>Scrub username</button>
                            <button class="btn btn-xs" data-scrub-blurb>Scrub blurb</button>
                            <button class="btn btn-xs" data-scrub-status>Scrub status</button>
                            <button class="btn btn-xs btn-orange" data-reset-password>Reset password</button>
                            <button class="btn btn-xs btn-orange" data-reset-avatar>Reset avatar</button>
                            <button class="btn btn-xs" data-rerender-avatar>Re-render avatar</button>
                        </div>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Staff Rank</h3></div>
                    <div class="panel-body">
                        <p class="small muted" style="margin-bottom:7px">Current rank: <b>${esc(u.rank)}</b>. Only an Owner can change staff ranks.</p>
                        <div class="inline-form">
                            <label class="field"><span>Staff rank</span>
                                <select data-rank>${options(RANKS, u.rank)}</select>
                            </label>
                            <button class="btn btn-blue" data-save-rank>Update rank</button>
                        </div>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Adjust Assets</h3></div>
                    <div class="panel-body">
                        <div class="inline-form">
                            <label class="field"><span>Asset ID</span><input type="number" min="1" data-asset-id placeholder="e.g. 1234567"></label>
                            <button class="btn btn-blue" data-give>Give</button>
                        </div>
                        <table class="data-table table-blue" style="margin-top:8px">
                            <thead><tr><th>ID</th><th>Name</th><th>Type</th><th></th></tr></thead>
                            <tbody>${inventoryRows}</tbody>
                        </table>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Reports against ${esc(u.name)}</h3></div>
                    <div class="panel-body flush">
                        <table class="data-table table-blue">
                            <thead><tr><th>ID</th><th>Reason</th><th>Status</th><th>Created</th><th></th></tr></thead>
                            <tbody>${reportRows}</tbody>
                        </table>
                    </div>
                </div>

            </div>
        </div>`;

    return {
        title: `${u.name} (#${u.id})`,
        subtitle: 'Account Summary — profile, assets and moderation history.',
        actions: `<a class="btn" href="#/users">← Back to users</a>`,
        html,
        init(root) {
            const q = sel => root.querySelector(sel);
            const val = sel => q(sel).value;

            /* ---- search ---- */
            const searchById = () => {
                const raw = val('[data-search-id]').trim();
                if (!raw) return;
                const found = Store.data.users.find(x => String(x.id) === raw);
                if (!found) { toast('No user found with ID ' + raw, 'error'); return; }
                go('user/' + found.id);
            };

            const searchByName = () => {
                const raw = val('[data-search-name]').trim().toLowerCase();
                if (!raw) return;
                const found = Store.data.users.find(x => x.name.toLowerCase() === raw)
                    || Store.data.users.find(x => x.name.toLowerCase().includes(raw));
                if (!found) { toast('No user found with that name', 'error'); return; }
                go('user/' + found.id);
            };

            q('[data-search-id-btn]').onclick = searchById;
            q('[data-search-name-btn]').onclick = searchByName;
            q('[data-search-id]').addEventListener('keydown', e => { if (e.key === 'Enter') searchById(); });
            q('[data-search-name]').addEventListener('keydown', e => { if (e.key === 'Enter') searchByName(); });

            /* ---- demo links ---- */
            root.addEventListener('click', e => {
                const link = e.target.closest('[data-demo-link]');
                if (!link) return;
                e.preventDefault();
                toast(link.dataset.demoLink + ' is not connected in this demo.', 'info');
            });

            /* ---- rename ---- */
            q('[data-rename-btn]').onclick = () => {
                if (!canEditUser()) { toast('Your rank cannot edit accounts', 'error'); return; }
                const newName = val('[data-rename]').trim();
                if (!newName) { toast('Enter a username', 'error'); return; }
                if (newName === u.name) { toast('Username is unchanged', 'info'); return; }
                if (Store.data.users.some(x => x.id !== u.id && x.name.toLowerCase() === newName.toLowerCase())) {
                    toast('That username is already taken', 'error');
                    return;
                }
                const old = renameUserReferences(u, newName);
                Store.log('Renamed user', newName, 'Previously ' + old);
                Store.save();
                if (Api.configured) {
                    Api.updateUser(u.id, { name: newName }).catch(err => toast('Server rejected the rename: ' + err.message, 'error'));
                }
                toast('Renamed ' + old + ' to ' + newName, 'success');
                refreshPage();
            };

            /* ---- blurb & status ---- */
            q('[data-save-blurb]').onclick = () => {
                if (!canEditUser()) { toast('Your rank cannot edit accounts', 'error'); return; }
                saveUserPatch(u, { blurb: val('[data-blurb]') }, 'Updated user blurb', val('[data-blurb]'));
                toast('Blurb saved', 'success');
            };

            q('[data-save-status]').onclick = () => {
                if (!canEditUser()) { toast('Your rank cannot edit accounts', 'error'); return; }
                saveUserPatch(u, { profileStatus: val('[data-status]') }, 'Updated user status', val('[data-status]'));
                toast('Status saved', 'success');
            };

            q('[data-scrub-blurb]').onclick = () => {
                if (!canEditUser()) { toast('Your rank cannot edit accounts', 'error'); return; }
                u.blurb = '[ Content Deleted ]';
                q('[data-blurb]').value = u.blurb;
                saveUserPatch(u, { blurb: u.blurb }, 'Scrubbed user blurb', '');
                toast('Blurb scrubbed', 'success');
            };

            q('[data-scrub-status]').onclick = () => {
                if (!canEditUser()) { toast('Your rank cannot edit accounts', 'error'); return; }
                u.profileStatus = '[ Content Deleted ]';
                q('[data-status]').value = u.profileStatus;
                saveUserPatch(u, { profileStatus: u.profileStatus }, 'Scrubbed user status', '');
                toast('Status scrubbed', 'success');
            };

            q('[data-scrub-name]').onclick = () => {
                if (!canEditUser()) { toast('Your rank cannot edit accounts', 'error'); return; }
                const newName = 'scrubbed_' + u.id;
                confirmDialog({
                    title: 'Scrub username',
                    message: `Replace <b>${esc(u.name)}</b> with <b>${esc(newName)}</b>?`,
                    confirmText: 'Scrub username',
                    onConfirm() {
                        const old = renameUserReferences(u, newName);
                        Store.log('Scrubbed username', newName, 'Previously ' + old);
                        Store.save();
                        if (Api.configured) {
                            Api.updateUser(u.id, { name: newName }).catch(err => toast('Server rejected the rename: ' + err.message, 'error'));
                        }
                        toast('Username scrubbed', 'success');
                        refreshPage();
                    }
                });
            };

            /* ---- security / avatar ---- */
            q('[data-reset-password]').onclick = async () => {
                if (!canEditUser()) { toast('Your rank cannot reset passwords', 'error'); return; }

                let temp = 'Optum-' + hex(8).toUpperCase();

                if (Api.configured) {
                    try {
                        const res = await Api.resetPassword(u.id);
                        if (res && res.password) temp = res.password;
                    } catch (err) {
                        handleApiError(err, 'Could not reset the password');
                        return;
                    }
                }

                u.passwordResetAt = new Date().toISOString();
                Store.log('Reset password', u.name, 'Temporary password issued');
                Store.save();

                openModal({
                    title: 'Password reset',
                    size: 'sm',
                    body: `<p class="confirm-text">Temporary password for <b>${esc(u.name)}</b>:</p>
                        <div class="temp-password">${esc(temp)}</div>
                        <p class="small muted">Share it securely. The user must change it after signing in.${Api.configured ? '' : ' This demo does not store the password.'}</p>`,
                    footer: `<button class="btn" data-close>Close</button>`
                });
            };

            q('[data-reset-avatar]').onclick = () => {
                if (!canEditUser()) { toast('Your rank cannot edit avatars', 'error'); return; }
                const at = new Date().toISOString();
                u.color = '#8b949c';
                u.avatarResetAt = at;
                saveUserPatch(u, { color: u.color, avatarResetAt: at }, 'Reset avatar', 'Avatar reset to default');
                toast('Avatar reset', 'success');
                refreshPage();
            };

            q('[data-rerender-avatar]').onclick = () => {
                if (!canEditUser()) { toast('Your rank cannot edit avatars', 'error'); return; }
                const at = new Date().toISOString();
                u.avatarRenderedAt = at;
                saveUserPatch(u, { avatarRenderedAt: at }, 'Re-rendered avatar', '');
                toast('Avatar re-render queued', 'success');
            };

            /* ---- staff rank ---- */
            q('[data-save-rank]').onclick = async () => {
                if (Api.configured && !Api.isOwner()) {
                    toast('Only an Owner can change staff ranks', 'error');
                    return;
                }

                const rank = val('[data-rank]');
                if (rank === u.rank) { toast('Rank is unchanged', 'info'); return; }

                const btn = q('[data-save-rank]');

                if (Api.configured) {
                    btn.disabled = true;
                    try {
                        await Api.updateUser(u.id, { rank });
                    } catch (err) {
                        btn.disabled = false;
                        handleApiError(err, 'Could not change the rank');
                        return;
                    }
                    btn.disabled = false;
                }

                u.rank = rank;
                u.permissions = null;
                Store.log('Updated staff rank', u.name, rank);
                Store.save();
                toast(u.name + ' is now ' + rank, 'success');
                refreshPage();
            };

            /* ---- assets ---- */
            q('[data-give]').onclick = () => {
                if (Api.configured && !Api.can('users.edit')) {
                    toast('Your rank cannot change inventories', 'error');
                    return;
                }

                const assetId = Number(val('[data-asset-id]'));
                if (!assetId) { toast('Enter a numeric asset ID', 'error'); return; }

                u.inventory = u.inventory || [];
                if (u.inventory.some(x => x.assetId === assetId)) {
                    toast('This user already owns that asset', 'warn');
                    return;
                }

                const known = Store.data.assets.find(a => a.id === assetId)
                    || Store.data.catalog.find(i => i.id === assetId);

                u.inventory.push({
                    assetId,
                    name: known ? known.name : 'Asset #' + assetId,
                    type: known ? (known.type || 'Item') : 'Unknown',
                    givenAt: new Date().toISOString()
                });
                Store.log('Gave asset', u.name, 'Asset #' + assetId + (known ? ' — ' + known.name : ''));
                Store.save();

                if (Api.configured) {
                    Api.updateUser(u.id, { inventory: u.inventory }).catch(err => toast('Server rejected the asset: ' + err.message, 'error'));
                }

                toast('Asset given to ' + u.name, 'success');
                refreshPage();
            };

            root.addEventListener('click', e => {
                const btn = e.target.closest('[data-remove-asset]');
                if (!btn) return;
                if (Api.configured && !Api.can('users.edit')) {
                    toast('Your rank cannot change inventories', 'error');
                    return;
                }
                const assetId = Number(btn.dataset.removeAsset);
                u.inventory = (u.inventory || []).filter(x => x.assetId !== assetId);
                Store.log('Removed asset', u.name, 'Asset #' + assetId);
                Store.save();

                if (Api.configured) {
                    Api.updateUser(u.id, { inventory: u.inventory }).catch(err => toast('Server rejected the change: ' + err.message, 'error'));
                }

                toast('Asset removed', 'success');
                refreshPage();
            });

            /* ---- reports ---- */
            root.addEventListener('click', e => {
                const btn = e.target.closest('[data-report-open]');
                if (!btn) return;
                const report = Store.data.reports.find(r => r.id === Number(btn.dataset.reportOpen));
                if (report) openReportModal(report);
            });

            /* ---- punishments ---- */
            root.addEventListener('click', e => {
                const btn = e.target.closest('[data-punish-act]');
                if (!btn) return;

                if (btn.dataset.punishAct === 'lift') {
                    const ban = Store.data.bans.find(b => b.id === Number(btn.dataset.id));
                    if (!ban) return;
                    ban.active = false;
                    syncModerationStatus(u);
                    Store.log('Lifted ban', u.name, ban.reason);
                    Store.save();
                    if (Api.configured) {
                        Api.unbanUser(u.id).catch(err => toast('Server rejected the unban: ' + err.message, 'error'));
                    }
                    toast('Ban lifted', 'success');
                    refreshPage();
                }

                if (btn.dataset.punishAct === 'remove-warning') {
                    if (Api.configured && !Api.can('users.warn')) {
                        toast('Your rank cannot remove warnings', 'error');
                        return;
                    }
                    const warningId = Number(btn.dataset.id);
                    const warning = (Store.data.warnings || []).find(w => w.id === warningId);
                    if (!warning) return;
                    Store.data.warnings = Store.data.warnings.filter(w => w.id !== warningId);
                    syncModerationStatus(u);
                    Store.log('Removed warning', u.name, warning.note);
                    Store.save();
                    if (Api.configured) {
                        Api.updateUser(u.id, { warnings: Store.data.warnings.filter(w => w.userId === u.id) })
                            .catch(err => toast('Server rejected the change: ' + err.message, 'error'));
                    }
                    toast('Warning removed', 'success');
                    refreshPage();
                }
            });

            q('[data-ban-user]').onclick = () => {
                if (Api.configured && !Api.can('users.ban')) {
                    toast('Your rank cannot ban users', 'error');
                    return;
                }

                const reason = val('[data-ban-reason]') || 'Unspecified';
                const daysRaw = val('[data-ban-days]').trim();
                const days = Number(daysRaw);
                const expires = daysRaw && days > 0
                    ? new Date(Date.now() + days * 86400000).toISOString()
                    : null;
                const note = val('[data-ban-note]').trim();

                banUser(u, reason, 'Account', expires, note);
                toast(u.name + ' banned', 'success');
                refreshPage();
            };

            q('[data-warn-user]').onclick = () => {
                if (Api.configured && !Api.can('users.warn')) {
                    toast('Your rank cannot warn users', 'error');
                    return;
                }

                const note = val('[data-warn-note]').trim();
                if (!note) { toast('Enter a warning note', 'error'); return; }

                const warning = {
                    id: Store.nextId('warnings'),
                    userId: u.id,
                    userName: u.name,
                    by: (Api.session && Api.session.name) || 'User',
                    date: new Date().toISOString(),
                    note,
                    active: true
                };

                Store.data.warnings.unshift(warning);
                if (u.status === 'Active') u.status = 'Warning';
                Store.log('Warned user', u.name, note);
                Store.save();

                if (Api.configured) {
                    Api.warnUser(u.id, { note }).catch(err => {
                        Store.data.warnings = Store.data.warnings.filter(w => w.id !== warning.id);
                        Store.save();
                        handleApiError(err, 'Warning was not saved on the server');
                        refreshPage();
                    });
                }

                toast(u.name + ' warned', 'success');
                refreshPage();
            };
        }
    };
};
