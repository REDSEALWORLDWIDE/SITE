OPTUM — FULL PROJECT + GITHUB PAGES ROOT

PUBLISHING THE WEBSITE
1. Extract this ZIP.
2. Upload the CONTENTS of this folder to the root of your GitHub repository (not the ZIP, and not an enclosing folder).
3. In GitHub: Settings > Pages > Deploy from a branch > main > /(root) > Save.
4. For a custom domain, set it in Settings > Pages and configure the DNS records GitHub displays.

The published static site is at the repository root. index.html is alongside styles/, assets/, app/, and the image/icon files.

IMPORTANT LIMITATIONS
GitHub Pages only serves static files. The HTML pages, styles, scripts, and assets can be hosted here, but GitHub Pages does not run the ASP.NET backend, Node server, or PostgreSQL database. Login, registration, live player/game data, profile/avatar saving, and API-backed images/features will not work until the ASP.NET backend and database are hosted separately and the frontend API URLs, CORS, and authentication-cookie settings are configured for that backend. No backend URL was provided, so this package does not pretend those server features are live.

FULL PROJECT BACKUP
The project/ directory contains the complete converted project archive contents, including the frontend and backend source files. Do not upload the project/ directory as the Pages publishing root; it is included as the full project backup.
