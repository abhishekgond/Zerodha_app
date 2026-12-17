import mongoose from "mongoose";
import crypto from "node:crypto";
import { createApp } from "../app.js";

process.env.NODE_ENV = "test";
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

export async function startServer() {
  const uri = process.env.TEST_MONGO_URL || "mongodb://127.0.0.1:27017/zerodha_test";
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const server = createApp().listen(0);
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    base,
    async stop() {
      server.closeAllConnections?.();
      await new Promise((r) => server.close(r));
      await mongoose.disconnect();
    },
  };
}

/** tiny HTTP client that keeps the login cookie */
export function client(base) {
  let cookie = "";
  const call = async (method, path, body, headers = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(cookie && { Cookie: cookie }), ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set?.startsWith("token=")) cookie = set.split(";")[0];
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = text; }
    return { status: res.status, body: json, headers: res.headers };
  };
  return {
    get: (p) => call("GET", p),
    post: (p, b) => call("POST", p, b ?? {}),
    del: (p) => call("DELETE", p),
    raw: call,
    cookie: () => cookie,
    async register(email = `u${Math.random().toString(36).slice(2)}@t.com`) {
      await call("POST", "/api/signup", { email, username: "tester", password: "Passw0rd!" });
      await call("POST", "/api/login", { email, password: "Passw0rd!" });
      return this;
    },
  };
}

export const hmac = (secret, msg) => crypto.createHmac("sha256", secret).update(msg).digest("hex");

export async function fund(c, amount) {
  const o = await c.post("/api/funds/deposit/order", { amount });
  await c.post("/api/funds/deposit/verify", {
    razorpay_order_id: o.body.orderId,
    razorpay_payment_id: `mock_pay_${Date.now()}`,
  });
}
