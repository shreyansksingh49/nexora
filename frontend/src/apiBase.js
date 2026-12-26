// VITE_API_URL is a public origin, never a secret. Use "/" for same-origin hosting.
const value=(import.meta.env.VITE_API_URL||"http://localhost:5000").trim();
const url=new URL(value,location.origin);
if(url.pathname!=="/"||url.search||url.hash||url.username||url.password||
   (url.protocol!=="https:" && !(url.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(url.hostname)))){
 throw Error("Use an HTTPS API origin or a local development URL.");
}
export const apiBase=url.origin;
