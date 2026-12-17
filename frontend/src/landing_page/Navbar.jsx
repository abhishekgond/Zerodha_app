import React, { useState } from "react";
import { IoReorderThreeSharp, IoClose } from "react-icons/io5";
import { Link } from "react-router-dom";

const links = [
  { to: "/signup", label: "Signup" },
  { to: "/login", label: "Login" },
  { to: "/about", label: "About" },
  { to: "/product", label: "Products" },
  { to: "/pricing", label: "Pricing" },
  { to: "/support", label: "Support" },
];

function Navbar() {
  const [open, setOpen] = useState(false);

  return (
    <nav className="w-full fixed top-0 z-50 bg-white shadow-sm border">
      <div className="max-w-7xl h-[68px] mx-auto flex items-center justify-between px-7 py-6">
        {/* Left - Logo */}
        <div className="flex items-center cursor-pointer px-4 md:px-16">
          <Link to="/" onClick={() => setOpen(false)}>
            <img src="/images/logo.svg" alt="Zerodha Logo" className="h-4 w-auto" />
          </Link>
        </div>

        {/* Desktop links */}
        <div className="hidden md:flex space-x-10 text-gray-500 text-base">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="hover:text-blue-600">
              {l.label}
            </Link>
          ))}
        </div>

        {/* Hamburger (mobile only) */}
        <button
          type="button"
          className="md:hidden text-gray-800 text-3xl px-2"
          aria-label={open ? "Close menu" : "Open menu"}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <IoClose /> : <IoReorderThreeSharp />}
        </button>
      </div>

      {/* Mobile dropdown */}
      {open && (
        <div className="md:hidden bg-white border-t shadow-md px-7 py-4 flex flex-col gap-4 text-gray-600">
          {links.map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="hover:text-blue-600"
              onClick={() => setOpen(false)}
            >
              {l.label}
            </Link>
          ))}
        </div>
      )}
    </nav>
  );
}

export default Navbar;
