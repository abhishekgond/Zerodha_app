import React, { useContext } from "react";
import { Link } from "react-router-dom";
import useLiveHoldings from "../hooks/useLiveHoldings";
import GeneralContext from "../context/GeneralContext";
import VerticalGraph from "./VerticalGraph";
import { DoughnutChart } from "./DoughnutChart";
import PriceTag from "./PriceTag";
import { inr, pct, signed, tone } from "../lib/format";

const COLORS = ["#387ed1", "#f97316", "#16a34a", "#a855f7", "#eab308", "#06b6d4", "#ef4444", "#64748b"];

export default function Holdings() {
  const { holdings, loaded, invested, current, pnl, pnlPct } = useLiveHoldings();
  const { openBuyWindow } = useContext(GeneralContext);

  const bar = {
    labels: holdings.map((h) => h.symbol),
    datasets: [{ label: "P&L (₹)", data: holdings.map((h) => Number(h.pnl.toFixed(2))), backgroundColor: holdings.map((h) => (h.pnl >= 0 ? "rgba(22,163,74,.6)" : "rgba(220,38,38,.6)")) }],
  };
  const allocation = {
    labels: holdings.map((h) => h.symbol),
    datasets: [{ label: "Value", data: holdings.map((h) => Number(h.current.toFixed(2))), backgroundColor: holdings.map((_, i) => COLORS[i % COLORS.length]) }],
  };

  if (loaded && holdings.length === 0) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center p-6 text-center">
        <p className="text-lg text-gray-500">You don't have any holdings yet</p>
        <p className="mt-1 text-sm text-gray-400">Add funds and buy a stock from your watchlist.</p>
        <Link to="/funds" className="mt-4 rounded-lg bg-[#387ed1] px-5 py-2 text-white">Add funds</Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <h3 className="text-lg font-semibold md:text-2xl">Holdings ({holdings.length})</h3>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl bg-white p-4 shadow"><p className="text-xl font-semibold">₹{inr(invested)}</p><p className="text-sm text-gray-500">Total investment</p></div>
        <div className="rounded-xl bg-white p-4 shadow"><p className="text-xl font-semibold">₹{inr(current)}</p><p className="text-sm text-gray-500">Current value</p></div>
        <div className="rounded-xl bg-white p-4 shadow"><p className={`text-xl font-semibold ${tone(pnl)}`}>{signed(pnl)} ({pct(pnlPct)})</p><p className="text-sm text-gray-500">P&amp;L</p></div>
      </div>

      <div className="overflow-x-auto rounded-xl bg-white shadow">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>{["Instrument", "Qty.", "Avg. cost", "LTP", "Cur. val", "P&L", "Net chg.", "Day chg.", ""].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {holdings.map((h) => (
              <tr key={h.symbol} className="border-t hover:bg-gray-50">
                <td className="px-4 py-3 font-medium"><Link className="hover:underline" to={`/stock/${encodeURIComponent(h.symbol)}`}>{h.symbol}</Link></td>
                <td className="px-4 py-3">{h.qty}</td>
                <td className="px-4 py-3 tabular-nums">{inr(h.avg)}</td>
                <td className="px-4 py-3"><PriceTag value={h.price} /></td>
                <td className="px-4 py-3 tabular-nums">{inr(h.current)}</td>
                <td className={`px-4 py-3 font-medium tabular-nums ${tone(h.pnl)}`}>{signed(h.pnl)}</td>
                <td className={`px-4 py-3 ${tone(h.pnl)}`}>{pct(h.pnlPct)}</td>
                <td className={`px-4 py-3 ${tone(h.dayChangePct)}`}>{pct(h.dayChangePct)}</td>
                <td className="px-4 py-3">
                  <button onClick={() => openBuyWindow(h.symbol, "SELL")} className="rounded bg-orange-500 px-3 py-1 text-xs font-medium text-white hover:bg-orange-600">Sell</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl bg-white p-4 shadow"><VerticalGraph data={bar} title="P&L by stock" /></div>
        <div className="rounded-xl bg-white p-4 shadow"><p className="mb-2 text-center text-sm font-medium text-gray-600">Allocation</p><DoughnutChart data={allocation} /></div>
      </div>
    </div>
  );
}
