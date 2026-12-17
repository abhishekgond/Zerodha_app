# Zerodha Clone (MERN) – live data, charts, wallet & trading

| Folder     | What it is                                   | URL                   |
|------------|----------------------------------------------|-----------------------|
| `frontend` | Landing site + Signup / Login                | http://localhost:5173 |
| `Dash`     | Trading dashboard (Kite-style)               | http://localhost:5174 |
| `backend`  | Express + MongoDB API (+ live price stream)  | http://localhost:3002 |

## Features
- **Live market data** – quotes for ~30 NSE stocks and NIFTY 50 / SENSEX streamed to the browser (Server-Sent Events).
  Source: Yahoo Finance public endpoint. If it is unreachable the server **automatically falls back to a simulated feed**
  and every screen labels it "Simulated data".
- **Charts** – click a stock → price chart with 1D / 5D / 1M / 6M / 1Y / 5Y ranges, day stats, Buy/Sell.
  Holdings page has P&L bar chart and allocation doughnut.
- **Wallet & payments** – add funds with **Razorpay Checkout** (UPI / cards / netbanking). Server creates the order,
  verifies the HMAC signature, credits the wallet exactly once; a webhook covers closed-tab payments.
  Without Razorpay keys a clearly marked **mock gateway** is used (development only).
- **Trading engine** – Market BUY/SELL at the live price, checks funds/holdings atomically (no overspending, no
  double-selling even with parallel clicks), weighted-average cost, realised P&L, rejected orders are recorded with a reason.
- **Everything is stored per user in MongoDB** – wallet + ledger, holdings, orders, positions (today's trades), watchlist.

## 1. Requirements
Node.js 20+ and MongoDB (local MongoDB Community **or** a MongoDB Atlas connection string).

## 2. Setup (once)
```bash
npm run install:all
```
Open `backend/.env`:
- `MONGO_URL` – default is local `mongodb://127.0.0.1:27017/zerodha`
- `JWT_SECRET` – already filled with a random value
- Everything else works out of the box.

Optional demo account (₹1,00,000 funds + 5 holdings):
```bash
npm run seed        # login: demo@zerodha.test / Demo@1234
```

## 3. Run
```bash
npm run dev
```
Open http://localhost:5173 → Signup (or use the demo login) → Login → dashboard.
New accounts start with ₹0: go to **Funds → Add funds** (mock gateway pops up) and then buy stocks.

## 4. Turn on real Razorpay payments (test mode)
1. Create a Razorpay account → Dashboard → **Test Mode** → Account & Settings → API Keys.
2. Put the keys in `backend/.env`:
   ```
   RAZORPAY_KEY_ID=rzp_test_xxxxxxxx
   RAZORPAY_KEY_SECRET=xxxxxxxx
   ```
3. Restart the backend. The startup log now says `Payments: Razorpay`.
4. Test with Razorpay's test UPI / cards (see Razorpay docs → Test Cards / `success@razorpay`).
5. Webhook (recommended): Dashboard → Webhooks → URL `https://<public-host>/api/funds/razorpay/webhook`,
   event `payment.captured`, and set `RAZORPAY_WEBHOOK_SECRET`. (Locally use a tunnel such as ngrok.)

Payments are only credited after the server verifies Razorpay's signature. The key **secret** never leaves the backend.

## 5. Market data options (`backend/.env`)
| Setting | Meaning |
|---|---|
| `MARKET_PROVIDER=yahoo` | live data with automatic fallback to simulated (default) |
| `MARKET_PROVIDER=simulated` | always simulated (offline demos) |
| `ENFORCE_MARKET_HOURS=true` | reject orders outside NSE hours (Mon–Fri 09:15–15:30 IST) |

## 6. Tests
```bash
npm test               # frontend + dashboard UI tests
npm run test:backend   # API tests – needs MongoDB running (uses database zerodha_test)
```

## Important limitations (please read)
- This is an **educational simulation**, not a broker. Orders are not sent to any exchange; "Market" orders fill at the
  latest quote. Withdrawals only reduce the wallet (real payouts need RazorpayX + verified bank accounts).
- Yahoo Finance's endpoint is **unofficial and free**: NSE prices can be delayed (~15 min), it can rate-limit or change
  without notice, and its terms restrict commercial use. For anything beyond learning use a licensed data provider
  (e.g. Zerodha Kite Connect, NSE data vendors). The provider code is isolated in `backend/services/market.js`.
- For production: HTTPS, `NODE_ENV=production` (secure cookies; mock payments are then disabled), a real KYC/compliance
  process, and MongoDB transactions/replica set for multi-document atomicity.

## How login works
The API sets an HttpOnly cookie. Cookies are shared between `localhost:5173` and `localhost:5174`, so the dashboard is
logged in automatically; open it without logging in and you are redirected to the login page.

## Troubleshooting
- `MongoDB connection error` → MongoDB not running or wrong `MONGO_URL`.
- Badge says "Simulated data" → Yahoo not reachable from your network; the app still works with simulated prices.
- Badge says "Reconnecting…" → backend is down/restarting.
- Ports are fixed (3002 / 5173 / 5174); close old terminals if one is busy.
