import { createContext } from "react";
export const Journey = createContext(null);
export function smooth(p, a, b) {
  const x = Math.max(0, Math.min(1, (p - a) / (b - a)));
  return x * x * (3 - 2 * x);
}
