
'use strict';
// Playwright と Chromium を利用。配信先は 127.0.0.1 の一時ポートだけ。
let chromium;
try {
  ({chromium}=require('playwright'));
} catch(error) {
  if (error.code!=='MODULE_NOT_FOUND' || !process.env.NODE_TEST_CONTEXT) throw error;
  require('node:test').skip('画面検証には別途 Playwright と Chromium が必要です',()=>{});
}
const {readFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const path=require('node:path');
const http=require('node:http');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const target='20261231ダイス作戦ノート.html';
const output=process.argv[2];
const server=http.createServer((req,res)=>{
  const file=decodeURIComponent(req.url.split('?')[0]).replace(/^\/games\//,'')||'index.html';
  if(file!=='index.html'&&file!==target&&!/^assets\/[a-z.]+$/.test(file)){res.writeHead(404).end();return}
  const type={'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.html':'text/html'}[path.extname(file)];
  try{const data=readFileSync(path.join(root,file));res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});res.end(data)}
  catch{res.writeHead(404).end()}
});
async function run(){
  const browser=await chromium.launch({headless:true});
  const errors=[];
  try{
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
    const url=`http://127.0.0.1:${server.address().port}/games/`;
    async function page(width,height,seed=22) {
      const p=await browser.newPage({viewport:{width,height},hasTouch:true,locale:'ja-JP',isMobile:width<=1024});
      p.setDefaultTimeout(6500);
      p.on('pageerror',e=>errors.push(e.message));
      await p.route('**/*',route=>{
        const u=route.request().url();
        if(u.startsWith(url)||u.startsWith('file:'))return route.continue();
        if(/^https:\/\/pokeapi\.co\/api\/v2\/pokemon-species\/\d+\/$/.test(u))return route.abort();
        if(!u.endsWith('/favicon.ico'))errors.push('外部通信 '+u);
        return route.abort();
      });
      await p.addInitScript(seed=>{
        let n=seed;
        Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
      },seed);
      return p;
    }
    const button=(p,act,k)=>p.locator(`[data-act="${act}"]${k===undefined?'':`[data-key="${k}"]`}`).first();
    const tap=(p,act,k)=>button(p,act,k).tap();
    async function checkWidth(p,step) {
      const sizes=await p.evaluate(()=>[document.documentElement.scrollWidth,innerWidth,
        ...Array.from(document.querySelectorAll('dialog[open] .scroll')).map(e=>e.scrollWidth-e.clientWidth)]);
      assert.ok(sizes[0]<=sizes[1]+1 && sizes.slice(2).every(n=>n<2),step+JSON.stringify(sizes));
    }
    const snap=async(p,what,fullPage=true)=>{
      await checkWidth(p,what);
      if(output)await p.screenshot({path:path.join(output,'20261231'+what+'.png'),fullPage});
    };
    async function home(p,save) {
      await p.goto(url);
      assert.equal(await p.locator('.game-card').count(),20);
      await p.locator('[data-category="board"]').tap();
      assert.equal(await p.locator('.game-card').count(),6);
      await p.locator('#search').fill('ぷらころ');
      assert.equal(await p.locator('.game-card').count(),1);
      await p.locator('[data-favorite="dicebook"]').tap();
      assert.equal(await p.locator('#favorite-count').textContent(),'1');
      if(save){await p.locator('#game-grid').scrollIntoViewIfNeeded();await snap(p,'ホーム検索',false)}
      assert.equal(await p.locator('.game-title').textContent(),'モンスターダイスバトル');
      assert.match(await p.locator('.card-description').textContent(),/ワザを選んでダイスをふろう/);
      await p.locator('.game-title').tap();
      await button(p,'start').waitFor();
      assert.equal(decodeURIComponent(p.url()),url+target);
      assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('original-games:recent'))[0]),'dicebook');
      assert.equal(await p.title(),'モンスターダイスバトル');
      assert.equal(await p.locator('.brand h1').textContent(),'モンスターダイスバトル');
      assert.equal(await p.locator('.headline h2').textContent(),'バトルのじゅんび');
      assert.equal(await p.locator('.sky svg.pilot').count(),2);
      assert.equal(await p.locator('[data-key="direction"], [data-key="digital"],.pages').count(),0);
      assert.doesNotMatch(await p.locator('body').innerText(),/出目パズル|簡易版/);
      assert.equal(await p.locator('.pilot').count(),2);
    }
    async function compareResult(name,width,height) {
      const p=await page(width,height);
      await home(p,false);
      await tap(p,'help');await tap(p,'page','physical');
      await tap(p,'math','0');
      assert.match(await p.locator('[data-input=mathmove] option:checked').textContent(),/かじる/);
      assert.match(await p.locator('[data-input=mathmove] option:disabled').textContent(),/エレキラッシュ/);
      await tap(p,'mathcount','2');
      await tap(p,'mathomit','0');
      await tap(p,'mathroll');
      assert.equal(await p.locator('.tray .pip').count(),2);
      await tap(p,'mathmode','input');
      await p.locator('[data-input=hpcalc][data-key=target]').selectOption('40');
      await tap(p,'mathface','0.雷');
      await tap(p,'mathface','1.雷');
      assert.deepEqual(await p.locator('.mathrows strong').allTextContents(),['40','10','40','10','10','10']);
      await p.locator('.calcResult').scrollIntoViewIfNeeded();
      await snap(p,name+'試算',false);
      await tap(p,'mathface','0.水');
      await tap(p,'mathface','1.悪');
      assert.match(await p.locator('.calcResult').textContent(),/足りません/);
      await p.locator('[data-input=mathmove]').selectOption('3');
      assert.equal(await p.locator('[data-act=mathface][aria-pressed=true]').count(),0);
      await tap(p,'close');
      await tap(p,'first','0');
      await tap(p,'start');
      await p.locator('[data-act=entry]').filter({hasText:'かじる'}).tap();
      await p.locator('#memo').fill('控え');
      await tap(p,'mathbook');
      assert.equal(await p.locator('.manualrow').count(),2);
      assert.equal(await button(p,'mathroll').count(),0);
      await tap(p,'mathreturn');
      assert.equal(await p.locator('#memo').inputValue(),'控え');
      assert.ok(await button(p,'log').isDisabled());
      await tap(p,'result','失敗');
      await tap(p,'log');
      await p.locator('[data-act=entry]:enabled').first().tap();
      await tap(p,'result','成功');await tap(p,'log');
      assert.ok(await p.locator('[data-act=entry]').filter({hasText:'かじる'}).isDisabled());
      await p.locator('[data-act=entry]').filter({hasText:'アイアンテール'}).tap();
      await tap(p,'mathbook');
      assert.equal(await p.locator('.manualrow').count(),3);
      await p.keyboard.press('Escape');
      assert.equal(await button(p,'log').count(),1);
      console.log(name,'準備での6方向・エネ不足と実物記録の2個・3個・失敗後の連続使用制限 OK');
      await p.close();
    }

    async function soundRound(name,kind) {
      const p=await page(kind==='cpu'?1280:390,kind==='cpu'?850:844,kind==='cpu'?9:37);
      await p.addInitScript(()=>{
        // 実際にマスター出力へつながる枝を並列で監視。音声データは送信しない。
        const Original=window.AudioContext, alive=new Set();
        const counts={contexts:0,loops:0,peaks:0,rolls:0,end:0,hits:0};
        let tap;
        window.AudioContext=class extends Original{constructor(...args){super(...args);counts.contexts++}};
        const connect=AudioNode.prototype.connect;
        AudioNode.prototype.connect=function(to,...args) {
          if(to===this.context.destination){
            tap=this.context.createAnalyser();tap.fftSize=2048;
            connect.call(this,tap);
          }
          return connect.call(this,to,...args);
        };
        const prot=AudioBufferSourceNode.prototype;
        const start=prot.start,stop=prot.stop;
        const clear=node=>{if(node.loop)alive.delete(node);counts.loops=alive.size};
        prot.start=function(...args){
          if(this.loop){
            alive.add(this);counts.loops=alive.size;
            counts.peaks=Math.max(counts.peaks,alive.size);
          }else if(this.buffer.duration>1)counts.end++;
          else if(this.buffer.getChannelData(0).some((n,i)=>i>6600&&Math.abs(n)>.001))counts.rolls++;
          else counts.hits++;
          this.addEventListener('ended',()=>clear(this));
          return start.apply(this,args);
        };
        prot.stop=function(...args){clear(this);return stop.apply(this,args)};
        window.probe=()=>{
          let rms=0;
          if(tap){
            const values=new Float32Array(tap.fftSize);tap.getFloatTimeDomainData(values);
            rms=Math.sqrt(values.reduce((sum,v)=>sum+v*v,0)/values.length);
          }
          return {...counts,rms};
        };
      });
      const levels=()=>p.evaluate(()=>window.probe());
      await home(p,false);
      await p.emulateMedia({reducedMotion:'reduce'});
      if(kind==='pair')await tap(p,'mode','pair');
      await tap(p,'first',0);
      assert.equal((await levels()).contexts,0);
      await tap(p,'sound');
      assert.equal((await levels()).contexts,0);
      await tap(p,'volumeOn','yes');
      await p.locator('#loudness').focus();await p.keyboard.press('ArrowLeft');
      assert.equal(await p.locator('.volumecontrol output').textContent(),'39%');
      await snap(p,name+'音量',false);
      await tap(p,'close');await tap(p,'start');
      await p.waitForFunction(()=>window.probe().rms>.002);
      const initial=await levels();
      assert.equal(initial.loops,1);
      await tap(p,'sound');
      await p.locator('[data-input=bgm]').uncheck();
      assert.equal((await levels()).loops,0);
      await p.locator('[data-input=bgm]').check();
      assert.equal((await levels()).loops,1);
      await p.locator('[data-input=effects]').uncheck();await p.locator('[data-input=effects]').check();
      await tap(p,'volumeOn','no');
      assert.equal((await levels()).loops,0);
      await tap(p,'volumeOn','yes');await tap(p,'close');
      assert.equal((await levels()).contexts,1);
      await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});
      assert.equal((await levels()).loops,0);
      await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});
      await p.waitForFunction(()=>window.probe().rms>.001&&window.probe().loops===1);
      await tap(p,'sound');
      await p.locator('#loudness').focus();await p.keyboard.press('Home');
      await p.waitForFunction(()=>window.probe().rms===0&&window.probe().loops===0);
      await p.keyboard.press('End');await p.waitForFunction(()=>window.probe().rms>.007);
      await tap(p,'close');
      await battleFinish(p);
      const end=await p.locator('.victory').textContent();
      assert.match(end,/勝ち|かち/);
      await p.waitForFunction(()=>window.probe().end===1&&window.probe().rms>.001);
      await p.waitForTimeout(470);
      await p.waitForFunction(()=>window.probe().rms>.001);
      const stats=await levels();
      assert.equal(stats.loops,0);assert.equal(stats.peaks,1);
      assert.equal(stats.contexts,1);assert.ok(stats.rolls&&stats.hits);
      await p.waitForFunction(()=>window.probe().rms===0);
      await tap(p,'duelagain');assert.equal((await levels()).loops,1);
      await tap(p,'duelexit');await tap(p,'confirm');
      await p.waitForFunction(()=>window.probe().rms===0&&window.probe().loops===0);
      assert.equal((await levels()).peaks,1);
      console.log(name,end,'BGM出力実効値',initial.rms.toFixed(4),'単一ループ・効果音・勝敗・復帰・停止 OK');
      await p.close();
    }
    async function seeOutcome(p,prefix='') {
      let count=0;
      for(;;) {
        const step=p.locator('.answer,[data-act=duelextra]').first();
        await step.waitFor({timeout:10000});
        if(await p.locator('.answer').count())return;
        if(++count>64)throw Error('連続上限');
        if(prefix&&count===1)await snap(p,prefix+'追加待ち');
        await tap(p,'duelextra');
      }
    }
    async function rackData(p) {
      const faces=await p.locator('.dock .six').evaluateAll(sets=>sets.map(el=>[...el.querySelectorAll('.sixicons .pip')].map(x=>x.dataset.face)));
      assert.deepEqual(faces.map(d=>d.length),[6,6,6]);
      return faces;
    }
    async function prepareCards(prefix,kind) {
      const p=await page(390,844,12);
      await p.emulateMedia({reducedMotion:'reduce'});
      await home(p,false);await tap(p,'mode',kind);await tap(p,'first',0);
      const names=()=>p.locator('.lineup .grow b').allTextContents();
      const hand=()=>p.locator('.matchview .power .grow b').allTextContents();
      const picks=[];
      for(const seat of [0,1]){
        await tap(p,'seat',seat);
        const original=await names();
        assert.equal(original.length,4);assert.equal(new Set(original).size,4);
        assert.match(await p.locator('.packtip').textContent(),/おすすめ 4枚/);
        await tap(p,'handinfo');await p.locator('.peek .effects').waitFor();await tap(p,'close');
        await tap(p,'changeone');
        assert.equal(await p.locator('.allmoves [data-act=swaphand]:disabled').count(),4);
        assert.equal(await p.locator('.allmoves .power').count(),7);
        await snap(p,prefix+seat+'候補',false);
        await tap(p,'candidateinfo');await p.locator('.peek').waitFor();
        await snap(p,prefix+seat+'候補の効果',false);
        await p.locator('dialog[open] [data-act=swaphand]').first().tap();
        const newer=await names();assert.equal(new Set(newer).size,4);
        assert.notEqual(original[0],newer[0]);assert.deepEqual(original.slice(1),newer.slice(1));
        await tap(p,'restoreRec');assert.deepEqual(await names(),original);
        await tap(p,'changeone');await p.locator('dialog[open] [data-act=swaphand]:enabled').first().tap();
        picks.push(await names());assert.deepEqual(picks[seat],newer);
      }
      const teamB=await rackData(p);
      await tap(p,'seat',0);const teamA=await rackData(p);
      await tap(p,'start');assert.deepEqual(await hand(),picks[0]);
      assert.deepEqual(await rackData(p),teamA);
      await tap(p,'duelrack');assert.deepEqual(await rackData(p),teamB);
      await tap(p,'duelrack');assert.deepEqual(await rackData(p),teamA);
      await tap(p,'duelmove',1);await tap(p,'duelroll');await seeOutcome(p);
      await tap(p,'duelnext');
      if(kind==='pair')assert.deepEqual(await hand(),picks[1]);
      else {const text=await p.locator(".lockedin").textContent();assert.ok(picks[1].some(n=>text.includes(n)))}
      await tap(p,'teamsheet');
      const cards=await p.locator('dialog[open] .move-summary b').allTextContents();
      assert.deepEqual(cards,picks.flat());
      await p.close();console.log(prefix,'準備・両側4枚・交換・おすすめ復帰・対戦反映 OK');
    }
    async function battleFinish(p) {
      for(let i=0;i<360;i++){
        const handle=p.locator('[data-act=duelauto], [data-act=duelextra], [data-act=duelcpu], [data-act=duelagain], [data-act=duelnext], [data-act=duelredirect], [data-act=duelapply], [data-act=duelhold], [data-act=duelroll]:enabled').first();
        await handle.waitFor({timeout:17000});
        const action=await handle.getAttribute('data-act');
        if(action==='duelagain')break;
        if(action==='duelauto'){
          await tap(p,'duelauto');
          assert.equal(await p.locator('[data-act=duelmove]').count(),4);
          await tap(p,'duelroll');
          assert.equal(await button(p,'duelroll').count(),0);
        }else if(action==='duelredirect'){
          for(let j=0;j<3&&await button(p,action).isDisabled();j++)await tap(p,'dueltarget',j);
          await tap(p,action);
        }else await tap(p,action);
      }
      await button(p,'duelagain').waitFor({timeout:12000});
    }
    async function mainRound(name,width,height,kind,seed,special=false) {
      const p=await page(width,height,seed);
      await home(p,name==='PCバトル');
      await tap(p,'mode',kind);await tap(p,'first',0);
      if(special){await tap(p,'special');await tap(p,'sampleteam',0)}
      else await p.locator('[data-input=product]').nth(1).selectOption('S03');
      assert.equal(await p.locator('.pilot').count(),2);
      assert.equal(await p.locator('[data-input=product]').first().locator('option').count(),23);
      await snap(p,name+'ステージ');
      await tap(p,'start');
      await snap(p,name+'技選択');
      const rack=await rackData(p);
      const used=await p.locator('.rack .six[data-uses="1"]').evaluateAll(ds=>ds.map(x=>Number(x.dataset.die)));
      assert.equal(used.length,2);assert.equal(await p.locator('.six.omitted[data-uses="0"]').count(),1);
      assert.ok(await button(p,'duelroll').isDisabled());
      assert.equal(await p.locator('[data-act=duelmove] .effects').count(),4);
      assert.equal(await p.locator('[data-act=duelmove] .cost svg').count()>=4,true);
      assert.ok(await p.locator('[data-act=duelmove] .headingicon').count()>0);
      assert.equal(await p.locator('.pip').evaluateAll(nodes=>nodes.every(n=>n.textContent===''&&n.querySelector('svg path')&&n.getAttribute('aria-label'))),true);
      await tap(p,'duelmove',1);
      assert.equal(await button(p,'duelmove',1).getAttribute('aria-pressed'),'true');
      assert.ok(await button(p,'duelroll').isEnabled());
      await tap(p,'duelinfo',0);await p.locator('.peek').waitFor();await snap(p,name+'効果',false);await tap(p,'close');
      assert.equal(await button(p,'duelmove',1).getAttribute('aria-pressed'),'true');
      await tap(p,'duelauto');await tap(p,'duelmove',1);await tap(p,'duelmove',0);
      assert.equal(await button(p,'duelmove',0).getAttribute('aria-pressed'),'true');
      assert.equal(await button(p,'duelmove',1).getAttribute('aria-pressed'),'false');
      assert.equal(await p.locator('[data-act=duelmove]').count(),4);
      assert.equal(await p.locator('#throwfield').count(),0);
      assert.equal(await p.locator('.event').count(),0);
      await snap(p,name+'選び直し');
      const rect=await button(p,'duelroll').boundingBox();
      assert.ok(rect.y+rect.height<=height+1,name+' 振るボタン '+JSON.stringify(rect));
      assert.equal(await p.locator('.power[aria-pressed=true] .grow b').textContent(),special?'エレキラッシュ':'かじる');
      // 同じボタンを続けて押しても、同じ番に2回振らない。
      await button(p,'duelroll').evaluate(b=>{
        b.click();b.click();
        const c=document.querySelector('#throwfield');
        new MutationObserver(()=>{if(c.dataset.showing)window.faceProof=[c.dataset.faces,c.dataset.showing]}).observe(c,{attributes:true});
      });
      await p.locator('#throwfield').waitFor();
      assert.equal(await button(p,'duelmove').count()+await button(p,'duelroll').count(),0);
      await p.waitForTimeout(390);await snap(p,name+'投げる',false);
      await p.waitForFunction(()=>window.faceProof?.length===2);
      const data=await p.evaluate(()=>window.faceProof);
      assert.equal(data[0],data[1]);assert.equal(data[0].split(',').length,3);
      await seeOutcome(p,name);
      await p.waitForTimeout(1900);
      assert.equal(await p.locator('.event').count(),1);
      assert.equal((await p.locator('.impact strong').textContent()).trim().split('　').at(-1),special?'エレキラッシュ':'かじる');
      const shown=await p.locator('.answer .receipt .facebar .pip').evaluateAll(els=>els.map(x=>x.dataset.face));
      assert.deepEqual(shown,data[0].split(',').slice(0,-1));
      assert.ok(shown.every((v,k)=>rack[used[k]].includes(v)));
      const pos='立逆仰伏左右'.indexOf(data[0].split(',').at(-1));
      assert.equal(await p.locator('.answer .receipt .facebar .headingicon').getAttribute('aria-label'),['たつ','さかさ','あおむけ','うつぶせ','ひだり','みぎ'][pos]);
      await snap(p,name+'判定');
      await tap(p,'duelnext');
      if(kind==='cpu'){
        await p.waitForTimeout(1700);
        await p.locator('[data-phase=locked] .robot').waitFor();
        assert.equal(await button(p,'duelroll').count(),0);
        assert.equal(await p.locator('.lockedin .effects').count(),1);
        const declared=await p.locator('.lockedin h2').evaluate(n=>n.firstChild.textContent.trim());
        await snap(p,name+'CPU宣言');
        await tap(p,'duelcpu');await seeOutcome(p);
        await p.waitForTimeout(1800);
        assert.equal(await p.locator('.event').count(),2);
        assert.ok((await p.locator('.impact strong').textContent()).includes(declared));
        await snap(p,name+'CPU結果');
      }
      await p.emulateMedia({reducedMotion:'reduce'});
      await battleFinish(p);
      const end=await p.locator('.victory').textContent();
      const hp=(await p.locator('.health').allTextContents()).map(Number);
      const turns=await p.locator('.event').count();
      assert.match(end,/かち/);assert.ok(hp.includes(0));assert.ok(turns>=2);
      console.log(name,end,turns,'手',hp,'上面一致',data[0]);
      assert.equal(await p.locator('.sky .win').count(),1);
      assert.equal(await p.locator('.sky .lose').count(),1);
      assert.equal(await p.locator('.sky .cup').count(),1);
      assert.equal(await p.locator('.sky .win .eyesGlad:visible').count(),2);
      assert.equal(await p.locator('.sky .lose .eyesLow:visible').count(),2);
      await snap(p,name+'勝敗');
      await tap(p,'duelreport');
      assert.equal(await p.locator('.recap li').count(),turns);
      assert.equal(await p.locator('.recapcards section').count(),2);
      await snap(p,name+'ふりかえり',false);
      await tap(p,'close');
      assert.equal(await p.locator('.victory').textContent(),end);
      await tap(p,'duelagain');
      assert.deepEqual(await p.locator('.health').allTextContents(),['120','120']);
      assert.equal(await p.locator('.event').count(),0);
      await p.emulateMedia({reducedMotion:'no-preference'});
      await tap(p,'duelauto');await tap(p,'duelroll');
      await tap(p,'duelexit');await tap(p,'confirm');
      await p.waitForTimeout(600);
      assert.equal(await p.locator('.event, #throwfield, .matchview').count(),0);
      await p.close();
    }
    async function mainManual(prefix) {
      const p=await page(390,844,13);
      await home(p,false);await tap(p,'mode','pair');await tap(p,'first',0);
      await p.locator('[data-input=product]').nth(1).selectOption('S03');
      await p.locator('[data-input=byHand]').check();await tap(p,'start');
      const move=name=>p.locator('[data-act=duelmove]').filter({hasText:name});
      const input=async(faces,pose)=>{
        if(await p.locator('[data-phase=choose]').count())await tap(p,'duelroll');
        assert.ok(await button(p,'duelroll').isDisabled());
        for(const [i,face] of faces.entries())await tap(p,'duelface',i+'.'+face);
        await tap(p,'duelpose',pose);await tap(p,'duelroll');
      };
      const result=()=>seeOutcome(p,prefix);
      const next=async()=>{await result();await tap(p,'duelnext')};
      await move('10まんボルト').tap();await tap(p,'dueldie',2);
      await input(['鋼','水'],0);await result();
      assert.deepEqual(await p.locator('.health').allTextContents(),['120','120']);
      assert.match(await p.locator('.impact').textContent(),/エネがたりない/);
      assert.equal(await button(p,'duelmove').count(),0);
      await snap(p,prefix+'不発');
      await next();await move('みずでっぽう').tap();await input(['水','草','雷'],0);await result();
      assert.deepEqual(await p.locator('.health').allTextContents(),['90','120']);
      await next();await move('10まんボルト').waitFor();assert.ok(await move('10まんボルト').isDisabled());
      assert.match(await move('10まんボルト').textContent(),/前の番に使った/);
      await move('かじる').tap();await input(['鋼','雷','雷'],0);await result();
      assert.deepEqual(await p.locator('.health').allTextContents(),['90','60']);
      await snap(p,prefix+'弱点成功');
      await tap(p,'duelexit');await tap(p,'confirm');
      await p.emulateMedia({reducedMotion:'reduce'});
      const load=async(i,first=0)=>{
        await tap(p,'special');await tap(p,'sampleteam',i);await tap(p,'first',first);await tap(p,'start');
      };
      const reset=async()=>{await tap(p,'duelexit');if(await button(p,'confirm').count())await tap(p,'confirm')};
      await load(0,1);
      await move('ジュエルフラッシュ').tap();await input(['悪悪','悪悪'],0);
      await next();await move('エレキラッシュ').tap();await input(['雷雷','雷雷','雷雷'],0);
      await tap(p,'dueltarget',0);assert.ok(await button(p,'duelredirect').isDisabled());
      await tap(p,'dueltarget',1);await snap(p,prefix+'相手の出目');await tap(p,'duelredirect');await result();
      await p.locator('.event').first().waitFor({state:'attached'});
      assert.match(await p.locator('.event').first().textContent(),/エレキラッシュ.*振り直し.*回命中/s);
      await reset();
      await load(4);await move('へんげぎり').tap();await tap(p,'dueldie',0);await input(['水水','水水'],0);
      await tap(p,'duelchip',0);await p.locator('[data-input=changechip][data-key="2"]').selectOption('水');
      await tap(p,'duelapply');await result();
      assert.match(await p.locator('.event').first().textContent(),/1番のチップ交換/);
      assert.equal((await rackData(p))[0][2],'水');await snap(p,prefix+'チップ交換後');
      assert.deepEqual(await p.locator('.event').first().locator('small .pip').evaluateAll(xs=>xs.map(x=>x.dataset.face)),['超','水']);await reset();
      await load(5);await move('そそのかす').tap();await input(['悪悪','悪悪'],0);
      await p.locator('#lockcard').selectOption('0');await tap(p,'duelapply');
      await next();await p.locator('[data-phase=locked]').waitFor();
      assert.match(await p.locator('.lockedin').textContent(),/リフレクション/);
      await input(['超超','超超','超超'],0);await result();
      assert.deepEqual(await p.locator('.health').allTextContents(),['60','80']);
      await reset();
      await load(3);await move('チャンスタックル').tap();await input(['空空','空空'],0);
      await next();await move('ふわふわひこう').tap();await input(['空空','空空','空空'],0);
      await next();await move('ひらてうち').tap();await input(['空空','空空','空空'],4);
      await tap(p,'duelretry');await tap(p,'duelretry');await result();
      assert.match(await p.locator('.event').first().textContent(),/向きの振り直し/);
      await reset();await load(2);
      await move('ヒートアップ').tap();await input(['炎炎','炎炎'],0);
      await next();await move('くさむすび').tap();await input(['草草','草草','草草'],0);
      await p.locator('#lockcard').selectOption('1');await tap(p,'duelapply');
      await result();
      assert.match(await p.locator('.side0 .tags').first().innerText(),/ふうじ/);
      await tap(p,'duelstatus',0);await p.locator('dialog[open] .reader').waitFor();
      assert.match(await p.locator('dialog[open]').textContent(),/ひのこ/);
      await snap(p,prefix+'効果の期限',false);await tap(p,'close');
      await next();await move('ひのこ').waitFor();
      assert.ok(await move('ひのこ').isDisabled());
      assert.match(await move('ひのこ').textContent(),/相手にふうじられた/);
      assert.match(await move('ヒートアップ').textContent(),/前の番に使った/);
      await snap(p,prefix+'休みと封じ');
      const counts=await p.locator('.rack .six').evaluateAll(ds=>ds.map(d=>Number(d.dataset.uses)));
      assert.equal(counts.reduce((a,b)=>a+b),5);
      assert.equal(await p.locator('.six.repeated').count(),counts.filter(c=>c>1).length);
      await tap(p,'duelauto');await tap(p,'duelroll');
      assert.equal(await p.locator('.manualrow').count(),5);
      await reset();await tap(p,'mode','cpu');
      await tap(p,'special');await tap(p,'sampleteam',0);
      await p.locator('[data-input=product]').first().selectOption('T02c');
      await tap(p,'first',0);await tap(p,'start');
      await move('ほりかえす').tap();await input(['悪悪','悪悪'],0);
      await next();await tap(p,'duelcpu');await p.locator('.redirect').waitFor();
      assert.match(await p.locator('.redirect').textContent(),/1P が選ぶ/);
      await tap(p,'dueltarget',0);await tap(p,'duelredirect');await result();
      assert.match(await p.locator('.event').first().textContent(),/振り直し/);
      await p.close();
      console.log(prefix,'封印・個数増加・CPUの出目の指定・先に宣言・エネ不足・交代・使用済み・成功と弱点・相手の2個・連続・チップ・反射・方向の再抽選 OK');
    }
    async function physical() {
      const p=await page(820,1180);
      await home(p,false);
      await tap(p,'help');await tap(p,'page','physical');
      for(const kind of ['pair','cpu']) {
        await tap(p,'mode',kind);
        await tap(p,'first','0');await tap(p,'start');
        for(let i=0;i<5;i++) {
          if(i===1) {
            await tap(p,'conditions');
            await p.selectOption('#diecount','4');
            await p.selectOption('#guard',{label:'20'});
            await p.locator('[name="skip"]').nth(2).check();
            await tap(p,'applyEffects');
            assert.ok(await button(p,'entry',2).isDisabled());
            if(kind==='cpu') await snap(p,'実物ノート');
          }
          await p.locator(kind==='cpu'&&i%2?'.favored':'[data-act=entry]:enabled').first().tap();
          await tap(p,'result',i===3?'失敗':'成功');
          if(i===0)await p.locator('#memo').fill('<b>安全なメモ</b>');
          await p.locator('[data-input=hp]').nth(1).selectOption({label:String([80,80,40,40,0][i])});
          await tap(p,'log');
        }
        assert.match(await p.locator('.done h2').textContent(),/1P の勝ち/);
        assert.equal(await p.locator('.logrow small b').count(),0);
        await tap(p,'undo');
        assert.equal(await p.locator('.logrow').count(),4);
        await tap(p,'exit');await tap(p,'confirm');
        console.log('実物記録',kind,'5件・勝敗・取消');
      }
      await p.close();
    }
    async function facesAndFinish(prefix,width,height,allFaces=false) {
      const p=await page(width,height);
      await home(p,false);
      await p.emulateMedia({reducedMotion:'reduce'});
      await tap(p,'mode','pair');await tap(p,'first',0);
      await p.locator('[data-input=product]').nth(1).selectOption('S03');
      await p.locator('[data-input=byHand]').check();
      const move=name=>p.locator('[data-act=duelmove]').filter({hasText:name});
      const throwManual=async(pose,power=true)=>{
        await tap(p,'duelroll');
        const rows=p.locator('.manualrow');
        for(let i=0,n=await rows.count();i<n;i++){
          const faces=rows.nth(i).locator('button');
          const opts=await faces.evaluateAll(bs=>bs.map(b=>b.dataset.key.split('.')[1]));
          const index=power?opts.indexOf('雷雷'):-1;
          await faces.nth(index<0?0:index).tap();
        }
        const name=['たつ','さかさ','あおむけ','うつぶせ','ひだり','みぎ'][pose];
        const icon=button(p,'duelpose',pose).locator('svg');
        assert.equal(await icon.getAttribute('aria-label'),name);
        const expected=await icon.innerHTML();
        await tap(p,'duelpose',pose);
        await button(p,'duelroll').evaluate(btn=>{
          btn.click();
          const d=document.getElementById('throwfield');
          window.seenTop=null;
          new MutationObserver(()=>{if(d.dataset.showing)window.seenTop=[d.dataset.faces,d.dataset.showing,d.getAttribute('aria-label')]}).observe(d,{attributes:true});
        });
        await p.waitForFunction(()=>!!window.seenTop);
        const [results,shown,aria]=await p.evaluate(()=>window.seenTop);
        assert.equal(results,shown);
        assert.equal(shown.split(',').at(-1),'立逆仰伏左右'[pose]);assert.ok(aria.endsWith(name));
        if(pose===3&&power)await snap(p,prefix+'うつぶせ着地',false);
        await seeOutcome(p);
        const result=p.locator('.answer .receipt .facebar .headingicon');
        assert.equal(await result.getAttribute('aria-label'),name);
        assert.equal(await result.innerHTML(),expected);
        if(pose===2||pose===3)await snap(p,prefix+name);
      };
      if(allFaces){
        for(let i=0;i<6;i++){
          await tap(p,'start');
          if(i===0){
            await tap(p,'duelinfo',0);
            assert.match(await p.locator('.peek .effect').first().textContent(),/あおむけ/);
            assert.equal(await p.locator('.poseguide .headingicon').count(),6);
            await snap(p,prefix+'向きガイド',false);await tap(p,'close');
          }
          await move('かじる').tap();
          if(i===3)await p.emulateMedia({reducedMotion:'no-preference'});
          await throwManual(i);
          if(i===3)await p.emulateMedia({reducedMotion:'reduce'});
          assert.equal(Number(await p.locator('.health').last().textContent()),i===0||i===2?60:90);
          await tap(p,'duelexit');await tap(p,'confirm');
        }
      }
      await tap(p,'start');
      await move('かじる').tap();await throwManual(0);await tap(p,'duelnext');
      await move('みずでっぽう').tap();await throwManual(4,false);await tap(p,'duelnext');
      await move('10まんボルト').tap();
      await p.emulateMedia({reducedMotion:'no-preference'});
      await throwManual(0);
      await p.locator('.victory').waitFor();
      const replay=button(p,'duelagain');
      assert.ok(await replay.isDisabled());
      await replay.evaluate(b=>b.click());
      assert.equal(await p.locator('.health').last().textContent(),'0');
      assert.equal(await p.locator('.sky .rain i').count(),38);
      assert.ok(await p.locator('.sky .win .actor').evaluate(el=>el.getAnimations().some(a=>a.animationName==='cheer')));
      await p.waitForTimeout(500);await snap(p,prefix+'最後の一撃',false);
      await p.waitForTimeout(960);await snap(p,prefix+'お祝い',false);
      await p.waitForTimeout(2600);
      assert.ok(await replay.isEnabled());
      assert.equal(await p.locator('.victory').textContent(),'1P の かち！');
      assert.equal(await p.locator('.aftergame button:enabled').count(),3);
      assert.equal(await p.locator('.lose .hpline div').evaluate(n=>n.offsetWidth),0);
      const bounds=await button(p,'duelhome').boundingBox();
      assert.ok(bounds.y+bounds.height<=height+1,prefix+' ホーム '+JSON.stringify(bounds));
      await snap(p,prefix+'決着',false);await tap(p,'duelreport');
      assert.equal(await p.locator('.recap li').count(),3);
      await snap(p,prefix+'けっか',false);await tap(p,'close');await tap(p,'duelhome');
      assert.equal(await p.locator('.lobby').count(),1);
      assert.equal(await p.locator('.aftergame,.rain,.cup,.event').count(),0);
      await tap(p,'start');
      assert.deepEqual(await p.locator('.health').allTextContents(),['120','120']);
      await p.close();
      console.log(prefix,allFaces?'6向きと表示・判定':'','決着・連打防止・HP0・紙吹雪・結果保持・振り返り・ホームからの再開 OK');
    }
    async function custom() {
      const p=await page(390,844);
      await p.goto(pathToFileURL(path.join(root,target)).href);
      await tap(p,'edit',0);
      await p.locator('[data-act=pick][aria-pressed=true]').first().tap();
      assert.ok(await button(p,'save').isDisabled());
      await p.locator('[data-act=pick][aria-pressed=false]').last().tap();
      await tap(p,'fit');
      await tap(p,'slot','0.2');
      await p.locator('[data-act=spare]:enabled').first().tap();
      await tap(p,'slot','0.0');await p.locator('[data-act=swap]').first().tap();
      await tap(p,'tab','stock');
      await p.locator('[data-input=promo]').check();
      await p.selectOption('#addition','S02');await tap(p,'plus');await tap(p,'minus','S02');
      await tap(p,'tab','dice');await tap(p,'slot','0.2');
      await p.locator('[data-act=spare]:enabled').first().tap();
      await snap(p,'組みかえ',false);
      const changed=await p.locator('dialog[open] .faceRow:not(.hints)').evaluateAll(rows=>rows.map(el=>[...el.querySelectorAll('.pip')].map(x=>x.dataset.face)));
      await tap(p,'tab','sample');await tap(p,'sample');
      assert.equal(await p.locator('.tray .pip').count(),3);
      await tap(p,'trialtype','real');await tap(p,'used',2);
      for(const j of [0,1])await p.locator('.manualrow').nth(j).locator('button').first().tap();
      assert.doesNotMatch(await p.locator('.scroll').textContent(),/出目待ち/);
      await tap(p,'save');assert.deepEqual(await rackData(p),changed);
      await p.locator('[data-input=product]').nth(1).selectOption('T01a');
      await tap(p,'edit',1);await tap(p,'tab','stock');await tap(p,'pack','A');await tap(p,'save');
      await p.locator('[data-input=product]').nth(1).selectOption('T02e');
      assert.equal(await p.locator('.prep.show .warning').count(),0);
      await tap(p,'edit',1);await tap(p,'tab','stock');await tap(p,'pack','AB');
      await p.selectOption('[data-input=base]','S02');await tap(p,'save');
      await tap(p,'first','0');await p.locator('[data-input=byHand]').check();
      await tap(p,'start');
      await tap(p,'duelauto');await tap(p,'duelroll');
      assert.ok(await button(p,'duelroll').isDisabled());
      for(const j of [0,1])await p.locator('.manualrow').nth(j).locator('button').first().tap();
      await tap(p,'duelpose',0);await tap(p,'duelroll');
      await p.locator('[data-phase=result]').waitFor();
      await tap(p,'duelexit');await tap(p,'confirm');
      await tap(p,'help');
      await tap(p,'page','physical');await tap(p,'mobile',0);
      await p.locator('[data-input=product]').first().selectOption('E01');
      await tap(p,'edit',0);await tap(p,'stage',2);await tap(p,'tab','dice');
      await checkWidth(p,'進化セット');
      await tap(p,'save');await tap(p,'start');
      await p.locator('[data-act=entry]').filter({hasText:'進化チャンス'}).tap();
      await tap(p,'result','成功');await p.locator('[data-input=step]').first().selectOption('1');
      await p.locator('[data-input=hp]').first().selectOption({label:'150'});
      await tap(p,'next',0);await tap(p,'log');
      assert.equal(await p.locator('.hp strong').first().textContent(),'150');
      assert.ok(await p.locator('[data-act=entry]').filter({hasText:'進化チャンス'}).isDisabled());
      await p.close();
      console.log('単体起動・部品交換・手持ち・試算・実物入力・進化の記録 OK');
    }
    // ホームのファイル直開き。既存ゲームは外部依存を読み出さず、移動先と本文だけを点検する。
    const local=await browser.newPage({offline:true,viewport:{width:1024,height:768}});
    const fileHome=pathToFileURL(path.join(root,'index.html')).href;
    await local.goto(fileHome);
    const items=await local.locator('.game-title').evaluateAll(links=>links.map(a=>[a.getAttribute('href'),a.closest('article').dataset.game]));
    assert.equal(items.length,20);
    assert.ok(await local.locator('[data-game=dicebook] .art-link svg').evaluate(svg=>svg.getBBox().width>100));
    for(const [file,id] of items) {
      if(file===target)continue;
      await local.locator('[data-game="'+id+'"] .game-title').click();
      assert.equal(decodeURIComponent(local.url()).normalize(),decodeURIComponent(pathToFileURL(path.join(root,file)).href).normalize());
      assert.ok(await local.locator('body').count());
      await local.goto(fileHome);
    }
    await local.locator('[data-game=dicebook] .game-title').click();
    await button(local,'start').waitFor();
    await local.close();
    console.log('file 直開き 20リンクと新しいイラスト OK');
    await Promise.all([prepareCards('準備CPU','cpu'),prepareCards('準備ペア','pair')]);
    await Promise.all([custom(),physical(),compareResult('スマホ',390,844),compareResult('iPad',1024,768)]);
    await Promise.all([mainRound('PCバトル',1280,850,'cpu',0),mainRound('iPadバトル',1024,768,'pair',45,true),
      mainRound('スマホバトル',390,844,'cpu',37),mainRound('横バトル',844,390,'pair',56),
      mainRound('小画面',320,640,'pair',56),mainManual('先行入力')]);
    await Promise.all([facesAndFinish('スマホ演出',390,844,true),facesAndFinish('横演出',844,390),facesAndFinish('小画面演出',320,640),facesAndFinish('iPad演出',1024,768),facesAndFinish('PC演出',1280,850)]);
    await Promise.all([soundRound('主対戦PC','cpu'),soundRound('主対戦スマホ','pair')]);
    assert.deepEqual(errors,[]);
  }finally{
    server.close();await browser.close();
  }
}
if(chromium) run().catch(e=>{console.error(e);process.exitCode=1});
