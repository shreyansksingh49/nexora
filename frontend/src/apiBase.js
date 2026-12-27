import { apiOrigin } from "./apiOrigin.mjs";
const origin = apiOrigin(import.meta.env.VITE_API_URL, import.meta.env.PROD);
export const apiBase = origin === "/" ? location.origin : origin;
