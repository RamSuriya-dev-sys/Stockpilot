# STOCKPILOT

**Smart Inventory. Better Decisions.**

StockPilot is a full-stack, AI-powered inventory and stock management system designed for small and medium-sized businesses. Inspired by the real-world material standardization challenge addressed in Smart India Hackathon, it centralizes product records, suppliers, purchases, sales, stock movements, reporting, and Gemini-assisted duplicate material detection.

## Key Features

- **Authentication & Role-Based Access Control (RBAC)**: Google Sign-In, Email/Password login, registration, forgot password, password change, and Admin vs. Staff permission management enforced via Firestore security rules.
- **Executive Dashboard**: Real-time KPI summary cards and 4 interactive Recharts visualizations calculated directly from live Firestore documents.
- **Product & Category Management**: Complete CRUD, atomic SKU uniqueness enforcement (`/productCodes` transaction index), search, category filters, sorting, detail views, and CSV/Excel exports.
- **AI Material Standardization Assistant**: Server-side Google Gemini integration (`/api/ai/standardize`) that analyzes product catalogs or candidate names to detect similar/duplicate materials (e.g., `"Cement 50 KG"` vs. `"50kg Cement Bag"`), suggest standardized naming, explain confidence levels, and route every decision through Admin approval without auto-merging or deleting records.
- **Stock Management & Audit Ledger**: Stock In, Stock Out, and Manual Adjustments (reason required) with strict negative-stock prevention and an immutable `stockMovements` ledger.
- **Supplier, Purchase & Sales Management**: Multi-item transactions that atomically increment stock on purchases and verify/decrement stock on sales inside Firestore transactions. Payment-only edits never double-update stock.
- **Low Stock Alert System**: Automatic Normal / Low / Critical threshold monitoring with one-click Purchase Order creation.
- **Reports & Analytics**: Inventory Valuation, Purchase, Sales, Supplier, Low Stock, Daily Stock, and Monthly Stock reports with date/category filters, CSV/Excel export, and print-friendly layout.
- **Demo Sample Data Controls**: Admins can load clearly tagged sample data for demonstrations and cleanly remove it without affecting real business records.

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, SheetJS (`xlsx`)
- **Backend**: Node.js, Express, `tsx`, Zod validation, `jose` JWT verification
- **Database & Auth**: Firebase Cloud Firestore & Firebase Authentication
- **AI**: Google Gemini API (`@google/genai` Interactions API, server-side only)

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and supply your server-side Gemini API key:
   ```env
   GEMINI_API_KEY="your_gemini_api_key"
   APP_URL="http://localhost:3000"
   ```

3. **Configure Firebase**
   - Place your Firebase web config in `firebase-applet-config.json` (generated automatically in AI Studio).
   - Deploy `firestore.rules` to your Firebase project.
   - To enable Email/Password login in addition to Google Sign-In, open **Firebase Console → Authentication → Sign-in method → Email/Password** and toggle it **Enabled**.

4. **Run the development server**
   ```bash
   npm run dev
   ```
   The full-stack Express + Vite app starts on `http://localhost:3000`.

5. **Build for production**
   ```bash
   npm run build
   npm start
   ```

## Database Collections (Cloud Firestore)

1. `users` — User profiles and RBAC roles (`admin` / `staff`)
2. `products` — Master inventory items
3. `productCodes` — Atomic SKU uniqueness locks
4. `categories` — Product categories
5. `suppliers` — Supplier directory
6. `purchases` — Multi-item purchase orders
7. `sales` — Multi-item sales invoices
8. `stockMovements` — Immutable inventory movement ledger
9. `standardizationSuggestions` — AI material standardization review queue
10. `notifications` — Low stock and system alerts
11. `businessSettings` — Organization profile and formatting settings

## Screenshots

Add screenshots of the Dashboard, Product Catalog, AI Standardization Queue, and Reports here after running your deployment:

- `docs/dashboard.png`
- `docs/products.png`
- `docs/ai-standardization.png`
- `docs/reports.png`

## Future Enhancements

- Barcode / QR code scanning for rapid stock-in and checkout
- Automated PDF invoice generation and email dispatch
- Multi-warehouse stock transfers and batch/expiry tracking
- Supplier purchase order approval workflows

## Security Notes

- `GEMINI_API_KEY` is used exclusively on the Express backend and never bundled to the browser.
- Every `/api/ai/*` request verifies the caller's Firebase ID token against Google's public JWKS keys.
- All client writes are validated against strict Firestore security rules (`firestore.rules`). Review and harden rules before broad production rollout.
- Never commit `.env` files, API keys, or Firebase Admin service account JSON files.
