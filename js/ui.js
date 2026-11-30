'use strict';

/* ============================================================
   OPTUM Admin — UI helpers
   ============================================================ */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

function fmtNum(n) {
    return Number(n || 0).toLocaleString('en-US');
}

function fmtBytes(n) {
    n = Number(n) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
}

function fmtDate(v) {
    if (!v) return '—';
    const d = new Date(v);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtDateTime(v) {
    if (!v) return '—';
    const d = new Date(v);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function timeAgo(v) {
    if (!v) return '—';
    const t = new Date(v).getTime();
    if (isNaN(t)) return '—';
    const diff = Date.now() - t;
    const future = diff < 0;
    const s = Math.abs(diff) / 1000;
    let out;
    if (s < 60) return 'just now';
    if (s < 3600) out = Math.floor(s / 60) + 'm';
    else if (s < 86400) out = Math.floor(s / 3600) + 'h';
    else if (s < 2592000) out = Math.floor(s / 86400) + 'd';
    else out = Math.floor(s / 2592000) + 'mo';
    return future ? 'in ' + out : out + ' ago';
}

function isOnline(u) {
    return !!(u && u.online && u.status === 'Active');
}

function initials(name) {
    return String(name || '?').replace(/[^a-zA-Z0-9]/g, '').slice(0, 2).toUpperCase() || '?';
}

function avatar(u, size) {
    return `<span class="avatar ${size || ''}" style="background:${u.color || '#5a6b7a'}">${esc(initials(u.name))}</span>`;
}

function badge(text, tone) {
    return `<span class="badge badge-${tone || 'gray'}">${esc(text)}</span>`;
}

const TONES = {
    Active: 'green', Online: 'green', Approved: 'green', Ready: 'green', Done: 'green',
    Completed: 'green', Resolved: 'green', Open: 'blue', Pending: 'amber', Processing: 'blue',
    Copying: 'blue', Queued: 'gray', Restarting: 'amber', Warning: 'amber', 'In Review': 'amber',
    Maintenance: 'amber', Banned: 'red', Rejected: 'red', Failed: 'red', Closed: 'red',
    Disabled: 'gray', Offline: 'gray', Locked: 'red', Removed: 'red', Dismissed: 'gray',
    Permanent: 'red', Critical: 'red', High: 'red', Normal: 'blue', Low: 'gray',
    Owner: 'red', 'Co-Owner': 'red', 'Head Administrator': 'purple', 'Senior Administrator': 'purple',
    Administrator: 'blue', 'Senior Moderator': 'green', Moderator: 'amber', 'Trial Moderator': 'gray',
    Player: 'gray',
    BC: 'amber', TBC: 'amber', OBC: 'amber', None: 'gray', IP: 'purple', Account: 'blue'
};

function toneFor(s) {
    return TONES[s] || 'gray';
}

function options(values, selected) {
    return values.map(v =>
        `<option value="${esc(v)}"${String(v) === String(selected) ? ' selected' : ''}>${esc(v)}</option>`
    ).join('');
}

function progress(pct, tone) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    return `<div class="progress"><div class="progress-fill ${tone || ''}" style="width:${p}%"></div></div>`;
}

function statsRow(items) {
    return `<div class="stats-row">${items.map(s => `
        <div class="stat-card">
            <div class="stat-label">${esc(s.label)}</div>
            <div class="stat-value">${s.value}</div>
            ${s.delta ? `<div class="stat-delta ${s.tone || ''}">${esc(s.delta)}</div>` : ''}
        </div>`).join('')}</div>`;
}

function barChart(values, labels) {
    const max = Math.max(...values, 1);
    const n = values.length;
    const w = 320;
    const h = 110;
    const gap = 3;
    const bw = (w - gap * (n - 1)) / n;

    const bars = values.map((v, i) => {
        const bh = Math.max(2, (v / max) * (h - 10));
        const x = i * (bw + gap);
        return `<rect x="${x.toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" fill="#c2185b" opacity="${(0.5 + 0.5 * (i / (n - 1 || 1))).toFixed(2)}"><title>${esc(labels[i] || '')}: ${v}</title></rect>`;
    }).join('');

    return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${bars}</svg>
        <div class="chart-labels"><span>${esc(labels[0] || '')}</span><span>${esc(labels[Math.floor(n / 2)] || '')}</span><span>${esc(labels[n - 1] || '')}</span></div>`;
}

/* ============================================================
   Modal
   ============================================================ */

function openModal(opts) {
    const root = document.getElementById('modal-root');
    const size = opts.size || 'md';

    root.innerHTML = `
        <div class="modal-layer">
            <div class="modal-backdrop" data-close></div>
            <div class="modal modal-${size}" role="dialog" aria-modal="true">
                <div class="modal-head">
                    <div>
                        <h3>${esc(opts.title)}</h3>
                        ${opts.subtitle ? `<p>${esc(opts.subtitle)}</p>` : ''}
                    </div>
                    <button class="icon-btn" data-close aria-label="Close">&#10005;</button>
                </div>
                <div class="modal-body">${opts.body || ''}</div>
                ${opts.footer ? `<div class="modal-foot">${opts.footer}</div>` : ''}
            </div>
        </div>`;

    const layer = root.firstElementChild;

    const onKey = e => { if (e.key === 'Escape') close(); };
    function close() {
        root.innerHTML = '';
        document.removeEventListener('keydown', onKey);
    }

    document.addEventListener('keydown', onKey);
    layer.addEventListener('click', e => {
        if (e.target.closest('[data-close]')) close();
    });

    if (opts.onMount) opts.onMount(layer.querySelector('.modal'), close);
    return close;
}

function confirmDialog(opts) {
    openModal({
        title: opts.title || 'Are you sure?',
        size: 'sm',
        body: `<p class="confirm-text">${opts.message || ''}</p>`,
        footer: `<button class="btn" data-close>Cancel</button>
                 <button class="btn btn-${opts.tone || 'danger'}" data-confirm>${esc(opts.confirmText || 'Confirm')}</button>`,
        onMount(modal, close) {
            modal.querySelector('[data-confirm]').addEventListener('click', () => {
                close();
                if (opts.onConfirm) opts.onConfirm();
            });
        }
    });
}

function toast(message, tone) {
    const root = document.getElementById('toast-root');
    const el = document.createElement('div');
    el.className = 'toast ' + (tone || 'info');
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
        el.style.transition = 'opacity .2s';
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 220);
    }, 3200);
}

function downloadFile(filename, text, type) {
    const blob = new Blob([text], { type: type || 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
}

/* ============================================================
   ListView — toolbar + sortable/paginated table
   ============================================================ */

function ListView(opts) {
    const pageSize = opts.pageSize || 12;
    const columns = opts.columns;

    const state = {
        q: '',
        page: 1,
        sortKey: null,
        sortDir: 1,
        filters: Object.assign({}, opts.initialFilters || {}),
        selected: new Set()
    };

    const wrap = document.createElement('div');
    wrap.className = 'list-view';

    const filterHtml = (opts.filters || []).map(f => `
        <select class="select" data-filter="${esc(f.key)}" title="${esc(f.label)}" style="width:auto">
            <option value="">${esc(f.label)}: All</option>
            ${f.options.map(o => `<option value="${esc(o.value)}"${String(state.filters[f.key]) === String(o.value) ? ' selected' : ''}>${esc(o.label)}</option>`).join('')}
        </select>`).join('');

    wrap.innerHTML = `
        <div class="list-toolbar">
            <div class="toolbar-slot">${opts.toolbar || ''}</div>
            <div class="toolbar-filters">
                ${filterHtml}
                ${opts.searchKeys ? `<div class="search-field">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><line x1="15" y1="15" x2="20" y2="20"/></svg>
                    <input type="search" data-q placeholder="${esc(opts.searchPlaceholder || 'Search…')}">
                </div>` : ''}
            </div>
        </div>
        <div class="bulk-bar" hidden></div>
        <div class="table-scroll">
            <table class="data-table">
                <thead></thead>
                <tbody></tbody>
            </table>
        </div>
        <div class="list-footer">
            <div class="list-count"></div>
            <div class="pager"></div>
        </div>`;

    const thead = wrap.querySelector('thead');
    const tbody = wrap.querySelector('tbody');
    const bulkBar = wrap.querySelector('.bulk-bar');
    const countEl = wrap.querySelector('.list-count');
    const pagerEl = wrap.querySelector('.pager');

    function filtered() {
        let rows = (opts.rows || []).slice();

        if (state.q && opts.searchKeys) {
            const q = state.q.toLowerCase();
            rows = rows.filter(r => opts.searchKeys.some(k => String(r[k] ?? '').toLowerCase().includes(q)));
        }

        (opts.filters || []).forEach(f => {
            const v = state.filters[f.key];
            if (v !== '' && v != null) rows = rows.filter(r => f.match(r, v));
        });

        if (state.sortKey) {
            const col = columns.find(c => c.key === state.sortKey);
            const get = (col && (col.sortValue || (r => r[col.key]))) || (r => r[state.sortKey]);
            rows.sort((a, b) => {
                const va = get(a);
                const vb = get(b);
                if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * state.sortDir;
                return String(va ?? '').localeCompare(String(vb ?? '')) * state.sortDir;
            });
        }

        return rows;
    }

    function pageRowsOf(rows) {
        const start = (state.page - 1) * pageSize;
        return rows.slice(start, start + pageSize);
    }

    function syncSelectAll() {
        const all = wrap.querySelector('[data-select-all]');
        if (!all) return;
        const ids = pageRowsOf(filtered()).map(r => r.id);
        const onPage = ids.filter(id => state.selected.has(id)).length;
        all.checked = ids.length > 0 && onPage === ids.length;
        all.indeterminate = onPage > 0 && onPage < ids.length;
    }

    function updateBulk() {
        if (!opts.selectable || !opts.bulkActions) { bulkBar.hidden = true; return; }
        const n = state.selected.size;
        bulkBar.hidden = n === 0;
        if (!n) { bulkBar.innerHTML = ''; return; }
        bulkBar.innerHTML = `<b>${n}</b> selected
            ${opts.bulkActions.map(b => `<button class="btn btn-xs ${b.tone ? 'btn-' + b.tone : ''}" data-bulk="${esc(b.act)}">${esc(b.label)}</button>`).join('')}
            <button class="btn btn-xs" data-bulk="clear">Clear</button>`;
    }

    function render() {
        const rows = filtered();
        const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
        if (state.page > totalPages) state.page = totalPages;

        const start = (state.page - 1) * pageSize;
        const pageRows = pageRowsOf(rows);

        const checkHead = opts.selectable ? '<th class="col-check"><input type="checkbox" data-select-all></th>' : '';

        thead.innerHTML = `<tr>${checkHead}${columns.map(c => {
            const sortable = c.sortable !== false && !!c.key;
            const arrow = state.sortKey === c.key ? (state.sortDir === 1 ? '▲' : '▼') : '';
            return `<th${sortable ? ` class="sortable" data-sort="${esc(c.key)}"` : ''}${c.width ? ` style="width:${c.width}"` : ''}>${esc(c.label)}${arrow ? ` <span class="sort-arrow">${arrow}</span>` : ''}</th>`;
        }).join('')}</tr>`;

        const colCount = columns.length + (opts.selectable ? 1 : 0);

        if (!pageRows.length) {
            tbody.innerHTML = `<tr><td colspan="${colCount}" class="empty">${esc(opts.empty || 'Nothing here yet.')}</td></tr>`;
        } else {
            tbody.innerHTML = pageRows.map(r => {
                const check = opts.selectable
                    ? `<td class="col-check"><input type="checkbox" data-check="${r.id}"${state.selected.has(r.id) ? ' checked' : ''}></td>`
                    : '';
                const cells = columns.map(c =>
                    `<td${c.className ? ` class="${c.className}"` : ''}>${c.render ? c.render(r) : esc(r[c.key] ?? '')}</td>`
                ).join('');
                return `<tr data-id="${r.id}">${check}${cells}</tr>`;
            }).join('');
        }

        countEl.textContent = rows.length
            ? `${start + 1}–${Math.min(start + pageSize, rows.length)} of ${rows.length}`
            : '0 of 0';

        pagerEl.innerHTML = `
            <button class="btn btn-xs" data-page="prev"${state.page <= 1 ? ' disabled' : ''}>Prev</button>
            <span>Page ${state.page} / ${totalPages}</span>
            <button class="btn btn-xs" data-page="next"${state.page >= totalPages ? ' disabled' : ''}>Next</button>`;

        syncSelectAll();
        updateBulk();
    }

    wrap.addEventListener('input', e => {
        if (e.target.matches('[data-q]')) {
            state.q = e.target.value.trim();
            state.page = 1;
            render();
        }
    });

    wrap.addEventListener('change', e => {
        if (e.target.matches('[data-filter]')) {
            state.filters[e.target.dataset.filter] = e.target.value;
            state.page = 1;
            render();
            return;
        }
        if (e.target.matches('[data-check]')) {
            const id = Number(e.target.dataset.check);
            if (e.target.checked) state.selected.add(id);
            else state.selected.delete(id);
            syncSelectAll();
            updateBulk();
            return;
        }
        if (e.target.matches('[data-select-all]')) {
            const ids = pageRowsOf(filtered()).map(r => r.id);
            ids.forEach(id => {
                if (e.target.checked) state.selected.add(id);
                else state.selected.delete(id);
            });
            render();
        }
    });

    wrap.addEventListener('click', e => {
        const act = e.target.closest('[data-act]');
        if (act) {
            e.stopPropagation();
            if (opts.onAction) opts.onAction(act.dataset.act, Number(act.dataset.id), act, api);
            return;
        }

        const bulk = e.target.closest('[data-bulk]');
        if (bulk) {
            if (bulk.dataset.bulk === 'clear') {
                state.selected.clear();
                render();
                return;
            }
            if (opts.onBulk) opts.onBulk(bulk.dataset.bulk, Array.from(state.selected), api);
            return;
        }

        const page = e.target.closest('[data-page]');
        if (page && !page.disabled) {
            state.page += page.dataset.page === 'next' ? 1 : -1;
            render();
            return;
        }

        const th = e.target.closest('th[data-sort]');
        if (th) {
            const key = th.dataset.sort;
            if (state.sortKey === key) state.sortDir *= -1;
            else { state.sortKey = key; state.sortDir = 1; }
            render();
            return;
        }

        if (opts.onRowClick && !e.target.closest('input, button, a, select, textarea, label')) {
            const tr = e.target.closest('tbody tr[data-id]');
            if (tr) opts.onRowClick(Number(tr.dataset.id), api);
        }
    });

    const api = {
        el: wrap,
        state,
        render,
        refresh() { render(); },
        setRows(rows) { opts.rows = rows; state.page = 1; render(); },
        selected() { return Array.from(state.selected); },
        clearSelection() { state.selected.clear(); render(); }
    };

    render();
    return api;
}
