# Zari & Ivory — Boutique E-Commerce, POS & Business Management Platform

Full-stack boutique retail platform uniting a luxury online storefront, GST-compliant POS billing engine, inventory & supplier management, CRM, customer portal, analytics dashboard, and website CMS on one centralized PostgreSQL database.

## Architecture
- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Recharts, jsPDF (`jspdf-autotable`), `qrcode`.
- **Backend**: Node.js + Express (`server.ts`), Zod input validation, Firebase Admin Auth verification with RBAC, sliding-window rate limiting.
- **Database**: PostgreSQL (Cloud SQL) via Drizzle ORM — 34 normalized tables with foreign keys, atomic transactions, and audit logging.

## Environment Variables
Configure via `.env` or runtime secrets (see `.env.example`):
- `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`: PostgreSQL connection parameters.
- `INITIAL_ADMIN_EMAIL` *(optional)*: Email address granted `SUPER_ADMIN` automatically on first Google sign-in.
- `APP_URL`: Public application URL for references.

Firebase client configuration is loaded from `firebase-applet-config.json`.

## Local Development & Scripts
- **Dev Server**: `npm run dev` (starts Express + Vite middleware on port `3000`).
- **Type Check**: `npm run lint` (`tsc --noEmit`).
- **Production Build**: `npm run build` (`vite build`).
- **Start Server**: `npm start` (`tsx server.ts`).
- **Automated Tests**: `npm test` (`tsx tests/run-tests.ts` — runs GST billing unit tests + live HTTP API checks against port `3000`).

## External Integrations Notice
- **Payments, SMS & WhatsApp**: Checkout records real payment ledger entries in PostgreSQL and supports direct `https://wa.me/...` stylist chat links, but live external payment gateway charging (Razorpay/Stripe) and automated SMS/WhatsApp Business API dispatch are not wired without merchant credentials.

## Documentation
- API Reference: [`API_DOCS.md`](./API_DOCS.md)
- User Manual: [`USER_MANUAL.md`](./USER_MANUAL.md)
