import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const root=resolve(process.argv[2]||"dist");
const read=name=>readFileSync(resolve(root,name));
const manifest=JSON.parse(read("nexora.webmanifest"));
assert.equal(manifest.start_url,"/?app=1#scanner");
assert.equal(manifest.scope,"/");
assert.equal(manifest.display,"standalone");
assert(manifest.icons.some(i=>i.purpose==="maskable"));
for(const icon of [...manifest.icons,{src:"/nx-apple.png",sizes:"180x180"}]){
 const png=read(icon.src.slice(1));
 assert.equal(png.subarray(1,4).toString(),"PNG");
 assert.equal(png.readUInt32BE(16)+"x"+png.readUInt32BE(20),icon.sizes);
}
assert(read("index.html").includes("nexora.webmanifest"));
assert(read("nexora-app.js").includes("Connection lost"));
assert(read("nexora-push.js").includes("notificationclick"));
console.log("PWA build checks passed: launch, icons, manifest, offline and push worker files.");
