# Optum frontend

This project includes two frontend implementations:

- **Plain HTML version:** `html/app/` — 15 HTML files corresponding one-to-one with the original TSX files. The matching conversion list is in `html/CONVERSION_MAP.md`. A small vanilla-JavaScript layer in `html/assets/app.js` provides the original pages' API calls and interactive behavior.
- **Original Next.js version:** `app/` — the original TSX source is kept intact as a backup/reference.

## Run the HTML version

1. Start the ASP.NET backend from the repository's `backend/optum` folder:

   ```bash
   dotnet run --launch-profile http
   ```

   The launch profile listens on `http://localhost:5026`.

2. In `frontend`, start the HTML frontend:

   ```bash
   npm run start:html
   ```

3. Open `http://localhost:3000`.

The HTML server serves the converted pages and public assets, and proxies API/game requests to `OPTUM_BACKEND` (defaults to `http://127.0.0.1:5026`). Set `OPTUM_BACKEND` to change the backend address. The HTML version does not require React or Next.js to run.

## Original Next.js version

The untouched TSX version can still be started with:

```bash
npm run dev
```
