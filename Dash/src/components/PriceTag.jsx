import React, { useEffect, useRef, useState } from "react";
import { inr } from "../lib/format";

/** Shows a price and briefly flashes green/red when it ticks up/down */
export default function PriceTag({ value, className = "" }) {
  const prev = useRef(value);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    if (prev.current !== undefined && value !== prev.current) {
      setFlash(value > prev.current ? "flash-up" : "flash-down");
      const t = setTimeout(() => setFlash(""), 900);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
    return undefined;
  }, [value]);

  return (
    <span className={`rounded px-1 tabular-nums ${flash} ${className}`}>
      {value == null ? "—" : `₹${inr(value)}`}
    </span>
  );
}
