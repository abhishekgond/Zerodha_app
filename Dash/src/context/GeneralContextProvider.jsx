import React, { useState } from "react";
import GeneralContext from "./GeneralContext";
import BuyActionWindow from "../components/BuyActionWindow";

export default function GeneralContextProvider({ children }) {
  const [win, setWin] = useState(null); // { symbol, mode } | null
  const value = {
    openBuyWindow: (symbol, mode = "BUY") => setWin({ symbol, mode }),
    closeBuyWindow: () => setWin(null),
  };
  return (
    <GeneralContext.Provider value={value}>
      {children}
      {win && (
        <BuyActionWindow symbol={win.symbol} initialMode={win.mode} onClose={() => setWin(null)} />
      )}
    </GeneralContext.Provider>
  );
}
