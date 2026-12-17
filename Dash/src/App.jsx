import React, { useEffect, useState } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Home from "./components/Home";
import AuthContext from "./context/AuthContext";
import WalletProvider from "./context/WalletProvider";
import MarketProvider from "./context/MarketProvider";
import GeneralContextProvider from "./context/GeneralContextProvider";
import api, { SITE_URL } from "./lib/api";

function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);

  // Auth guard: ask the backend who is logged in (HttpOnly cookie)
  useEffect(() => {
    api
      .get("/api/me")
      .then((res) => setUser(res.data.user))
      .catch(() => {
        window.location.href = `${SITE_URL}/login`;
      })
      .finally(() => setChecking(false));
  }, []);

  if (checking || !user) {
    return <div className="flex min-h-screen items-center justify-center text-gray-500">Loading your dashboard…</div>;
  }

  return (
    <AuthContext.Provider value={{ user }}>
      <WalletProvider>
        <MarketProvider>
          <BrowserRouter>
            <GeneralContextProvider>
              <Routes>
                <Route path="/*" element={<Home />} />
              </Routes>
            </GeneralContextProvider>
          </BrowserRouter>
        </MarketProvider>
      </WalletProvider>
    </AuthContext.Provider>
  );
}

export default App;
