import React, { useCallback, useEffect, useState } from "react";
import api from "../lib/api";
import { inr, pct, signed, tone } from "../lib/format";

export default function Positions() {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(() => {
    api.get("/api/positions").then((r) => setRows(r.data)).catch(() => {}).finally(() => setLoaded(true));
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 10000); // refresh live P&L
    window.addEventListener("orders:changed", load);
    return () => {
      clearInterval(t);
      window.removeEventListener("orders:changed", load);
    };
  }, [load]);

  const total = rows.reduce((a, r) => a + r.pnl, 0);

  if (loaded && rows.length === 0)
    return <div className="flex min-h-[50vh] items-center justify-center p-6 text-gray-500">No trades today</div>;

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold md:text-2xl">Positions ({rows.length})</h3>
        <p className={`font-semibold ${tone(total)}`}>Day P&amp;L {signed(total)}</p>
      </div>
      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>{["Product", "Instrument", "Bought", "Sold", "Net qty", "Buy avg", "Sell avg", "LTP", "P&L", "Day chg."].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.symbol} className="border-t">
                <td className="px-4 py-3 text-gray-500">{r.product}</td>
                <td className="px-4 py-3 font-medium">{r.symbol}</td>
                <td className="px-4 py-3">{r.buyQty}</td>
                <td className="px-4 py-3">{r.sellQty}</td>
                <td className="px-4 py-3">{r.netQty}</td>
                <td className="px-4 py-3 tabular-nums">{r.buyQty ? inr(r.buyAvg) : "—"}</td>
                <td className="px-4 py-3 tabular-nums">{r.sellQty ? inr(r.sellAvg) : "—"}</td>
                <td className="px-4 py-3 tabular-nums">{inr(r.price)}</td>
                <td className={`px-4 py-3 font-medium tabular-nums ${tone(r.pnl)}`}>{signed(r.pnl)}</td>
                <td className={`px-4 py-3 ${tone(r.dayChangePct)}`}>{pct(r.dayChangePct)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
