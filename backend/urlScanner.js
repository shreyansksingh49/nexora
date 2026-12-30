import {rateDomain} from "./urlReputation.js";
import {parse} from "tldts";
import {isIP} from "node:net";
import {domainToUnicode,domainToASCII} from "node:url";

// Examples of known domains for name matching only. No site is exempt from other checks.
const brands={
 sbi:["sbi.co.in","bank.sbi","onlinesbi.sbi","sbi.bank.in","onlinesbi.bank.in","onlinesbi.com"],
 hdfcbank:["hdfcbank.com","hdfcbank.bank.in","hdfc.bank.in"],
 icicibank:["icicibank.com","icici.bank.in","icicibank.bank.in"],
 axisbank:["axisbank.com","axis.bank.in","axisbank.bank.in"],
 paytm:["paytm.com","paytm.in"],phonepe:["phonepe.com"],paypal:["paypal.com","paypal.me"],
 google:["google.com","google.co.in","googleapis.com","googleusercontent.com","googleblog.com"],
 microsoft:["microsoft.com","microsoftonline.com","live.com"],amazon:["amazon.in","amazon.com"],
 apple:["apple.com","icloud.com"],whatsapp:["whatsapp.com","whatsapp.net"]
};
const shorteners=["bit.ly","tinyurl.com","t.co","cutt.ly","shorturl.at","is.gd","rb.gy","ow.ly","rebrand.ly","buff.ly","lnkd.in","goo.gl"];
const under=(h,d)=>h===d||h.endsWith("."+d);
const similar={"а":"a","е":"e","і":"i","о":"o","р":"p","с":"c","ѕ":"s","х":"x","у":"y","ӏ":"l","α":"a","ο":"o","ρ":"p","0":"o","1":"i","3":"e","5":"s"};
const simplify=s=>s.normalize("NFKD").replace(/\p{Mark}/gu,"").replace(/[аеіорсѕхуӏαορ0135]/gu,c=>similar[c]);
const action=/(?:^|[^a-z])(login|signin|verify|verification|update|kyc|otp|password|reset|reward|refund|claim|payment|secure|unlock|pay|upi|confirm|account)(?:[^a-z]|$)/i;
const brandPattern=name=>new RegExp("^(?:secure|my|www|verify|login|online)?"+name+"(?:bank|online|support|login|verify|secure|kyc|update|rewards?|pay|account|refund|help|signin|otp|password)*$");
const decode=s=>{try{return decodeURIComponent(s)}catch{return s}};
const invalid=()=>({error:"Enter a valid HTTP or HTTPS URL, including https:// or http://."});
export function analyzeURL(input,list=process.env.NX_BLOCKED_HOSTS||""){
 if(typeof input!=="string"||!input.trim())return {error:"URL is required"};
 if(input.length>2048)return {error:"URL is too long"};
 const raw=input.trim();
 if(!/^https?:\/\/[^/\\?#\s]/i.test(raw)||/[\\\s\x00-\x1f\x7f]/.test(raw))return invalid();
 let u;
 try{u=new URL(raw)}catch{return invalid()}
 const host=u.hostname.replace(/\.$/,"");
 const ip=isIP(host.replace(/^\[|\]$/g,""));
 if(!host||(!ip&&(host.length>253||host.split(".").some(l=>!/^([a-z0-9]|[a-z0-9][a-z0-9-]{0,61}[a-z0-9])$/i.test(l)))))return invalid();
 const info=parse(host,{allowPrivateDomains:true});
 const domain=info.domain||host;
 const indicators=[];
 let high=false;
 const warn=(text,strong=false)=>{indicators.push(text);if(strong)high=true};
 const blocked=list.split(",").map(h=>domainToASCII(h.trim().toLowerCase().replace(/\.$/,""))).filter(Boolean);
 const hit=blocked.includes(host);
 if(hit)warn("Exact hostname appears on the operator's local blocklist.",true);
 if(u.protocol==="http:")warn("HTTP connection is unencrypted.");
 if(ip)warn("Destination uses a numeric IP address.");
 if(!ip&&(!host.includes(".")||under(host,"localhost")||under(host,"local")))warn("Local or single-label destination.");
 if(u.username||u.password)warn("Embedded credentials can disguise the actual destination.",true);
 if(u.port)warn("Non-standard network port.");
 if(shorteners.some(d=>under(host,d)))warn("Short link hides the final destination.");
 const unicode=domainToUnicode(host).toLowerCase();
 const mixed=unicode.split(".").some(label=>/[a-z]/.test(label)&&/[\p{Script=Cyrillic}\p{Script=Greek}]/u.test(label));
 if(mixed)warn("Mixed alphabets in a hostname label may disguise similar letters.");
 const labels=simplify(unicode).split(/[.-]/);
 const path=decode(u.pathname+u.hash);
 const sensitive=action.test(path)||action.test(host)||/(?:login|verify|kyc|otp|password|signin|refund|update)/i.test(info.domainWithoutSuffix||"");
 for(const [name,known] of Object.entries(brands)){
  if(known.some(d=>under(host,d)))continue;
  const pattern=brandPattern(name);
  const nested=known.some(d=>("."+host+".").includes("."+d+"."));
  if(nested||labels.some(l=>pattern.test(l)||(name==="paypal"&&/^paypai$/.test(l)))){
   warn("Possible "+name+" impersonation. Check the actual domain: "+domain+".",nested||mixed||sensitive);
   break;
  }
 }
 if(ip&&sensitive)warn("Account or payment wording on a numeric host.",true);
 if(/\.(apk|exe|msi|scr|bat|cmd|ps1|hta|vbs)$/i.test(decode(u.pathname)))warn("Link points to an executable or app installer.");
 if(/(?:^|[/?&=])(?:otp|pin|password|cvv|upi_pin)=[^&]+/i.test(decode(u.search)))warn("URL may contain sensitive information. Avoid sharing it.");
 for(const [k,v] of u.searchParams){
  if(!/^(url|target|destination|continue|next|redirect(?:_uri|_url)?|return(?:url|_to)?)$/i.test(k))continue;
  try{
   const target=new URL(decode(v),u);
   if(!["http:","https:"].includes(target.protocol)||!under(target.hostname.replace(/\.$/,""),domain)){
    warn("A redirect parameter points outside this domain.");break;
   }
  }catch{}
 }
 const verdict=high?"HIGH_RISK":indicators.length?"MEDIUM_RISK":"LOW_RISK";
 return {verdict,indicators,hostname:host,domain,reputation:hit?"LOCAL_MATCH":blocked.length?"NO_LOCAL_MATCH":"NOT_CONFIGURED",
  explanation:(high?"Avoid opening this link. Verify through the official app.":indicators.length?"Verify the destination independently before opening.":"No configured warning signs found. Safety is not guaranteed.")+" Only the URL was checked. The page and final destination were not inspected.",demo:true};
}
export function scanURL(req,res,next,onSuccess=null){
 if(!req.is("application/json"))return res.status(415).json({error:"Send JSON."});
 const result=rateDomain(analyzeURL(req.body?.url));
 if(!result.error)onSuccess?.(result);
 return res.status(result.error?400:200).json(result);
}
