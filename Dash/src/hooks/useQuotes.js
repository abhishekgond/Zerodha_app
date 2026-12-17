import { useContext, useEffect, useId } from "react";
import MarketContext from "../context/MarketContext";

/** Subscribe to live quotes for these symbols. Returns { quotes, status }. */
export default function useQuotes(symbols) {
  const { quotes, status, subscribe, unsubscribe } = useContext(MarketContext);
  const id = useId();
  const key = symbols.join("|");

  useEffect(() => {
    subscribe(id, key ? key.split("|") : []);
    return () => unsubscribe(id);
  }, [id, key, subscribe, unsubscribe]);

  return { quotes, status };
}
