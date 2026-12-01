# TSX → HTML conversion map

Each `.tsx` source file has a corresponding plain HTML file under `html/app/`:

| Original TSX | Converted HTML |
|---|---|
| `app/avatar/page.tsx` | `html/app/avatar/page.html` |
| `app/catalog/page.tsx` | `html/app/catalog/page.html` |
| `app/develop/page.tsx` | `html/app/develop/page.html` |
| `app/download/page.tsx` | `html/app/download/page.html` |
| `app/game-card.tsx` | `html/app/game-card.html` |
| `app/games/[id]/page.tsx` | `html/app/games/[id]/page.html` |
| `app/games/page.tsx` | `html/app/games/page.html` |
| `app/home/page.tsx` | `html/app/home/page.html` |
| `app/layout.tsx` | `html/app/layout.html` |
| `app/not-found.tsx` | `html/app/not-found.html` |
| `app/page.tsx` | `html/app/page.html` |
| `app/player.tsx` | `html/app/player.html` |
| `app/settings/page.tsx` | `html/app/settings/page.html` |
| `app/topbar.tsx` | `html/app/topbar.html` |
| `app/users/[id]/page.tsx` | `html/app/users/[id]/page.html` |

The page files share the styles in `html/styles/` and use the vanilla JavaScript implementation in `html/assets/app.js` for data loading, login, profile actions, avatar customization, tabs, and forms. `html/server.js` maps site URLs to the corresponding HTML pages and proxies backend requests to the ASP.NET service.
