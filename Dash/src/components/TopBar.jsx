import React, { useMemo } from "react";
import Menu from "./Menu";
import useQuotes from "../hooks/useQuotes";
import PriceTag from "./PriceTag";
import { pct, tone } from "../lib/format";

const INDICES = ["NIFTY 50", "SENSEX"];

const Badge = ({ status, simulated }) => {
  const [text, cls] =
    status !== "live" ? ["Reconnecting…", "bg-gray-100 text-gray-600"]
    : simulated ? ["Simulated data", "bg-amber-100 text-amber-700"]
    : ["● Live", "bg-green-100 text-green-700"];
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${cls}`}>{text}</span>;
};

const TopBar = () => {
  const symbols = useMemo(() => INDICES, []);
  const { quotes, status } = useQuotes(symbols);
  const simulated = INDICES.some((s) => quotes[s]?.source === "simulated");

  return (
    <header className="border-b border-gray-200 bg-white">
      <div className="flex flex-col items-center justify-between gap-2 px-4 pt-2 md:flex-row md:px-6">
        <div className="flex items-center gap-6 text-sm">
          {INDICES.map((name) => {
            const q = quotes[name];
            return (
              <div key={name} className="flex items-center gap-2">
                <span className="font-semibold text-gray-500">{name}</span>
                <PriceTag value={q?.price} className={tone(q?.change ?? 0)} />
                <span className="text-xs text-gray-400">{q ? pct(q.changePct) : ""}</span>
              </div>
            );
          })}
          <Badge status={status} simulated={simulated} />
        </div>
        <Menu />
      </div>
    </header>
  );
};

export default TopBar;
