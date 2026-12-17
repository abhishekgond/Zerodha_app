import React, { useCallback, useEffect, useState } from "react";
import api from "../lib/api";
import { inr, signed, tone } from "../lib/format";

function Order() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    api.get("/api/orders").then((res) => setOrders(res.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    window.addEventListener("orders:changed", load);
    return () => window.removeEventListener("orders:changed", load);
  }, [load]);

  if (loading) return <div className="p-6 text-gray-500">Loading orders…</div>;

  if (orders.length === 0)
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center p-6 text-center">
        <p className="mb-2 text-lg text-gray-500">You haven't placed any orders yet</p>
        <p className="text-sm text-gray-400">Hover a stock in your watchlist and click Buy or Sell.</p>
      </div>
    );

  return (
    <div className="space-y-4 p-4 md:p-6">
      <h3 className="text-lg font-semibold md:text-2xl">Orders ({orders.length})</h3>
      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>{["Time", "Type", "Instrument", "Qty.", "Price", "Value", "Realised P&L", "Status"].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o._id} className="border-t hover:bg-gray-50">
                <td className="px-4 py-3 text-gray-500">{new Date(o.createdAt).toLocaleString()}</td>
                <td className={`px-4 py-3 font-semibold ${o.mode === "BUY" ? "text-[#387ed1]" : "text-orange-600"}`}>{o.mode}</td>
                <td className="px-4 py-3 font-medium">{o.symbol}</td>
                <td className="px-4 py-3">{o.qty}</td>
                <td className="px-4 py-3 tabular-nums">{inr(o.price)}</td>
                <td className="px-4 py-3 tabular-nums">{inr(o.amount)}</td>
                <td className={`px-4 py-3 tabular-nums ${o.realizedPnl != null ? tone(o.realizedPnl) : ""}`}>{o.realizedPnl != null ? signed(o.realizedPnl) : "—"}</td>
                <td className="px-4 py-3">
                  <span className={`rounded px-2 py-0.5 text-xs font-medium ${o.status === "EXECUTED" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`} title={o.reason}>{o.status}</span>
                  {o.reason && <p className="mt-1 text-xs text-gray-400">{o.reason}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default Order;
