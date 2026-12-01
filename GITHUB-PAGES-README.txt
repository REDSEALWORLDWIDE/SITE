OPTUM — GITHUB PAGES

Publish this folder using GitHub Pages: Settings > Pages > Deploy from a branch > main > /docs > Save.
For a custom domain, configure it in the Custom domain field in Settings > Pages and follow the DNS instructions GitHub shows.

IMPORTANT: GitHub Pages only hosts static files. The ASP.NET backend and PostgreSQL database are not hosted here.
Sign-in, registration, live games, profiles, avatar saving, and other API-backed features need the backend hosted separately.
The API requests in this static copy currently target the same domain; configure the frontend API base / CORS and authentication cookies
for the separately hosted backend before expecting those features to work.
