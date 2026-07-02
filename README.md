# Student Market

A student marketplace for buying, selling, renting, wishlists, chat, orders, and seller reviews.

## Run in VS Code

Requirements: Node.js 20 or newer.

1. Open this project folder in VS Code.
2. Open **Terminal > New Terminal**.
3. Run:

```powershell
npm install
npm run dev
```

4. Open <http://localhost:3000>.

You can also press **Ctrl+Shift+B** and choose **Start Student Market**, or double-click `run-server.bat`.

Local development uses Netlify Dev and its local Blobs storage, so PostgreSQL and a Netlify login are not required. Data is persisted locally by the Netlify development runtime.

## Useful commands

```powershell
npm run dev     # start the complete local app
npm run check   # syntax-check frontend and backend JavaScript
```

## Optional environment variables

Copy `.env.example` to `.env` only when you need custom configuration.

- `GOOGLE_CLIENT_ID`: enables Google sign-in.
- `ADMIN_EMAILS`: comma-separated administrator email addresses.
- `DATABASE_URL`: PostgreSQL connection string for a database-backed deployment.
- `DB_SSL=true`: enables SSL for hosted PostgreSQL.

Without database variables, the Netlify function automatically uses Blobs storage.

## Netlify deployment

Push the folder to GitHub, import it in Netlify, and deploy with the included `netlify.toml`. Set any production environment variables in Netlify's site settings.
