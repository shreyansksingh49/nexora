// Run from scam_shield/frontend using Node 24+ with @playwright/test installed.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const load = require('node:module').createRequire(path.resolve('package.json'));
const {chromium, expect} = (()=>{try{return load('@playwright/test')}catch{return load('playwright/test')}})();
const base = 'http://127.0.0.1:5050';
const dir = path.resolve('test-results','nexora-'+Date.now());
fs.mkdirSync(dir,{recursive:true});
const rows = [];
const save = () => fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify(rows,null,2));
async function run(){
  const health = await fetch(base+'/ready',{signal:AbortSignal.timeout(6000)});
  assert(health.ok && (await health.json()).ready===true,'NEXORA readiness failed');
  const browser = await chromium.launch({headless:true});
  try {
    async function check(name, width, hash, fn){
      const context = await browser.newContext({viewport:{width,height:width<500?844:900},
        isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'});
      const p = await context.newPage();
      p.setDefaultTimeout(11000);
      const row={name,width,errors:[],network:[],pass:false};
      const local = url=>new URL(url).origin===base;
      p.on('pageerror',e=>row.errors.push(e.message.slice(0,300)));
      p.on('response',r=>{if(local(r.url())&&r.status()>=400)row.network.push([new URL(r.url()).pathname,r.status()])});
      p.on('requestfailed',r=>{if(local(r.url())&&r.failure()?.errorText!=='net::ERR_ABORTED')row.network.push([new URL(r.url()).pathname,r.failure()?.errorText])});
      try {
        const res=await p.goto(base+'/#'+hash,{waitUntil:'domcontentloaded',timeout:30000});
        assert(res?.ok(),'Initial page unavailable');
        await fn(p,row);
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'Horizontal overflow');
        assert(!row.errors.length && !row.network.length,'See browser errors or network in report');
        row.pass=true;
      } catch(e) {
        row.reason=e.message.slice(0,1300);
        await p.screenshot({path:path.join(dir,name+'.png'),timeout:4000,animations:'disabled'}).catch(()=>{});
      } finally {
        rows.push(row); save();
        console.log((row.pass?'PASS ':'FAIL ')+name+(row.reason?' | '+row.reason.split('\n')[0].slice(0,95):''));
        await context.close();
      }
    }
    const text=p=>p.getByPlaceholder('Paste your message here...');
    async function scan(p,row,kind,input,value){
      await input.fill(value);
      const [response]=await Promise.all([
        p.waitForResponse(r=>r.url()===base+'/api/scan/'+kind && r.request().method()==='POST',{timeout:18000}),
        p.locator('#scanner form.panel button.primary-button').click()
      ]);
      assert.equal(response.request().postDataJSON()[kind],value);
      assert.equal(response.status(),200);
      row.verdict=(await response.json()).verdict;
      assert.match(row.verdict,/^(HIGH_RISK|MEDIUM_RISK|LOW_RISK|UNCERTAIN)$/);
      const label=new RegExp(row.verdict.replace('_','[ _-]*'),'i');
      const report=row.width<769?p.locator('dialog[open]'):p.locator('body');
      await expect(report).toContainText(label,{timeout:15000});
    }
    for(const w of [1440,820,390]){
      await check('home-scanner-'+w,w,'home',async p=>{
        await p.getByRole('link',{name:/start scanning|open scanner/i}).first().click();
        await expect(text(p)).toBeVisible();
        await p.getByRole('button',{name:/try an example/i}).click();
        await expect(text(p)).toHaveValue(/\S/);
      });
    }
    for(const [name,w,msg,expected] of [
      ['otp',1440,'Your bank account will be blocked. Send your OTP immediately.','HIGH_RISK'],
      ['warning',1440,'Bank kabhi aapse password nahi maangta hai.','LOW_RISK'],
      ['mixed',390,'OTP kisi ko mat batana, lekin verification ke liye mujhe OTP bhejo.','HIGH_RISK'],
      ['hindi',390,'आपका बैंक खाता बंद हो जाएगा तुरंत ओटीपी बताइए।','HIGH_RISK']
    ]) await check(name,w,'scanner',async(p,row)=>{
      await scan(p,row,'message',text(p),msg);
      assert.equal(row.verdict,expected);
      if(w===390) await p.keyboard.press('Escape');
      await p.getByRole('link',{name:'History',exact:true}).click();
      await expect(p.getByText(/Recent scans\s*\(1\)/i).first()).toBeVisible();
    });
    await check('url-report',1440,'scanner',async(p,row)=>{
      await p.getByRole('button',{name:'URL / Link'}).click();
      const input=p.locator('form:visible input:is([type=url],[type=text],:not([type])):visible, form:visible textarea:visible').first();
      await scan(p,row,'url',input,'https://example.com/');
    });
    await check('community-form',390,'community',async p=>{
      await expect(p.locator('#community-username')).toBeVisible();
      await expect(p.locator('#community-password')).toHaveAttribute('type','password');
      await p.getByRole('button',{name:'Create Account',exact:true}).click();
      await expect(p.getByRole('button',{name:/^Login$/i})).toBeVisible();
      await p.getByRole('button',{name:'Login',exact:true}).click();
      await expect(p.getByRole('heading',{name:/welcome back/i})).toBeVisible();
    });
    await check('safety-navigation',820,'scanner',async p=>{
      await p.getByRole('link',{name:'Safety Tips'}).click();
      await expect(p).toHaveURL(/#guidance$/);
      await expect(p.getByRole('heading',{name:/Never share OTPs/i})).toBeInViewport();
    });
    await check('screenshot-ocr',1440,'scanner',async p=>{
      await expect(text(p)).toBeVisible();
      const png=await p.evaluate(()=>{
        const c=document.createElement('canvas');c.width=1000;c.height=200;
        const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,1000,200);
        g.fillStyle='black';g.font='54px Arial';g.fillText('Never share your OTP',60,115);
        return c.toDataURL().split(',')[1];
      });
      const [chooser]=await Promise.all([p.waitForEvent('filechooser'),p.getByRole('button',{name:/upload screenshot/i}).click()]);
      await chooser.setFiles({name:'sample.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
      const use=p.getByRole('button',{name:/use (the |extracted )?text|insert text|extract text|start ocr/i}).first();
      await expect.poll(async()=>await use.isVisible() || /never\s+share/i.test(await text(p).inputValue()),{timeout:45000}).toBe(true);
      if(await use.isVisible())await use.click();
      await expect(text(p)).toHaveValue(/never\s+share\s+your\s+otp/i,{timeout:30000});
    });
  } finally {await browser.close()}
  console.log('Passed '+rows.filter(r=>r.pass).length+'/'+rows.length);
  if(rows.some(r=>!r.pass))process.exitCode=1;
}
run().catch(e=>{rows.push({setupError:e.message});save();console.error(e.message);process.exitCode=1})
.finally(()=>console.log('Report: '+path.join(dir,'summary.json')));
