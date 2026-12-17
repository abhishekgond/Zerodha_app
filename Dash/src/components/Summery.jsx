import React, { useContext } from "react";
import { Link } from "react-router-dom";
import AuthContext from "../context/AuthContext";
import WalletContext from "../context/WalletContext";
import useLiveHoldings from "../hooks/useLiveHoldings";
import { inr, pct, signed, tone } from "../lib/format";

const Card = ({ title, children }) => (
  <div className="rounded-xl bg-white p-5 shadow">
    <p className="mb-3 text-sm font-medium text-gray-500">{title}</p>
    {children}
  </div>
);

const Summery = () => {
  const { user } = useContext(AuthContext);
  const { balance } = useContext(WalletContext);
  const { holdings, invested, current, pnl, pnlPct } = useLiveHoldings();

  return (
    <div className="space-y-4 p-4 md:p-6">
      <h2 className="text-xl font-semibold">Hi, {user?.username || "User"}</h2>

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Equity">
          <p className="text-3xl font-semibold tabular-nums">₹{inr(balance)}</p>
          <p className="text-sm text-gray-500">Margin available</p>
          <Link to="/funds" className="mt-3 inline-block rounded-lg bg-green-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-green-700">Add funds</Link>
        </Card>

        <Card title={`Holdings (${holdings.length})`}>
          <p className={`text-3xl font-semibold tabular-nums ${tone(pnl)}`}>
            {signed(pnl)} <span className="text-base font-normal">({pct(pnlPct)})</span>
          </p>
          <p className="text-sm text-gray-500">P&amp;L</p>
          <div className="mt-3 flex gap-6 text-sm text-gray-600">
            <p>Current value <b className="tabular-nums">₹{inr(current)}</b></p>
            <p>Investment <b className="tabular-nums">₹{inr(invested)}</b></p>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default Summery;
