# Shades 360 website

The Shades 360 salon website is built with React and Vite. The private offers CMS runs on Cloudflare Workers (in `worker.js`) and stores offers in Workers KV. A matching Node.js API in `server.js` is included for local development.

```powershell
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) for the website and [http://localhost:5173/admin](http://localhost:5173/admin) to manage offers. The Vite development server proxies API requests to the Node service on port 4174.

On first launch, the API terminal prints a one-time setup code. Enter it at `/admin`, create an admin email and a password of at least 12 characters, then sign in. The code remains valid across server restarts until the account is created.

The admin can create, edit, publish, schedule, and delete promotions. Published offers appear on the home page only during their start and end dates. Offers can include images, descriptions, calls to action, and voucher codes. Offer content and the hashed admin credential are stored in `data/`, outside the public website files. Keep that directory persistent and backed up when hosting the site.

## Production deployment

The site is deployed to Cloudflare Workers from this GitHub repository. Cloudflare runs `npx wrangler deploy`, and `wrangler.jsonc` builds the Vite site with `npm run build` and uploads `dist/` as static assets. Push to the repository's default branch to release.

The Worker serves the static site with SPA fallback, handles `/api/*` through the handlers in `functions/`, and serves uploaded promotion images from KV under `/images/offers/*`. Bindings are declared in `wrangler.jsonc`:

- `SHADES_OFFERS` - published offers and uploaded promotion images
- `SHADES_ADMIN` - hashed admin credential and active sessions
- `SHADES_SETUP` - one-time setup token for the first admin account

For a fresh deployment where no admin exists yet, create the setup token in KV before opening `/admin`:

```powershell
npx wrangler kv key put token "<setup-code>" --binding SHADES_SETUP --remote
```

Then open `/admin`, enter that code, and create the admin email and password. `/admin` is the private offers manager and does not show the public intro animation. The Node.js server in `server.js` remains available for local development only.
