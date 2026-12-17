import { test, before, after, describe } from "node:test";
import assert from "node:assert/strict";
import { startServer, client, hmac, fund } from "./helpers.js";
import * as market from "../services/market.js";
import * as payments from "../services/payments.js";
import { isMarketOpen } from "../services/trading.js";

let srv;
before(async () => { srv = await startServer(); });
after(async () => { await srv.stop(); });

describe("auth", () => {
  test("protected routes need login", async () => {
    const c = client(srv.base);
    assert.equal((await c.get("/api/holdings")).status, 401);
    assert.equal((await c.get("/api/funds")).status, 401);
    assert.equal((await c.get("/api/market/quotes?symbols=TCS")).status, 401);
  });
  test("signup validates and login works", async () => {
    const c = client(srv.base);
    assert.equal((await c.post("/api/signup", { email: "x", username: "a", password: "Passw0rd!" })).status, 400);
    assert.equal((await c.post("/api/signup", { email: "a@b.com", username: "a", password: "weak" })).status, 400);
    assert.equal((await c.post("/api/signup", { email: "a@b.com", username: "a", password: "Passw0rd!" })).status, 201);
    assert.equal((await c.post("/api/signup", { email: "A@b.com", username: "a", password: "Passw0rd!" })).status, 409);
    assert.equal((await c.post("/api/login", { email: "a@b.com", password: "nope" })).status, 401);
    assert.equal((await c.post("/api/login", { email: "a@b.com", password: "Passw0rd!" })).status, 200);
    assert.equal((await c.get("/api/me")).body.user.email, "a@b.com");
  });
});

describe("market data", () => {
  test("parseChart reads a Yahoo-shaped response", () => {
    const q = market.parseChart({
      chart: { result: [{
        meta: { regularMarketPrice: 101.234, chartPreviousClose: 100, regularMarketDayHigh: 102, regularMarketDayLow: 99, regularMarketVolume: 5000, regularMarketTime: 1700000000 },
        timestamp: [1700000000, 1700000300],
        indicators: { quote: [{ open: [100, 101], high: [101, 102], low: [99, 100], close: [100.5, null], volume: [10, 20] }] },
      }] },
    });
    assert.equal(q.price, 101.23);
    assert.equal(q.prevClose, 100);
    assert.equal(q.candles.length, 1); // null close filtered out
    assert.throws(() => market.parseChart({ chart: { error: { description: "nope" }, result: null } }), /nope/);
  });

  test("live provider is used when reachable; falls back to simulated when not", async () => {
    process.env.MARKET_PROVIDER = "yahoo";
    market._reset();
    let calls = 0;
    market._setFetch(async () => {
      calls++;
      return { ok: true, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: 4000, chartPreviousClose: 3950 }, timestamp: [], indicators: { quote: [{}] } }] } }) };
    });
    let q = await market.getQuote("TCS");
    assert.equal(q.source, "live");
    assert.equal(q.price, 4000);
    assert.equal(q.change, 50);
    assert.equal(q.changePct, 1.27);

    market._reset();
    market._setFetch(async () => { throw new Error("offline"); });
    q = await market.getQuote("TCS");
    assert.equal(q.source, "simulated");
    assert.ok(q.price > 0);
    const h = await market.getHistory("TCS", "1M");
    assert.equal(h.source, "simulated");
    assert.ok(h.candles.length > 10);
    process.env.MARKET_PROVIDER = "simulated";
    market._reset();
    market._setFetch((...a) => fetch(...a));
  });

  test("quotes / history / indices / search endpoints", async () => {
    const c = await client(srv.base).register();
    const q = await c.get("/api/market/quotes?symbols=TCS,INFY,BOGUS");
    assert.deepEqual(Object.keys(q.body).sort(), ["INFY", "TCS"]);
    assert.ok(q.body.TCS.price > 0 && "changePct" in q.body.TCS);
    const h = await c.get("/api/market/history/RELIANCE?range=1D");
    assert.equal(h.status, 200);
    assert.ok(h.body.candles.length > 0);
    assert.equal((await c.get("/api/market/history/RELIANCE?range=9X")).status, 400);
    assert.equal((await c.get("/api/market/history/NOPE")).status, 404);
    const idx = await c.get("/api/market/indices");
    assert.ok(idx.body["NIFTY 50"].price > 0 && idx.body.SENSEX.price > 0);
    const s = await c.get("/api/market/stocks?q=infos");
    assert.equal(s.body[0].symbol, "INFY");
  });

  test("SSE stream: rejects anonymous, sends quotes to a logged-in client", async () => {
    const anon = await fetch(srv.base + "/api/market/stream?symbols=TCS");
    assert.equal(anon.status, 401);

    const c = await client(srv.base).register();
    const ctrl = new AbortController();
    const res = await fetch(srv.base + "/api/market/stream?symbols=TCS,INFY", {
      headers: { Cookie: c.cookie() },
      signal: ctrl.signal,
    });
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type"), /text\/event-stream/);
    const reader = res.body.getReader();
    let text = "";
    while (!text.includes("event: quotes")) {
      const { value, done } = await reader.read();
      if (done) break;
      text += new TextDecoder().decode(value);
    }
    ctrl.abort();
    const data = JSON.parse(text.split("event: quotes\ndata: ")[1].split("\n")[0]);
    assert.ok(data.TCS.price > 0);
  });

  test("SSE: the very first event already has prices (cache is primed)", async () => {
    const c = await client(srv.base).register();
    const ctrl = new AbortController();
    const res = await fetch(srv.base + "/api/market/stream?symbols=COALINDIA,NIFTY%2050", {
      headers: { Cookie: c.cookie() }, signal: ctrl.signal,
    });
    const reader = res.body.getReader();
    let text = "";
    while (!text.includes("event: quotes")) {
      const { value, done } = await reader.read();
      if (done) break;
      text += new TextDecoder().decode(value);
    }
    ctrl.abort();
    const data = JSON.parse(text.split("event: quotes\ndata: ")[1].split("\n")[0]);
    assert.ok(data.COALINDIA.price > 0);
    assert.ok(data["NIFTY 50"].price > 0);
  });

  test("market hours helper", () => {
    assert.equal(isMarketOpen(new Date("2026-12-16T05:00:00Z")), true); // Wed 10:30 IST
    assert.equal(isMarketOpen(new Date("2026-12-16T11:00:00Z")), false); // Wed 16:30 IST
    assert.equal(isMarketOpen(new Date("2026-12-19T05:00:00Z")), false); // Saturday
  });
});

describe("watchlist", () => {
  test("defaults, add, dedupe, remove, validation", async () => {
    const c = await client(srv.base).register();
    const w = await c.get("/api/watchlist");
    assert.ok(w.body.includes("RELIANCE"));
    assert.equal((await c.post("/api/watchlist", { symbol: "NOPE" })).status, 400);
    await c.post("/api/watchlist", { symbol: "ONGC" });
    const again = await c.post("/api/watchlist", { symbol: "ONGC" });
    assert.equal(again.body.filter((s) => s === "ONGC").length, 1);
    const del = await c.del("/api/watchlist/ONGC");
    assert.ok(!del.body.includes("ONGC"));
  });
});

describe("funds + payments (mock gateway)", () => {
  test("deposit flow, idempotency, bad payment, limits", async () => {
    const c = await client(srv.base).register();
    assert.equal((await c.get("/api/funds")).body.balance, 0);
    assert.equal((await c.post("/api/funds/deposit/order", { amount: 0 })).status, 400);
    assert.equal((await c.post("/api/funds/deposit/order", { amount: 99999999 })).status, 400);

    const o = await c.post("/api/funds/deposit/order", { amount: 2500.5 });
    assert.equal(o.status, 201);
    assert.equal(o.body.mode, "mock");
    assert.equal(o.body.amount, 250050);

    const bad = await c.post("/api/funds/deposit/verify", { razorpay_order_id: o.body.orderId, razorpay_payment_id: "evil" });
    assert.equal(bad.status, 400);
    assert.equal((await c.get("/api/funds")).body.balance, 0);

    // after a failed verification the order is FAILED: a later "good" try must not credit
    const o2 = await c.post("/api/funds/deposit/order", { amount: 1000 });
    const ok = await c.post("/api/funds/deposit/verify", { razorpay_order_id: o2.body.orderId, razorpay_payment_id: "mock_pay_1" });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.balance, 1000);
    const dup = await c.post("/api/funds/deposit/verify", { razorpay_order_id: o2.body.orderId, razorpay_payment_id: "mock_pay_1" });
    assert.equal(dup.body.balance, 1000); // not credited twice

    const f = await c.get("/api/funds");
    assert.equal(f.body.balance, 1000);
    assert.equal(f.body.transactions[0].type, "DEPOSIT");
  });

  test("withdraw", async () => {
    const c = await client(srv.base).register();
    await fund(c, 500);
    assert.equal((await c.post("/api/funds/withdraw", { amount: 600 })).status, 400);
    const w = await c.post("/api/funds/withdraw", { amount: 200.25 });
    assert.equal(w.body.balance, 299.75);
  });

  test("another user cannot verify my order", async () => {
    const a = await client(srv.base).register();
    const b = await client(srv.base).register();
    const o = await a.post("/api/funds/deposit/order", { amount: 100 });
    const r = await b.post("/api/funds/deposit/verify", { razorpay_order_id: o.body.orderId, razorpay_payment_id: "mock_pay_x" });
    assert.equal(r.status, 404);
  });
});

describe("funds + payments (Razorpay mode)", () => {
  const SECRET = "rzp_test_secret_value";
  before(() => {
    process.env.RAZORPAY_KEY_ID = "rzp_test_key";
    process.env.RAZORPAY_KEY_SECRET = SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = "whsec";
    payments._setFetch(async (url, opts) => {
      assert.equal(url, "https://api.razorpay.com/v1/orders");
      const body = JSON.parse(opts.body);
      assert.equal(body.currency, "INR");
      assert.match(opts.headers.Authorization, /^Basic /);
      return { ok: true, json: async () => ({ id: `order_${body.amount}_${Math.random().toString(36).slice(2, 7)}`, amount: body.amount }) };
    });
  });
  after(() => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
  });

  test("valid signature credits, forged/tampered ones do not", async () => {
    const c = await client(srv.base).register();
    const o = await c.post("/api/funds/deposit/order", { amount: 750 });
    assert.equal(o.body.mode, "razorpay");
    assert.equal(o.body.keyId, "rzp_test_key");
    assert.equal(o.body.amount, 75000);
    assert.ok(!JSON.stringify(o.body).includes(SECRET));

    const pay = "pay_ABC123";
    const forged = await c.post("/api/funds/deposit/verify", {
      razorpay_order_id: o.body.orderId, razorpay_payment_id: pay, razorpay_signature: hmac("wrong", `${o.body.orderId}|${pay}`),
    });
    assert.equal(forged.status, 400);

    const o2 = await c.post("/api/funds/deposit/order", { amount: 750 });
    const good = await c.post("/api/funds/deposit/verify", {
      razorpay_order_id: o2.body.orderId, razorpay_payment_id: pay, razorpay_signature: hmac(SECRET, `${o2.body.orderId}|${pay}`),
    });
    assert.equal(good.status, 200);
    assert.equal(good.body.balance, 750);

    // signature for a different payment id must fail
    const o3 = await c.post("/api/funds/deposit/order", { amount: 10 });
    const swapped = await c.post("/api/funds/deposit/verify", {
      razorpay_order_id: o3.body.orderId, razorpay_payment_id: "pay_OTHER", razorpay_signature: hmac(SECRET, `${o3.body.orderId}|${pay}`),
    });
    assert.equal(swapped.status, 400);
    // mock payment ids are NOT accepted in razorpay mode
    const o4 = await c.post("/api/funds/deposit/order", { amount: 10 });
    const mock = await c.post("/api/funds/deposit/verify", { razorpay_order_id: o4.body.orderId, razorpay_payment_id: "mock_pay_1" });
    assert.equal(mock.status, 400);
  });

  test("webhook credits once and rejects bad signatures", async () => {
    const c = await client(srv.base).register();
    const o = await c.post("/api/funds/deposit/order", { amount: 300 });
    const payload = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_WH1", order_id: o.body.orderId, amount: 30000 } } },
    });
    const bad = await c.raw("POST", "/api/funds/razorpay/webhook", payload, { "X-Razorpay-Signature": "deadbeef" });
    assert.equal(bad.status, 400);
    const ok = await c.raw("POST", "/api/funds/razorpay/webhook", payload, { "X-Razorpay-Signature": hmac("whsec", payload) });
    assert.equal(ok.status, 200);
    await c.raw("POST", "/api/funds/razorpay/webhook", payload, { "X-Razorpay-Signature": hmac("whsec", payload) }); // replay
    assert.equal((await c.get("/api/funds")).body.balance, 300);
  });
});

describe("trading", () => {
  test("rejects without funds / unknown / bad qty and records REJECTED", async () => {
    const c = await client(srv.base).register();
    const r = await c.post("/api/orders", { symbol: "TCS", qty: 1, mode: "BUY" });
    assert.equal(r.status, 400);
    assert.match(r.body.message, /Insufficient funds/);
    assert.equal((await c.post("/api/orders", { symbol: "NOPE", qty: 1, mode: "BUY" })).status, 400);
    assert.equal((await c.post("/api/orders", { symbol: "TCS", qty: 1.5, mode: "BUY" })).status, 400);
    assert.equal((await c.post("/api/orders", { symbol: "TCS", qty: 0, mode: "BUY" })).status, 400);
    assert.equal((await c.post("/api/orders", { symbol: "TCS", qty: 1, mode: "HOLD" })).status, 400);
    const orders = await c.get("/api/orders");
    assert.equal(orders.body[0].status, "REJECTED");
  });

  test("buy, average price, sell, P&L, positions, wallet ledger", async () => {
    const c = await client(srv.base).register();
    await fund(c, 100000);
    const price = (await c.get("/api/market/quotes?symbols=ITC")).body.ITC.price;

    const b1 = await c.post("/api/orders", { symbol: "ITC", qty: 10, mode: "buy" });
    assert.equal(b1.status, 201);
    assert.equal(b1.body.order.mode, "BUY");
    assert.equal(b1.body.order.price, price);
    assert.equal(b1.body.balance, Math.round((100000 - price * 10) * 100) / 100);

    await c.post("/api/orders", { symbol: "ITC", qty: 10, mode: "BUY" });
    let h = (await c.get("/api/holdings")).body;
    assert.equal(h.length, 1);
    assert.equal(h[0].qty, 20);
    assert.ok(Math.abs(h[0].avg - price) < 0.01);

    assert.equal((await c.post("/api/orders", { symbol: "ITC", qty: 21, mode: "SELL" })).status, 400);
    const s = await c.post("/api/orders", { symbol: "ITC", qty: 5, mode: "SELL" });
    assert.equal(s.status, 201);
    assert.ok(Math.abs(s.body.order.realizedPnl) < 0.1);

    h = (await c.get("/api/holdings")).body;
    assert.equal(h[0].qty, 15);

    const pos = (await c.get("/api/positions")).body;
    assert.equal(pos.length, 1);
    assert.equal(pos[0].buyQty, 20);
    assert.equal(pos[0].sellQty, 5);
    assert.equal(pos[0].netQty, 15);

    await c.post("/api/orders", { symbol: "ITC", qty: 15, mode: "SELL" });
    assert.equal((await c.get("/api/holdings")).body.length, 0); // fully sold -> row removed

    const f = (await c.get("/api/funds")).body;
    assert.ok(Math.abs(f.balance - 100000) < 1); // round trip at ~same price
    const types = f.transactions.map((t) => t.type);
    assert.ok(types.includes("BUY") && types.includes("SELL") && types.includes("DEPOSIT"));
    // ledger balances chain: last entry equals the wallet
    assert.equal(f.transactions[0].balanceAfter, f.balance);
  });

  test("users cannot see or sell each other's holdings", async () => {
    const a = await client(srv.base).register();
    const b = await client(srv.base).register();
    await fund(a, 50000);
    await a.post("/api/orders", { symbol: "SBIN", qty: 3, mode: "BUY" });
    assert.equal((await b.get("/api/holdings")).body.length, 0);
    assert.equal((await b.post("/api/orders", { symbol: "SBIN", qty: 1, mode: "SELL" })).status, 400);
  });

  test("parallel orders can never overspend the wallet", async () => {
    const c = await client(srv.base).register();
    const price = (await c.get("/api/market/quotes?symbols=WIPRO")).body.WIPRO.price;
    await fund(c, Math.round(price * 1.5 * 100) / 100); // enough for exactly one share
    const results = await Promise.all(
      Array.from({ length: 6 }, () => c.post("/api/orders", { symbol: "WIPRO", qty: 1, mode: "BUY" }))
    );
    assert.equal(results.filter((r) => r.status === 201).length, 1);
    const f = (await c.get("/api/funds")).body;
    assert.ok(f.balance >= 0);
    assert.equal((await c.get("/api/holdings")).body[0].qty, 1);
  });

  test("parallel sells can never sell more than owned", async () => {
    const c = await client(srv.base).register();
    await fund(c, 100000);
    await c.post("/api/orders", { symbol: "TATAPOWER", qty: 2, mode: "BUY" });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => c.post("/api/orders", { symbol: "TATAPOWER", qty: 1, mode: "SELL" }))
    );
    assert.equal(results.filter((r) => r.status === 201).length, 2);
    assert.equal((await c.get("/api/holdings")).body.length, 0);
  });
});
