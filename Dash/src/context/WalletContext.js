import { createContext } from "react";

const WalletContext = createContext({ balance: 0, paymentMode: "mock", refresh: async () => {} });
export default WalletContext;
