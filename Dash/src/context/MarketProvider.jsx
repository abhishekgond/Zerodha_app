import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MarketContext from "./MarketContext";
import api, { API_URL } from "../lib/api";

/**
 * One shared live connection (Server-Sent Events) for the whole dashboard.
 * Components call useQuotes([...symbols]) and the provider streams the union.
 */
export default function MarketProvider({ children }) {
  const [quotes, setQuotes] = useState({});
  const [status, setStatus] = useState("connecting");
  const [key, setKey] = useState("");
  const wanted = useRef(new Map());
  const timer = useRef(null);

  const recompute = useCallback(() => {
    clearTimeout(timer.current); // debounce: many components subscribe at once
    timer.current = setTimeout(() => {
      const set = new Set();
      wanted.current.forEach((arr) => arr.forEach((s) => set.add(s)));
      setKey([...set].sort().join(","));
    }, 50);
  }, []);

  const subscribe = useCallback(
    (id, symbols) => {
      wanted.current.set(id, symbols);
      recompute();
    },
    [recompute]
  );
  const unsubscribe = useCallback(
    (id) => {
      wanted.current.delete(id);
      recompute();
    },
    [recompute]
  );

  useEffect(() => {
    if (!key) return undefined;
    let closed = false;

    // instant first paint, then the stream keeps it fresh
    api
      .get("/api/market/quotes", { params: { symbols: key } })
      .then((r) => !closed && setQuotes((p) => ({ ...p, ...r.data })))
      .catch(() => {});

    setStatus("connecting");
    const es = new EventSource(
      `${API_URL}/api/market/stream?symbols=${encodeURIComponent(key)}`,
      { withCredentials: true }
    );
    es.onopen = () => setStatus("live");
    es.onerror = () => setStatus("reconnecting");
    es.addEventListener("quotes", (e) => {
      try {
        setQuotes((p) => ({ ...p, ...JSON.parse(e.data) }));
        setStatus("live");
      } catch {
        /* ignore malformed event */
      }
    });
    return () => {
      closed = true;
      es.close();
    };
  }, [key]);

  const value = useMemo(
    () => ({ quotes, status, subscribe, unsubscribe }),
    [quotes, status, subscribe, unsubscribe]
  );
  return <MarketContext.Provider value={value}>{children}</MarketContext.Provider>;
}
