# SHAMO Telegram Mini App

Starter full-stack application for SHAMO construction-rental brokerage.

## Stack
- Frontend: React + Vite (deploy to Vercel)
- Backend: Node.js + Express (deploy as a separate Node service)
- Database: SQLite for a single-instance MVP
- Telegram Mini App authentication: validates Telegram `initData` with your bot token

## Important
This is a starter MVP, not a production-certified system. Test it with dummy data first. Before real use, add supplier/customer acceptance records, audit logging, backups, privacy notices, rate limiting, monitoring, and legal review. Use a persistent disk for SQLite or move to PostgreSQL before scaling or running multiple backend instances.

## 1. Run locally
Install Node.js LTS from https://nodejs.org/.

### Backend
```bash
cd server
cp .env.example .env
npm install
npm run dev
```

Set `BOT_TOKEN` in `server/.env`. For local browser testing only, set `ALLOW_DEV_AUTH=true` and `NODE_ENV=development`. Never enable dev auth in production.

### Frontend
In another terminal:
```bash
cd client
cp .env.example .env
npm install
npm run dev
```

Set `VITE_API_URL=http://localhost:4000`.

## 2. Deploy
### Backend
Deploy the `server` folder to a Node.js hosting service that supports a persistent disk. Configure:
- `NODE_ENV=production`
- `BOT_TOKEN` (secret)
- `ADMIN_TELEGRAM_IDS` (comma-separated Telegram numeric IDs)
- `CLIENT_ORIGIN` (your Vercel HTTPS URL)
- `ALLOW_DEV_AUTH=false`
- `DATABASE_PATH` on persistent storage, e.g. `/var/data/shamo.sqlite`

Do not commit `.env` or publish your bot token.

### Frontend on Vercel
Import the GitHub repository. Set the project root to `client` and add:
- `VITE_API_URL=https://YOUR-BACKEND-DOMAIN`

Deploy. Then set the Telegram bot's Main Mini App URL in BotFather to the Vercel URL.

## 3. GitHub update
Back up your existing repository first. Extract this ZIP, copy the project contents into your repository, and commit. If the existing repository already contains a Vercel project, check the Vercel Root Directory setting before deploying.

## 4. API
- `GET /api/health`
- `GET /api/listings`
- `POST /api/suppliers`
- `POST /api/listings`
- `POST /api/requests`
- `GET /api/my/requests`
- `GET /api/admin/overview`
- `PATCH /api/admin/listings/:id`
- `POST /api/admin/transactions`

All application routes except health require valid Telegram Mini App initData, except local development when `ALLOW_DEV_AUTH=true`.

## 5. Current MVP boundaries
- Admin approves or rejects listings.
- Customers submit rental requests.
- Suppliers submit listings.
- Admin can create a proposed transaction and calculate the hybrid commission.
- The app does not process rental or brokerage payments.
- A proposed transaction is not a confirmed rental. Get and record both parties' written acceptance outside this MVP before treating a rental as confirmed.
- File/photo upload, automated notifications, full matching, dispute handling, and acceptance workflows are not included yet.
