import React from "react";

const apps = [
  { name: "Kite", desc: "Our ultra-fast flagship trading platform" },
  { name: "Console", desc: "The central dashboard for your Zerodha account" },
  { name: "Coin", desc: "Buy direct mutual funds online, commission-free" },
  { name: "Varsity", desc: "The most extensive market and trading education" },
];

function Apps() {
  return (
    <div className="p-6">
      <h3 className="mb-4 text-lg font-semibold text-gray-800 md:text-2xl">Apps</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        {apps.map((a) => (
          <div key={a.name} className="rounded-lg bg-white p-5 shadow">
            <h4 className="font-semibold text-gray-800">{a.name}</h4>
            <p className="mt-1 text-sm text-gray-500">{a.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Apps;
