import React, { useEffect, useState } from "react";
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement,
  Filler, Tooltip,
} from "chart.js";
import { Line } from "react-chartjs-2";
import api from "../lib/api";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

const RANGES = ["1D", "5D", "1M", "6M", "1Y", "5Y"];

const label = (t, range) => {
  const d = new Date(t);
  if (range === "1D") return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  if (range === "5D")
    return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: range === "5Y" || range === "1Y" ? "2-digit" : undefined });
};

export default function PriceChart({ symbol }) {
  const [range, setRange] = useState("1M");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError("");
    api
      .get(`/api/market/history/${encodeURIComponent(symbol)}`, { params: { range } })
      .then((r) => !cancelled && setData(r.data))
      .catch(() => !cancelled && setError("Could not load chart data"));
    return () => {
      cancelled = true;
    };
  }, [symbol, range]);

  const candles = data?.candles || [];
  const up = candles.length < 2 || candles.at(-1).c >= candles[0].c;
  const color = up ? "#16a34a" : "#dc2626";

  const chartData = {
    labels: candles.map((c) => label(c.t, range)),
    datasets: [
      {
        data: candles.map((c) => c.c),
        borderColor: color,
        backgroundColor: up ? "rgba(22,163,74,0.10)" : "rgba(220,38,38,0.10)",
        fill: true,
        pointRadius: 0,
        pointHoverRadius: 4,
        borderWidth: 2,
        tension: 0.15,
      },
    ],
  };
  const options = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: (c) => `₹${Number(c.parsed.y).toFixed(2)}` } },
    },
    scales: {
      x: { ticks: { maxTicksLimit: 6, maxRotation: 0 }, grid: { display: false } },
      y: { ticks: { callback: (v) => `₹${v}` }, grid: { color: "#f1f5f9" } },
    },
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1" role="tablist" aria-label="Chart range">
          {RANGES.map((r) => (
            <button
              key={r}
              role="tab"
              aria-selected={range === r}
              onClick={() => setRange(r)}
              className={`rounded-md px-3 py-1 text-sm font-medium ${
                range === r ? "bg-[#387ed1] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        {data && (
          <span
            className={`rounded px-2 py-0.5 text-xs ${
              data.source === "live" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"
            }`}
          >
            {data.source === "live" ? "Market data" : "Simulated history"}
          </span>
        )}
      </div>
      <div className="h-72">
        {error ? (
          <p className="pt-10 text-center text-sm text-red-500">{error}</p>
        ) : !data ? (
          <p className="pt-10 text-center text-sm text-gray-400">Loading chart…</p>
        ) : (
          <Line data={chartData} options={options} />
        )}
      </div>
    </div>
  );
}
