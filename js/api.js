'use strict';

/* ============================================================
   OPTUM Admin — server connection
   ------------------------------------------------------------
   1. Put the address of the Optum site into SITE_LINK below.
   2. The panel will check the admin session, load users from
      the server and send ban / rank / profile changes to it.
   3. While SITE_LINK is the placeholder the panel runs in local
      demo mode and nothing leaves the browser.

   The endpoint contract is documented in API.md next to this
   folder. Every endpoint must answer with JSON and must accept
   the panel origin via CORS with credentials enabled.
   ============================================================ */

const SITE_LINK = 'SITE LINK HERE';

/* Endpoint paths — change these if your backend uses others. */
const API_ROUTES = {
    session: '/api/admin/session',
    users: '/api/admin/users',
    user: id => '/api/admin/users/' + encodeURIComponent(id),
    ban: id => '/api/admin/users/' + encodeURIComponent(id) + '/ban',
    unban: id => '/api/admin/users/' + encodeURIComponent(id) + '/unban',
    warn: id => '/api/admin/users/' + encodeURIComponent(id) + '/warn',
    resetPassword: id => '/api/admin/users/' + encodeURIComponent(id) + '/reset-password',
    resource: name => '/api/admin/' + encodeURIComponent(name)
};

/* Permission sets used when the server does not send `permissions`. */
const RANK_PERMISSIONS = {
    'Owner': ['*'],
    'Co-Owner': ['*'],
    'Head Administrator': ['users.view', 'users.create', 'users.edit', 'users.ban', 'users.warn', 'users.economy',
        'assets.moderate', 'reports.handle', 'chat.moderate', 'forum.moderate'],
    'Senior Administrator': ['users.view', 'users.create', 'users.edit', 'users.ban', 'users.warn', 'users.economy',
        'assets.moderate', 'reports.handle', 'chat.moderate', 'forum.moderate'],
    'Administrator': ['users.view', 'users.create', 'users.edit', 'users.ban', 'users.warn', 'users.economy',
        'assets.moderate', 'reports.handle', 'chat.moderate', 'forum.moderate'],
    'Senior Moderator': ['users.view', 'users.ban', 'users.warn', 'assets.moderate', 'reports.handle', 'chat.moderate'],
    'Moderator': ['users.view', 'users.ban', 'users.warn', 'assets.moderate', 'reports.handle', 'chat.moderate'],
    'Trial Moderator': ['users.view', 'reports.handle', 'chat.moderate'],
    'Player': []
};

class ApiError extends Error {
    constructor(code, message, status, data) {
        super(message || 'Request failed');
        this.name = 'ApiError';
        this.code = code || 'http';
        this.status = Number(status) || 0;
        this.data = data || null;
    }

    get isAuth() {
        return this.status === 401 || this.status === 403 || this.code === 'forbidden';
    }
}

const Api = {
    rawBase: SITE_LINK,
    base: '',
    configured: false,
    mode: 'demo',
    session: null,
    usersLoaded: false,
    lastSync: null,
    lastError: null,

    init() {
        if (this.forced) return this;
        const raw = String(SITE_LINK || '').trim().replace(/\/+$/, '');
        this.rawBase = raw || 'SITE LINK HERE';
        this.configured = /^https?:\/\//i.test(raw) && !/SITE LINK HERE/i.test(raw);
        this.base = this.configured ? raw : '';
        this.mode = this.configured ? 'live' : 'demo';
        return this;
    },

    /* Allows a temporary override without editing the file. */
    setBase(url) {
        this.forced = true;
        this.rawBase = String(url || '');
        this.base = this.rawBase.replace(/\/+$/, '');
        this.configured = /^https?:\/\//i.test(this.base);
        this.mode = this.configured ? 'live' : 'demo';
        this.usersLoaded = false;
        return this;
    },

    url(path) {
        return this.base + path;
    },

    async request(path, options = {}) {
        if (!this.configured) {
            throw new ApiError('demo', 'SITE LINK HERE is not set, the panel is in demo mode.', 0);
        }

        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), options.timeout || 8000) : null;

        const headers = { Accept: 'application/json' };
        let body = options.body;
        if (body !== undefined && body !== null && !(body instanceof FormData)) {
            headers['Content-Type'] = 'application/json';
            body = JSON.stringify(body);
        }

        let response;
        try {
            response = await fetch(this.url(path), {
                method: options.method || 'GET',
                headers,
                body,
                credentials: 'include',
                cache: 'no-store',
                signal: controller ? controller.signal : undefined
            });
        } catch (e) {
            if (timer) clearTimeout(timer);
            const timeout = e && e.name === 'AbortError';
            throw new ApiError(
                timeout ? 'timeout' : 'network',
                timeout ? 'The server did not answer in time.' : 'Cannot reach the Optum server.',
                0
            );
        }
        if (timer) clearTimeout(timer);

        const text = await response.text();
        let data = null;
        if (text) {
            try { data = JSON.parse(text); } catch (e) { data = null; }
        }

        if (!response.ok) {
            const message = (data && (data.error || data.message)) || 'Request failed (' + response.status + ')';
            throw new ApiError('http', message, response.status, data);
        }

        return data;
    },

    /* ---------- session ---------- */

    async checkSession() {
        const data = await this.request(API_ROUTES.session);
        const user = data && (data.user || data.admin || data);
        if (!user || !user.name) {
            throw new ApiError('session', 'The server did not return an admin session.', 0);
        }
        if (user.rank === 'Player' || user.isAdmin === false) {
            throw new ApiError('forbidden', 'This account is not an administrator.', 403);
        }
        this.session = user;
        return user;
    },

    /* ---------- users ---------- */

    normalizeUser(raw) {
        raw = raw || {};
        const now = new Date().toISOString();
        const rank = String(raw.rank || 'Player');
        return {
            id: Number(raw.id),
            name: String(raw.name || raw.username || 'Unknown'),
            email: String(raw.email || ''),
            rank,
            status: raw.status || 'Active',
            robux: Number(raw.robux != null ? raw.robux : raw.robuxBalance || 0),
            tix: Number(raw.tix != null ? raw.tix : raw.tickets || 0),
            bc: raw.bc || raw.buildersClub || 'None',
            created: raw.created || raw.createdAt || now,
            online: !!raw.online,
            lastOnline: raw.lastOnline || raw.lastSeen || now,
            ip: raw.ip || '',
            location: raw.location || '',
            color: raw.color || '#5a6b7a',
            twoFA: raw.twoFA || { enabled: false, method: 'App', since: now, codes: 0 },
            permissions: raw.permissions || null,
            blurb: raw.blurb || '',
            profileStatus: raw.profileStatus || '',
            bcExpires: raw.bcExpires || null,
            friends: Number(raw.friends || 0),
            inventory: Array.isArray(raw.inventory) ? raw.inventory : []
        };
    },

    async loadUsers() {
        const data = await this.request(API_ROUTES.users);
        const list = Array.isArray(data) ? data : (data && data.users) || [];
        if (!Array.isArray(list)) {
            throw new ApiError('bad-response', 'The server returned an unexpected user list.', 0);
        }
        this.usersLoaded = true;
        this.lastSync = new Date().toISOString();
        return list.map(u => this.normalizeUser(u));
    },

    async createUser(payload) {
        const data = await this.request(API_ROUTES.users, { method: 'POST', body: payload });
        return this.normalizeUser(data && (data.user || data));
    },

    async updateUser(id, patch) {
        const data = await this.request(API_ROUTES.user(id), { method: 'PATCH', body: patch });
        return this.normalizeUser(data && (data.user || data));
    },

    async banUser(id, payload) {
        const data = await this.request(API_ROUTES.ban(id), { method: 'POST', body: payload || {} });
        return data && data.user ? this.normalizeUser(data.user) : null;
    },

    async unbanUser(id) {
        const data = await this.request(API_ROUTES.unban(id), { method: 'POST', body: {} });
        return data && data.user ? this.normalizeUser(data.user) : null;
    },

    async warnUser(id, payload) {
        const data = await this.request(API_ROUTES.warn(id), { method: 'POST', body: payload || {} });
        return data && data.user ? this.normalizeUser(data.user) : null;
    },

    async resetPassword(id) {
        return this.request(API_ROUTES.resetPassword(id), { method: 'POST', body: {} });
    },

    /* ---------- generic collections ---------- */

    async resource(name) {
        const data = await this.request(API_ROUTES.resource(name));
        return Array.isArray(data) ? data : (data && (data.items || data.data)) || [];
    },

    /* ---------- permissions ---------- */

    can(permission) {
        if (!this.configured) return true;          /* demo mode: everything is allowed */
        if (!this.session) return false;

        const perms = this.session.permissions;
        if (Array.isArray(perms) && perms.length) {
            return perms.includes('*') || perms.includes(permission);
        }

        const rankPerms = RANK_PERMISSIONS[this.session.rank] || [];
        return rankPerms.includes('*') || rankPerms.includes(permission);
    },

    isOwner() {
        if (!this.configured) return true;
        return !!this.session && (this.session.rank === 'Owner' || this.session.rank === 'Co-Owner');
    }
};

Api.init();
