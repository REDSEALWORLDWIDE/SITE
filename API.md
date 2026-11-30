# OPTUM Admin — server connection

The panel is plain HTML/CSS/JS. It runs in one of two modes:

| Mode | When | Behaviour |
| --- | --- | --- |
| **Demo** | `SITE_LINK` is still `SITE LINK HERE` | Everything is stored in `localStorage`. No network calls. |
| **Live** | `SITE_LINK` is an `http(s)://` address | The panel checks the admin session and loads users from the server. |

## 1. Point the panel at the site

Open `js/api.js` and replace the placeholder:

```js
const SITE_LINK = 'SITE LINK HERE'; // <- e.g. 'https://optum2013.com'
```

Rules:

- Absolute URL, `http://` or `https://`, no trailing slash needed.
- The panel can be hosted on the same domain or a different one.
- If the panel is opened from `file://`, browsers send `Origin: null`. Your server
  must either allow `null` or the panel must be served over HTTP(S).

## 2. Authentication

The panel never asks for a password itself. It relies on the site session cookie:

- every request is sent with `credentials: 'include'`;
- the browser sends the existing Optum session cookie;
- the server answers `401` when there is no session and `403` when the account
  exists but is not an administrator.

The logged-in admin is shown in the sheet header (`Logged in as …`). The theme
and demo data stay in `localStorage`; the session itself always belongs to the site.

## 3. Endpoints

All responses are JSON. All endpoints must accept CORS with credentials:

```
Access-Control-Allow-Origin: <panel origin>      (echo it, not "*")
Access-Control-Allow-Credentials: true
Access-Control-Allow-Methods: GET, POST, PATCH, OPTIONS
Access-Control-Allow-Headers: Content-Type
```

Paths live in `API_ROUTES` in `js/api.js` if your backend uses different ones.

### `GET /api/admin/session`

Returns the signed-in admin, or `401` / `403`.

```json
{
  "user": {
    "id": 8,
    "name": "User",
    "rank": "Owner",
    "permissions": ["users.view", "users.ban", "users.rank"]
  }
}
```

`permissions` is optional. When it is missing the panel falls back to the
built-in rank table (`RANK_PERMISSIONS` in `js/api.js`). Available permissions:

`users.view`, `users.create`, `users.edit`, `users.ban`, `users.warn`,
`users.economy`, `users.rank`, `staff.manage`, `assets.moderate`,
`reports.handle`, `chat.moderate`, `forum.moderate`, or `*`.

`users.rank` and `staff.manage` are Owner-only by default.

### `GET /api/admin/users`

Returns the account list, either as an array or wrapped in `{ "users": [...] }`.

```json
{
  "users": [
    {
      "id": 1,
      "name": "User",
      "email": "user@optum.gg",
      "rank": "Owner",
      "status": "Active",
      "robux": 0,
      "tix": 0,
      "bc": "None",
      "created": "2013-07-15T00:00:00.000Z",
      "lastOnline": "2026-11-30T10:00:00.000Z",
      "online": false,
      "ip": "127.0.0.1",
      "twoFA": { "enabled": true, "method": "App", "since": "2013-07-15T00:00:00.000Z", "codes": 10 },
      "blurb": "",
      "profileStatus": "",
      "bcExpires": null,
      "friends": 0,
      "inventory": []
    }
  ]
}
```

Missing fields get safe defaults (`robux: 0`, `inventory: []`, …).

### `POST /api/admin/users`

Creates an account. Body:

```json
{ "name": "Builder2013", "email": "builder@optum.gg", "rank": "Player", "status": "Active", "robux": 0, "tix": 0 }
```

Answer with the created user (`{ "user": { … } }`) including its `id`.

### `PATCH /api/admin/users/:id`

Partial update. The panel sends only the fields that changed:

```json
{ "rank": "Moderator" }
{ "name": "NewName" }
{ "blurb": "…" }
{ "profileStatus": "…" }
{ "inventory": [ … ] }
{ "robux": 5000 }
{ "warnings": [ … ] }
```

Answer `200` with `{ "ok": true }` or the updated user.

### `POST /api/admin/users/:id/ban`

```json
{ "reason": "Exploiting / script injection", "type": "Account", "expires": "2026-12-07T10:00:00.000Z", "note": "" }
```

`expires: null` means permanent. `type` is `Account` or `IP`.

### `POST /api/admin/users/:id/unban`

Lifts every active ban. Body is empty.

### `POST /api/admin/users/:id/warn`

```json
{ "note": "Reason shown to the user" }
```

### `POST /api/admin/users/:id/reset-password`

Issues a temporary password. Answer:

```json
{ "password": "Optum-AB12CD34" }
```

If the answer has no `password`, the panel generates one locally for display.

### Other collections (optional)

`GET /api/admin/:resource` is reserved for the remaining sections
(`assets`, `catalog`, `reports`, `bans`, `promos`, `audit`, …). It is not called
yet, but `Api.resource('reports')` already implements the request so a view can
be wired to it later.

## 4. Error handling

- `401` / `403` → the panel shows the **Access denied** gate and stops rendering
  the admin UI.
- Network failure / timeout (8 s) → **Server unreachable** gate with the address
  it tried to reach.
- Other `4xx`/`5xx` → toast with `error` or `message` from the JSON body.
- Failed mutations (ban, rank, warning, profile edits) are rolled back locally
  and reported with a toast.

## 5. Security checklist

- Never trust the panel: re-check the rank and permissions on **every** endpoint.
- Validate every id, rank and numeric value server-side.
- Use `SameSite=Lax` (or `None` + `Secure` for cross-site panels) on the session
  cookie, and an origin allow-list instead of `*`.
- Rate-limit admin endpoints and log the acting admin, IP and target.
- Serve the panel over HTTPS; do not ship `upstream-cookie.txt` with the site.

## 6. Quick test

1. Set `SITE_LINK` to your staging URL.
2. Open the panel. It should show **Checking administrator access…**.
3. Without a session you should get **Access denied** with an
   `Open Optum site` button.
4. Sign in on the site as an admin, reload the panel → **Users** should show the
   `LIVE` pill and `Users loaded from the Optum server`.
5. Settings → **Server connection** has *Test connection* and *Reload users*.
