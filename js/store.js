'use strict';

/* ============================================================
   OPTUM Admin — data layer
   The panel starts empty: only the signed-in Owner account exists.
   Everything lives in localStorage under optum_admin_db_v2.
   ============================================================ */

const STORAGE_KEY = 'optum_admin_db_v2';

/* ---------- deterministic helpers ---------- */
function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const rnd = mulberry32(20130715);
const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const hex = n => {
    const chars = '0123456789abcdef';
    let s = '';
    for (let i = 0; i < n; i++) s += chars[Math.floor(rnd() * 16)];
    return s;
};

/* ---------- time ---------- */
const NOW = new Date();
const iso = d => d.toISOString();
const minsAgo = m => iso(new Date(NOW.getTime() - m * 60000));
const daysAgo = d => minsAgo(d * 1440);
const daysAhead = d => iso(new Date(NOW.getTime() + d * 86400000));

/* ---------- static vocab ---------- */
const COLORS = ['#4a7fb5', '#c97b3c', '#5f9e5f', '#a05a9e', '#c45a5a', '#4f8f8f', '#8a7bb5', '#b5894a', '#5a6fb5', '#7ba05a'];

/* staff hierarchy, highest first */
const RANKS = [
    'Owner',
    'Co-Owner',
    'Head Administrator',
    'Senior Administrator',
    'Administrator',
    'Senior Moderator',
    'Moderator',
    'Trial Moderator',
    'Player'
];

const BAN_REASONS = [
    'Exploiting / script injection', 'Inappropriate language', 'Scamming users', 'Harassment',
    'Alt account of banned user', 'Advertising off-site links', 'Bug abuse', 'Inappropriate avatar'
];

/* ============================================================
   Seed — empty site, one owner account
   ============================================================ */

function seed() {
    const created = iso(NOW);

    const users = [{
        id: 1,
        name: 'User',
        email: 'user@optum.gg',
        rank: 'Owner',
        status: 'Active',
        robux: 0,
        tix: 0,
        bc: 'None',
        created,
        online: false,
        lastOnline: created,
        ip: '127.0.0.1',
        location: 'Website',
        color: COLORS[0],
        twoFA: { enabled: true, method: 'App', since: created, codes: 10 },
        permissions: null,
        blurb: '',
        profileStatus: '',
        bcExpires: null,
        friends: 0,
        inventory: []
    }];

    /* 14 days of zeroed metrics */
    const days = [];
    for (let i = 13; i >= 0; i--) {
        const d = new Date(NOW.getTime() - i * 86400000);
        days.push({
            date: d.toISOString(),
            label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
            signups: 0,
            visits: 0,
            revenue: 0
        });
    }

    return {
        version: 2,
        users,
        bans: [],
        warnings: [],
        guests: [],
        games: [],
        servers: [],
        assets: [],
        catalog: [],
        jobs: [],
        copies: [],
        thumbnails: [],
        forum: [],
        reports: [],
        chat: [],
        groups: [],
        tx: [],
        promos: [],
        audit: [],
        metrics: { days },
        settings: {
            siteName: 'OPTUM',
            tagline: 'The classic Roblox experience, revived.',
            maintenance: false,
            signups: true,
            guestsAllowed: true,
            dailyTix: 10,
            signupBonus: 500,
            marketTax: 30,
            robuxPerUsd: 80,
            autoFilter: true,
            requireAssetApproval: true,
            bannedWords: 'free robux\nscam\nhack\nexploit\nphishing',
            maxReports: 3,
            require2FA: true,
            sessionTimeout: 60,
            ipLock: false,
            discordWebhook: '',
            statusWebhook: ''
        }
    };
}

/* ============================================================
   Store
   ============================================================ */

const Store = {
    data: null,

    load() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            this.data = raw ? JSON.parse(raw) : seed();
            if (!this.data || !this.data.users || !this.data.settings) this.data = seed();
        } catch (e) {
            console.warn('Store load failed, reseeding', e);
            this.data = seed();
        }

        /* migrate older saved data */
        if (!Array.isArray(this.data.warnings)) this.data.warnings = [];
        if (!Array.isArray(this.data.copies)) this.data.copies = [];
        this.data.users.forEach(u => {
            if (u.blurb == null) u.blurb = '';
            if (u.profileStatus == null) u.profileStatus = '';
            if (u.bcExpires === undefined) u.bcExpires = null;
            if (u.friends === undefined) u.friends = 0;
            if (!Array.isArray(u.inventory)) u.inventory = [];
        });
    },

    save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
        } catch (e) {
            console.warn('Store save failed', e);
        }
    },

    reset() {
        this.data = seed();
        this.save();
    },

    nextId(collection) {
        const arr = this.data[collection] || [];
        return arr.reduce((m, x) => Math.max(m, x.id || 0), 0) + 1;
    },

    log(action, target, details) {
        this.data.audit.unshift({
            id: this.nextId('audit'),
            admin: (typeof Api !== 'undefined' && Api.session && Api.session.name) || 'User',
            action,
            target: target || '',
            details: details || '',
            time: new Date().toISOString(),
            ip: '127.0.0.1'
        });
        if (this.data.audit.length > 400) this.data.audit.length = 400;
        this.save();
    },

    user(id) { return this.data.users.find(u => u.id === Number(id)); },
    game(id) { return this.data.games.find(g => g.id === Number(id)); },
    asset(id) { return this.data.assets.find(a => a.id === Number(id)); },

    counts() {
        const d = this.data;
        return {
            pendingAssets: d.assets.filter(a => a.status === 'Pending').length,
            openReports: d.reports.filter(r => r.status === 'Open' || r.status === 'In Review').length,
            flaggedChat: d.chat.filter(c => c.flagged).length,
            pendingThumbs: d.thumbnails.filter(t => t.state === 'Queued' || t.state === 'Processing').length,
            pendingForum: d.forum.filter(f => f.status === 'Pending').length,
            activeBans: d.bans.filter(b => b.active).length
        };
    }
};

Store.load();
