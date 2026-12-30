import assert from "node:assert/strict";
import {apiOrigin} from "./apiOrigin.mjs";
assert.equal(apiOrigin(undefined,false),"http://localhost:5000");
assert.equal(apiOrigin(undefined,true),"/");
assert.equal(apiOrigin("/",true),"/");
assert.equal(apiOrigin("https://api.example.org/",true),"https://api.example.org");
for (const bad of ["","https://localhost","http://localhost:5000","https://127.1","http://api.example.org","//example.org","https://a:b@example.org","https://example.org/api","https://example.org?token=123","https://example.org/#foo"]) assert.throws(()=>apiOrigin(bad,true));
console.log("API origin checks passed.");
