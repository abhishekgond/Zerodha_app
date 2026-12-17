import React, { useCallback, useEffect, useMemo, useState } from "react";
import WalletContext from "./WalletContext";
import api from "../lib/api";

export default function WalletProvider({ children }) {
  const [state, setState] = useState({ balance: 0, paymentMode: "mock", transactions: [] });

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get("/api/funds");
      setState(data);
      return data;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}
