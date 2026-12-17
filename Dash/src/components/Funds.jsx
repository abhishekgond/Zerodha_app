import React, { useContext, useState } from "react";
import api from "../lib/api";
import AuthContext from "../context/AuthContext";
import WalletContext from "../context/WalletContext";
import { loadRazorpay } from "../lib/razorpay";
import { inr, signed, tone } from "../lib/format";

const PRESETS = [500, 1000, 5000, 10000];

function MockGateway({ order, onPay, onCancel, busy }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
        <p className="mb-1 inline-block rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
          DEMO PAYMENT · no Razorpay keys configured
        </p>
        <h3 className="mt-2 text-lg font-semibold">Pay ₹{inr(order.amount / 100)}</h3>
        <p className="mt-1 text-sm text-gray-500">
          This is a stand-in for Razorpay Checkout. No real money moves. Add your Razorpay test keys in
          <code className="mx-1 rounded bg-gray-100 px-1">backend/.env</code> to use the real flow.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onCancel} className="rounded-lg border px-4 py-2 text-sm text-gray-600">Cancel</button>
          <button disabled={busy} onClick={onPay} className="rounded-lg bg-green-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
            {busy ? "Processing…" : "Pay now"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function Funds() {
  const { user } = useContext(AuthContext);
  const { balance, transactions = [], refresh } = useContext(WalletContext);
  const [amount, setAmount] = useState("1000");
  const [withdraw, setWithdraw] = useState("");
  const [msg, setMsg] = useState({ text: "", ok: true });
  const [busy, setBusy] = useState(false);
  const [mock, setMock] = useState(null);

  const say = (text, ok = true) => setMsg({ text, ok });

  const verify = async (payload) => {
    try {
      const { data } = await api.post("/api/funds/deposit/verify", payload);
      await refresh();
      say(`${data.message}. New balance ₹${inr(data.balance)}`);
    } catch (err) {
      say(err.response?.data?.message || "Payment verification failed", false);
    }
  };

  const addFunds = async (e) => {
    e.preventDefault();
    say("");
    const amt = Number(amount);
    if (!(amt >= 1)) return say("Enter an amount of at least ₹1", false);
    setBusy(true);
    try {
      const { data: order } = await api.post("/api/funds/deposit/order", { amount: amt });
      if (order.mode === "mock") {
        setMock(order);
        return;
      }
      const Razorpay = await loadRazorpay();
      const rz = new Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: "Zerodha Clone",
        description: "Add funds to trading account",
        prefill: { name: user?.username, email: user?.email },
        theme: { color: "#387ed1" },
        handler: (resp) => verify(resp),
        modal: { ondismiss: () => say("Payment cancelled", false) },
      });
      rz.on?.("payment.failed", (r) => say(r.error?.description || "Payment failed", false));
      rz.open();
    } catch (err) {
      say(err.response?.data?.message || err.message || "Could not start payment", false);
    } finally {
      setBusy(false);
    }
  };

  const payMock = async () => {
    setBusy(true);
    await verify({ razorpay_order_id: mock.orderId, razorpay_payment_id: `mock_pay_${Date.now()}` });
    setMock(null);
    setBusy(false);
  };

  const doWithdraw = async (e) => {
    e.preventDefault();
    say("");
    try {
      const { data } = await api.post("/api/funds/withdraw", { amount: Number(withdraw) });
      await refresh();
      setWithdraw("");
      say(`${data.message}. New balance ₹${inr(data.balance)}`);
    } catch (err) {
      say(err.response?.data?.message || "Withdrawal failed", false);
    }
  };

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="rounded-xl bg-white p-6 shadow">
        <p className="text-sm text-gray-500">Available margin</p>
        <p className="text-4xl font-semibold tabular-nums">₹{inr(balance)}</p>
      </div>

      {msg.text && (
        <p className={`rounded-lg p-3 text-sm ${msg.ok ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{msg.text}</p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <form onSubmit={addFunds} className="space-y-3 rounded-xl bg-white p-5 shadow">
          <h3 className="font-semibold">Add funds</h3>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button type="button" key={p} onClick={() => setAmount(String(p))} className={`rounded-full border px-3 py-1 text-sm ${Number(amount) === p ? "border-[#387ed1] bg-blue-50 text-[#387ed1]" : "text-gray-600"}`}>
                ₹{p.toLocaleString("en-IN")}
              </button>
            ))}
          </div>
          <input aria-label="Amount to add" type="number" min="1" max="100000" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded-lg border border-gray-300 p-2 focus:outline-none focus:ring-2 focus:ring-[#387ed1]" />
          <button disabled={busy} className="w-full rounded-lg bg-green-600 py-2 font-semibold text-white hover:bg-green-700 disabled:opacity-60">Add funds</button>
          <p className="text-xs text-gray-400">UPI, cards and netbanking via Razorpay. Max ₹1,00,000 per payment.</p>
        </form>

        <form onSubmit={doWithdraw} className="space-y-3 rounded-xl bg-white p-5 shadow">
          <h3 className="font-semibold">Withdraw</h3>
          <input aria-label="Amount to withdraw" type="number" min="1" value={withdraw} onChange={(e) => setWithdraw(e.target.value)} placeholder="Amount" className="w-full rounded-lg border border-gray-300 p-2 focus:outline-none focus:ring-2 focus:ring-[#387ed1]" />
          <button className="w-full rounded-lg bg-[#387ed1] py-2 font-semibold text-white hover:bg-blue-700">Withdraw</button>
          <p className="text-xs text-gray-400">Simulated payout: the amount leaves your wallet, but no bank transfer happens in this demo.</p>
        </form>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Type</th><th className="px-4 py-2">Details</th><th className="px-4 py-2 text-right">Amount</th><th className="px-4 py-2 text-right">Balance</th></tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} className="border-t">
                <td className="px-4 py-2 text-gray-500">{new Date(t.createdAt).toLocaleString()}</td>
                <td className="px-4 py-2 font-medium">{t.type}</td>
                <td className="px-4 py-2 text-gray-500">{t.note}</td>
                <td className={`px-4 py-2 text-right tabular-nums ${tone(t.amount)}`}>{signed(t.amount)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{t.balanceAfter == null ? "—" : inr(t.balanceAfter)}</td>
              </tr>
            ))}
            {transactions.length === 0 && <tr><td colSpan="5" className="p-6 text-center text-gray-400">No transactions yet</td></tr>}
          </tbody>
        </table>
      </div>

      {mock && <MockGateway order={mock} busy={busy} onPay={payMock} onCancel={() => setMock(null)} />}
    </div>
  );
}
