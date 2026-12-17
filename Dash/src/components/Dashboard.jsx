import React from "react";
import { Route, Routes } from "react-router-dom";
import Summery from "./Summery";
import Order from "./Order";
import Holdings from "./Holdings";
import Positions from "./Positions";
import Funds from "./Funds";
import Apps from "./Apps";
import StockPage from "./StockPage";
import WatchList from "./WatchList";

function Dashboard() {
  return (
    <div className="flex flex-col lg:flex-row">
      <div className="w-full lg:w-[380px] lg:shrink-0">
        <WatchList />
      </div>
      <main className="min-w-0 flex-1">
        <Routes>
          <Route path="/" element={<Summery />} />
          <Route path="/orders" element={<Order />} />
          <Route path="/holdings" element={<Holdings />} />
          <Route path="/positions" element={<Positions />} />
          <Route path="/funds" element={<Funds />} />
          <Route path="/apps" element={<Apps />} />
          <Route path="/stock/:symbol" element={<StockPage />} />
          <Route path="*" element={<Summery />} />
        </Routes>
      </main>
    </div>
  );
}

export default Dashboard;
