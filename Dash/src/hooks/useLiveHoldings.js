import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../lib/api";
import useQuotes from "./useQuotes";

export default function useLiveHoldings() {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const symbols = useMemo(() => rows.map((r) => r.symbol), [rows]);
  const { quotes } = useQuotes(symbols);

  const load = useCallback(() => {
    api.get("/api/holdings").then((r) => setRows(r.data)).catch(() => {}).finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    load();
    window.addEventListener("orders:changed", load);
    return () => window.removeEventListener("orders:changed", load);
  }, [load]);

  const live = rows.map((h) => {
    const q = quotes[h.symbol];
    const price = q?.price ?? h.price;
    const invested = h.qty * h.avg;
    const current = h.qty * price;
    return {
      ...h, price, invested, current,
      pnl: current - invested,
      pnlPct: invested ? ((current - invested) / invested) * 100 : 0,
      dayChangePct: q?.changePct ?? h.dayChangePct,
    };
  });
  const invested = live.reduce((a, h) => a + h.invested, 0);
  const current = live.reduce((a, h) => a + h.current, 0);
  return { holdings: live, loaded, invested, current, pnl: current - invested, pnlPct: invested ? ((current - invested) / invested) * 100 : 0 };
}

