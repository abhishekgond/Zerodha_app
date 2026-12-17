export const inr = (n) =>
  Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const signed = (n) => `${n > 0 ? "+" : ""}${inr(n)}`;
export const pct = (n) => `${n > 0 ? "+" : ""}${Number(n || 0).toFixed(2)}%`;
export const tone = (n) => (n < 0 ? "text-red-600" : "text-green-600");
