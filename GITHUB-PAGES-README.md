# Optum — GitHub Pages static frontend

This folder is prepared for the custom domain `optum.wtf`.

## Publish
1. Upload the *contents* of this folder to the root of the GitHub Pages publishing branch.
2. In Repository → Settings → Pages, choose **Deploy from a branch**, branch `main`, folder `/(root)`.
3. In the Custom domain field, use `optum.wtf` (the included `CNAME` file records this domain).
4. Wait for DNS/HTTPS checks, then hard-refresh the site (Ctrl+Shift+R).

`404.html` is a fallback for client-side routes such as `/home`, `/games`, and `/users/...`.

## Backend limitation
GitHub Pages only serves static files. The HTML frontend can render its sign-in screen, but authentication, accounts, live games, profiles, and database features require the ASP.NET backend to be hosted separately. The current JavaScript requests `/api/...` on this same domain, so those backend-dependent features will remain unavailable until an API host is configured and the frontend API base URL is pointed to it.
