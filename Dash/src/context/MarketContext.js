import { createContext } from "react";

const MarketContext = createContext({
  quotes: {},
  status: "connecting", // connecting | live | reconnecting
  subscribe: () => {},
  unsubscribe: () => {},
});
export default MarketContext;
