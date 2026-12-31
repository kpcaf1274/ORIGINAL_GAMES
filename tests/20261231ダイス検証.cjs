
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync,existsSync}=require('node:fs');
const {resolve}=require('node:path');
const root=resolve(__dirname,'..');
const read=name=>readFileSync(resolve(root,name),'utf8');
const html=read('20261231ダイス作戦ノート.html');
const api=new Function(html.split('<script id="model">')[1].split('</script>')[0]+';return Notebook')();
const {kits,setting,shelves,recommend,odds,valid,puzzle}=api;
const all=Object.values(kits);
const bases=all.filter(k=>k.promo);
const boxes=all.filter(k=>k.a);
const evo=all.filter(k=>k.steps);
const plans=all.filter(k=>!k.steps).map(k=>recommend(setting(k.id),null,true));
const inventoryKey=['草炎水雷鋼','超闘悪空','草炎水雷超闘悪鋼空','草炎水雷超闘悪鋼空'];
function eachFace(dice,fn,faces=[]) {
  if(faces.length===dice.length){fn(faces);return}
  for(const face of dice[faces.length]) eachFace(dice,fn,faces.concat(face));
}
// 独立検算。指定された色の石を手元から1個ずつ取り除き、余りの数を無色と比較する。
function pay(cost,faces) {
  const stones=faces.join('').split('');
  let any=0;
  for(const c of cost) {
    if(c==='無'){any++;continue}
    const i=stones.indexOf(c);
    if(i<0)return false;
    stones.splice(i,1);
  }
  return stones.length>=any;
}
function count(cost,dice) {
  let n=0;
  eachFace(dice,f=>{if(pay(cost,f))n++});
  return n;
}
function rng(seed) {
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
test('ホーム・分類・検索対象・単体リンク',()=>{
  const w={};
  new Function('window',read('assets/games.js'))(w);
  const games=w.OriginalGames.games;
  assert.equal(games.length,20);
  const card=games.find(t=>t.id==='dicebook');
  assert.equal(card.title,'モンスターダイスバトル');
  assert.equal(card.file,'20261231ダイス作戦ノート.html');
  assert.ok(html.includes('<title>'+card.title+'</title>'));
  assert.ok(card.tags.includes('プラコロ')&&card.description.includes('ふたり'));
  assert.equal(new Set(games.map(x=>x.id)).size,20);
  assert.equal(games.filter(g=>g.category==='board').length,6);
  const index=read('index.html');
  for(const g of games) {
    assert.ok(existsSync(resolve(root,g.file)));
    assert.ok(index.includes(`href="${g.file}"`));
    assert.ok((index + read('assets/illustrations.svg')).includes(`id="${g.art}"`));
  }
  assert.doesNotMatch(html,/<(?:script|audio|img|iframe|video)\b[^>]*src=|XMLHttpRequest|WebSocket|sprites\.other/i);
  assert.equal(html.match(/\bfetch\(/g).length,1);
  assert.ok(html.includes("fetch('https://pokeapi.co/api/v2/pokemon-species/'"));
  assert.ok(html.includes("credentials:'omit',referrerPolicy:'no-referrer'"));
});
test('商品の数、個数、手持ち、カード種別、向きと無関係な数値の範囲',()=>{
  assert.deepEqual([bases.length,boxes.length,evo.length],[11,12,3]);
  const names=new Set(), parts=[0,0,0,0], kinds=[new Set(),new Set(),new Set(),new Set()];
  const deck=[];
  for(const k of all) {
    names.add(k.name);k.steps?.forEach(n=>names.add(n));
    const lengths=k.parts.map(x=>x.length);
    assert.deepEqual(lengths,k.steps?[5,5,15,15]:k.a?[0,0,2,2]:[3,3,9,9],k.id);
    k.parts.forEach((items,g)=>items.forEach(x=>{
      parts[g]++;kinds[g].add(x);
      assert.equal(x.length,g===3?2:1);
      for(const c of x) assert.ok(inventoryKey[g].includes(c));
    }));
    if(k.a) assert.deepEqual([k.a.length,k.b.length],[5,5]);
    if(k.promo)assert.equal(k.list.length,7);
    if(k.steps)assert.deepEqual(k.stages.map(x=>x.length),[4,4,5]);
    const cfg=setting(k.id);
    if(k.a) cfg.box='AB';
    if(k.promo) cfg.promo=true;
    for(const list of shelves(cfg)) {
      assert.equal(new Set(list.map(x=>x.name)).size,list.length);
      deck.push(...list);
    }
  }
  for(const m of deck) {
    assert.ok(m.name && (api.types+'進').includes(m.type));
    assert.match(m.cost,/^(?:[草炎水雷超闘悪鋼空無]{1,8}|進)$/);
    assert.ok(m.value>=0 && m.value<=100 && m.value%10===0);
  }
  assert.equal(names.size,29);assert.equal(deck.length,246);
  assert.equal(deck.filter(m=>m.cost==='進').length,6);
  assert.deepEqual(parts,[48,48,168,168]);
  assert.deepEqual(kinds.map(s=>s.size),[5,4,9,31]);
  const regular=all.filter(k=>!k.steps).flatMap(k=>shelves({...setting(k.id),promo:!!k.promo,box:k.base?'AB':''})[0]);
  assert.equal(regular.length,207);
  assert.equal(regular.filter(puzzle.useful).length,200);
  assert.deepEqual(kits.S09.parts[0].slice().sort(),[...'鋼水雷'].sort());
  assert.deepEqual(kits.S09.parts[1].slice().sort(),[...'超闘空'].sort());
  assert.equal(kits.T01c.a[3].cost,'空無無無');
  assert.equal(kits.T02a.a[4].value,30);
});
test('各商品の全カードを実物の面の直積で検算。初回2個の3組もすべて比較',()=>{
  let checked=0;
  for(const k of all) {
    const cfg=setting(k.id);
    if(k.a)cfg.box='AB';
    if(k.promo)cfg.promo=true;
    const plan=recommend(cfg);
    assert.ok(valid(plan),k.id);
    shelves(cfg).forEach((list,stage)=>{
      for (const m of list) {
        if(m.cost==='進'){assert.equal(odds(m.cost,[]).hit,4);continue}
        const groups=[plan.dice.slice(0,3+stage)];
        if(!stage) for(let i=0;i<3;i++)groups.push(plan.dice.slice(0,3).filter((_,j)=>j!==i));
        for(const dice of groups) {
          const n=count(m.cost,dice);
          assert.deepEqual(odds(m.cost,dice),{hit:n,total:6**dice.length,p:n/6**dice.length},k.id+m.name);
          checked++;
        }
      }
    });
  }
  console.log('独立検算したカードと個数・組の数',checked);
  assert.equal(api.enough('空',['雷','水']),false);
  assert.equal(api.enough('水雷無',['水雷']),false);
  assert.equal(api.enough('水雷無',['水雷','草']),true);
  const set=recommend(setting('S04'),null,true);
  assert.deepEqual(odds('雷雷雷',set.dice),{hit:96,total:216,p:96/216});
  assert.equal(odds('無無無無無',set.dice).hit,56);
  assert.deepEqual(odds('草',[]),{hit:0,total:1,p:0});
  assert.throws(()=>odds('雷',Array(8).fill(set.dice[0])));
});
test('すべての箱の組み合わせに対して実物の提案を点検。前のワザ・禁止・個数を反映',()=>{
  const configs=[];
  for(const k of bases)for(const promo of [true,false]) configs.push({...setting(k.id),promo});
  for(const k of boxes) for(const base of bases) for(const box of ['A','B','AB']) configs.push({...setting(k.id),box,base:base.id});
  for(const k of evo)configs.push(setting(k.id));
  assert.equal(configs.length,421);
  let screen=0,limited=0;
  for(const cfg of configs){
    if(!kits[cfg.id].steps) {
      const digital=recommend(cfg,null,true);
      assert.equal(puzzle.check(digital),'',JSON.stringify(cfg));
      const playable=api.rowsFor(digital,0).filter(m=>puzzle.useful(m)&&count(m.cost,digital.dice)>0);
      const short=cfg.box==='A' && (cfg.id==='T01a'||(cfg.id==='T02a'&&cfg.base==='S11'));
      assert.equal(playable.length,short?3:4,JSON.stringify(cfg));
      if(short)limited++;
      screen++;
    }
    const plan=recommend(cfg);
    assert.ok(valid(plan),JSON.stringify(cfg));
    for(let s=0;s<plan.hands.length;s++){
      const entry=api.fresh(0);entry.stage[0]=s;
      const list=api.rowsFor(plan,s);
      entry.previous[0]=list[0].name;
      for(const count of [0,1,2,3+s,5+s]) {
        const rows=api.tips([plan,plans[0]],entry,{skip:[1],count});
        const best=api.advice(rows);
        assert.ok([2,3].includes(best.i));
        assert.equal(best.which.length,best.m.cost==='進'?0:count);
        assert.ok(best.which.every(j=>j>=0&&j<3+s));
        assert.ok(best.chance.p>=0&&best.chance.p<=1);
      }
      assert.equal(api.advice(api.tips([plan,plans[1]],entry,{skip:[1,2,3]})),null);
    }
  }
  assert.equal(screen,418);
  assert.equal(limited,12);
});
test('在庫と交換の境界、手動HPの記録、両者0・記録後の操作',()=>{
  const plan=recommend(setting('S04'));
  const before=JSON.stringify(plan);
  assert.equal(api.replaceFace(plan,0,1,'雷'),false);
  assert.equal(api.swapFaces(plan,0,1,1,4),false);
  assert.equal(before,JSON.stringify(plan));
  assert.ok(api.swapFaces(plan,0,0,1,0));
  const spare=api.spare(plan.cfg,plan.dice);
  assert.ok(api.replaceFace(plan,0,2,spare[2][0]));
  assert.ok(valid(plan));
  const bad=structuredClone(plan);
  bad.hands[0][1]=bad.hands[0][0];
  assert.ok(!valid(bad));
  const mixed=recommend({...setting('T02e'),extras:{S04:1,T02e:2,E01:1}},null,true);
  assert.ok(valid(mixed));
  assert.deepEqual(recommend(mixed.cfg,mixed.hands,true).hands,mixed.hands);
  const start=api.fresh(0), form={choice:0,hp:[120,80],stage:[0,0],next:1};
  assert.throws(()=>api.record(plans,start,{skip:[0]},form));
  assert.throws(()=>api.record(plans,start,{},{...form,hp:[150,120]}));
  const after=api.record(plans,start,{},form);
  assert.equal(after.turn,1);assert.equal(after.previous[0],api.rowsFor(plans[0],0)[0].name);
  assert.deepEqual(start.hp,[120,120]);
  assert.equal(api.winner([0,0]),'unknown');
  assert.equal(api.winner([20,0]),0);assert.equal(api.winner([0,120]),1);
  assert.deepEqual(api.tips(plans,{...after,hp:[120,0]}),[]);
});

// 各ダイスを未使用・1〜4番のいずれかに割り当てる別実装。5の3乗通りを列挙する。
function possible(tiles,faces) {
  const legal=new Set();
  for(let i=0;i<125;i++) {
    const bins=[[],[],[],[],[]];
    for(let j=0;j<3;j++) bins[Math.floor(i/5**j)%5].push(faces[j]);
    let mask=0,ok=true;
    for(let j=0;j<4;j++){
      const bin=bins[j+1],m=tiles[j];
      if(!bin.length)continue;
      if(!(m.value||m.heal||m.guard)||!pay(m.cost,bin)) {ok=false;break}
      mask|=1<<j;
    }
    if(ok)legal.add(mask);
  }
  return legal;
}
test('画面対戦の全23種と箱B・両方・配布込みで全216通りずつ。独立な割り当て検査とCPUの合法手',()=>{
  const variants=plans.concat(boxes.flatMap(k=>[setting(k.id).box==='B'?'A':'B','AB'].map(box=>recommend({...setting(k.id),box},null,true))),
    bases.map(k=>recommend({...setting(k.id),promo:true},null,true)));
  let count=0;
  for(const p of variants) {
    assert.ok(!puzzle.check(p),p.cfg.id);
    const s=puzzle.start([p,plans[1]],0);
    eachFace(p.dice,faces=>{
      const r=puzzle.roll(s,faces), legal=possible(s.hands[0],faces);
      const ways=puzzle.allocations(r);
      assert.deepEqual(new Set(ways.keys()),legal);
      const cpu=puzzle.autoPick(r);
      assert.ok(legal.has(cpu)&&(cpu!==0||legal.size===1));
      const choice=ways.get(cpu).parts;
      let occupied=0;
      choice.forEach((mask,i)=>{
        assert.equal(mask&occupied,0);
        if(mask)assert.ok(pay(s.hands[0][i].cost,faces.filter((_,d)=>mask&(1<<d))));
        occupied|=mask;
      });
      const next=puzzle.settle(r,cpu);
      assert.ok(next.state.hp.every(x=>x>=0&&x<=120));
      count++;
    });
  }
  assert.equal(count,12528);
});
test('画面対戦の同じダイスの二重使用・連打・足りない出目・弱点・回復・軽減・反動',()=>{
  const kit=(id,indices,patch=[])=>{
    const p=recommend(setting(id),null,true);
    p.hands[0]=indices;
    for(const [g,face] of patch) {
      if(p.dice.some(d=>d.includes(face)))continue;
      const d=p.dice.findIndex(d=>!patch.some(([k,f])=>k===g&&f===d[g]));
      assert.ok(api.replaceFace(p,d,g,face));
    }
    assert.ok(valid(p));return p;
  };
  const a=kit('S04',[0,2,5,6]), b=kit('S03',[0,1,2,3]);
  const s=puzzle.start([a,b],0);
  const find=(s,test)=>{
    let row;
    eachFace(s.dice[s.turn],f=>{
      if(!row){
        const rolled=puzzle.roll(s,f);
        if(test(puzzle.allocations(rolled),rolled))row=rolled;
      }
    });
    assert.ok(row);
    return row;
  };
  const r=find(s,ways=>ways.has(1)&&ways.has(2)&&!ways.has(3));
  assert.throws(()=>puzzle.settle(r,3));
  assert.throws(()=>puzzle.settle(r,0));
  assert.throws(()=>puzzle.roll(r));
  assert.throws(()=>puzzle.roll(s,['無','無','無']));
  assert.throws(()=>puzzle.settle(s,1));
  assert.equal(puzzle.settle(r,1).line.damage,30);
  assert.equal(puzzle.settle(r,2).line.damage,20);
  const recoil=puzzle.settle(find(s,x=>x.has(4)),4);
  assert.deepEqual(recoil.state.hp,[90,60]);
  const shield=puzzle.settle(find(recoil.state,x=>x.has(2)),2);
  assert.deepEqual(shield.state.guards,[0,20]);
  const hit=puzzle.settle(find(shield.state,x=>x.has(1)),1);
  assert.deepEqual(hit.state.hp,[90,50]);assert.deepEqual(hit.state.guards,[0,0]);
  const heal=puzzle.start([kit('S10',[0,1,2,3]),a],0);
  heal.hp[0]=110;
  assert.equal(puzzle.settle(find(heal,x=>x.has(4)),4).state.hp[0],120);
  const empty=find(s,x=>x.size===1);
  assert.deepEqual(puzzle.settle(empty,0).state.hp,[120,120]);
  empty.number=120;
  const capped=puzzle.settle(empty,0).state;
  assert.equal(capped.done,'limit');
  assert.throws(()=>puzzle.roll(capped));
  assert.equal(puzzle.autoPick(capped),null);
  assert.throws(()=>puzzle.start([recommend(setting('E01')),a],0));
});
test('23種の総当たり。両先攻でCPU同士を動かし、すべて勝敗か安全上限で停止',()=>{
  let games=0,caps=0,max=0;
  const random=rng(746381);
  for(const a of plans)for(const b of plans)for(const first of [0,1]) {
    let s=puzzle.start([a,b],first);
    for(let n=0;n<120&&s.done===null;n++){
      const r=puzzle.roll(s,null,random);
      const mask=puzzle.autoPick(r);
      const {state:after,line}=puzzle.settle(r,mask);
      assert.equal(after.turn,1-s.turn);
      assert.equal(after.number,s.number+1);
      assert.deepEqual(after.hp,line.nextHp);
      assert.ok(after.hp.every(v=>Number.isInteger(v)&&v>=0&&v<=120));
      if(after.hp.includes(0)) assert.notEqual(after.done,null);
      s=after;
    }
    assert.notEqual(s.done,null);
    if(s.done==='limit')caps++;
    if(typeof s.done==='number')assert.equal(s.hp[1-s.done],0);
    games++;max=Math.max(max,s.number-1);
  }
  console.log('総対戦数',games,'安全上限',caps,'最長',max);
  assert.equal(games,1058);
});

test('1手の試算は商品とワザで区別し、向き別に計算。記録や手番には無関係',()=>{
  const {receipt,supports,postures,size}=api.worksheet;
  assert.equal(size,123);
  const card=(id,name)=>shelves({...setting(id),...(kits[id].a?{box:'AB'}:{})})[0].find(m=>m.name===name);
  const example=(id,name,faces,stats={})=>{
    const m=card(id,name);
    const dice=faces.map(f=>Array(6).fill(f));
    return postures.map((p,i)=>receipt(m,dice,faces,i,stats));
  };
  const roll=example('S04','かじる',['雷','鋼'],{weak:'雷',reduce:10,target:40});
  assert.deepEqual(roll.map(r=>r.damage),[50,20,50,20,20,20]);
  assert.deepEqual(roll.map(r=>r.other),[0,20,0,20,20,20]);
  const miss=example('S04','ボルテッカー',['雷雷','雷'],{weak:'雷'});
  assert.ok(miss.every(r=>!r.ok&&r.damage===0&&r.self===120&&r.other===120));
  const recoil=example('S04','ボルテッカー',['雷雷','雷雷']);
  assert.deepEqual(recoil.map(r=>r.damage),[80,40,80,80,40,40]);
  assert.ok(recoil.every(r=>r.self===90));
  assert.deepEqual(example('S04','10まんボルト',['雷雷','雷']).map(r=>r.ownDice),[0,-2,-2,-2,0,0]);
  assert.deepEqual(example('S05','とっしん',['空','空']).map(r=>r.self),[120,100,120,100,120,120]);
  assert.deepEqual(example('S05','はねまわる',['空空','空']).map(r=>r.damage),[70,20,40,40,20,20]);
  assert.deepEqual(example('S03','からにこもる',['水','雷'],{hp:110,weak:'水'}).map(r=>r.self),[110,110,110,120,110,110]);
  assert.ok(example('S03','からにこもる',['水','雷'],{weak:'水'}).every(r=>r.shield===20&&!r.damage));
  assert.deepEqual(example('S06','バリアー',['超','超']).map(r=>r.shield),[50,20,50,20,20,20]);
  assert.equal(example('S02','フレアストーム',['炎炎','炎鋼','炎'])[0].damage,60);
  assert.equal(example('T02e','ドラゴンバースト',['炎雷','雷雷','草'])[0].damage,70);
  assert.equal(example('S09','はどうナックル',['闘','闘'],{hp:80})[0].damage,50);
  assert.equal(example('S09','はどうナックル',['闘','闘'],{hp:90})[0].damage,20);
  assert.equal(example('S03','みずでっぽう',['水','鋼'])[3].damage,30);
  assert.equal(example('T02a','みずでっぽう',['水','鋼'])[3].damage,10);
  assert.equal(example('T02f','タマゴうみ',['空','空'],{hp:20})[0].self,120);
  for(const [id,name] of [['T02a','つじぎり'],['T02c','だましうち'],['S04','エレキラッシュ']]) {
    assert.ok(card(id,name));assert.ok(example(id,name,['草','炎']).every(r=>r===null));
  }
  assert.throws(()=>receipt(card('S04','かじる'),[['雷']],['水'],0));
  assert.throws(()=>receipt(card('S04','かじる'),[['雷']],['雷'],6));
  let n=0,checks=0;
  for(const k of [...bases,...boxes]) {
    const cfg={...setting(k.id),...(k.a?{box:'AB'}:{})};
    const {dice}=recommend(cfg);
    const list=shelves(cfg)[0].filter(supports);
    assert.ok(list.length);n+=list.length;
    for(const m of list) for(const d of [dice,dice.slice(0,2),dice.slice(1),[dice[0],dice[2]]])eachFace(d,faces=>{
      const ok=pay(m.cost,faces);
      postures.forEach((_,pose)=>{
        const r=receipt(m,d,faces,pose);
        assert.equal(r.ok,ok);
        assert.ok(r.self>=0&&r.self<=120&&r.other>=0&&r.other<=120&&r.damage>=0);
        if(!ok)assert.ok(!r.damage&&r.self===120&&r.other===120);
        checks++;
      });
    });
  }
  assert.equal(n,123);assert.equal(checks,n*(216+3*36)*6);
  console.log('1手の試算・出目と向きの検査',checks);
});

const oriented=all.filter(k=>!k.steps).map(k=>recommend(api.directionSetting(k.id),null,'direction'));
const byId=id=>oriented.find(p=>p.cfg.id===id);
test('向きつきの初期構成は全23種で4枚発動可能。2個の3組と通常3個を6方向で検算',()=>{
  const permitted=(hand,faces)=>{
    const answers=new Set();
    for(let i=0;i<5**faces.length;i++) {
      const pile=[[],[],[],[],[]];
      faces.forEach((face,d)=>pile[Math.floor(i/5**d)%5].push(face));
      let mask=0;
      if(pile.slice(1).every((bin,j)=>{
        if(!bin.length)return true;
        mask|=1<<j;
        return pay(hand[j].cost,bin);
      }))answers.add(mask);
    }
    return answers;
  };
  let seen=0;
  for(const a of oriented){
    const first=puzzle.start([a,byId('S03')],0,true);
    assert.ok(first.hands[0].every(m=>puzzle.supports(m)&&count(m.cost,a.dice)>0));
    assert.equal(first.ids.length,2);
    for(const ids of [[0,1],[0,2],[1,2],[0,1,2]]) {
      const s=ids.length===2?puzzle.chooseDice(first,ids):{...first,number:3,ids};
      eachFace(ids.map(i=>a.dice[i]),faces=>{
        const legal=permitted(s.hands[0],faces);
        for(let i=0;i<6;i++) {
          const r=puzzle.roll(s,faces,null,i);
          assert.equal(r.pose,i);
          const alloc=puzzle.allocations(r), mask=puzzle.autoPick(r);
          assert.deepEqual(new Set(alloc.keys()),legal);
          assert.ok(legal.has(mask)&&(mask!==0||legal.size===1));
          let used=0;
          alloc.get(mask).parts.forEach((bits,j)=>{
            assert.equal(used&bits,0);
            if(bits)assert.ok(pay(s.hands[0][j].cost,faces.filter((f,k)=>bits&(1<<k))));
            used|=bits;
          });
          const next=puzzle.settle(r,mask).state;
          assert.equal(next.rest[0],mask);assert.equal(next.turn,1);
          seen++;
        }
      });
    }
  }
  assert.equal(seen,44712);console.log('向きつきの全出目・割り当て検算',seen);
});
test('先攻、方向、弱点、複数選択、使用制限、軽減と個数変更の消費、0個と負の個数',()=>{
  const a=byId('S04'),b=byId('S03');
  let s=puzzle.start([a,b],0,true);
  assert.throws(()=>puzzle.chooseDice(s,[0,0]));
  assert.throws(()=>puzzle.chooseDice(s,[1]));
  assert.throws(()=>puzzle.roll(s,['雷','雷','雷'],null,0));
  const bit=(s,name)=>1<<s.hands[s.turn].findIndex(m=>m.name===name);
  const find=(s,mask,pose,ids=s.ids)=>{
    const u=puzzle.chooseDice(s,ids);
    let r;
    eachFace(ids.map(i=>u.dice[u.turn][i]),f=>{
      const cand=puzzle.roll(u,f,null,pose);
      if(puzzle.allocations(cand).has(mask))r=cand;
    });
    assert.ok(r);return r;
  };
  const first=bit(s,'かじる')|bit(s,'アイアンテール');
  const move=find(s,first,0,[0,1]);
  assert.throws(()=>puzzle.chooseDice(move,[1,2]));
  const x=puzzle.settle(move,first);
  assert.equal(x.line.damage,80);
  assert.equal(x.line.facing,30);assert.equal(x.line.bonus,20);
  assert.equal(x.state.guards[0],10);
  assert.equal(x.state.ids.length,3);
  const defend=bit(x.state,'みずでっぽう');
  s=puzzle.settle(find(x.state,defend,0),defend).state;
  assert.equal(s.hp[0],100);assert.equal(s.guards[0],0);
  const prior=puzzle.roll(s,s.ids.map(i=>a.dice[i][0]),null,0);
  assert.ok([...puzzle.allocations(prior).keys()].every(k=>!(k&first)));
  assert.throws(()=>puzzle.settle(prior,first));
  const again=puzzle.start([a,b],0,true);
  const charge=bit(again,'10まんボルト');
  const fewer=puzzle.settle(find(again,charge,1,[1,2]),charge).state;
  assert.equal(fewer.delta[0],-2);
  const nextState=puzzle.settle(find(fewer,defend,0),defend).state;
  assert.equal(nextState.ids.length,1);
  const attempt=puzzle.roll(nextState,null,rng(1));
  assert.equal(puzzle.settle(attempt,puzzle.autoPick(attempt)).state.delta[0],0);
  const gas=byId('T01f'), opening=puzzle.start([gas,a],0,true);
  const fog=bit(opening,'どくガス');
  const mask=find(opening,fog,4);
  const blank=puzzle.settle({...mask,delta:[0,-2]},fog).state;
  assert.equal(blank.ids.length,0);
  const empty=puzzle.roll(blank,[],null,1);
  assert.equal(puzzle.allocations(empty).size,1);
  assert.equal(puzzle.settle(empty,0).state.delta[1],0);
  assert.equal(puzzle.settle({...mask,delta:[0,-3]},fog).state.done,'range');
  const fail=puzzle.roll({...again,rest:[15,0]},null,rng(10));
  assert.equal(puzzle.settle(fail,0).state.rest[0],0);
  assert.equal(puzzle.settle({...fail,number:120},0).state.done,'limit');
});
test('向きつきCPUの23種総当たり。使ったカードは休み、交代・終了が有限回で完了',()=>{
  let count=0,longest=0,tie=0,caps=0,range=0;
  const random=rng(267531);
  for(const a of oriented)for(const b of oriented)for(const i of [0,1]){
    let s=puzzle.start([a,b],i,true);
    while(s.done===null&&s.number<=120){
      const p=s.turn;
      assert.equal(s.ids.length,(s.number===1?2:3)+s.delta[p]);
      const roll=puzzle.roll(s,null,random),mask=puzzle.autoPick(roll);
      assert.equal(mask&s.rest[p],0);
      const {state,line}=puzzle.settle(roll,mask,random);
      assert.equal(state.turn,1-p);
      assert.equal(state.guards[1-p],0);assert.equal(state.guards[p],line.guard);
      assert.equal(state.delta[p],line.ownDice);
      assert.ok(state.hp.every(x=>x>=0&&x<=120));
      s=state;
    }
    assert.notEqual(s.done,null);
    if(s.done==='limit')caps++;
    else if(s.done==='range')range++;
    else if(s.done==='unknown')tie++;
    else assert.equal(s.hp[1-s.done],0);
    count++;longest=Math.max(longest,s.number-1);
  }
  assert.equal(count,1058);console.log('向きつき',count,'最長',longest,'同時0',tie,'上限',caps,'個数不足',range);
});
test('Web Audioの原音、曲の継ぎ目と音量、勝敗音を確認',()=>{
  const make=Function(html.split('<script id="music">')[1].split('</script>')[0]+';return diceMusic')();
  const sounds=['loop','win','loss','even','roll','hit','rest'].map(name=>{
    const {rate,samples}=make(name);
    assert.equal(rate,22050);
    assert.ok(samples.every(v=>Number.isFinite(v)&&Math.abs(v)<.95));
    assert.ok(samples.some(v=>Math.abs(v)>.05));
    assert.ok(samples[0]===0&&samples.at(-1)===0);
    return samples;
  });
  assert.ok(sounds[0].length/22050>16);
  assert.notDeepEqual(sounds[1],sounds[2]);
});

const handCache=new Map();
function withCard(id,name) {
  const tag=id+name;
  if(handCache.has(tag))return handCache.get(tag);
  const cfg=api.directionSetting(id);
  if(api.kits[id].promo?.name===name)cfg.promo=true;
  const list=api.shelves(cfg)[0],i=list.findIndex(m=>m.name===name);
  if(i<0)throw Error(tag);
  const indices=[i,...byId(id).hands[0].filter(j=>j!==i)].slice(0,4);
  const p=api.recommend(cfg,[indices],'direction');
  handCache.set(tag,p);
  return p;
}

// 実際の手持ちから指定の1枚に使える出目を、モデルの判定とは独立に探す。
function rollFor(id,name,pose,opponent='S05',modify=s=>s) {
  const p=withCard(id,name),b=typeof opponent==='string'?byId(opponent):opponent;
  const base=puzzle.start([p,b],0,true);
  let s={...base,ids:[0,1,2],number:3};
  if(name==='リフレクション')s.last=[null,base.hands[1][0]];
  if(s.goals.length)s=puzzle.aim(s,0);
  s=modify(s);
  let found;
  eachFace(s.ids.map(j=>p.dice[j]),f=>{if(!found&&pay(s.hands[0][0].cost,f))found=f});
  assert.ok(found,id+name);
  const r=puzzle.roll(s,found,null,pose);
  assert.ok(puzzle.allocations(r).has(1),id+name);
  return r;
}
function sequence(...draws) {
  return ()=>{assert.ok(draws.length,'予定外の追加抽選');return (draws.shift()+0.1)/6};
}
const act=(id,name,pose,rng=sequence())=>puzzle.settle(rollFor(id,name,pose),1,rng);
test('23セット全207件の手持ち、発動可能性、6方向の決定、CPUの選択と再描画の一貫性',()=>{
  const expected=[8,8,8,8,8,8,8,8,8,8,8,10,10,10,10,10,9,10,10,10,10,10,10];
  let n=0,angles=0,added=0;
  const random=rng(20261231);
  for(const [index,k] of [...bases,...boxes].entries()) {
    const cfg=api.directionSetting(k.id);
    if(k.promo)cfg.promo=true;
    const rows=shelves(cfg)[0];
    assert.equal(rows.length,expected[index]);
    for(const card of rows) {
      assert.ok(puzzle.supports(card));
      if(!api.worksheet.supports(card))added++;
      const p=withCard(k.id,card.name);
      assert.ok(valid(p));
      assert.equal(api.rowsFor(p,0)[0],card);
      assert.equal(puzzle.check(p,true),'');
      const ways=count(card.cost,p.dice);
      assert.ok(ways>0);
      assert.equal(odds(card.cost,p.dice).hit,ways);
      for(let pose=0;pose<6;pose++){
        const rolled=rollFor(k.id,card.name,pose);
        const before=JSON.stringify(rolled);
        const preview=puzzle.tally(rolled,1);
        const mask=puzzle.autoPick(rolled);
        assert.ok(mask>0&&puzzle.allocations(rolled).has(mask));
        assert.deepEqual(preview,puzzle.tally(rolled,1));
        assert.equal(puzzle.autoPick(rolled),mask);
        const {line,state}=puzzle.settle(rolled,1,random);
        assert.equal(JSON.stringify(rolled),before,'元の手番を変更しない');
        assert.equal(state.turn,1);assert.equal(state.rest[0],1);
        assert.equal(state.last[0],card);
        assert.equal(line.selected[0],card);
        assert.equal(line.damage,line.raw+line.bonus-line.blocked);
        assert.equal(state.hp[1],Math.max(0,120-line.damage));
        assert.ok(state.hp.every(n=>Number.isInteger(n)&&n>=0&&n<=120));
        assert.equal(line.pending.length,0);
        if(!preview.pending.length)assert.deepEqual(line.nextHp,preview.nextHp);
        angles++;
      }
      n++;
    }
  }
  assert.equal(n,207);assert.equal(n,puzzle.size);assert.equal(angles,1242);assert.equal(added,84);
  console.log('全23セット',n,'件・追加',added,'件・発動検査',angles);
});
test('エレキラッシュは弱点なし。連続成功、向きのみ不一致、エネ不足、軽減、KO、強制上限',()=>{
  const r=rollFor('S04','エレキラッシュ',0,'S03');
  const dice=r.dice[0];
  const good=dice.map(d=>d.findIndex(f=>f.includes('雷'))),bad=dice.map(d=>d.findIndex(f=>!f.includes('雷')));
  assert.ok([...good,...bad].every(j=>j>=0));
  const first=puzzle.tally(r,1);
  assert.deepEqual([first.damage,first.bonus,first.pending.length],[20,0,1]);
  let x=puzzle.settle(r,1,sequence(...good,2,...good,1));
  assert.equal(x.line.damage,60);assert.equal(x.line.bonus,0);assert.equal(x.state.miss[0],false);
  assert.match(x.line.notes.join(''),/3回命中.*向きで終了/);
  x=puzzle.settle(r,1,sequence(...bad,0));
  assert.equal(x.line.damage,20);assert.equal(x.state.miss[0],true);
  assert.match(x.line.notes.join(''),/エネ不足/);
  const twice=puzzle.settle({...r,guards:[0,10]},1,sequence(...good,3));
  assert.equal(twice.line.damage,20);assert.equal(twice.line.blocked,20);
  assert.equal(puzzle.settle({...r,hp:[120,20]},1,sequence()).state.done,0);
  const shielded={...r,effects:[{...r.effects[0],threshold:30},r.effects[1]]};
  let draws=0;
  x=puzzle.settle(shielded,1,()=>{draws++;return 0.75});
  assert.equal(x.line.damage,0);assert.equal(x.state.done,null);
  assert.equal(draws,4);
  const forced={...shielded,effects:[{...r.effects[0],threshold:30,force:0},r.effects[1]]};
  draws=0;
  x=puzzle.settle(forced,1,()=>{draws++;return 0.75});
  assert.equal(draws,3*63);
  assert.equal(x.state.done,'chain');assert.throws(()=>puzzle.roll(x.state));
  assert.equal(act('S04','エレキラッシュ',1).line.damage,20);
});
test('向きだけの連続と合計2・3回、最初の向きが外れた場合、最多色と相手の向き',()=>{
  assert.equal(act('T01d','サンダーチェイン',0,sequence(2,1)).line.damage,90);
  assert.equal(act('T01d','サンダーチェイン',1).line.damage,30);
  const r=rollFor('T01d','サンダーチェイン',0);
  r.effects[0].immune=true;
  let draws=0;
  assert.equal(puzzle.settle(r,1,()=>{draws++;return 0}).state.done,'chain');
  assert.equal(draws,63);
  assert.equal(act('T01d','ボルトラッシュ',1,sequence(4,0)).line.damage,70);
  assert.equal(act('T01d','ダブルサンダー',2,sequence(3)).line.damage,40);
  assert.equal(act('S11','ハリケーンテール',1,sequence(4,2)).line.damage,40);
  assert.equal(act('T02a','みずしゅりけん',1,sequence(0,5)).line.damage,40);
  assert.equal(act('T02a','ぶんしんのじゅつ',0,sequence(5)).line.damage,80);
  assert.equal(act('S07','ファントムトリック',2,sequence(3,0,1)).line.damage,90);
  assert.equal(act('T01f','ベノムスリップ',2,sequence(4)).line.damage,40);
  assert.equal(act('T01e','ジャイロボール',0,sequence(3)).line.raw,80);
  const psych=rollFor('S06','サイコキネシス',0,'S03');
  assert.equal(puzzle.settle(psych,1,sequence(4,4,4)).line.raw,80);
});

test('振り直しの対象は全投擲から選ぶ。0/1/2/5個、同じ実物の別の回、CPU、二重指定と再使用禁止',()=>{
  const j=act('T02c','ジュエルフラッシュ',2);
  assert.equal(j.state.effects[1].reroll,2);
  assert.equal(act('T02c','ほりかえす',0).state.effects[1].reroll,1);
  assert.equal(act('T02c','ほりかえす',1).state.effects[1].reroll,0);
  for(const ids of [[],[2],[0,1],[0,1,2,0,2]]) {
    const s={...j.state,ids};
    const faces=ids.map(i=>s.dice[1][i][0]);
    const r=puzzle.roll(s,faces,sequence(),1,true),n=Math.min(2,ids.length);
    assert.equal(r.pending,n);
    if(!n){
      assert.equal(puzzle.settle(r,0).state.effects[1].reroll,0);
      continue;
    }
    assert.equal(puzzle.allocations(r).size,0);
    assert.equal(puzzle.autoPick(r),null);
    assert.throws(()=>puzzle.settle(r,0));assert.throws(()=>puzzle.redirect(r,[0,0]));
    assert.equal(new Set(puzzle.redirectPick(r)).size,n);
    const selected=ids.length>3?[0,3]:ids.map((_,k)=>k);
    const result=puzzle.redirect(r,selected,sequence(4,5));
    assert.equal(result.pending,0);assert.throws(()=>puzzle.redirect(result,selected));
    assert.deepEqual(result.faces,faces.map((f,i)=>selected.includes(i)?s.dice[1][ids[i]][4+selected.indexOf(i)]:f));
    assert.deepEqual(r.faces,faces);assert.deepEqual(result.trail,[1]);
    assert.equal(puzzle.roll(s,faces,sequence(4,5),1).pending,0);
    const end=puzzle.settle(result,puzzle.autoPick(result),rng(23));
    assert.equal(end.state.effects[1].reroll,0);
  }
});
test('回復上限・配布・条件付き追加・前のどくガス・防御、弱点としきい値の順序',()=>{
  const a=rollFor('S01','アロマストーム',0);
  assert.equal(puzzle.settle({...a,hp:[100,120]},1).line.heal,20);
  const nap=rollFor('S05','ねころぶ',3);
  assert.equal(puzzle.settle({...nap,hp:[60,120]},1).line.heal,30);
  assert.equal(act('S03','カチカチこうら',3).line.guard,50);
  assert.equal(act('T01a','たえる',0).line.guard,40);
  assert.equal(act('T01a','たえる',5).line.guard,20);
  const gas=rollFor('T01f','どくどくヒール',0);
  assert.equal(puzzle.settle({...gas,hp:[40,120]},1).line.heal,0);
  const heal=puzzle.settle({...gas,hp:[40,120],gas:[true,false]},1);
  assert.equal(heal.line.heal,30);assert.equal(heal.state.gas[0],false);
  assert.equal(puzzle.settle(rollFor('T01f','どくガス',1),1).state.gas[0],true);
  const power=rollFor('T02d','パワフルスチール',0);
  assert.equal(puzzle.settle({...power,number:1},1).line.raw,60);
  assert.equal(puzzle.settle({...power,hit:[true,false]},1).line.raw,20);
  const atk=rollFor('S04','かじる',0,'S03');
  atk.effects[0].threshold=40;
  assert.equal(puzzle.settle({...atk,guards:[0,20]},1).line.damage,0);
  assert.equal(puzzle.settle({...atk,guards:[0,10]},1).line.damage,50);
  assert.equal(act('T02d','タイラントシールド',2).state.effects[1].threshold,40);
  assert.equal(act('T02d','こうてつボディ',4).state.effects[1].threshold,30);
  assert.equal(act('S10','そらをとぶ',1).line.raw,0);
  assert.equal(act('S10','そらをとぶ',0).state.effects[1].immune,true);
  assert.equal(act('T01b','そらをとぶ',4).line.raw,20);
  assert.equal(act('T01b','ウイングラッシュ',0).line.raw,20);
  assert.equal(act('T01b','もえつきる',2).line.damage,0);
  assert.equal(act('T02a','つじぎり',0).line.raw,60);
  assert.equal(act('T02c','だましうち',1).line.raw,40);
  assert.equal(puzzle.settle(rollFor('S10','ムーンフォース',0,'S11'),1).line.raw,70);
  assert.equal(act('S10','ムーンフォース',0).line.raw,30);
});
test('向き固定・禁止と解除、失敗、捨てた横向きと3回中の横向き、振り直し回数',()=>{
  const u=act('T01c','ぜったいれいど',0).state;
  assert.equal(u.ids.length,1);assert.equal(u.effects[1].force,-1);
  const stopped=puzzle.roll(u,null,sequence(4));
  assert.equal(stopped.pose,-1);assert.equal(stopped.retry,0);
  const resume=puzzle.settle(stopped,puzzle.autoPick(stopped)).state;
  assert.equal(resume.effects[1].force,null);
  assert.equal(act('S08','しそくえんざん',4).state.effects[0].force,4);
  assert.equal(act('S07','まっさかさま',5).state.effects[1].force,1);
  assert.equal(act('T02c','ころばす',0).state.effects[1].force,3);
  assert.equal(act('S10','スリーピーソング',2).state.effects[1].sleep,true);
  const asleep=rollFor('S01','やどりぎのタネ',4);
  asleep.effects[0].sleep=true;
  assert.equal(puzzle.settle(asleep,1).line.ownDice,0);
  assert.equal(puzzle.settle(asleep,1).line.damage,0);
  const x=act('T02f','チャンスタックル',0);
  assert.equal(x.state.effects[0].retry,2);
  assert.equal(act('T02f','チャンスタックル',5).state.effects[0].retry,1);
  assert.equal(act('T02f','ラッキーパンチ',3).state.effects[0].retry,0);
  const r=rollFor('S01','やどりぎのタネ',4);
  r.effects[0].float=true;
  const one=puzzle.retryPose({...r,retry:2},sequence(1));
  const two=puzzle.retryPose(one,sequence(0));
  assert.throws(()=>puzzle.retryPose(two));
  const div=puzzle.settle(two,1);
  assert.equal(div.line.damage,0);assert.equal(div.state.delta[0],1);assert.equal(div.state.delta[1],-1);
  const three=rollFor('T01d','ボルトラッシュ',0);
  three.effects[0].float=true;
  assert.equal(puzzle.settle(three,1,sequence(5,0)).line.damage,0);
  const gust=rollFor('S04','エレキラッシュ',0);
  gust.effects[0].float=true;
  assert.equal(puzzle.settle(gust,1,sequence(4,4,4,5)).line.damage,20);
});
test('チップ交換は選択した1個のチップだけ。余剰部品、CPU選択、履歴と再戦',()=>{
  const r=rollFor('T02a','へんげぎり',2),before=r.dice[0][0].slice();
  const edit={id:0,row:before.slice()};
  const other=puzzle.chipOptions(r,edit,2).find(f=>f!==before[2]);
  assert.ok(other);edit.row[2]=other;
  assert.throws(()=>puzzle.chipOptions(r,edit,1));
  assert.throws(()=>puzzle.settle(r,1,sequence(),null,{id:0,row:['炎炎',...edit.row.slice(1)]}));
  assert.throws(()=>puzzle.settle(r,1,sequence(),null,{id:0,row:[...edit.row.slice(0,5),'無無']}));
  assert.throws(()=>puzzle.settle(rollFor('T02a','へんげぎり',3),1,sequence(),null,edit));
  const {state,line}=puzzle.settle(r,1,sequence(),null,edit);
  assert.match(line.notes.join(''),/チップ交換/);
  assert.deepEqual(r.dice[0][0],before);assert.deepEqual(state.dice[0][0],edit.row);
  assert.deepEqual(state.dice[0].slice(1),r.dice[0].slice(1));
  const plan=withCard('T02a','へんげぎり');
  assert.ok(valid({...plan,dice:puzzle.settle(r,1).state.dice[0]}));
  assert.deepEqual(puzzle.start([plan,byId('S05')],0,true).dice[0][0],before);
});

test('先にねらった1枚と前の失敗、休み・指定・反射の条件、直前の選択順の保持',()=>{
  const a=withCard('T01a','ぎゃくじょうスイング'),b=withCard('T01f','いやがらせベノム');
  let s=puzzle.start([a,b],0,true);
  const goal=s.goals.find(i=>i!==0&&s.hands[0][i].cost.length>=2);
  assert.ok(Number.isInteger(goal));
  s=puzzle.aim(s,goal);
  const r=puzzle.roll(s,s.ids.map(i=>a.dice[i].find(f=>!f.includes('草'))),null,0);
  assert.throws(()=>puzzle.aim(r,0));assert.equal(puzzle.autoPick(r),0);
  const next=puzzle.settle(r,0).state;
  assert.equal(next.last[0],s.hands[0][goal]);assert.equal(next.rest[0],1<<goal);
  assert.equal(next.miss[0],true);
  const reply=puzzle.roll(next,b.dice.map(d=>d[4]),null,0);
  const responded=puzzle.settle(reply,1);
  assert.equal(responded.line.raw,70);
  const again=puzzle.aim(responded.state,0);
  assert.throws(()=>puzzle.aim(again,goal));
  const revenge=puzzle.settle(puzzle.roll(again,a.dice.map(d=>d[4]),null,4),1);
  assert.equal(revenge.line.raw,50);assert.equal(revenge.state.miss[0],false);
  assert.equal(act('T01a','ぎゃくじょうスイング',0).line.raw,10);
  assert.equal(act('T01f','いやがらせベノム',0).line.raw,20);

  const reflect=withCard('S06','リフレクション');
  const first=puzzle.start([reflect,b],0,true);
  const waiting=puzzle.roll(first,first.ids.map(i=>reflect.dice[i][4]),null,0);
  assert.ok(!puzzle.allocations(waiting).has(1));
  const base=rollFor('T02c','そそのかす',0,reflect);
  base.rest[1]=2;
  assert.ok(!puzzle.pinTargets(base).includes(1));assert.throws(()=>puzzle.settle(base,1,sequence(),1));
  const pinned=puzzle.settle(base,1,sequence(),0).state;
  assert.equal(pinned.goal,0);assert.throws(()=>puzzle.aim(pinned,1));
  const mat=puzzle.roll(pinned,reflect.dice.map(d=>d[4]),null,0);
  assert.deepEqual([...puzzle.allocations(mat).keys()],[0,1]);
  const res=puzzle.settle({...mat,guards:[10,0]},1);
  assert.equal(res.line.raw,40);assert.equal(res.line.bonus,20);assert.equal(res.line.damage,50);
  assert.equal(res.state.effects[1].pin,-1);
  const multi=puzzle.start([byId('S04'),reflect],0,true);
  const played=puzzle.roll(puzzle.chooseDice(multi,[0,1]),['鋼','雷'],null,0);
  const mult=puzzle.settle(played,5,sequence(),null,null,0);
  assert.equal(mult.state.last[0].name,'かじる');
  assert.equal(puzzle.settle(played,5).state.last[0].name,'アイアンテール');
  assert.throws(()=>puzzle.settle(played,5,sequence(),null,null,1));
});

test('増減を重ねて次の1回だけ消費。選択できる組、本体の2周目・3周目、0個と範囲外',()=>{
  const gain=act('S02','ヒートアップ',2);
  assert.equal(gain.state.delta[0],2);
  const next=puzzle.settle(puzzle.roll({...gain.state,rest:[1,15]},null,rng(17)),0).state;
  assert.equal(next.ids.length,5);
  assert.throws(()=>puzzle.chooseDice(next,[0,1,2,2,2]));
  const r=puzzle.chooseDice(next,[0,1,2,0,2]);
  const throw5=puzzle.roll(r,null,rng(2));
  assert.equal(puzzle.settle(throw5,puzzle.autoPick(throw5)).state.delta[0],0);
  const more=puzzle.settle(puzzle.roll({...gain.state,rest:[1,15],delta:[4,0]},null,rng(5)),0).state;
  assert.equal(more.ids.length,7);
  assert.equal(puzzle.chooseDice(more,[0,1,2,0,1,2,0]).ids.length,7);
  assert.equal(puzzle.settle(puzzle.roll({...gain.state,rest:[1,15],delta:[5,0]},null,rng(5)),0).state.done,'range');
  assert.equal(act('T02e','りゅうのはどう',1).state.delta[0],-2);
  assert.equal(act('S11','りゅうのはどう',1).state.delta[0],-1);
  assert.equal(act('S02','フレイムアップ',1).state.delta[0],-2);
  const lock=act('S06','メモリースキップ',5);
  assert.ok(lock.state.effects[1].lock);
  const after=puzzle.roll(lock.state,null,rng(88));
  assert.equal(puzzle.autoPick(after)&after.effects[1].lock,0);
  assert.equal(puzzle.settle(after,puzzle.autoPick(after)).state.effects[1].lock,0);
});
test('全207枚を含む手持ちで特殊効果を含む対戦を両先攻で進める',()=>{
  const samples=[];
  for(const k of [...bases,...boxes]) {
    const cfg=api.directionSetting(k.id);
    if(k.promo)cfg.promo=true;
    for(const m of shelves(cfg)[0])samples.push(withCard(k.id,m.name));
  }
  const random=rng(4927);
  let turns=0,played=0,limits=0;
  for(const [i,p] of samples.entries())for(const side of [0,1]){
    const plans=[p,samples[(i+37)%samples.length]];
    let s=puzzle.start(plans,side,true);
    while(s.done===null) {
      let r=puzzle.roll(s,null,random);
      while(puzzle.wantsRetry(r))r=puzzle.retryPose(r,random);
      const mask=puzzle.autoPick(r),ways=puzzle.allocations(r);
      assert.ok(ways.has(mask));assert.equal(mask&(s.rest[s.turn]|s.effects[s.turn].lock),0);
      if(s.goal>=0&&mask)assert.ok(mask&(1<<s.goal));
      if(s.effects[s.turn].pin>=0&&mask)assert.equal(mask,1<<s.goal);
      if(!mask)assert.equal(ways.size,1);
      let used=0;
      ways.get(mask).parts.forEach((bits,k)=>{
        if(bits)assert.ok(pay(s.hands[s.turn][k].cost,r.faces.filter((_,j)=>bits&(1<<j))));
        assert.equal(used&bits,0);used|=bits;
      });
      s=puzzle.settle(r,mask,random).state;
      assert.ok(s.number<=121);turns++;
      for(const i of [0,1])assert.ok(valid({...plans[i],dice:s.dice[i]}));
    }
    if(s.done==='limit'||s.done==='chain')limits++;
    played++;
  }
  assert.equal(played,414);assert.equal(limits,0);
  console.log('追加対戦',played,'試合',turns,'手','時間・連続上限',limits);
});

const {duel}=api;
function declared(id,name,pose,other='S05',edit=s=>s) {
  const p=withCard(id,name);
  let s=duel.start([p,typeof other==='string'?byId(other):other],0);
  s=edit({...s,number:3,ids:[0,1,2]});
  let f;
  const cast=duel.declare(s,0);
  eachFace(p.dice,row=>{if(!f&&pay(cast.hands[0][0].cost,row))f=row});
  return duel.roll(cast,f,sequence(),pose);
}
test('モンスターダイスバトル全207件。先に1枚を固定し、全6方向で成立・不発・交代・休みを独立検査',()=>{
  let total=0,failed=0,validMoves=0;
  const rand=rng(138132);
  for(const k of [...bases,...boxes]) {
    const cfg=api.directionSetting(k.id);
    if(k.promo)cfg.promo=true;
    for(const m of shelves(cfg)[0]) {
      const p=withCard(k.id,m.name),b=byId('S03');
      let s=duel.start([p,b],0);
      assert.equal(s.called,-1);assert.equal(s.faces,null);
      assert.throws(()=>duel.roll(s));assert.throws(()=>duel.finish(s));assert.throws(()=>duel.skip(s));
      if(m.name==='リフレクション')assert.throws(()=>duel.declare(s,0));
      s={...s,number:3,ids:[0,1,2],last:[null,s.hands[1][0]]};
      const pre=duel.forecast(s,0);
      assert.equal(pre.chance.hit,count(m.cost,p.dice));
      const locked=duel.declare(s,0);
      assert.equal(locked.called,0);assert.equal(duel.choice(locked),null);
      assert.throws(()=>duel.declare(locked,1));assert.throws(()=>duel.finish(locked));
      let good,bad;
      eachFace(p.dice,row=>{
        if(pay(m.cost,row))good??=row;
        else bad??=row;
      });
      assert.ok(good,k.id+m.name);validMoves++;
      for(let pose=0;pose<6;pose++){
        const roll=duel.roll(locked,good,sequence(),pose);
        assert.throws(()=>duel.declare(roll,1));assert.throws(()=>duel.roll(roll));
        assert.throws(()=>puzzle.settle(roll,2));
        assert.equal(duel.preview(roll).ok,true);
        assert.deepEqual([...puzzle.allocations(roll).keys()],[0,1]);
        const win=duel.finish(roll,rand);
        assert.equal(win.line.move,m);
        assert.equal(win.line.selected.length,1);
        assert.equal(win.line.success,!(["そらをとぶ","もえつきる"].includes(m.name)&&[1,2,3].includes(pose)));
        assert.equal(win.state.rest[0],1);assert.equal(win.state.turn,1);
        assert.equal(win.state.hp[1],Math.max(0,120-win.line.damage));
        assert.ok(win.state.hp.every(x=>x>=0&&x<=120));total++;
        if(!bad)continue;
        const miss=duel.roll(locked,bad,sequence(),pose);
        assert.equal(duel.preview(miss).ok,false);
        const lose=duel.finish(miss,sequence());
        assert.equal(lose.line.move,m);assert.equal(lose.line.success,false);
        assert.equal(lose.line.damage,0);assert.equal(lose.state.miss[0],true);
        assert.equal(lose.state.rest[0],1);assert.equal(lose.state.last[0],m);
        assert.deepEqual(lose.state.hp,[120,120]);assert.equal(lose.state.turn,1);
        assert.deepEqual(lose.state.delta,[0,0]);failed++;
      }
    }
  }
  console.log('先に宣言',validMoves,'枚・成立判定',total,'・エネ不足',failed);
  assert.equal(total,1242);assert.equal(validMoves,207);assert.ok(failed>1180);
});
test('宣言後の連続、上限、強制振り直し、前のエネ不足、ワザ指定、反射、交換と再戦',()=>{
  const s=declared('S04','エレキラッシュ',0,'S03');
  const rush=duel.finish(s,sequence(4,4,4,0,0,0,1,1));
  assert.equal(rush.line.damage,40);assert.equal(rush.state.miss[0],true);
  assert.equal(duel.finish({...s,hp:[120,20]},sequence()).state.done,0);
  const high=declared('T01d','サンダーチェイン',0);
  high.effects[0].immune=true;
  assert.equal(duel.finish(high,()=>0).state.done,'chain');
  assert.equal(duel.finish(declared('T01d','ボルトラッシュ',1),sequence(4,0)).line.raw,70);
  const a=withCard('S04','かじる'),r=declared('T02c','ジュエルフラッシュ',0,a);
  const h=duel.finish(r).state;
  const held=duel.declare(h,0);
  const rolled=duel.roll(held,a.dice.map(d=>d[4]),sequence(),1,true);
  assert.equal(rolled.pending,2);assert.throws(()=>duel.finish(rolled));
  const next=puzzle.redirect(rolled,[0,1],sequence(1,3));
  assert.equal(next.called,0);assert.throws(()=>duel.declare(next,1));
  assert.equal(duel.finish(next).line.move.name,'かじる');
  const b=withCard('T01f','いやがらせベノム');
  let t=duel.start([withCard('T01a','ハサミギロチン'),b],0);
  t=duel.finish(duel.roll(duel.declare(t,0),null,()=>.75)).state;
  assert.equal(t.miss[0],true);assert.equal(t.rest[0],1);
  const v=duel.finish(duel.roll(duel.declare(t,0),b.dice.map(d=>d[4]),sequence(),0));
  assert.equal(v.line.raw,70);assert.equal(duel.accepts(v.state,0),false);
  const mirror=withCard('S06','リフレクション');
  const forced=duel.finish(declared('T02c','そそのかす',0,mirror),sequence(),0);
  assert.equal(forced.state.called,0);assert.throws(()=>duel.declare(forced.state,1));
  const hit=duel.finish(duel.roll(forced.state,mirror.dice.map(d=>d[4]),sequence(),0));
  assert.equal(hit.line.damage,60);assert.equal(hit.state.called,-1);
  const g=declared('T02a','へんげぎり',0),change={id:0,row:g.dice[0][0].slice()};
  const f=puzzle.chipOptions(g,change,2).find(f=>f!==change.row[2]);
  change.row[2]=f;
  const changed=duel.finish(g,sequence(),null,change);
  assert.equal(changed.state.dice[0][0][2],f);
  assert.notEqual(duel.start([withCard('T02a','へんげぎり'),a],0).dice[0][0][2],f);
  const immune=duel.finish(declared('S10','そらをとぶ',0));
  assert.equal(immune.state.effects[1].immune,true);
  const plus=duel.finish(declared('S02','ヒートアップ',0));
  assert.equal(plus.state.delta[0],2);
  const out=duel.skip({...plus.state,rest:[1,15]});
  assert.equal(out.state.ids.length,5);assert.equal(out.state.rest[1],0);
});
test('モンスターダイスバトルのCPUが出目を得る前に選択。全23セット総当たりと、全207件を含む組の両先攻',()=>{
  const samples=[];
  for(const k of [...bases,...boxes]) {
    const cfg=api.directionSetting(k.id);if(k.promo)cfg.promo=true;
    for(const m of shelves(cfg)[0])samples.push(withCard(k.id,m.name));
  }
  const random=rng(2304207);
  let count=0,turns=0,max=0,cap=0,failed=0,won=0;
  function match(a,b,first) {
    let s=duel.start([a,b],first);
    assert.equal(s.ids.length,2);assert.equal(s.turn,first);
    while(s.done===null) {
      const p=s.turn;
      assert.ok(s.number<=120);
      assert.equal(s.faces,null);assert.equal(s.pose,null);
      if(s.called===-1){
        const pick=duel.choice(s);
        if(!pick){s=duel.skip(s).state;continue}
        assert.deepEqual(pick,duel.choice(s));
        assert.equal((s.rest[p]|s.effects[p].lock)&(1<<pick.i),0);
        s=duel.declare(s,pick.i);
      }
      const before=s.called;
      let r=duel.roll(s,null,random);
      if(duel.preview(r).ok)while(puzzle.wantsRetry(r))r=puzzle.retryPose(r,random);
      const outcome=duel.finish(r,random);
      assert.equal(outcome.line.move,s.hands[p][before]);
      assert.equal(outcome.state.rest[p],1<<before);
      assert.equal(outcome.line.selected.length,Number(pay(outcome.line.move.cost,r.faces)));
      assert.equal(outcome.state.turn,1-p);
      if(!outcome.line.success)failed++;
      s=outcome.state;turns++;
    }
    max=Math.max(max,s.number-1);
    if(typeof s.done==='number')won++;else if(['limit','chain'].includes(s.done))cap++;
    count++;
  }
  for(const a of oriented)for(const b of oriented)for(const i of [0,1])match(a,b,i);
  for(const [j,a] of samples.entries())for(const i of [0,1])match(a,samples[(j+29)%207],i);
  assert.equal(count,1472);assert.ok(failed>0);
  console.log('モンスターダイスバトル',count,'試合',turns,'手 失敗',failed,'最長',max,'決着',won,'上限',cap);
});

test('ダイスの放物運動、壁・接触、出目の抽選と上面、停止、再抽選されないダイスの固定',()=>{
  const visual=rng(992111),roll=rng(4821);
  let spins=0,contacts=0,draws=0;
  const die=byId('S04');
  for(const [w,h] of [[288,142],[354,176],[396,180],[930,220]])for(const n of [1,2,3,4,6,8]){
    const positions=new Set();
    for(let j=0;j<50;j++){
      const labels=Array.from({length:n},()=>Math.floor(roll()*6));
      const sim=api.toss(w,h,labels,visual),r=sim.unit;
      const start=sim.bodies.map(b=>[b.x,b.y]);
      sim.advance(180);
      assert.ok(sim.bodies.some((b,i)=>Math.hypot(b.x-start[i][0],b.y-start[i][1])>r*.8));
      assert.ok(sim.bodies.some(b=>b.z>0));
      sim.advance(750);
      assert.ok(sim.bodies.every(b=>b.bounces>0));
      assert.ok(sim.advance(sim.duration));
      for(const [i,b] of sim.bodies.entries()){
        assert.ok(b.x>=r&&b.x<=w-r&&b.y>=r&&b.y<=h-r);
        assert.equal(b.z+Math.abs(b.vx)+Math.abs(b.vy)+Math.abs(b.vz),0);
        assert.equal(api.cubeFaces(b).sort((a,b)=>b.surface-a.surface)[0].index,labels[i]);
        for(const c of sim.bodies.slice(i+1))assert.ok(Math.hypot(b.x-c.x,b.y-c.y)>=2.43*r);
        contacts+=b.contacts;draws++;
      }
      positions.add(sim.bodies.map(b=>Math.round(b.x)+','+Math.round(b.y)).join('|'));
      const settled=JSON.stringify(sim.bodies);sim.advance(9999);assert.equal(settled,JSON.stringify(sim.bodies));
      const retry=api.toss(w,h,labels,visual,sim.bodies,[0]);retry.advance(2000);
      assert.deepEqual(retry.bodies.slice(1).map(b=>[b.x,b.y]),sim.bodies.slice(1).map(b=>[b.x,b.y]));spins++;
    }
    assert.ok(positions.size>36);
  }
  const base=duel.declare(duel.start([die,byId('S03')],0),0);
  const hist=Array.from({length:3},()=>Array(6).fill(0));
  for(let i=0;i<60000;i++){
    const r=duel.roll(base,null,roll);
    [...r.indices,r.pose].forEach((j,k)=>hist[k][j]++);
    assert.ok(r.faces.every((f,j)=>f===r.dice[0][r.ids[j]][r.indices[j]]));
  }
  assert.ok(hist.every(row=>row.every(n=>n>9500&&n<10500)));
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)for(let k=0;k<6;k++){
    const r=duel.roll(base,null,sequence(i,j,k));
    assert.deepEqual([...r.indices,r.pose],[i,j,k]);
  }
  console.log('軌道検証',spins,'回',draws,'個 接触',contacts,'抽選の各面の最少・最多',Math.min(...hist.flat()),Math.max(...hist.flat()));
});

test('絵記号は投擲と結果で共通。23セットの全カードが基本値と向き、付帯条件を表示できる',()=>{
  assert.equal(html.match(/data:image\/webp;base64,/g).length,1);
  assert.ok(html.includes('stamp(ctx,path,50,50')&&html.includes('paintMark(ctx,value,dir)'));
  assert.doesNotMatch(html,/ctx\.fillText\(value|data-act="page" data-key="(?:digital|direction)"/);
  const facts=new Map();
  for(const k of [...bases,...boxes]) {
    const cfg=api.directionSetting(k.id);
    if(k.promo)cfg.promo=true;
    for(const m of shelves(cfg)[0]){
      const info=puzzle.facts(m);
      assert.ok(info.rules.length>0,k.id+' '+m.name);
      assert.doesNotMatch(JSON.stringify(info),/undefined|NaN|null/);
      assert.match(info.label,/^(?:基本 \d+|向きで変化|相手の基本)$/);
      if(info.label.startsWith('基本'))assert.equal(info.label,'基本 '+puzzle.basic(m));
      for(const rule of info.rules){
        assert.match(rule.mask,/^[立逆仰伏左右]*$/);
        assert.equal(new Set(rule.mask).size,rule.mask.length);
        assert.ok(rule.full&&rule.short);
      }
      facts.set(k.id+'/'+m.name,info);
    }
  }
  assert.equal(facts.size,207);
  const line=(id,mask)=>facts.get(id).rules.find(r=>r.mask===mask);
  assert.equal(line('S04/かじる','立仰').short,'＋30');
  assert.match(line('S04/10まんボルト','逆仰伏').short,/次の自分のダイス−2個/);
  assert.match(line('S04/エレキラッシュ','立仰').full,/全部ふり直し.*20.*向きだけ/);
  assert.match(line('S03/ハイドロアンガー','立仰伏').short,/HP40以下.*60/);
  assert.match(line('S03/からにこもる','伏').short,/HP＋30/);
  assert.match(line('S10/そらをとぶ','逆仰伏').short,/しっぱい/);
  assert.match(line('T01f/いやがらせベノム','立左右').short,/相手.*エネ不足.*50/);
  assert.match(line('T02b/じゃれつく','').short,/相手.*−1/);
  assert.match(line('T02c/ジュエルフラッシュ','立仰左右').full,/2個.*ふり直させる/);
  assert.match(line('T02d/タイラントシールド','立仰伏').full,/40以下.*0/);
  assert.equal(facts.get('T01b/そらをとぶ').label,'基本 20');
  assert.equal(facts.get('T01b/ウイングラッシュ').label,'基本 10');
  assert.equal(facts.get('S04/エレキラッシュ').weak,false);
});

test('23体を個別の輪郭で描き、各個体の表情を切り替える',()=>{
  const portrait=new Function(html.slice(html.indexOf('  const cast='),html.indexOf('  function actor('))+';return portrait')();
  assert.equal(portrait.length,23);
  const forms=new Set();
  portrait.forEach((svg,i)=>{
    assert.match(svg,/^<svg class="pilot".*viewBox="0 0 200 200"/);
    assert.ok(svg.includes('data-toy="'+i+'"'));
    assert.doesNotMatch(svg,/base64|<image|<foreignObject|undefined|NaN/);
    for(const key of ['eyesOpen','eyesGlad','eyesLow'])assert.equal(svg.split('class="'+key+'"').length-1,2);
    forms.add([...svg.matchAll(/ d="([^"]+)"/g)].map(m=>m[1]).join(' '));
  });
  assert.equal(forms.size,23);
});
test('向き6面の読み方と順番、カードと着地面の絵・色・回転が一致',()=>{
  const art=html.slice(html.indexOf('  const poseKey='),html.indexOf('  const partsOf='));
  const paint=html.slice(html.indexOf('  function paintMark('),html.indexOf('  const title=k=>'));
  const draws=[];
  const {poseKey,posesShort,headingIcon,paintMark}=new Function('stamp',art+paint+';return {poseKey,posesShort,headingIcon,paintMark}')((_,path,x,y,size,color,angle)=>draws.push([path,color,angle]));
  assert.equal(poseKey,'立逆仰伏左右');
  assert.deepEqual(posesShort,['たつ','さかさ','あおむけ','うつぶせ','ひだり','みぎ']);
  const forms=new Set();
  for(const [i,key] of [...poseKey].entries()){
    const svg=headingIcon(key);
    assert.ok(svg.includes('aria-label="'+posesShort[i]+'"'));
    draws.length=0;
    paintMark(null,key,true);
    const paths=[...svg.matchAll(/<path fill="([^"]+)" transform="rotate\((-?\d+) 12 12\)" d="([^"]+)"\/>/g)].map(([,c,n,d])=>[d,c,+n]);
    assert.deepEqual(draws,paths);
    assert.equal(draws.length>1,'仰伏'.includes(key));
    forms.add(JSON.stringify(paths));
  }
  assert.equal(forms.size,6);
});
