import React, { useContext, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { FaBars } from "react-icons/fa";
import AuthContext from "../context/AuthContext";
import WalletContext from "../context/WalletContext";
import { inr } from "../lib/format";
import api, { SITE_URL } from "../lib/api";

const navLinks = [
  { to: "/", label: "Dashboard" },
  { to: "/orders", label: "Orders" },
  { to: "/holdings", label: "Holdings" },
  { to: "/positions", label: "Positions" },
  { to: "/apps", label: "Apps" },
  { to: "/funds", label: "Funds" },
];

function Menu() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const location = useLocation();
  const { user } = useContext(AuthContext);
  const { balance } = useContext(WalletContext);

  const isActive = (path) => location.pathname === path;
  const initials = (user?.username || "U").slice(0, 2).toUpperCase();

  const logout = async () => {
    try {
      await api.post("/api/logout");
    } finally {
      window.location.href = SITE_URL;
    }
  };

  return (
    <nav className="relative z-50 flex flex-col items-center justify-between bg-white px-4 py-3 shadow-sm md:flex-row md:px-6">
      <div className="flex w-full items-center justify-between md:w-auto">
        <img src="/kite-logo.png" alt="Kite logo" className="mr-4 h-5 w-5 md:h-6 md:w-6" />
        <button
          onClick={() => setIsSidebarOpen((v) => !v)}
          className="p-2 text-gray-700 md:hidden"
          aria-label={isSidebarOpen ? "Close menu" : "Open menu"}
        >
          <FaBars
            className={`h-5 w-5 transform transition-transform duration-300 ${
              isSidebarOpen ? "rotate-90" : ""
            }`}
          />
        </button>
      </div>

      <ul
        className={`absolute left-0 top-14 w-full flex-col items-center gap-5 rounded-b-lg bg-white px-6 py-4 text-sm shadow-md md:static md:flex md:w-auto md:flex-row md:bg-transparent md:px-0 md:py-0 md:shadow-none ${
          isSidebarOpen ? "flex" : "hidden"
        }`}
      >
        {navLinks.map((link) => (
          <li key={link.to}>
            <Link
              to={link.to}
              onClick={() => setIsSidebarOpen(false)}
              className={`block rounded-md px-2 py-1 transition-transform duration-200 ${
                isActive(link.to)
                  ? "scale-105 font-semibold text-orange-600"
                  : "text-gray-700 hover:scale-105 hover:text-orange-500"
              }`}
            >
              {link.label}
            </Link>
          </li>
        ))}
        <li className="md:hidden">
          <button onClick={logout} className="px-2 py-1 text-gray-500 hover:text-red-500">
            Logout
          </button>
        </li>
      </ul>

      <div className="mt-4 hidden items-center gap-4 md:mt-0 md:flex">
        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-pink-100 text-sm font-semibold text-purple-700">
          {initials}
        </div>
        <Link to="/funds" className="rounded-full bg-green-50 px-3 py-1 text-xs font-semibold text-green-700 hover:bg-green-100">₹{inr(balance)}</Link>
        <span className="text-sm font-medium text-gray-700">{user?.username}</span>
        <button
          onClick={logout}
          className="text-sm text-gray-500 hover:text-red-500"
        >
          Logout
        </button>
      </div>
    </nav>
  );
}

export default Menu;
