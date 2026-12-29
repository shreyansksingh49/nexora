// Run from frontend. Disposable Docker database, two independent browser sessions.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const {randomBytes, randomInt} = require('node:crypto');
const {execFileSync} = require('node:child_process');
const {chromium,expect} = require('node:module').createRequire(path.resolve('package.json'))('playwright/test');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
const tag = randomBytes(5).toString('hex'), port=randomInt(18000,29000);
const base='http://127.0.0.1:'+port, api=base+'/api/reputation/';
const dir=path.resolve('test-results','family-'+tag);
fs.mkdirSync(dir,{recursive:true});
const results=[], report=path.join(dir,'summary.json');
const save=()=>fs.writeFileSync(report,JSON.stringify(results,null,2));
const docker=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:45000,stdio:['ignore','pipe','pipe']}).trim();
const button=(p,name)=>p.getByRole('button',{name,exact:true});
const family=p=>p.locator('.nx-family');
const sender='qa'+tag, receiver='qb'+tag;
let browser,id,step='Setup',current;
const begin=(name,p)=>{step=name;current=p};
const pass=()=>{results.push({test:step,pass:true});save();console.log('PASS '+step)};
async function action(p,url,click,status=200,method='POST'){
  const [response]=await Promise.all([
    p.waitForResponse(r=>r.url()===url && r.request().method()===method,{timeout:18000}),click()
  ]);
  assert.equal(response.status(),status,new URL(url).pathname+' HTTP '+response.status());
  return response.json();
}
async function account(name,label){
  const ctx=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block',viewport:{width:1366,height:900}});
  const p=await ctx.newPage();p.setDefaultTimeout(14000);
  begin(label+' registration',p);
  await p.goto(base+'/#community',{waitUntil:'domcontentloaded'});
  const pw='Qa!4'+randomBytes(16).toString('hex');
  const user=p.locator('#community-username');
  const submit=p.locator('form').filter({has:user}).locator('button.primary-button');
  const fill=async()=>{await user.fill(name);await p.locator('#community-password').fill(pw)};
  await button(p,'Create Account').click();await fill();
  await action(p,api+'register',()=>submit.click(),201);
  await expect(p.locator('.community-notice')).toContainText('Account created');pass();
  begin(label+' login',p);await fill();
  await action(p,api+'login',()=>submit.click());
  await expect(button(p,'Logout')).toBeVisible();
  await expect(family(p)).toContainText('No recent alerts.',{timeout:12000});pass();
  return p;
}
async function refresh(p){
  const data=await action(p,api+'family',()=>button(family(p),'Refresh').click(),200,'GET');
  assert(Array.isArray(data.events));return data;
}
async function scan(p,msg,verdict){
  await p.getByRole('link',{name:'Scanner',exact:true}).click();
  await p.getByLabel('Suspicious message',{exact:true}).fill(msg);
  const result=await action(p,base+'/api/scan/message',()=>p.locator('#scanner form.panel button.primary-button').click());
  assert.equal(result.verdict,verdict);
  await expect(p.locator('#scanner form.panel button.primary-button')).toBeEnabled({timeout:15000});
  await p.getByRole('link',{name:'Community',exact:true}).click();
  await expect(button(p,'Logout')).toBeVisible();
}
async function run(){
  begin('Isolated Docker startup');
  id=docker('run','--pull=never','--rm','-d','--init','--name','nexora-qa-'+tag,
    '-p','127.0.0.1:'+port+':5000','--tmpfs','/app/backend/data/private:rw,nosuid,nodev,size=96m',
    '-e','NEXORA_ORIGINS='+base,'-e','RESEND_API_KEY=','-e','FAMILY_FROM=','-e','RECOVERY_FROM=',
    '--entrypoint','bash','nexora:5.3-local','-ec',
    'export REPORT_FINGERPRINT_SECRET=$(python -c "import secrets; print(secrets.token_hex(32))"); exec bash /app/start.sh');
  assert.match(id,/^[a-f0-9]{64}$/);
  let ready=false;
  for(let i=0;i<45;i++){
    try{const r=await fetch(base+'/ready',{signal:AbortSignal.timeout(1500)});
      if(r.ok && (await r.json()).ready===true){ready=true;break}}catch{}
    await sleep(1000);
  }
  assert(ready,'Test container did not become ready');pass();
  begin('Chromium launch');browser=await chromium.launch();
  const a=await account(sender,'Sender'), b=await account(receiver,'Recipient');
  begin('Synthetic UPI lookup',a);
  await button(a,'Check UPI ID').click();
  await a.locator('#community-upi').fill('test'+tag+'@upi');
  const lookup=await action(a,api+'lookup',()=>a.getByRole('button',{name:/^Check Reputation/i}).click());
  assert.equal(lookup.status,'NO_REVIEWED_REPORTS');
  await expect(a.locator('.community-result h3')).toHaveText('No reviewed reports');pass();
  begin('Invite and accept',a);
  await family(a).getByPlaceholder('NEXORA username').fill(receiver);
  await action(a,api+'family/invite',()=>button(family(a),'Invite').click());
  current=b;await refresh(b);
  await action(b,api+'family/change',()=>button(family(b),'Accept').click());
  await expect(family(b)).toContainText('Paused');pass();
  begin('Enable alerts',a);await refresh(a);
  await action(a,api+'family/change',()=>button(family(a),'Enable alerts').click());
  await expect(button(family(a),'Pause')).toBeVisible();pass();
  begin('Low risk creates no alert',a);
  await scan(a,'Kal college mein project meeting hai.','LOW_RISK');
  assert.equal((await refresh(b)).events.length,0);pass();
  begin('High risk creates one private in-app alert',a);
  const msg='Your bank account will be blocked. Send your OTP immediately.';
  await scan(a,msg,'HIGH_RISK');current=b;
  const state=await refresh(b);assert.equal(state.events.length,1);
  assert.equal(state.events[0].username,sender);assert([false,0].includes(state.events[0].outgoing),'Expected incoming alert');
  assert(!JSON.stringify(state).includes(msg),'Raw message in recipient response');
  await expect(family(b)).toContainText(/From\s+qa[a-f0-9]+\s*·\s*High risk/i);
  await expect(family(b)).not.toContainText(msg);pass();
  begin('Pause and remove test connection',a);await refresh(a);
  await action(a,api+'family/change',()=>button(family(a),'Pause').click());
  await expect(button(family(a),'Enable alerts')).toBeVisible();
  a.once('dialog',d=>d.message().startsWith('Remove this connection')?d.accept():d.dismiss());
  await action(a,api+'family/change',()=>button(family(a),'Remove').click());
  const after=await refresh(b);assert.equal(after.links.length,0);assert.equal(after.events.length,0);pass();
  for(const [p,label] of [[a,'Sender'],[b,'Recipient']]){
    begin(label+' logout',p);
    await action(p,api+'logout',()=>button(p,'Logout').click());
    await expect(p.locator('#community-username')).toBeVisible();pass();
  }
}
run().catch(async e=>{
  process.exitCode=1;
  const reason=String(e.stderr||e.message).replace(/\x1b\[[0-9;]*m/g,'').replace(/Qa!4[a-f0-9]{32}/g,'[hidden]').slice(0,1000);
  results.push({test:step,pass:false,reason});console.log('FAIL '+step+' | '+reason.split('\n')[0]);
  if(current) await current.screenshot({path:path.join(dir,'failure.png'),timeout:3500,mask:[current.locator('input[type=password]')]}).catch(()=>{});
}).finally(async()=>{
  if(browser)await browser.close().catch(()=>{});
  if(id && /^[a-f0-9]{64}$/.test(id)){
    try{docker('stop','-t','5',id)}catch{
      try{if(docker('ps','-aq','--filter','id='+id))throw Error()}catch{
        console.log('Check temporary container nexora-qa-'+tag);process.exitCode=1;
        results.push({test:'Cleanup',pass:false,container:'nexora-qa-'+tag});
      }
    }
  }
  save();console.log('Passed '+results.filter(r=>r.pass).length+'/13. '+(process.exitCode?'Stopped early or cleanup failed.':'Complete.'));
  console.log('Report: '+report);
});
