import React, { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { MdBarChart, MdDelete } from "react-icons/md";
import api from "../lib/api";
import useQuotes from "../hooks/useQuotes";
import GeneralContext from "../context/GeneralContext";
import PriceTag from "./PriceTag";
import { pct, tone } from "../lib/format";

function Row({ symbol, quote, onRemove }) {
  const { openBuyWindow } = useContext(GeneralContext);
  const [hover, setHover] = useState(false);
  const change = quote?.changePct ?? 0;

  return (
    <li
      className="border-b border-gray-100 px-3 py-2.5 hover:bg-blue-50/40"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <div className="flex items-center justify-between">
        <Link to={`/stock/${encodeURIComponent(symbol)}`} className={`font-medium ${tone(change)}`}>
          {symbol}
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className={tone(change)}>{quote ? pct(change) : ""}</span>
          <PriceTag value={quote?.price} />
        </div>
      </div>
      {hover && (
        <div className="mt-2 flex gap-2">
          <button aria-label="Buy" onClick={() => openBuyWindow(symbol, "BUY")} className="rounded bg-[#387ed1] px-3 py-1 text-xs font-medium text-white hover:bg-blue-700">Buy</button>
          <button aria-label="Sell" onClick={() => openBuyWindow(symbol, "SELL")} className="rounded bg-orange-500 px-3 py-1 text-xs font-medium text-white hover:bg-orange-600">Sell</button>
          <Link aria-label="Chart" to={`/stock/${encodeURIComponent(symbol)}`} className="flex items-center rounded bg-gray-100 px-2 text-gray-600 hover:bg-gray-200"><MdBarChart /></Link>
          <button aria-label="Remove from watchlist" onClick={() => onRemove(symbol)} className="rounded bg-gray-100 px-2 text-gray-600 hover:bg-red-100 hover:text-red-600"><MdDelete /></button>
        </div>
      )}
    </li>
  );
}

export default function WatchList() {
  const [symbols, setSymbols] = useState([]);
  const [term, setTerm] = useState("");
  const [results, setResults] = useState([]);
  const { quotes } = useQuotes(symbols);

  useEffect(() => {
    api.get("/api/watchlist").then((r) => setSymbols(r.data)).catch(() => {});
  }, []);

  // search the stock universe on the server
  useEffect(() => {
    if (!term.trim()) {
      setResults([]);
      return undefined;
    }
    const t = setTimeout(() => {
      api.get("/api/market/stocks", { params: { q: term } }).then((r) => setResults(r.data.slice(0, 6))).catch(() => {});
    }, 200);
    return () => clearTimeout(t);
  }, [term]);

  const add = useCallback(async (symbol) => {
    const { data } = await api.post("/api/watchlist", { symbol });
    setSymbols(data);
    setTerm("");
  }, []);

  const remove = useCallback(async (symbol) => {
    const { data } = await api.delete(`/api/watchlist/${encodeURIComponent(symbol)}`);
    setSymbols(data);
  }, []);

  const addable = useMemo(() => results.filter((r) => !symbols.includes(r.symbol)), [results, symbols]);

  return (
    <aside className="border-gray-200 bg-white lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-r">
      <div className="relative border-b border-gray-200 p-3">
        <input
          type="text"
          placeholder="Search & add eg: infy, reliance"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          className="w-full rounded-lg border border-gray-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#387ed1]"
        />
        <p className="mt-1 text-xs text-gray-400">{symbols.length} instruments</p>
        {term && (
          <ul className="absolute left-3 right-3 top-[52px] z-20 max-h-64 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
            {addable.length === 0 && <li className="p-3 text-sm text-gray-500">No new instruments found</li>}
            {addable.map((r) => (
              <li key={r.symbol}>
                <button onClick={() => add(r.symbol)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-gray-50">
                  <span><b>{r.symbol}</b> <span className="text-gray-400">{r.name}</span></span>
                  <span className="text-[#387ed1]">+ Add</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ul>
        {symbols.map((s) => (
          <Row key={s} symbol={s} quote={quotes[s]} onRemove={remove} />
        ))}
        {symbols.length === 0 && <li className="p-6 text-center text-sm text-gray-400">Your watchlist is empty. Search above to add stocks.</li>}
      </ul>
    </aside>
  );
}
