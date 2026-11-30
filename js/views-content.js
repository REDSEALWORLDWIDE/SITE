'use strict';

/* ============================================================
   OPTUM Admin — Staff, Two-factor, Assets, Catalog, Copier
   ============================================================ */

function permChecks(active) {
    return PERMS.map(([key, label]) =>
        `<label class="perm-row"><input type="checkbox" data-perm="${key}"${active.includes(key) ? ' checked' : ''}> ${esc(label)}</label>`
    ).join('');
}

/* ============================================================
   Staff & roles
   ============================================================ */

Views.staff = function () {
    const staff = Store.data.users.filter(u => u.rank !== 'Player');
    const admins = staff.filter(u => ['Owner', 'Co-Owner', 'Head Administrator', 'Senior Administrator', 'Administrator'].includes(u.rank));
    const secured = staff.filter(u => u.twoFA.enabled).length;
    const owners = staff.filter(u => u.rank === 'Owner' || u.rank === 'Co-Owner').length;

    return {
        title: 'Staff & roles',
        subtitle: 'Rank hierarchy, permission sets and 2FA status for every staff member.',
        actions: `<button class="btn btn-primary" data-header-act="add-staff">Add staff</button>`,
        html: `
            ${statsRow([
                { label: 'Staff members', value: fmtNum(staff.length), delta: 'moderator and above' },
                { label: 'Administrators', value: fmtNum(admins.length), delta: 'admin and above' },
                { label: '2FA enabled', value: `${secured}/${staff.length}`, delta: `${Math.round((secured / Math.max(1, staff.length)) * 100)}% coverage` },
                { label: 'Owners', value: fmtNum(owners), delta: 'owner + co-owner' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Staff members</h3><a class="panel-link" href="#/twofactor">2FA overview →</a></div>
                <div id="staff-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: staff,
                searchKeys: ['name', 'email'],
                searchPlaceholder: 'Search staff…',
                filters: [
                    { key: 'rank', label: 'Rank', options: opts(RANKS.filter(r => r !== 'Player')), match: (u, v) => u.rank === v }
                ],
                columns: [
                    { key: 'name', label: 'Member', render: u => userCell(u) },
                    { key: 'rank', label: 'Role', render: u => badge(u.rank, toneFor(u.rank)) },
                    {
                        key: 'perms', label: 'Permissions', sortable: false,
                        render: u => {
                            const n = (u.permissions || defaultPerms(u.rank)).length;
                            return `<span class="small muted">${n} permission${n === 1 ? '' : 's'}</span>`;
                        }
                    },
                    {
                        key: 'twoFA', label: '2FA', sortable: false,
                        render: u => u.twoFA.enabled ? badge('Enabled', 'green') : badge('Disabled', 'red')
                    },
                    {
                        key: 'last', label: 'Last action', sortable: false,
                        render: u => {
                            const last = Store.data.audit.find(a => a.admin === u.name);
                            return last ? `<span title="${fmtDateTime(last.time)}">${esc(last.action)}</span>` : '<span class="muted">—</span>';
                        }
                    },
                    {
                        label: 'Actions', sortable: false,
                        render: u => `<button class="btn btn-xs" data-act="edit" data-id="${u.id}">Edit</button>
                                      <button class="btn btn-xs btn-danger" data-act="remove" data-id="${u.id}">Remove</button>`
                    }
                ],
                onAction(act, id) {
                    const u = Store.user(id);
                    if (!u) return;

                    if (act === 'edit') openStaffModal(u);

                    if (act === 'remove') {
                        confirmDialog({
                            title: 'Remove from staff',
                            message: `Demote <b>${esc(u.name)}</b> to Player and clear their permissions?`,
                            confirmText: 'Remove',
                            onConfirm() {
                                u.rank = 'Player';
                                u.permissions = [];
                                Store.log('Removed staff member', u.name, 'Demoted to Player');
                                Store.save();
                                toast(u.name + ' demoted', 'success');
                                refreshPage();
                            }
                        });
                    }
                }
            });

            root.querySelector('#staff-list').appendChild(list.el);
            root.querySelector('[data-header-act="add-staff"]').onclick = () => openStaffModal(null);
        }
    };
};

function openStaffModal(u) {
    const isNew = !u;
    const players = Store.data.users.filter(x => x.rank === 'Player');
    const rank = u ? u.rank : 'Moderator';
    const perms = u ? (u.permissions || defaultPerms(u.rank)) : defaultPerms('Moderator');

    if (isNew && !players.length) {
        toast('No player accounts available to promote', 'error');
        return;
    }

    const body = `
        ${u ? `<div class="profile-head">
            ${avatar(u, 'avatar-lg')}
            <div>
                <div class="profile-name">${esc(u.name)}</div>
                <div class="profile-sub">User ID ${u.id} · ${esc(u.email)}</div>
                <div class="profile-badges">${badge(u.rank, toneFor(u.rank))} ${u.twoFA.enabled ? badge('2FA', 'green') : badge('No 2FA', 'red')}</div>
            </div>
        </div>` : `<label class="field" style="margin-bottom:10px"><span>Account to promote</span>
            <select data-f="userId">${players.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>
        </label>`}
        <label class="field" style="margin:10px 0"><span>Rank</span>
            <select data-f="rank">${options(RANKS.filter(r => r !== 'Player'), rank)}</select>
        </label>
        <div class="field"><span>Permissions</span>
            <div class="perm-box" data-perms>${permChecks(perms)}</div>
        </div>`;

    openModal({
        title: isNew ? 'Add staff member' : 'Edit staff member',
        subtitle: 'Permissions override the rank defaults.',
        size: 'md',
        body,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>Save</button>`,
        onMount(modal, close) {
            const rankSel = modal.querySelector('[data-f="rank"]');
            rankSel.onchange = () => {
                modal.querySelector('[data-perms]').innerHTML = permChecks(defaultPerms(rankSel.value));
            };

            modal.querySelector('[data-save]').onclick = () => {
                const target = isNew ? Store.user(modal.querySelector('[data-f="userId"]').value) : u;
                if (!target) return;

                target.rank = rankSel.value;
                target.permissions = $$('[data-perm]:checked', modal).map(x => x.dataset.perm);

                Store.log(isNew ? 'Added staff member' : 'Updated staff member', target.name, target.rank);
                Store.save();
                close();
                toast(isNew ? target.name + ' added to staff' : 'Saved ' + target.name, 'success');
                refreshPage();
            };
        }
    });
}

/* ============================================================
   Two-factor
   ============================================================ */

Views.twofactor = function () {
    const staff = Store.data.users.filter(u => u.rank !== 'Player');
    const enabled = staff.filter(u => u.twoFA.enabled);
    const lowCodes = enabled.filter(u => u.twoFA.codes <= 2).length;
    const coverage = Math.round((enabled.length / Math.max(1, staff.length)) * 100);
    const s = Store.data.settings;

    return {
        title: 'Two-factor authentication',
        subtitle: 'Staff 2FA status, backup codes and enforcement policy.',
        html: `
            ${statsRow([
                { label: 'Staff with 2FA', value: `${enabled.length}/${staff.length}`, delta: `${coverage}% coverage` },
                { label: 'Without 2FA', value: fmtNum(staff.length - enabled.length), delta: 'must enable before next login' },
                { label: 'Low backup codes', value: fmtNum(lowCodes), delta: '2 or fewer remaining' },
                { label: 'Policy', value: s.require2FA ? 'Enforced' : 'Optional', delta: 'staff accounts' }
            ])}

            <div class="grid-2">
                <div class="panel">
                    <div class="panel-head"><h3>Policy</h3></div>
                    <div class="panel-body">
                        <div class="switch-row">
                            <div><span class="switch-label">Require 2FA for all staff</span>
                                <span class="switch-hint">Staff without 2FA are blocked at login.</span></div>
                            <label class="switch"><input type="checkbox" data-policy="require2FA"${s.require2FA ? ' checked' : ''}><span></span></label>
                        </div>
                        <div class="switch-row">
                            <div><span class="switch-label">Lock session to IP</span>
                                <span class="switch-hint">Ends the session if the IP changes.</span></div>
                            <label class="switch"><input type="checkbox" data-policy="ipLock"${s.ipLock ? ' checked' : ''}><span></span></label>
                        </div>
                        <div class="form-grid" style="margin-top:9px">
                            <label class="field"><span>Session timeout (minutes)</span>
                                <input type="number" min="5" data-policy="sessionTimeout" value="${s.sessionTimeout}"></label>
                        </div>
                        <button class="btn btn-primary" style="margin-top:9px" data-save-policy>Save policy</button>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>How it works</h3></div>
                    <div class="panel-body small muted" style="line-height:1.6">
                        <p>Staff accounts sign in with a password plus a 6-digit code from an authenticator app, email or SMS.</p>
                        <p style="margin-top:6px">Backup codes are single-use. Resetting them invalidates every previously issued code.</p>
                        <p style="margin-top:6px">The panel never displays secrets — only status and remaining code count.</p>
                    </div>
                </div>
            </div>

            <div class="panel">
                <div class="panel-head"><h3>Staff accounts</h3><span class="panel-link">${staff.length} accounts</span></div>
                <div id="tf-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: staff,
                searchKeys: ['name', 'email'],
                searchPlaceholder: 'Search staff…',
                filters: [
                    { key: 'state', label: '2FA', options: [{ value: 'on', label: 'Enabled' }, { value: 'off', label: 'Disabled' }], match: (u, v) => v === 'on' ? u.twoFA.enabled : !u.twoFA.enabled }
                ],
                columns: [
                    { key: 'name', label: 'Member', render: u => userCell(u) },
                    { key: 'rank', label: 'Role', render: u => badge(u.rank, toneFor(u.rank)) },
                    { key: 'method', label: 'Method', render: u => u.twoFA.enabled ? esc(u.twoFA.method) : '<span class="muted">—</span>' },
                    { key: 'since', label: 'Enabled since', render: u => u.twoFA.enabled ? fmtDate(u.twoFA.since) : '<span class="muted">—</span>' },
                    { key: 'codes', label: 'Backup codes', render: u => u.twoFA.enabled ? (u.twoFA.codes <= 2 ? `<b style="color:#a51c30">${u.twoFA.codes}</b>` : u.twoFA.codes) : '<span class="muted">—</span>' },
                    { key: 'status', label: 'Status', render: u => u.twoFA.enabled ? badge('Enabled', 'green') : badge('Disabled', 'red') },
                    {
                        label: 'Actions', sortable: false,
                        render: u => u.twoFA.enabled
                            ? `<button class="btn btn-xs" data-act="reset" data-id="${u.id}">Reset codes</button>
                               <button class="btn btn-xs btn-danger" data-act="disable" data-id="${u.id}">Disable</button>`
                            : `<button class="btn btn-xs btn-success" data-act="enable" data-id="${u.id}">Enable</button>`
                    }
                ],
                onAction(act, id) {
                    const u = Store.user(id);
                    if (!u) return;

                    if (act === 'reset') {
                        u.twoFA.codes = 10;
                        Store.log('Reset 2FA', u.name, 'Backup codes regenerated');
                        Store.save();
                        toast('Backup codes regenerated for ' + u.name, 'success');
                        refreshPage();
                    }
                    if (act === 'disable') {
                        u.twoFA.enabled = false;
                        Store.log('Disabled 2FA', u.name, '');
                        Store.save();
                        toast('2FA disabled for ' + u.name, 'warn');
                        refreshPage();
                    }
                    if (act === 'enable') {
                        u.twoFA.enabled = true;
                        u.twoFA.codes = u.twoFA.codes || 10;
                        u.twoFA.since = new Date().toISOString();
                        Store.log('Enabled 2FA', u.name, '');
                        Store.save();
                        toast('2FA enabled for ' + u.name, 'success');
                        refreshPage();
                    }
                }
            });

            root.querySelector('#tf-list').appendChild(list.el);

            root.querySelector('[data-save-policy]').onclick = () => {
                const s = Store.data.settings;
                s.require2FA = root.querySelector('[data-policy="require2FA"]').checked;
                s.ipLock = root.querySelector('[data-policy="ipLock"]').checked;
                s.sessionTimeout = Math.max(5, Number(root.querySelector('[data-policy="sessionTimeout"]').value) || 60);
                Store.log('Changed settings', 'Two-factor policy', `Require 2FA: ${s.require2FA}, IP lock: ${s.ipLock}, timeout: ${s.sessionTimeout}m`);
                Store.save();
                toast('2FA policy saved', 'success');
                refreshPage();
            };
        }
    };
};

/* ============================================================
   Asset moderation
   ============================================================ */

function reviewAsset(a, status) {
    a.status = status;
    a.reviewedBy = 'User';
    a.reviewedAt = new Date().toISOString();
    Store.log(status === 'Approved' ? 'Approved asset' : 'Rejected asset', a.name, a.type);
    Store.save();
    toast('Asset ' + status.toLowerCase(), 'success');
    refreshPage();
}

function openUploadAssetModal() {
    const body = `
        <div class="form-grid">
            <label class="field full"><span>Asset name</span><input data-f="name" placeholder="e.g. Blue Checkered Shirt"></label>
            <label class="field"><span>Type</span><select data-f="type">${options(['Decal', 'Shirt', 'Pants', 'Model', 'Audio', 'Mesh', 'Animation', 'Plugin'], 'Decal')}</select></label>
            <label class="field"><span>Creator</span><select data-f="creator">${Store.data.users.map(u => `<option value="${esc(u.name)}">${esc(u.name)}</option>`).join('')}</select></label>
            <label class="field"><span>File size (KB)</span><input type="number" min="0" data-f="size" value="0"></label>
        </div>
        <p class="small muted" style="margin-top:8px">The upload is added to the moderation queue as Pending. Hook this form to your asset storage to accept real files.</p>`;

    openModal({
        title: 'Upload asset',
        body,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-create>Add to queue</button>`,
        onMount(modal, close) {
            modal.querySelector('[data-create]').onclick = () => {
                const name = modal.querySelector('[data-f="name"]').value.trim();
                if (!name) { toast('Asset name is required', 'error'); return; }

                Store.data.assets.unshift({
                    id: Store.nextId('assets'),
                    name,
                    type: modal.querySelector('[data-f="type"]').value,
                    creator: modal.querySelector('[data-f="creator"]').value,
                    uploaded: new Date().toISOString(),
                    status: 'Pending',
                    size: Math.max(0, Number(modal.querySelector('[data-f="size"]').value) || 0),
                    flags: 0,
                    reviewedBy: null,
                    reviewedAt: null
                });
                Store.log('Uploaded asset', name, 'Added to moderation queue');
                Store.save();
                close();
                toast('Asset added to the queue', 'success');
                refreshPage();
            };
        }
    });
}

function openAssetModal(a) {
    const body = `
        <div class="profile-head">
            ${assetThumb(a, 'lg')}
            <div>
                <div class="profile-name">${esc(a.name)}</div>
                <div class="profile-sub">Asset ID ${a.id} · ${esc(a.type)}</div>
                <div class="profile-badges">${badge(a.status, toneFor(a.status))}
                    ${a.flags ? badge(a.flags + ' flag' + (a.flags === 1 ? '' : 's'), 'red') : badge('No flags', 'gray')}</div>
            </div>
        </div>
        <div class="kv-grid">
            <div><span>Creator</span><b>${esc(a.creator)}</b></div>
            <div><span>Uploaded</span><b>${fmtDateTime(a.uploaded)}</b></div>
            <div><span>Size</span><b>${fmtNum(a.size)} KB</b></div>
            <div><span>Reviewed by</span><b>${a.reviewedBy ? esc(a.reviewedBy) : '—'}</b></div>
        </div>
        <p class="small muted">Preview is a placeholder. Point this modal at your asset CDN to render the real thumbnail.</p>`;

    const footer = a.status === 'Pending'
        ? `<button class="btn btn-danger" data-reject>Reject</button>
           <span style="flex:1"></span>
           <button class="btn" data-close>Close</button>
           <button class="btn btn-success" data-approve>Approve</button>`
        : `<button class="btn" data-close>Close</button>`;

    openModal({
        title: 'Asset preview',
        body,
        footer,
        onMount(modal, close) {
            const approve = modal.querySelector('[data-approve]');
            const reject = modal.querySelector('[data-reject]');
            if (approve) approve.onclick = () => { close(); reviewAsset(a, 'Approved'); };
            if (reject) reject.onclick = () => { close(); reviewAsset(a, 'Rejected'); };
        }
    });
}

Views.assets = function () {
    const assets = Store.data.assets;
    const pending = assets.filter(a => a.status === 'Pending').length;
    const approved = assets.filter(a => a.status === 'Approved').length;
    const rejected = assets.filter(a => a.status === 'Rejected').length;
    const flagged = assets.filter(a => a.flags > 0).length;

    return {
        title: 'Asset moderation',
        subtitle: 'Uploaded decals, shirts, meshes, audio and models awaiting review.',
        actions: `<button class="btn btn-primary" data-header-act="upload-asset">Upload asset</button>`,
        html: `
            ${statsRow([
                { label: 'Pending review', value: fmtNum(pending), delta: 'oldest first' },
                { label: 'Approved', value: fmtNum(approved), delta: 'visible on site' },
                { label: 'Rejected', value: fmtNum(rejected), delta: 'hidden from catalog' },
                { label: 'Flagged', value: fmtNum(flagged), delta: 'auto-filter hits' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Moderation queue</h3><span class="panel-link">${pending} waiting</span></div>
                <div id="assets-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: assets,
                selectable: true,
                initialFilters: { status: 'Pending' },
                searchKeys: ['name', 'creator', 'type'],
                searchPlaceholder: 'Search assets…',
                empty: 'No assets in this view. Upload an asset to start moderation.',
                filters: [
                    { key: 'status', label: 'Status', options: opts(['Pending', 'Approved', 'Rejected']), match: (a, v) => a.status === v },
                    { key: 'type', label: 'Type', options: opts(['Decal', 'Shirt', 'Pants', 'Model', 'Audio', 'Mesh', 'Animation', 'Plugin']), match: (a, v) => a.type === v }
                ],
                columns: [
                    {
                        key: 'name', label: 'Asset',
                        render: a => `<div class="cell-user">${assetThumb(a)}<div>
                            <div class="cell-title">${esc(a.name)}</div>
                            <div class="cell-sub">ID ${a.id} · ${fmtNum(a.size)} KB</div>
                        </div></div>`
                    },
                    { key: 'type', label: 'Type' },
                    { key: 'creator', label: 'Creator' },
                    { key: 'uploaded', label: 'Uploaded', render: a => `<span title="${fmtDateTime(a.uploaded)}">${timeAgo(a.uploaded)}</span>` },
                    { key: 'flags', label: 'Flags', render: a => a.flags ? badge(a.flags + ' flag' + (a.flags === 1 ? '' : 's'), 'red') : '<span class="muted">—</span>' },
                    { key: 'status', label: 'Status', render: a => badge(a.status, toneFor(a.status)) },
                    {
                        label: 'Actions', sortable: false,
                        render: a => `<button class="btn btn-xs" data-act="view" data-id="${a.id}">View</button>
                            ${a.status === 'Pending' ? `<button class="btn btn-xs btn-success" data-act="approve" data-id="${a.id}">Approve</button>
                            <button class="btn btn-xs btn-danger" data-act="reject" data-id="${a.id}">Reject</button>` : ''}`
                    }
                ],
                bulkActions: [
                    { label: 'Approve selected', act: 'approve', tone: 'success' },
                    { label: 'Reject selected', act: 'reject', tone: 'danger' }
                ],
                onAction(act, id) {
                    const a = Store.asset(id);
                    if (!a) return;
                    if (act === 'view') openAssetModal(a);
                    if (act === 'approve') reviewAsset(a, 'Approved');
                    if (act === 'reject') reviewAsset(a, 'Rejected');
                },
                onBulk(act, ids) {
                    ids.forEach(id => {
                        const a = Store.asset(id);
                        if (a) {
                            a.status = act === 'approve' ? 'Approved' : 'Rejected';
                            a.reviewedBy = 'User';
                            a.reviewedAt = new Date().toISOString();
                        }
                    });
                    Store.log(act === 'approve' ? 'Approved assets' : 'Rejected assets', ids.length + ' assets', 'Bulk moderation');
                    Store.save();
                    toast(ids.length + ' asset(s) ' + (act === 'approve' ? 'approved' : 'rejected'), 'success');
                    refreshPage();
                }
            });

            root.querySelector('#assets-list').appendChild(list.el);
            root.querySelector('[data-header-act="upload-asset"]').onclick = openUploadAssetModal;
        }
    };
};

/* ============================================================
   Catalog
   ============================================================ */

const ITEM_FILE_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/></svg>';

function filePreviewHtml(f) {
    const isImg = f && f.dataUrl && /^image\//.test(f.type || '');
    return `<span class="file-preview-thumb">${isImg ? `<img src="${f.dataUrl}" alt="">` : ITEM_FILE_ICON}</span>
        <span class="file-preview-meta"><b>${esc(f.name)}</b><small>${esc(f.type || 'unknown type')} · ${fmtBytes(f.size)}</small></span>`;
}

function readItemFile(file, maxBytes, cb) {
    if (file.size > maxBytes) { cb(null); return; }
    const reader = new FileReader();
    reader.onload = () => cb(reader.result || null);
    reader.onerror = () => cb(null);
    reader.readAsDataURL(file);
}

function openItemModal(item) {
    const isNew = !item;
    const currentFile = item && item.file;
    const MAX_FILE = 5 * 1024 * 1024;
    const MAX_EMBED = 1.5 * 1024 * 1024;

    const body = `
        <div class="form-grid">
            <label class="field full"><span>Item name</span><input data-f="name" value="${item ? esc(item.name) : ''}" placeholder="e.g. Sparkle Time Fedora"></label>
            <label class="field"><span>Type</span><select data-f="type">${options(['Hat', 'Face', 'Gear', 'Shirt', 'Pants', 'Bundle', 'Animation'], item ? item.type : 'Hat')}</select></label>
            <label class="field"><span>Creator</span><input data-f="creator" value="${item ? esc(item.creator) : 'User'}"></label>
            <label class="field"><span>Price</span><input type="number" min="0" data-f="price" value="${item ? item.price : 100}"></label>
            <label class="field"><span>Currency</span><select data-f="currency">${options(['R$', 'Tix'], item ? item.currency : 'R$')}</select></label>
            ${item ? `<label class="field full"><span>Status</span><select data-f="status">${options(['Approved', 'Pending', 'Rejected'], item.status)}</select></label>` : ''}
        </div>
        <label class="field" style="margin-top:10px">
            <span>Item file ${isNew ? '<span class="req">*</span>' : ''}</span>
            <span class="file-drop" data-file-drop>
                <input type="file" data-f="file" hidden>
                <span class="file-drop-icon">
                    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>
                </span>
                <span class="file-drop-text">
                    <b>${currentFile ? 'Replace the item file' : 'Choose a file or drag it here'}</b>
                    <small>RBXM, RBXMX, image, audio or mesh · up to 5 MB</small>
                </span>
            </span>
        </label>
        <div class="file-preview" data-file-preview ${currentFile ? '' : 'hidden'}>${currentFile ? filePreviewHtml(currentFile) : ''}</div>`;

    openModal({
        title: isNew ? 'New catalog item' : 'Edit catalog item',
        subtitle: isNew ? 'Upload the item file and fill in its details.' : '',
        size: 'md',
        body,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>${isNew ? 'Create item' : 'Save changes'}</button>`,
        onMount(modal, close) {
            const input = modal.querySelector('[data-f="file"]');
            const drop = modal.querySelector('[data-file-drop]');
            const preview = modal.querySelector('[data-file-preview]');
            let pickedFile = null;

            function showFile(f, url) {
                preview.hidden = false;
                preview.innerHTML = `
                    <span class="file-preview-thumb">${url ? `<img src="${url}" alt="">` : ITEM_FILE_ICON}</span>
                    <span class="file-preview-meta"><b>${esc(f.name)}</b><small>${esc(f.type || 'unknown type')} · ${fmtBytes(f.size)}</small></span>
                    <button type="button" class="icon-btn" data-file-clear title="Remove">&#10005;</button>`;
                preview.querySelector('[data-file-clear]').onclick = () => {
                    pickedFile = null;
                    input.value = '';
                    if (currentFile) {
                        preview.hidden = false;
                        preview.innerHTML = filePreviewHtml(currentFile);
                    } else {
                        preview.hidden = true;
                        preview.innerHTML = '';
                    }
                };
            }

            function pick(f) {
                if (!f) return;
                if (f.size > MAX_FILE) { toast('File is too large (max 5 MB)', 'error'); return; }
                pickedFile = f;
                const isImg = /^image\//.test(f.type || '');
                showFile({ name: f.name, size: f.size, type: f.type }, isImg ? URL.createObjectURL(f) : null);
            }

            input.addEventListener('change', () => pick(input.files[0]));
            drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('dragging'); });
            drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
            drop.addEventListener('drop', e => {
                e.preventDefault();
                drop.classList.remove('dragging');
                pick(e.dataTransfer.files[0]);
            });

            modal.querySelector('[data-save]').onclick = () => {
                const name = modal.querySelector('[data-f="name"]').value.trim();
                if (!name) { toast('Item name is required', 'error'); return; }
                if (isNew && !pickedFile) { toast('Choose the item file to create this item', 'error'); return; }

                const data = {
                    name,
                    type: modal.querySelector('[data-f="type"]').value,
                    creator: modal.querySelector('[data-f="creator"]').value.trim() || 'User',
                    price: Math.max(0, Number(modal.querySelector('[data-f="price"]').value) || 0),
                    currency: modal.querySelector('[data-f="currency"]').value
                };

                const save = fileRecord => {
                    if (isNew) {
                        Store.data.catalog.unshift({
                            id: Store.nextId('catalog'),
                            ...data,
                            file: fileRecord,
                            sales: 0,
                            status: 'Approved',
                            created: new Date().toISOString()
                        });
                        Store.log('Created catalog item', name, `${data.currency} ${data.price} · ${fileRecord.name}`);
                    } else {
                        Object.assign(item, data, { status: modal.querySelector('[data-f="status"]').value });
                        if (fileRecord) item.file = fileRecord;
                        Store.log('Updated catalog item', name, `${data.currency} ${data.price}`);
                    }
                    Store.save();
                    close();
                    toast(isNew ? 'Item created' : 'Item saved', 'success');
                    refreshPage();
                };

                if (pickedFile) {
                    const meta = { name: pickedFile.name, size: pickedFile.size, type: pickedFile.type || '' };
                    readItemFile(pickedFile, MAX_EMBED, url => save(url ? Object.assign(meta, { dataUrl: url }) : meta));
                } else {
                    save(currentFile || null);
                }
            };
        }
    });
}

Views.catalog = function () {
    const items = Store.data.catalog;
    const pending = items.filter(i => i.status === 'Pending').length;
    const approved = items.filter(i => i.status === 'Approved').length;
    const sales = items.reduce((s, i) => s + i.sales, 0);

    return {
        title: 'Catalog',
        subtitle: 'Items for sale, pricing, review status and sales totals.',
        actions: `<button class="btn btn-primary" data-header-act="new-item">New item</button>`,
        html: `
            ${statsRow([
                { label: 'Catalog items', value: fmtNum(items.length), delta: 'all types' },
                { label: 'Pending review', value: fmtNum(pending), delta: 'not visible yet' },
                { label: 'On sale', value: fmtNum(approved), delta: 'visible in catalog' },
                { label: 'Total sales', value: fmtNum(sales), delta: 'all time' }
            ])}
            <div class="panel">
                <div class="panel-head"><h3>Items</h3><a class="panel-link" href="#/assets">Asset queue →</a></div>
                <div id="catalog-list"></div>
            </div>`,
        init(root) {
            const list = ListView({
                rows: items,
                searchKeys: ['name', 'creator', 'type'],
                searchPlaceholder: 'Search catalog…',
                empty: 'No catalog items yet. Use “New item” to create the first one.',
                filters: [
                    { key: 'status', label: 'Status', options: opts(['Approved', 'Pending', 'Rejected']), match: (i, v) => i.status === v },
                    { key: 'type', label: 'Type', options: opts(['Hat', 'Face', 'Gear', 'Shirt', 'Pants', 'Bundle', 'Animation']), match: (i, v) => i.type === v }
                ],
                columns: [
                    {
                        key: 'name', label: 'Item',
                        render: i => `<div class="cell-user">${assetThumb({ type: i.type }, '')}<div>
                            <div class="cell-title">${esc(i.name)}</div>
                            <div class="cell-sub">ID ${i.id} · ${esc(i.type)}${i.file ? ` · ${esc(i.file.name)}` : ''}</div>
                        </div></div>`
                    },
                    { key: 'creator', label: 'Creator' },
                    { key: 'price', label: 'Price', className: 'nowrap', render: i => i.price === 0 ? '<b>Free</b>' : `${esc(i.currency)} ${fmtNum(i.price)}` },
                    { key: 'sales', label: 'Sales', render: i => fmtNum(i.sales) },
                    { key: 'status', label: 'Status', render: i => badge(i.status, toneFor(i.status)) },
                    { key: 'created', label: 'Created', render: i => fmtDate(i.created) },
                    {
                        label: 'Actions', sortable: false,
                        render: i => `<button class="btn btn-xs" data-act="view" data-id="${i.id}">View</button>
                            <button class="btn btn-xs" data-act="edit" data-id="${i.id}">Edit</button>
                            ${i.status === 'Pending' ? `<button class="btn btn-xs btn-success" data-act="approve" data-id="${i.id}">Approve</button>` : ''}
                            <button class="btn btn-xs btn-danger" data-act="delete" data-id="${i.id}">Delete</button>`
                    }
                ],
                onAction(act, id) {
                    const item = Store.data.catalog.find(i => i.id === id);
                    if (!item) return;

                    if (act === 'view') {
                        go('catalog/' + id);
                        return;
                    }

                    if (act === 'edit') openItemModal(item);

                    if (act === 'approve') {
                        item.status = 'Approved';
                        Store.log('Approved catalog item', item.name, '');
                        Store.save();
                        toast('Item approved', 'success');
                        refreshPage();
                    }

                    if (act === 'delete') {
                        confirmDialog({
                            title: 'Delete item',
                            message: `Delete <b>${esc(item.name)}</b> from the catalog? This cannot be undone.`,
                            confirmText: 'Delete',
                            onConfirm() {
                                Store.data.catalog = Store.data.catalog.filter(i => i.id !== id);
                                Store.log('Deleted catalog item', item.name, '');
                                Store.save();
                                toast('Item deleted', 'success');
                                refreshPage();
                            }
                        });
                    }
                }
            });

            root.querySelector('#catalog-list').appendChild(list.el);
            root.querySelector('[data-header-act="new-item"]').onclick = () => openItemModal(null);
        }
    };
};

/* ============================================================
   Catalog item detail (view item)
   ============================================================ */

Views.catalogItem = function (id) {
    const item = Store.data.catalog.find(i => i.id === Number(id));
    const sales = item ? item.sales : 0;

    if (!item) {
        return {
            title: 'Catalog item not found',
            subtitle: 'No item exists with that ID.',
            actions: `<a class="btn" href="#/catalog">← Back to catalog</a>`,
            html: `<div class="banner">Catalog item <b>#${esc(id)}</b> does not exist.</div>`,
            init() {}
        };
    }

    const creator = Store.data.users.find(u => u.name === item.creator);
    const creatorAssets = Store.data.assets.filter(a => a.creator === item.creator).length;
    const creatorGames = Store.data.games.filter(g => g.creator === item.creator).length;

    const created = new Date(item.created);
    const approved = new Date(created.getTime() + 3 * 86400000);
    const expires = approved;
    const daysLeft = Math.max(0, Math.ceil((new Date(expires).getTime() - Date.now()) / 86400000));

    return {
        title: item.name,
        subtitle: `Catalog item #${item.id} — ${esc(item.type)} · created by ${esc(item.creator)}`,
        actions: `
            <a class="btn" href="#/catalog">← Back to catalog</a>
            <button class="btn btn-primary" data-header-act="edit-item-${item.id}">Edit</button>
            <button class="btn btn-danger" data-header-act="delete-item-${item.id}">Delete</button>`,
        html: `
            <div class="item-view-grid">
                <div class="panel">
                    <div class="panel-head"><h3>Preview</h3><span class="panel-link">Asset #${item.id}</span></div>
                    <div class="panel-body item-preview">
                        <div class="item-art-holder">
                            <div class="item-art ${item.status === 'Rejected' ? 'tile-processing' : ''}">
                                ${item.file && item.file.dataUrl && /^image\//.test(item.file.type || '')
                                    ? `<img class="item-art-img" src="${item.file.dataUrl}" alt="${esc(item.name)}">`
                                    : `<div class="item-art-placeholder">${esc(item.type || 'Item')}</div>`}
                            </div>
                        </div>
                        <div class="item-preview-meta">
                            <div class="item-name">${esc(item.name)}</div>
                            <div class="item-sub">Type: ${esc(item.type)} · Creator: ${esc(item.creator)}</div>
                            <div class="item-price">${item.price === 0 ? 'Free' : `${esc(item.currency)} ${fmtNum(item.price)}`}</div>
                            <div class="item-status">${badge(item.status, toneFor(item.status))}</div>
                        </div>
                    </div>
                </div>

                <div class="panel">
                    <div class="panel-head"><h3>Details</h3></div>
                    <div class="panel-body">
                        <div class="summary-list">
                            <div class="summary-row"><span>Item ID:</span><b>#${item.id}</b></div>
                            <div class="summary-row"><span>Name:</span><b>${esc(item.name)}</b></div>
                            <div class="summary-row"><span>Type:</span><b>${esc(item.type)}</b></div>
                            <div class="summary-row"><span>Creator:</span><b>${esc(item.creator)}</b></div>
                            <div class="summary-row"><span>File:</span><b>${item.file ? `${esc(item.file.name)} · ${fmtBytes(item.file.size)}` : '—'}</b></div>
                            <div class="summary-row"><span>Price:</span><b>${item.price === 0 ? 'Free' : `${esc(item.currency)} ${fmtNum(item.price)}`}</b></div>
                            <div class="summary-row"><span>Sales:</span><b>${fmtNum(sales)}</b></div>
                            <div class="summary-row"><span>Status:</span><b>${badge(item.status, toneFor(item.status))}</b></div>
                            <div class="summary-row"><span>Created:</span><b>${fmtDate(item.created)}</b></div>
                            <div class="summary-row"><span>Approved:</span><b>${fmtDate(approved)}</b></div>
                            <div class="summary-row"><span>Expires:</span><b>${fmtDate(expires)} (${daysLeft} days)</b></div>
                        </div>

                        <div class="edit-item-box" style="margin-top:14px; padding:12px; border:1px solid var(--border); background:#f9f9f9;">
                            <div class="edit-item-head" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                                <b>Edit item</b>
                                <button class="btn btn-sm" data-item-save="${item.id}">Save changes</button>
                            </div>
                            <div class="form-grid" style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                                <label class="field"><span>Name</span><input type="text" value="${esc(item.name)}" data-item-field="name"></label>
                                <label class="field"><span>Type</span><select data-item-field="type">${options(['Hat', 'Face', 'Gear', 'Shirt', 'Pants', 'Bundle', 'Animation'], item.type)}</select></label>
                                <label class="field"><span>Creator</span><input type="text" value="${esc(item.creator)}" data-item-field="creator"></label>
                                <label class="field"><span>Price</span><input type="number" min="0" value="${item.price}" data-item-field="price"></label>
                                <label class="field"><span>Currency</span><select data-item-field="currency">${options(['R$', 'Tix'], item.currency)}</select></label>
                                <label class="field"><span>Status</span><select data-item-field="status">${options(['Approved', 'Pending', 'Rejected'], item.status)}</select></label>
                            </div>
                        </div>

                        <div class="btn-row" style="margin-top:12px">
                            ${item.status === 'Pending' ? `<button class="btn btn-primary" data-header-act="approve-${item.id}">Approve</button>` : ''}
                            <button class="btn btn-danger" data-header-act="delete-${item.id}">Delete</button>
                        </div>
                    </div>
                </div>
            </div>`,
        init(root) {
            /* Inline edit form save */
            const saveBtn = root.querySelector(`[data-item-save="${item.id}"]`);
            if (saveBtn) {
                saveBtn.onclick = () => {
                    const name = root.querySelector(`[data-item-field="name"]`).value.trim();
                    const type = root.querySelector(`[data-item-field="type"]`).value;
                    const creator = root.querySelector(`[data-item-field="creator"]`).value.trim() || 'User';
                    const price = Math.max(0, Number(root.querySelector(`[data-item-field="price"]`).value) || 0);
                    const currency = root.querySelector(`[data-item-field="currency"]`).value;
                    const status = root.querySelector(`[data-item-field="status"]`).value;

                    item.name = name;
                    item.type = type;
                    item.creator = creator;
                    item.price = price;
                    item.currency = currency;
                    item.status = status;
                    Store.log('Updated catalog item', name, `${currency} ${price}`);
                    Store.save();
                    toast('Item updated', 'success');
                    refreshPage();
                };
            }

            /* Actions from the header */
            root.querySelectorAll('[data-header-act^="delete-item-"]').forEach(btn => {
                const id = Number(btn.dataset.headerAct.split('-')[2]);
                btn.onclick = () => {
                    confirmDialog({
                        title: 'Delete item',
                        message: `Delete <b>${esc(item.name)}</b> from the catalog? This cannot be undone.`,
                        confirmText: 'Delete',
                        onConfirm() {
                            Store.data.catalog = Store.data.catalog.filter(i => i.id !== id);
                            Store.log('Deleted catalog item', item.name, '');
                            Store.save();
                            toast('Item deleted', 'success');
                            location.hash = '#/catalog';
                            setTimeout(() => refreshPage(), 60);
                        }
                    });
                };
            });

            root.querySelectorAll('[data-header-act^="approve-"]').forEach(btn => {
                btn.onclick = () => {
                    item.status = 'Approved';
                    Store.log('Approved catalog item', item.name, '');
                    Store.save();
                    toast('Item approved', 'success');
                    refreshPage();
                };
            });

            root.querySelectorAll('[data-header-act^="edit-"]').forEach(btn => {
                btn.onclick = () => {
                    const editBox = root.querySelector('.edit-item-box');
                    if (editBox) editBox.scrollIntoView({ behavior: 'smooth', block: 'center' });
                };
            });
        }
    };
};

/* ============================================================
   Asset copier
   ============================================================ */

const COPY_NAMES = {
    Hat: ['Classic Fedora', 'Silver Buckle Hat', 'Old School Cap', 'Paper Hat', 'Champion Cap', 'Builder Hard Hat'],
    Face: ['Retro Shades', 'Pixel Shades', 'Golden Shades', 'Angry Eyes'],
    Shirt: ['Stripe Tee', 'Vintage Jacket', 'Champion Jersey', 'Optum Hoodie'],
    Pants: ['Denim Pants', 'Cargo Pants', 'Classic Jeans'],
    Gear: ['Gravity Coil', 'Speed Coil', 'Wooden Sword', 'Rocket Launcher', 'Classic Sword'],
    Decal: ['Rainbow Carpet', 'Smiley Face', 'Studio Poster', 'Pixel Art'],
    Model: ['Studio Lamp', 'Classic House', 'Tool Crate', 'Wooden Barrel'],
    Audio: ['Retro Theme', 'Victory Fanfare', '8-bit Jump', 'Classic Radio'],
    Mesh: ['Sparkle Wings', 'Dragon Wings', 'Crystal Crown'],
    Animation: ['Classic Walk', 'Dance Loop', 'Sword Slash'],
    Bundle: ['Builder Bundle', 'Classic Bundle']
};

const COPY_TYPES = ['Hat', 'Shirt', 'Pants', 'Face', 'Gear', 'Decal', 'Model', 'Audio', 'Mesh', 'Animation', 'Bundle'];

function copySeed(str) {
    let h = 7;
    for (const ch of String(str)) h = (h * 31 + ch.charCodeAt(0)) % 1000003;
    return h;
}

function parseRobloxAssetId(raw) {
    const s = String(raw || '').trim();
    if (!s) return null;
    if (/^\d+$/.test(s)) return s;
    const m = s.match(/(?:catalog|library|asset|game-pass|bundles?)\/(\d+)/i) || s.match(/(\d{4,})/);
    return m ? m[1] : null;
}

function fakeCopyMeta(assetId) {
    const h = copySeed(assetId);
    const type = COPY_TYPES[(h >> 3) % COPY_TYPES.length];
    const pool = COPY_NAMES[type];
    return { name: pool[h % pool.length], type };
}

function copyRow(c) {
    const copying = c.status === 'Copying';
    return `<tr data-copy="${c.id}">
        <td><div class="cell-user">${assetThumb({ type: c.type }, '')}<div>
            <div class="cell-title">${esc(c.name)}</div>
            <div class="cell-sub">Roblox asset ${esc(c.assetId)}</div>
        </div></div></td>
        <td>${esc(c.type)}</td>
        <td>
            ${copying ? badge('Copying', 'blue') : badge('Copied', 'green')}
            <div class="copy-progress"${copying ? '' : ' hidden'}>
                ${progress(c.progress)}<span class="small muted" data-copy-pct>${c.progress}%</span>
            </div>
        </td>
        <td class="small muted">${timeAgo(c.started)}</td>
        <td><div style="display:flex;gap:4px;flex-wrap:wrap">
            <button class="btn btn-xs" data-copy-act="again" data-id="${c.id}">Copy again</button>
            <button class="btn btn-xs" data-copy-act="remove" data-id="${c.id}">Remove</button>
        </div></td>
    </tr>`;
}

function startCopyProgress(id) {
    const step = () => {
        const c = Store.data.copies.find(x => x.id === id);
        if (!c || c.status !== 'Copying') return;

        c.progress = Math.min(100, c.progress + rint(7, 18));

        if (c.progress >= 100) {
            c.progress = 100;
            c.status = 'Copied';
            c.done = new Date().toISOString();
            Store.save();
            Store.log('Copied asset from Roblox', c.name, `Asset ${c.assetId} · ${c.type}`);
            toast('Copied: ' + c.name, 'success');
            refreshPage();
            return;
        }

        Store.save();
        const row = document.querySelector(`[data-copy="${id}"]`);
        if (row) {
            const fill = row.querySelector('.progress-fill');
            const pct = row.querySelector('[data-copy-pct]');
            if (fill) fill.style.width = c.progress + '%';
            if (pct) pct.textContent = c.progress + '%';
        }
        schedule(step, 260);
    };
    schedule(step, 300);
}

Views.copier = function () {
    const copies = Store.data.copies || (Store.data.copies = []);

    return {
        title: 'Asset copier',
        subtitle: 'Copy an item from the Roblox catalogue into Optum. Paste its id or its catalog/library URL.',
        html: `
            <div class="panel">
                <div class="panel-head"><h3>Copy an item</h3><span class="panel-link">Roblox → Optum</span></div>
                <div class="panel-body">
                    <p class="copy-desc">Items behind a Roblox login need the upstream cookie (<code>upstream-cookie.txt</code>) set up for Optum.</p>
                    <label class="field copy-input-field">
                        <span>Roblox asset id or URL</span>
                        <input data-copy-input placeholder="1234567 or https://www.roblox.com/catalog/1234567/…" autocomplete="off">
                    </label>
                    <div class="copy-hint" data-copy-hint>Links are converted to an asset id automatically.</div>
                    <div class="copy-controls">
                        <label class="perm-row"><input type="checkbox" data-copy-force> Copy again even if it is already here</label>
                        <button class="btn btn-blue" data-copy-go>Copy</button>
                    </div>
                    <div class="copy-msg" data-copy-msg hidden></div>
                </div>
            </div>

            <div class="panel">
                <div class="panel-head"><h3>Copied assets</h3><span class="panel-link">${copies.length} total</span></div>
                <div class="table-scroll">
                    <table class="data-table">
                        <thead><tr><th>Asset</th><th>Type</th><th>Status</th><th>Copied</th><th></th></tr></thead>
                        <tbody>${copies.length
                            ? copies.map(copyRow).join('')
                            : '<tr><td colspan="5" class="empty">Nothing here.</td></tr>'}</tbody>
                    </table>
                </div>
            </div>

            <p class="copy-note">DONT WORKING</p>`,
        init(root) {
            const copies = Store.data.copies;
            const input = root.querySelector('[data-copy-input]');
            const force = root.querySelector('[data-copy-force]');
            const msgEl = root.querySelector('[data-copy-msg]');
            const hint = root.querySelector('[data-copy-hint]');

            const setMsg = (text, tone) => {
                msgEl.hidden = !text;
                msgEl.className = 'copy-msg' + (tone ? ' ' + tone : '');
                msgEl.textContent = text || '';
            };

            const updateHint = () => {
                const id = parseRobloxAssetId(input.value);
                hint.classList.toggle('is-id', !!id);
                if (!input.value.trim()) {
                    hint.textContent = 'Links are converted to an asset id automatically.';
                } else if (id) {
                    hint.textContent = 'Asset id: ' + id + ' · ' + fakeCopyMeta(id).type;
                } else {
                    hint.textContent = 'No asset id found in that link.';
                }
            };

            input.addEventListener('input', () => { setMsg(''); updateHint(); });

            const copy = () => {
                const assetId = parseRobloxAssetId(input.value);
                if (!assetId) {
                    setMsg('Enter a numeric asset id or a Roblox catalog link.', 'error');
                    input.focus();
                    return;
                }

                const existing = copies.find(c => String(c.assetId) === assetId);
                if (existing && !force.checked) {
                    setMsg(`Asset ${assetId} is already copied. Tick “Copy again even if it is already here” to force a new copy.`, 'warn');
                    return;
                }

                const meta = fakeCopyMeta(assetId);
                const item = {
                    id: Store.nextId('copies'),
                    assetId,
                    name: meta.name,
                    type: meta.type,
                    status: 'Copying',
                    progress: 0,
                    started: new Date().toISOString(),
                    by: 'User'
                };

                copies.unshift(item);
                Store.log('Started asset copy', item.name, `Roblox asset ${assetId}`);
                Store.save();
                setMsg('');
                input.value = '';
                updateHint();
                refreshPage();
                startCopyProgress(item.id);
            };

            root.querySelector('[data-copy-go]').onclick = copy;
            input.addEventListener('keydown', e => {
                if (e.key === 'Enter') { e.preventDefault(); copy(); }
            });

            root.addEventListener('click', e => {
                const btn = e.target.closest('[data-copy-act]');
                if (!btn) return;

                const id = Number(btn.dataset.id);
                const item = (Store.data.copies || []).find(c => c.id === id);
                if (!item) return;

                if (btn.dataset.copyAct === 'again') {
                    item.status = 'Copying';
                    item.progress = 0;
                    item.started = new Date().toISOString();
                    Store.save();
                    refreshPage();
                    startCopyProgress(id);
                }

                if (btn.dataset.copyAct === 'remove') {
                    Store.data.copies = Store.data.copies.filter(c => c.id !== id);
                    Store.log('Removed copied asset', item.name, `Asset ${item.assetId}`);
                    Store.save();
                    toast('Removed from copies', 'warn');
                    refreshPage();
                }
            });
        }
    };
};
