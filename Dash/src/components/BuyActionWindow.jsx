import React, { useContext, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../lib/api";
import useQuotes from "../hooks/useQuotes";
import WalletContext from "../context/WalletContext";
import { inr, pct } from "../lib/format";

export default function BuyActionWindow({ symbol, initialMode = "BUY", onClose }) {
  const symbols = useMemo(() => [symbol], [symbol]);
  const { quotes } = useQuotes(symbols);
  const { balance, refresh } = useContext(WalletContext);
  const quote = quotes[symbol];

  const [mode, setMode] = useState(initialMode);
  const [qty, setQty] = useState(1);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const isBuy = mode === "BUY";
  const q = Number(qty);
  const validQty = Number.isInteger(q) && q >= 1;
  const amount = quote && validQty ? quote.price * q : 0;
  const short = isBuy && validQty && amount > balance;

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!validQty) return setError("Quantity must be a whole number, at least 1");
    setSaving(true);
    try {
      await api.post("/api/orders", { symbol, qty: q, mode });
      await refresh();
      window.dispatchEvent(new Event("orders:changed"));
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || "Could not place the order");
      refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm overflow-hidden rounded-xl bg-white shadow-2xl"
      >
        <div className={`px-5 py-4 text-white ${isBuy ? "bg-[#387ed1]" : "bg-orange-500"}`}>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold">{isBuy ? "Buy" : "Sell"} {symbol}</h3>
            <span className="rounded bg-white/20 px-2 py-0.5 text-xs">NSE · Market</span>
          </div>
          <p className="mt-1 text-2xl font-semibold">
            {quote ? `₹${inr(quote.price)}` : "…"}
            {quote && (
              <span className="ml-2 text-sm font-normal opacity-90">{pct(quote.changePct)}</span>
            )}
          </p>
        </div>

        <div className="space-y-4 p-5">
          <div className="flex overflow-hidden rounded-lg border border-gray-200 text-sm">
            {["BUY", "SELL"].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`flex-1 py-1.5 font-medium ${
                  mode === m ? (m === "BUY" ? "bg-[#387ed1] text-white" : "bg-orange-500 text-white") : "text-gray-600"
                }`}
              >
                {m}
              </button>
            ))}
          </div>

          <label className="block text-sm text-gray-600">
            Quantity
            <input
              type="number"
              min="1"
              step="1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-gray-300 p-2 focus:outline-none focus:ring-2 focus:ring-[#387ed1]"
            />
          </label>

          <dl className="space-y-1 rounded-lg bg-gray-50 p-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-500">Approx. order value</dt>
              <dd className="font-medium">₹{inr(amount)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-500">Available funds</dt>
              <dd className={`font-medium ${short ? "text-red-600" : ""}`}>₹{inr(balance)}</dd>
            </div>
          </dl>
          <p className="text-xs text-gray-400">
            Market orders execute at the latest price
            {quote?.source === "simulated" ? " (simulated feed – not real market data)" : ""}.
          </p>

          {short && (
            <p className="text-sm text-red-600">
              Insufficient funds.{" "}
              <Link to="/funds" onClick={onClose} className="underline">
                Add funds
              </Link>
            </p>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !quote || short}
              className={`rounded-lg px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                isBuy ? "bg-[#387ed1] hover:bg-blue-700" : "bg-orange-500 hover:bg-orange-600"
              }`}
            >
              {saving ? "Placing…" : isBuy ? "Buy" : "Sell"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
