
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
  assert.equal(new Set(games.map(x=>x.id)).size,20);
  assert.equal(games.filter(g=>g.category==='board').length,6);
  const index=read('index.html');
  for(const g of games) {
    assert.ok(existsSync(resolve(root,g.file)));
    assert.ok(index.includes(`href="${g.file}"`));
    assert.ok((index + read('assets/illustrations.svg')).includes(`id="${g.art}"`));
  }
  assert.doesNotMatch(html,/<(?:script|audio|img|iframe|video)\b[^>]*src=|fetch\(|XMLHttpRequest|WebSocket|https?:\/\/pokeapi/i);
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
    assert.ok(first.hands[0].every(m=>api.worksheet.supports(m)&&count(m.cost,a.dice)>0));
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
      const {state,line}=puzzle.settle(roll,mask);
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
