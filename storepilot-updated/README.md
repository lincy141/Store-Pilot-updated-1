# StorePilot — Setup Guide

## 1. Create a Firebase project
1. Go to https://console.firebase.google.com → **Add project**.
2. Inside the project: **Build → Authentication → Get started → Email/Password → Enable**.
3. **Build → Firestore Database → Create database** (start in *test mode* for development).
4. **Project settings (gear icon) → General → Your apps → Web (</>)** → register an app → copy the `firebaseConfig` object.

## 2. Plug in your keys
Open `js/firebase-config.js` and paste your real values in place of the `YOUR_...` placeholders.

## 3. Firestore security rules (once you go beyond test mode)
```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /shops/{shopId} {
      allow read, write: if request.auth != null && request.auth.uid == shopId;
      match /{collection}/{docId} {
        allow read, write: if request.auth != null && request.auth.uid == shopId;
      }
    }
  }
}
```
This makes sure every shop owner can only see their own products, customers, suppliers, and invoices.

## 4. Run it
No build step needed — plain HTML/CSS/JS. Just open `login.html` in a browser, or serve the folder with any static server, e.g.:
```
npx serve .
```
Then visit `login.html`, create an account, and you'll land on the dashboard.

## What's built in
- Firebase Auth login/signup
- Product management (add/edit/delete, search, barcode field, cost price, low-stock threshold, linked supplier)
- Billing screen: search → add to cart → apply a % or ₹ discount → live receipt preview → generates a downloadable PDF invoice (jsPDF) and deducts stock automatically
- **Loyalty points**: customers earn 1 point per ₹100 spent, tracked automatically and shown in the Customers table
- **Purchase orders**: each supplier row shows how many of their products are low on stock; a "📄 PO" button generates a ready-to-send purchase order PDF listing what to reorder and how much
- **Profit tracking**: cost price vs sale price is tracked per product and per invoice, shown as a "Today's profit" dashboard stat
- Customers & Suppliers CRUD
- Dashboard: total products, low-stock count, today's sales, today's profit, total customers, 7-day sales bar chart, category doughnut chart, low-stock table
- Reports tab: 30-day revenue line chart + recent invoices list
- Dark mode toggle (saved in localStorage)
- Fully responsive layout

These last three (loyalty points, purchase orders, profit tracking) were added based on features seen on Loyverse's grocery POS page.

## Ideas for next steps (mentioned in your abstract)
- **Barcode scanning**: add the `html5-qrcode` JS library and feed scanned codes into the billing search box.
- **WhatsApp invoice sharing**: after `downloadInvoicePDF`, upload the PDF to Firebase Storage and open `https://wa.me/?text=<link>`.
- **AI stock prediction**: log daily sales per product to a `salesHistory` collection, then run a simple moving-average or call an LLM API to forecast reorder points.
- **Voice billing**: use the Web Speech API (`SpeechRecognition`) to convert spoken product names into `addToCart()` calls.

## Latest round of additions (from your feature list)
- **Product images** — upload a photo per product (auto-compressed, stored in Firestore); shown in the products table and on the billing screen for a real supermarket feel
- **Generate barcode** — one click creates a unique barcode number, no manual typing
- **Barcode scanner** — "📷 Scan" opens the phone/laptop camera (via html5-qrcode) on both the product form and the billing search
- **Expiry date & batch number** — per product, with a dashboard "⚠️ Expiring soon" table and stat card
- **Product history / audit log** — every product has a 🕒 History button showing Created / Edited / Sold events with timestamps
- **Import Excel** — bulk-add products from an .xlsx/.csv file
- **Export Excel** — download your whole inventory as a spreadsheet
- **Notifications bell** — dropdown combining low-stock, expiry, and supplier-reorder reminders in one place
- **AI demand prediction** *(simple version — see note below)* — shows last-7-days sales per product with a projected next-7-days number

> Note on AI prediction: this version uses a simple heuristic (last week's sales × 1.1), not a trained ML model — good enough to be useful now, and easy to swap for a real model later.

## WhatsApp invoice sharing
After generating a bill, click **"📤 Share bill on WhatsApp"**:
- If the customer has a phone number (or you typed one in the "WhatsApp number" field), it opens a chat with that number pre-filled with the bill summary.
- If no number is set, it opens WhatsApp so you can pick any contact.
- **Note:** WhatsApp's `wa.me` link can only pre-fill *text*, not attach a file automatically. The PDF invoice downloads separately when you generate the bill — attach that file manually in the chat if the customer wants the formal PDF. The text message alone already includes itemized lines, discount, total, and loyalty points earned.

---

## ⚠️ Important: fix your folder structure before running

Your uploaded zip had all files sitting flat in one folder, but `app.html` and `login.html` reference `css/style.css` and `js/*.js` (with folder prefixes). That mismatch is why the page loaded unstyled. This delivery is already arranged correctly — keep it this way:

```
storepilot/
├── app.html
├── login.html
├── README.md
├── .env.example
├── package.json
├── package-lock.json
├── server.js              ← Node/Express backend (WhatsApp + AI routes)
├── whatsapp.js             ← WhatsApp Business API helper
├── css/
│   └── style.css
└── js/
    ├── firebase-config.js
    ├── auth.js
    ├── app.js
    ├── billing.js
    └── ai-assistant.js      ← NEW
```

Frontend (`app.html`/`login.html`) still runs on Live Server as before — no change there. The backend (`server.js`) runs separately with Node, exactly as you already had it for WhatsApp.

## 🤖 AI Assistant — what's new

The old AI box only echoed your question back with no real answer. It's now a fully working assistant:

1. **Natural language understanding** — a lightweight local keyword-intent engine (`js/ai-assistant.js`) reads what you typed and matches it to sales, profit, stock, expiry, top-sellers, predictions, customers, or tips — understands plain English and a few common Tanglish words too (e.g. "laabam", "vitpanai", "saaman").
2. **Business analytics** — revenue, profit, invoice counts over today / this week / this month, computed live from your actual Firestore invoices.
3. **Sales insights** — week-over-week growth %, so you know if business is trending up or down.
4. **Profit analysis** — margin per product (from cost price vs sale price), most-profitable item, thin-margin warnings.
5. **Low stock prediction** — not just "below threshold": it looks at how fast each item has sold in the last 14 days and estimates **days left until stockout**.
6. **Smart inventory suggestions** — flags which low-stock items are moving fast and should be reordered first.
7. **AI business tips** — auto-generated tips: fast-depleting stock, thin margins, best sellers, stale/slow-moving stock, week-over-week trend.
8. **Chat history** — saved in the browser (`localStorage`, scoped per shop owner), so your conversation survives page reloads. Clear it anytime with the 🗑️ button.
9. **Typing animation** — a bouncing-dots indicator shows while the assistant "thinks" before replying.
10. **Voice input** — tap 🎤 to speak your question (uses the browser's built-in Web Speech API; Chrome works best). Falls back to a friendly message on unsupported browsers.
11. **OpenAI integration (optional)** — `server.js` now has a `/ai-ask` route. If you set `OPENAI_API_KEY` in your backend `.env` (see `.env.example`), the assistant calls GPT-4o-mini for more natural replies with your business data as context. **If the key is missing or the backend isn't running, it silently falls back to the local engine above — nothing breaks.**
12. **Mobile responsive improvements** — the assistant is now a floating 🤖 button (bottom-right) that opens a chat panel, tables scroll horizontally on small screens, and the topbar/cards adapt to phone widths.

### To enable the optional OpenAI upgrade
1. `cd` into the backend folder, copy `.env.example` to `.env`.
2. Add your `OPENAI_API_KEY` (get one from platform.openai.com).
3. `npm install && npm start` — server runs on `http://localhost:5000` as before.
4. That's it — the assistant automatically starts using GPT-4o-mini instead of the local engine.

## About "Return & Refund"
You mentioned this at the end of your message — I didn't build it yet since it wasn't fully clear if you wanted it now or later alongside the 🔜 roadmap items. It's a meaningful feature (needs: a refund reason, stock re-addition, negative-amount ledger entry, and a way to look up a past invoice to refund against) — happy to build it next if you confirm.

## Noted for later (marked 🔜 in your message — not built yet)
- Browser notifications (native push-style alerts for low stock/expiry, even when the tab isn't focused)
- Cloud backup (scheduled export of Firestore data)
- Multi-language UI (English/தமிழ் toggle)

---

## New: extended SPA sections (Store Profile, Experience, Customer Trust, Gallery, Certificates, Product Quality, Settings)

Still a single `app.html` — no new HTML pages were created. These are just new `<section class="view">` blocks that show/hide exactly like your existing Products/Billing/Customers sections, using the same sidebar nav system (a small, backward-compatible tweak in `app.js`'s nav click handler now also supports a `data-target="exactSectionId"` attribute alongside the original `data-view="name"` pattern — old buttons are untouched and behave exactly as before).

New file: **`js/business-profile.js`** — contains all the logic for these sections. It reuses your existing helpers (`col()`, `openModal`/`closeModal`, `escapeHtml`, `compressImageToBase64`) so there's no duplicate code.

| Sidebar item | What it does | Firestore location |
|---|---|---|
| 🏪 Store Profile | Shop name, owner, phone, GST, address, hours, Instagram, WhatsApp number, logo | `shops/{uid}` fields |
| ⭐ Experience | Timeline of milestones (year, title, description) | `shops/{uid}/milestones` |
| ❤️ Customer Trust | Testimonials (name, star rating, comment) + average rating stat | `shops/{uid}/testimonials` |
| 🖼️ Gallery | Photo grid with captions | `shops/{uid}/galleryImages` |
| 📜 Certificates | FSSAI/GST/license photos with issuer + expiry | `shops/{uid}/certificates` |
| 🥗 Product Quality | Checklist of quality standards you maintain | `shops/{uid}/qualityStandards` |
| ⚙️ Settings | Currency symbol, default low-stock limit, invoice prefix, notification toggles, account email | `shops/{uid}` fields |

**🤖 AI Assistant** is now also in the sidebar — clicking it just opens the same floating chat panel from before (it isn't a new page section, since it's meant to float over whatever you're doing).

Nothing about your existing Dashboard, Products, Billing, Customers, Suppliers, or Reports sections was changed — only additive markup, one new file, and one small compatible extension to the nav click handler.
