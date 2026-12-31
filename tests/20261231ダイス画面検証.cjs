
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
    async function home(p,save,primary=false) {
      await p.goto(url);
      assert.equal(await p.locator('.game-card').count(),20);
      await p.locator('[data-category="board"]').tap();
      assert.equal(await p.locator('.game-card').count(),6);
      await p.locator('#search').fill('ぷらころ');
      assert.equal(await p.locator('.game-card').count(),1);
      await p.locator('[data-favorite="dicebook"]').tap();
      assert.equal(await p.locator('#favorite-count').textContent(),'1');
      if(save){await p.locator('#game-grid').scrollIntoViewIfNeeded();await snap(p,'ホーム検索',false)}
      await p.locator('.game-title').tap();
      await button(p,'start').waitFor();
      assert.equal(decodeURIComponent(p.url()),url+target);
      assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('original-games:recent'))[0]),'dicebook');
      assert.equal(await p.locator('.pages [aria-pressed=true]').textContent(),'ワザバトル');
      if(!primary)await tap(p,'page','direction');
    }
    async function digital(name,width,height,kind,first,seed) {
      const p=await page(width,height,seed);
      await home(p,name==='PC');
      if(kind==='pair')await tap(p,'mode','pair');
      if(first!==null)await tap(p,'first',first);
      await snap(p,name+'準備');
      await tap(p,'start');
      let turns=0;
      while(turns<120) {
        await p.locator('[data-act=playroll], [data-act=playagain]').first().waitFor();
        if(await button(p,'playagain').count())break;
        await tap(p,'playroll');
        if(await button(p,'playauto').count()) {
          if(turns===0) {
            const pickable=p.locator('[data-act=playpick]:enabled').first();
            await pickable.tap();
            assert.equal(await p.locator('[data-act=playpick][aria-pressed=true]').count(),1);
          }
          await tap(p,'playauto');
        }
        if(turns===0)await snap(p,name+'出目');
        if(turns===2)await snap(p,name+'対戦');
        await tap(p,'playcommit');
        if(kind==='cpu'&&turns===0&&await p.locator('.robot').count()){
          await p.locator('.play .side1.current .spread .pip').first().waitFor();
          await snap(p,name+'自動選択');
        }
        turns++;
      }
      const end=await p.locator('.done h2').textContent();
      assert.match(end,/勝ち/);
      const hp=(await p.locator('.hp strong').allTextContents()).map(Number);
      assert.ok(hp.includes(0)&&Math.max(...hp)>0);
      const n=await p.locator('.event').count();
      assert.ok(n>=2&&n<=120);
      console.log(name,end,n+'手',hp);
      await snap(p,name+'結果');
      await tap(p,'playagain');
      assert.deepEqual(await p.locator('.hp strong').allTextContents(),['120','120']);
      assert.equal(await p.locator('.event').count(),0);
      await tap(p,'playexit');await tap(p,'confirm');
      await button(p,'start').waitFor();
      await p.close();
    }

    async function compareResult(name,width,height) {
      const p=await page(width,height);
      await home(p,false);
      await tap(p,'page','digital');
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
      await tap(p,'page','physical');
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

    async function soundRound(name,kind,quick=false,primary=false) {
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
      await home(p,false,primary);
      if(primary)await p.emulateMedia({reducedMotion:'reduce'});
      if(quick)await tap(p,'page','digital');
      if(kind==='pair')await tap(p,'mode','pair');
      await tap(p,'first',0);
      assert.equal((await levels()).contexts,0);
      await tap(p,'sound');
      assert.equal((await levels()).contexts,0);
      await tap(p,'volumeOn','yes');
      await p.locator('#loudness').focus();await p.keyboard.press('ArrowLeft');
      assert.equal(await p.locator('.volumecontrol output').textContent(),'39%');
      if(!quick)await snap(p,name+'音量',false);
      await tap(p,'close');await tap(p,'start');
      await p.waitForFunction(()=>window.probe().rms>.002);
      const initial=await levels();
      assert.equal(initial.loops,1);
      if(!quick&&!primary){
        assert.equal(await p.locator('.stone').count(),2);
        await tap(p,'playdice','0');
        assert.equal(await button(p,'playdice','0').getAttribute('aria-pressed'),'true');
        await snap(p,name+'先攻',false);
      }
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
      if(primary)await battleFinish(p);
      else for(let n=0;n<120;n++){
        await p.locator('[data-act=playroll], [data-act=playagain]').first().waitFor();
        if(await button(p,'playagain').count())break;
        await tap(p,'playroll');
        if(await button(p,'playauto').count())await tap(p,'playauto');
        await tap(p,'playcommit');
      }
      const end=await p.locator(primary?'.victory':'.done h2').textContent();
      assert.match(end,/勝ち|かち/);
      await p.waitForFunction(()=>window.probe().end===1&&window.probe().rms>.001);
      await p.waitForTimeout(470);
      await p.waitForFunction(()=>window.probe().rms>.001);
      const stats=await levels();
      assert.equal(stats.loops,0);assert.equal(stats.peaks,1);
      assert.equal(stats.contexts,1);assert.ok(stats.rolls&&stats.hits);
      await p.waitForFunction(()=>window.probe().rms===0);
      await tap(p,primary?'duelagain':'playagain');assert.equal((await levels()).loops,1);
      await tap(p,primary?'duelexit':'playexit');await tap(p,'confirm');
      await p.waitForFunction(()=>window.probe().rms===0&&window.probe().loops===0);
      assert.equal((await levels()).peaks,1);
      console.log(name,end,'BGM出力実効値',initial.rms.toFixed(4),'単一ループ・効果音・勝敗・復帰・停止 OK');
      await p.close();
    }

    async function manualRound(prefix) {
      const p=await page(1024,768);
      await home(p,false);
      await tap(p,'mode','pair');await tap(p,'first','0');
      await p.locator('[data-input=product]').nth(1).selectOption('S03');
      await p.locator('[data-input=byHand]').check();
      await tap(p,'start');
      await tap(p,'playdice',2);
      const input=async(f,pose)=>{
        assert.ok(await button(p,'playroll').isDisabled());
        for(const [j,face] of f.entries())await tap(p,'playface',j+'.'+face);
        assert.ok(await button(p,'playroll').isDisabled());
        await tap(p,'playpose',pose);await tap(p,'playroll');
      };
      const move=name=>p.locator('[data-act=playpick]').filter({hasText:name});
      await input(['鋼','雷'],0);
      await move('かじる').tap();await move('アイアンテール').tap();
      assert.match(await p.locator('.commit').textContent(),/80ダメージ/);
      await snap(p,prefix+'弱点と追加効果');
      await tap(p,'playcommit');
      assert.deepEqual(await p.locator('.hp strong').allTextContents(),['120','40']);
      await input(['水','草','雷'],0);
      await move('みずでっぽう').tap();
      assert.match(await p.locator('.commit').textContent(),/軽減−10/);
      await tap(p,'playcommit');
      assert.deepEqual(await p.locator('.hp strong').allTextContents(),['100','40']);
      await input(['雷鋼','雷雷','雷'],4);
      assert.ok(await move('かじる').isDisabled()&&await move('アイアンテール').isDisabled());
      assert.equal(await p.locator('.locked').count(),2);
      await move('10まんボルト').tap();
      await snap(p,prefix+'前の番と向き');
      await tap(p,'playcommit');
      assert.match(await p.locator('.done h2').textContent(),/1P の勝ち/);
      await tap(p,'playagain');
      assert.equal(await p.locator('.locked').count(),0);
      assert.equal(await p.locator('.manualrow').count(),2);
      await p.close();
      console.log('2人戦・手入力 先攻2個→弱点追加と防御→軽減→2枚休み→決着・再戦 OK');
    }

    async function specials(prefix,kind) {
      const cpu=kind==='cpu',p=await page(cpu?1024:390,cpu?768:844,801);
      await home(p,false);
      await tap(p,'mode',kind);
      await tap(p,'first',cpu?0:1);
      await tap(p,'special');
      assert.equal(await p.locator('[data-act=sampleteam]').count(),7);
      if(cpu)await snap(p,prefix+'特殊ワザ一覧',false);
      await tap(p,'sampleteam',0);
      assert.match(await p.locator('.prep').first().textContent(),/エレキラッシュ/);
      assert.match(await p.locator('.prep').last().textContent(),/ジュエルフラッシュ/);
      await tap(p,'start');
      // 実物は使わず、対象指定待ちを含めてCPU戦と2人戦を通す。
      let turns=0;
      while(turns<120){
        await p.locator('[data-act=playroll], [data-act=playagain], .redirect').first().waitFor();
        if(await button(p,'playagain').count())break;
        if(!await p.locator('.redirect').count())await tap(p,'playroll');
        if(await p.locator('.redirect').count()) {
          for(let j=0;await button(p,'playredirect').isDisabled()&&j<3;j++)await tap(p,'playtarget',j);
          await tap(p,'playredirect');
          if(!await button(p,'playcommit').count())continue;
        }
        if(await button(p,'playauto').count())await tap(p,'playauto');
        await tap(p,'playcommit');
        turns++;
      }
      const end=await p.locator('.done h2').textContent();
      assert.match(end,/勝ち/);
      assert.ok((await p.locator('.hp strong').allTextContents()).includes('0'));
      console.log(prefix,kind,'特殊ワザ・画面抽選',end,await p.locator('.event').count(),'手');
      await tap(p,'playagain');
      assert.equal(await p.locator('.event,.redirect,.locked').count(),0);
      assert.deepEqual(await p.locator('.hp strong').allTextContents(),['120','120']);
      await tap(p,'playexit');await tap(p,'confirm');
      // 人が振った最初の出目を指定し、追加の出目だけは画面で抽選する。
      const input=async(face,n,pose)=>{
        for(let i=0;i<n;i++)await tap(p,'playface',i+'.'+face);
        await tap(p,'playpose',pose);await tap(p,'playroll');
      };
      const move=name=>p.locator('[data-act=playpick]').filter({hasText:name});
      const commit=async name=>{await move(name).tap();await tap(p,'playcommit')};
      if(cpu)await p.locator('[data-input=product]').first().selectOption('T02c');
      await p.locator('[data-input=byHand]').check();
      await tap(p,'start');
      await input('悪悪',2,0);
      await commit(cpu?'ほりかえす':'ジュエルフラッシュ');
      if(!cpu)await input('雷雷',3,0);
      await p.locator('.redirect').waitFor();
      assert.match(await p.locator('.redirect').textContent(),cpu?/1P が選ぶ/:/2P が選ぶ/);
      assert.equal(await button(p,'playcommit').count(),0);
      await tap(p,'playtarget',0);
      if(!cpu) {
        assert.ok(await button(p,'playredirect').isDisabled());
        await tap(p,'playtarget',1);
      }
      await snap(p,prefix+(cpu?'CPUの出目を指定':'2人で振り直し'));
      await tap(p,'playredirect');
      assert.match(await p.locator('.current .resolve').textContent(),/相手の指定で振り直し/);
      if(!cpu) {
        await move('エレキラッシュ').tap();
        assert.match(await p.locator('.commit').textContent(),/連続判定/);
        await tap(p,'playcommit');
        assert.match(await p.locator('.recent').textContent(),/回命中/);
        await snap(p,prefix+'連続攻撃');
      } else await button(p,'playroll').waitFor();
      assert.match(await p.locator('.recent').textContent(),/相手の指定で振り直し/);
      if(!cpu){
        await tap(p,'playexit');
        if(await button(p,'confirm').count())await tap(p,'confirm');
        await tap(p,'first',0);
        await tap(p,'special');await tap(p,'sampleteam',2);await tap(p,'start');
        await input('炎炎',2,0);await commit('ヒートアップ');
        await input('草草',3,0);await move('くさむすび').tap();
        await p.locator('#lockcard').selectOption('1');
        await tap(p,'playcommit');
        assert.equal(await p.locator('.manualrow').count(),5);
        assert.match(await move('ひのこ').textContent(),/封じ/);
        await tap(p,'playdice',0);
        await input('炎炎',5,0);
        await snap(p,prefix+'5個とワザ封じ');
        await tap(p,'playexit');await tap(p,'confirm');
        await tap(p,'special');await tap(p,'sampleteam',3);await tap(p,'start');
        await input('空空',2,0);await commit('チャンスタックル');
        await input('空空',3,0);await commit('ふわふわひこう');
        await input('空空',3,4);
        assert.match(await button(p,'playretry').textContent(),/2回/);
        await tap(p,'playretry');await tap(p,'playretry');
        assert.equal(await button(p,'playretry').count(),0);
        await move('ひらてうち').tap();
        assert.match(await p.locator('.commit').textContent(),/0ダメージ/);
        await tap(p,'playcommit');
        await tap(p,'playexit');await tap(p,'confirm');
        await tap(p,'special');await tap(p,'sampleteam',4);await tap(p,'start');
        await tap(p,'playdice',0);
        await input('水水',2,0);
        await move('へんげぎり').tap();
        await tap(p,'playchip',0);
        await p.locator('[data-input=changechip][data-key="2"]').selectOption('水');
        await p.locator('[data-input=changechip][data-key="5"]').selectOption('水水');
        await snap(p,prefix+'チップ交換');
        await tap(p,'playcommit');
        assert.match(await p.locator('.recent').textContent(),/1番のチップ交換.*超→水.*水超→水水/);
        await tap(p,'playexit');await tap(p,'confirm');
        await tap(p,'special');await tap(p,'sampleteam',5);await tap(p,'start');
        await input('悪悪',2,0);await move('そそのかす').tap();
        await p.locator('#lockcard').selectOption('0');
        await tap(p,'playcommit');
        await input('超超',3,0);
        assert.equal(await p.locator('[data-act=playpick]:enabled').count(),1);
        await commit('リフレクション');
        assert.match(await p.locator('.recent').textContent(),/反射.*そそのかす.*20×2/);
        assert.deepEqual(await p.locator('.hp strong').allTextContents(),['60','80']);
        await snap(p,prefix+'ワザ指定と反射');
        await tap(p,'playexit');await tap(p,'confirm');
        await tap(p,'special');await tap(p,'sampleteam',6);await tap(p,'start');
        await p.locator('[data-input=aim]').selectOption('1');
        await input('草草',2,0);
        assert.match(await p.locator('.commit').textContent(),/エネ不足/);
        await tap(p,'playcommit');
        await input('悪悪',3,0);await commit('いやがらせベノム');
        assert.match(await p.locator('.recent').textContent(),/70ダメージ/);
        await p.locator('[data-input=aim]').selectOption('0');
        await input('草草',3,0);await commit('ぎゃくじょうスイング');
        assert.match(await p.locator('.recent').textContent(),/50ダメージ/);
        await snap(p,prefix+'エネ不足の次の番');
        await tap(p,'playexit');await tap(p,'confirm');
        await tap(p,'special');await tap(p,'restoreteam');
        assert.doesNotMatch(await p.locator('.prep').first().textContent(),/エレキラッシュ/);
      }
      await p.close();
      console.log(prefix,kind,'対象指定・再戦・効果の履歴 OK');
    }

    async function battleFinish(p) {
      for(let i=0;i<360;i++){
        const handle=p.locator('[data-act=duelauto], [data-act=duelagain], [data-act=duelnext], [data-act=duelredirect], [data-act=duelapply], [data-act=duelhold], [data-act=duelroll]:enabled').first();
        await handle.waitFor({timeout:17000});
        const action=await handle.getAttribute('data-act');
        if(action==='duelagain')break;
        if(action==='duelauto'){
          await tap(p,'duelauto');
          assert.equal(await button(p,'duelmove').count(),0);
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
      await home(p,false,true);
      await tap(p,'mode',kind);await tap(p,'first',0);
      if(special){await tap(p,'special');await tap(p,'sampleteam',0)}
      else await p.locator('[data-input=product]').nth(1).selectOption('S03');
      assert.equal(await p.locator('.pilot').count(),2);
      assert.equal(await p.locator('[data-input=product]').first().locator('option').count(),23);
      await snap(p,name+'ステージ');
      await tap(p,'start');
      await snap(p,name+'技選択');
      assert.equal(await button(p,'duelroll').count(),0);
      assert.equal(await p.locator('[data-act=duelmove]').count(),4);
      await tap(p,'duelmove',0);await snap(p,name+'技宣言');
      assert.match(await p.locator('.lockedin').textContent(),special?/エレキラッシュ/:/かじる/);
      assert.equal(await button(p,'duelmove').count(),0);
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
      await p.locator('[data-phase=result]').waitFor();
      assert.equal(await p.locator('.event').count(),1);
      await snap(p,name+'判定');
      if(kind==='cpu'){
        await p.locator('[data-phase=locked] .robot').waitFor();
        assert.equal(await button(p,'duelroll').count(),0);
        await snap(p,name+'CPU宣言');
      }
      await p.emulateMedia({reducedMotion:'reduce'});
      await battleFinish(p);
      const end=await p.locator('.victory').textContent();
      const hp=(await p.locator('.health').allTextContents()).map(Number);
      const turns=await p.locator('.event').count();
      assert.match(end,/かち/);assert.ok(hp.includes(0));assert.ok(turns>=2);
      console.log(name,end,turns,'手',hp,'上面一致',data[0]);
      await snap(p,name+'勝敗');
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
      await home(p,false,true);await tap(p,'mode','pair');await tap(p,'first',0);
      await p.locator('[data-input=product]').nth(1).selectOption('S03');
      await p.locator('[data-input=byHand]').check();await tap(p,'start');
      const move=name=>p.locator('[data-act=duelmove]').filter({hasText:name});
      const input=async(faces,pose)=>{
        assert.ok(await button(p,'duelroll').isDisabled());
        for(const [i,face] of faces.entries())await tap(p,'duelface',i+'.'+face);
        await tap(p,'duelpose',pose);await tap(p,'duelroll');
      };
      const result=()=>p.locator('[data-phase=result]').waitFor();
      await move('10まんボルト').tap();await tap(p,'dueldie',2);
      await input(['鋼','水'],0);await result();
      assert.deepEqual(await p.locator('.health').allTextContents(),['120','120']);
      assert.match(await p.locator('.impact').textContent(),/エネがたりない/);
      assert.equal(await button(p,'duelmove').count(),0);
      await snap(p,prefix+'不発');
      await move('みずでっぽう').tap();await input(['水','草','雷'],0);await result();
      assert.deepEqual(await p.locator('.health').allTextContents(),['90','120']);
      await move('10まんボルト').waitFor();assert.ok(await move('10まんボルト').isDisabled());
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
      await move('エレキラッシュ').tap();await input(['雷雷','雷雷','雷雷'],0);
      await tap(p,'dueltarget',0);assert.ok(await button(p,'duelredirect').isDisabled());
      await tap(p,'dueltarget',1);await snap(p,prefix+'相手の出目');await tap(p,'duelredirect');await result();
      await p.locator('.event').first().waitFor({state:'attached'});
      assert.match(await p.locator('.event').first().textContent(),/エレキラッシュ.*振り直し.*回命中/s);
      await reset();
      await load(4);await move('へんげぎり').tap();await tap(p,'dueldie',0);await input(['水水','水水'],0);
      await tap(p,'duelchip',0);await p.locator('[data-input=changechip][data-key="2"]').selectOption('水');
      await tap(p,'duelapply');await result();
      assert.match(await p.locator('.event').first().textContent(),/超→水/);await reset();
      await load(5);await move('そそのかす').tap();await input(['悪悪','悪悪'],0);
      await p.locator('#lockcard').selectOption('0');await tap(p,'duelapply');
      await p.locator('[data-phase=locked]').waitFor();
      assert.match(await p.locator('.lockedin').textContent(),/リフレクション/);
      await input(['超超','超超','超超'],0);await result();
      assert.deepEqual(await p.locator('.health').allTextContents(),['60','80']);
      await reset();
      await load(3);await move('チャンスタックル').tap();await input(['空空','空空'],0);
      await move('ふわふわひこう').tap();await input(['空空','空空','空空'],0);
      await move('ひらてうち').tap();await input(['空空','空空','空空'],4);
      await tap(p,'duelretry');await tap(p,'duelretry');await result();
      assert.match(await p.locator('.event').first().textContent(),/向きの振り直し/);
      await p.close();
      console.log(prefix,'先に宣言・エネ不足・交代・使用済み・成功と弱点・相手の2個・連続・チップ・反射・方向の再抽選 OK');
    }
    async function physical() {
      const p=await page(820,1180);
      await home(p,false);
      await tap(p,'page','physical');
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
    async function custom() {
      const p=await page(390,844);
      await p.goto(pathToFileURL(path.join(root,target)).href);
      await tap(p,'page','digital');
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
      await tap(p,'tab','dice');await snap(p,'組みかえ',false);
      await tap(p,'tab','sample');await tap(p,'sample');
      assert.equal(await p.locator('.tray .pip').count(),3);
      await tap(p,'trialtype','real');await tap(p,'used',2);
      for(const j of [0,1])await p.locator('.manualrow').nth(j).locator('button').first().tap();
      assert.doesNotMatch(await p.locator('.scroll').textContent(),/出目待ち/);
      await tap(p,'save');
      await tap(p,'mobile',1);
      await p.locator('[data-input=product]').nth(1).selectOption('T01a');
      await tap(p,'edit',1);await tap(p,'tab','stock');await tap(p,'pack','A');await tap(p,'save');
      assert.match(await p.locator('.prep.show .warning').textContent(),/3枚/);
      await checkWidth(p,'実物専用のワザ');
      await p.locator('[data-input=product]').nth(1).selectOption('T02e');
      assert.equal(await p.locator('.prep.show .warning').count(),0);
      await tap(p,'edit',1);await tap(p,'tab','stock');await tap(p,'pack','AB');
      await p.selectOption('[data-input=base]','S02');await tap(p,'save');
      await tap(p,'first','0');await p.locator('[data-input=byHand]').check();
      await tap(p,'start');
      assert.ok(await button(p,'playroll').isDisabled());
      for(const j of [0,1,2]) await p.locator('.manualrow').nth(j).locator('button').first().tap();
      await tap(p,'playroll');
      if(await button(p,'playauto').count())await tap(p,'playauto');
      await tap(p,'playcommit');
      await tap(p,'playexit');await tap(p,'confirm');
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
    await Promise.all([digital('PC',1280,850,'cpu',0,15),digital('iPad横',1024,768,'pair',1,20),
      digital('スマホ縦',390,844,'cpu',null,5),digital('スマホ横',844,390,'pair',0,50),custom(),physical(),
      compareResult('スマホ',390,844),compareResult('iPad',1024,768),manualRound('実物入力')]);
    await Promise.all([soundRound('PC','cpu'),soundRound('スマホ','pair'),
      soundRound('簡易PC','cpu',true),soundRound('簡易スマホ','pair',true)]);
    await Promise.all([specials('実物入力','cpu'),specials('実物入力','pair')]);
    await Promise.all([mainRound('PCバトル',1280,850,'cpu',0),mainRound('iPadバトル',1024,768,'pair',45,true),
      mainRound('スマホバトル',390,844,'cpu',37),mainRound('横バトル',844,390,'pair',56),mainManual('先行入力')]);
    await Promise.all([soundRound('主対戦PC','cpu',false,true),soundRound('主対戦スマホ','pair',false,true)]);
    assert.deepEqual(errors,[]);
  }finally{
    server.close();await browser.close();
  }
}
if(chromium) run().catch(e=>{console.error(e);process.exitCode=1});
