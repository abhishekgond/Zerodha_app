import React, { useContext, useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import useQuotes from "../hooks/useQuotes";
import GeneralContext from "../context/GeneralContext";
import PriceChart from "./PriceChart";
import PriceTag from "./PriceTag";
import { inr, pct, signed, tone } from "../lib/format";

const Stat = ({ label, value }) => (
  <div className="rounded-lg bg-gray-50 p-3">
    <p className="text-xs text-gray-500">{label}</p>
    <p className="font-medium tabular-nums">{value}</p>
  </div>
);

export default function StockPage() {
  const symbol = decodeURIComponent(useParams().symbol);
  const symbols = useMemo(() => [symbol], [symbol]);
  const { quotes } = useQuotes(symbols);
  const { openBuyWindow } = useContext(GeneralContext);
  const q = quotes[symbol];

  return (
    <div className="space-y-4 p-4 md:p-6">
      <Link to="/" className="text-sm text-[#387ed1] hover:underline">← Back</Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">{symbol}</h2>
          <p className="text-sm text-gray-500">{q?.name} · NSE</p>
        </div>
        <div className="text-right">
          <p className="text-3xl font-semibold"><PriceTag value={q?.price} /></p>
          {q && <p className={`text-sm ${tone(q.change)}`}>{signed(q.change)} ({pct(q.changePct)})</p>}
          {q && (
            <p className="mt-1 text-xs text-gray-400">
              {q.source === "live" ? "Live feed (may be delayed)" : "Simulated feed"}
            </p>
          )}
        </div>
      </div>

      <div className="flex gap-2">
        <button onClick={() => openBuyWindow(symbol, "BUY")} className="rounded-lg bg-[#387ed1] px-6 py-2 font-semibold text-white hover:bg-blue-700">Buy</button>
        <button onClick={() => openBuyWindow(symbol, "SELL")} className="rounded-lg bg-orange-500 px-6 py-2 font-semibold text-white hover:bg-orange-600">Sell</button>
      </div>

      <div className="rounded-xl bg-white p-4 shadow">
        <PriceChart symbol={symbol} />
      </div>

      {q && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="Open" value={q.open != null ? inr(q.open) : "—"} />
          <Stat label="High" value={q.high != null ? inr(q.high) : "—"} />
          <Stat label="Low" value={q.low != null ? inr(q.low) : "—"} />
          <Stat label="Prev. close" value={inr(q.prevClose)} />
          <Stat label="Volume" value={q.volume ? q.volume.toLocaleString("en-IN") : "—"} />
        </div>
      )}
    </div>
  );
}
