'use strict';

// Run with Node and playwright-core. Optional argument: path to an extracted game.
const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');

async function verify(browser){
  const p=await browser.newPage({offline:true,viewport:{width:1366,height:768}});
  p.setDefaultTimeout(5000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.stack||e.message));
  p.on('requestfailed',req=>errors.push(req.url()));
  const dir=process.argv[2]||path.resolve(__dirname,'..');
  await p.goto(pathToFileURL(path.resolve(dir,'index.html')).href);
  const click=action=>p.locator(`[data-act="${action}"]`).first().click();
  await p.evaluate(()=>{
    sound=false;
    // Repeatable checks independent of the production dice.
    let state=317;
    Math.random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296);
    game.week={weather:1,fp:[5,6,7],q:0,grid:[],strategies:{},owner:0};
    game.stage='practice';
    render();
    fpRoll();
    for(let round=0;round<3;round++){
      const s=game.week.session;
      for(const x of s.cars)x.auto=true;
      while(!s.done)qSecond(s);
      qRun();
    }
    delete game.live.formation;
    delete game.live.startLights;
    game.live.paused=true;
    render();
  });
  for(const [width,height] of [[1366,768],[375,812]]){
    await p.setViewportSize({width,height});
    await p.emulateMedia({reducedMotion:'reduce'});
    const sample=()=>p.evaluate(()=>{
      const c=$('.aerial canvas'),ctx=c.getContext('2d');
      const pixels=ctx.getImageData(0,0,c.width,c.height).data;
      let sum=0,paint=0;
      for(let i=0;i<pixels.length;i+=16){
        sum+=pixels[i];
        if(pixels[i+1]>175)paint++;
      }
      return {sum,paint,width:c.width,height:c.height};
    });
    const frame=async()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    await frame();
    const initial=await sample();
    assert.ok(initial.width>=240&&initial.height>=160&&initial.paint>50);
    await p.locator('[data-lens="3"]').click();
    await frame();
    assert.notEqual((await sample()).sum,initial.sum);
    await p.locator('[data-lens="-1"]').click();
    await frame();
    await p.evaluate(()=>{game.live.phase=.15});
    await frame();
    assert.notEqual((await sample()).sum,initial.sum);
    await p.evaluate(()=>{game.live.phase=0});
  }
  await p.setViewportSize({width:1366,height:768});
  await click('order:3');
  await p.locator('#orderSlider').fill('8');
  await click('orderTyre:H');
  await click('schedule:3');
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>{
    const car=game.live.cars.find(c=>c.id===3);
    return [car.order,car.orderTyre];
  }),[8,'H']);
  await click('order:3');
  await click('clearOrder:3');
  await click('advance');
  assert.ok(await p.evaluate(()=>game.live.paused&&game.live.prompts.length>0));
  await p.reload();
  await p.evaluate(()=>{
    // Stop the live race before discarding its queued pit choices.
    cancelAnimationFrame(raf);
    clearInterval(pitTimer);
    sheet.close();
    sound=false;
    let seed=317;
    Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
    game=season();
    render();
  });
  for(const [count,len] of [[1,5],[4,10],[2,24]]){
    const result=await p.evaluate(({count,len})=>{
      const check=(ok,why)=>{if(!ok)throw Error('round '+game.round+' '+why)};
      game=season([4,6,9,7].slice(0,count),len);
      render();
      let sectorCount=0;
      for(let i=0;i<len;i++){
        check(game.round===i,'round');
        for(let j=0;j<count;j++){
          check(game.stage==='board'&&game.turn===(i+j)%count,'rotation');
          game.draw=planDraw([dice(6),dice(6)]);
          if(i<2)game.draw.card=0; // Reserve the resources for the design check below.
          settleDraw();
        }
        check(game.stage==='practice'&&game.week.owner===i%count&&game.players.every(p=>p.boardCard.round===i),'draws');
        game.week.weather=1+(i%3);
        render();
        const rivals=game.factories.filter(f=>ownerOf(f)===f);
        check(rivals.every(f=>f.boardCard.round===i&&game.week.strategies[f.team].fp.length===3),'AI board and practice');
        const snapshot=JSON.stringify(rivals);
        practiceRivals();
        check(JSON.stringify(rivals)===snapshot,'no duplicate AI actions');
        for(let j=0;j<count;j++){
          const f=workshop();
          if(i===1){
            const job=design(f,0,1,2,1);
            check(!!job,'design');
            rush(f,job);
          }
          if(f.inventory.length){
            equip(f,0,f.inventory[0]);
            check(spec(f,0)[1]>spec(f,1)[1],'seat independence');
          }
          for(let z=0;z<3;z++)fpRoll();
          const suggested=teams[player().id].crew.map(id=>forecastPlan(id));
          const read=selector=>Array.from(document.querySelectorAll(selector),el=>el.textContent);
          check(String(read('.fpPlans .sequence'))===String(suggested),'FP3 driver advice');
          check(String(read('.editPlan .sequence'))===String(suggested),'setup differs from FP3');
          if(!i&&!j){
            const first=suggested[0][0];
            fit(0,first==='M'?'0S':'0M');sheet.close();
            check(strategy().tyres[0]!==suggested[0]&&strategy().tyres[1]===suggested[1],'preserve manual edit');
            fit(0,'best');sheet.close();
            check(String(strategy().tyres)===String(suggested),'restore driver advice');
          }
          fpRoll();
        }
        check(game.stage==='qualify','qualify');
        // Capture before the first actual rain reading changes the live stop window.
        const gridPlans=drivers.map((_,id)=>teamOf(id)?forecastPlan(id):null);
        for(let round=0;round<3;round++){
          const s=game.week.session;
          check(!!$('.qCircuit canvas')&&$('#qTower').children.length===qSizes[round],'Q'+(round+1)+' map');
          for(const x of s.cars)x.auto=true;
          while(!s.done)qSecond(s);
          qRun();
        }
        check(game.stage==='race','race');
        const r=game.live;
        for(const x of r.cars)check(x.plan===gridPlans[x.id],'race start plan '+x.id+' '+x.plan+' vs '+gridPlans[x.id]);
        r.auto=true;
        delete r.startLights; delete r.formation;
        let n=0;
        while(game.stage==='race'&&!r.runIn&&n<500){stepSector();n++}
        check(n===current().laps*3,'sectors');
        check(r.runIn&&r.lap===current().laps&&!game.finished[i],'wait for chequered flag');
        const active=r.cars.filter(x=>!x.out);
        check(active.every(x=>x.crossAt>=0&&x.crossAt<current().baseLap),'crossing times');
        const before=JSON.stringify(game.scores);
        advanceFlag(r,500);
        check(game.stage==='race'&&JSON.stringify(game.scores)===before,'early classification');
        advanceFlag(r,8000);
        const after=JSON.stringify(game.scores);
        advanceFlag(r,8000);
        check(after===JSON.stringify(game.scores),'duplicate awards');
        sectorCount+=n;
        check(game.players.every(p=>!p.care&&!p.qualify&&!p.boost),'temporary effects');
        check(game.stage==='result'&&r.cars.length===22&&game.finished.length===i+1,'result');
        check(game.reports[i].rows.every(x=>Number.isFinite(x.gap)&&x.stints.length===x.stops+1),'reports');
        check(game.factories.every(f=>f.jobs.length<=2&&ownerOf(f).money>=0),'budgets');
        game.showAwards=false;
        render();
        if(i!==len-1)$('[data-act=finish]').click();
      }
      check(game.scores.reduce((s,x)=>s+x.wins,0)===len,'wins');
      check(game.scores.reduce((s,x)=>s+x.pod,0)===len*3,'podiums');
      const total=game.scores.reduce((s,x)=>s+x.pts,0);
      check(total===len*101&&game.teamScores.reduce((s,x)=>s+x.pts,0)===total,'scores');
      check(game.factories.every(f=>f.inventory.length>0),'delivery');
      const tech=spec(game.factories[4],0);
      // Exercise the actual finish button, skipping only the 3D ceremony.
      const original=podium;
      podium=()=>{};
      $('[data-act=finish]').click();
      podium=original;
      check(game.stage==='end','summary');
      $('[data-act=next]').click();
      check(game.year===2&&game.round===0&&game.factories.every(f=>!f.inventory.length&&!f.jobs.length&&f.base.every(v=>v<=12)),'season rollover');
      check(game.factories[4].base[1]===Math.round(tech[1]*(game.rule===1?.075:.2)),'tech inheritance');
      return {count,len,sectorCount,total};
    },{count,len});
    console.log(result);
  }
  await p.emulateMedia({reducedMotion:'reduce'});
  const settled=()=>p.waitForFunction(()=>!busy);
  await p.evaluate(()=>{
    sound=false;
    game=season([4],5);
    game.pos=18;
    render();
    const seq=[.99,.99,.99];
    Math.random=()=>seq.shift()??.5;
  });
  assert.deepEqual(await p.evaluate(()=>[$('#tiles').children.length,$('#tiles .flag')===null,
    $('.raceStop').textContent.includes(current().name),$('.raceStop').textContent.includes(circuits[game.order[1]].name)]),[24,true,true,true]);
  await click('tile:6');
  assert.equal(await p.locator('.deckList li.loss').count(),3);
  await click('close');
  // Interrupt a double six after it is saved. The card and position cannot reroll.
  await p.evaluate(()=>{$('.roll').click();$('.roll').click()});
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>[game.draw,game.step,game.pos]),[{rolls:[6,6],steps:12,target:6,card:5},1,18]);
  await p.evaluate(()=>sound=false);
  await click('roll');await settled();
  assert.deepEqual(await p.evaluate(()=>[game.stage,game.pos,game.turn,game.step,game.played,game.round,!!game.draw,
    player().money,player().boardCard.bad,!!$('.receipt.loss')]),['practice',6,0,1,1,0,false,40,true,true]);
  await p.reload();
  await click('fp');
  assert.ok(await p.evaluate(()=>{
    sound=false;
    const p=player(),ids=teams[p.id].crew;
    const deltas=ids.map(id=>[baseTime(id,true),baseTime(id),wearRate('M','均衡',false,'',id)]);
    p.care=0;p.qualify=0;
    const close=(a,b)=>Math.abs(a-b)<1e-7;
    return ids.every((id,i)=>close(deltas[i][0]-baseTime(id,true),.5)&&close(deltas[i][1],baseTime(id))
      &&close(deltas[i][2]/wearRate('M','均衡',false,'',id),1.12));
  }));
  await p.evaluate(()=>{
    game=season([4,6],10);
    render();
    const seq=[.2,.4,0];
    const rng=Math.random;
    Math.random=()=>seq.shift()??rng();
  });
  await click('roll');await settled();
  assert.deepEqual(await p.evaluate(()=>[game.pos,game.turn,game.played,game.players[0].money,game.stage,player().money]),[5,1,1,60,'board',40]);
  await p.evaluate(()=>{
    const seq=[.99,.99,.01],rng=Math.random;
    Math.random=()=>seq.shift()??rng();
  });
  await click('roll');await settled();
  assert.deepEqual(await p.evaluate(()=>[game.pos,game.turn,game.played,game.players[1].money,game.stage,game.week.owner]),[17,0,2,60,'practice',0]);
  await p.evaluate(()=>{
    const original=podium;podium=()=>{};
    for(let i=0;i<9;i++)fpRoll();
    for(let round=0;round<3;round++){
      const s=game.week.session;
      for(const x of s.cars)x.auto=true;
      while(!s.done)qSecond(s);
      qRun();
    }
    $('[data-act=skip]').click();$('[data-act=auto]').click();$('[data-act=allIn]').click();$('[data-act=finish]').click();
    podium=original;
  });
  assert.deepEqual(await p.evaluate(()=>[game.turn,game.played,game.stage,game.pos,game.round,'rest' in game]),[1,0,'board',17,1,false]);
  assert.deepEqual(await p.evaluate(()=>{
    const cash=player().money,cards=workshop().cards;
    stamp('lab');stamp('boost');stamp('risk');stamp('chance');
    return [player().sets,player().stamps.length,game.players[0].stamps,player().money-cash,workshop().cards-cards];
  }),[1,0,['funds'],8,2]);
  assert.deepEqual(await p.evaluate(()=>{
    game=season([4],5);game.rest=3;game.pendingDie=4;render();render();
    return ['rest' in game,player().money,game.draw.rolls.length,game.draw.rolls[0]];
  }),[false,43,2,4]);
  await p.evaluate(()=>{game=season([4],5);game.pos=20;game.stage='decision';game.secondLeg=4;render()});
  await click('roll');await settled();
  assert.deepEqual(await p.evaluate(()=>[game.pos,game.stage,game.played,player().boardCard.kind]),[0,'practice',1,'start']);
  assert.ok(await p.evaluate(()=>{
    game=season([4],24);game.round=23;render();
    if(board.includes('gp')||!board.every(k=>decks[k]))return false;
    for(let pos=0;pos<24;pos++)for(let a=1;a<=6;a++)for(let b=1;b<=6;b++){
      game.pos=pos;
      const d=planDraw([a,b]);
      if(d.target!==(pos+a+b)%24||!decks[board[d.target]].cards[d.card])return false;
    }
    for(const deck of Object.values(decks))for(const [,prize] of deck.cards){
      player().money=0;workshop().cards=0;workshop().tunnel=0;
      const text=applyPrize(prize);
      if(!text||text.includes('NaN')||player().money<0||workshop().cards<0||workshop().tunnel<0)return false;
    }
    return true;
  }));
  console.log('One roll per team, draws, saved rolls, stamps and all 864 moves passed.');
  // Both drivers can have different release times and risk settings on the same clock.
  await p.evaluate(()=>{
    sound=false;
    game=season([9,4],5,1,true);
    game.week={weather:1,fp:[],q:0,grid:[],strategies:{},owner:0,attempt:0};
    game.stage='qualify';render();
  });
  // The map must match the clock, not animate drivers waiting in the pits.
  assert.equal(await p.locator('.aerial canvas').getAttribute('data-cars'),'0');
  assert.ok(await p.evaluate(()=>{
    const out={state:'out',wait:120,outTime:120};
    const x={state:'fly',sectors:[],elapsed:15,lap:[30,36,30]};
    const a=qLocation(x).t;
    x.lap[0]+=1.35;x.slowAt={sector:0,time:15};
    if(a!==qLocation(x).t||qLocation(x,.5).t<=a)return false;
    x.elapsed=49.35;x.sectors=[31.35];
    return qLocation(out).pit===.5&&Math.abs(qLocation(x).t-.5)<1e-6&&
      qLocation({state:'in',wait:1}).pit>0&&!qLocation({state:'box'})&&!qLocation({state:'queue'});
  }));
  await click('qRisk:17:极限');await click('qSend:0');await click('qTeam');
  await click('qSend:3');await click('qTeam');
  await click('qJump');
  assert.deepEqual(await p.evaluate(()=>{
    const s=game.week.session,v=s.cars.find(x=>x.id===0),h=s.cars.find(x=>x.id===17);
    return [s.clock,s.paused,v.push,v.state,h.risk,h.tries,s.cars.find(x=>x.id===3).state];
  }),[1020,true,false,'out','极限',0,'out']);
  const qFrame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  const qSample=()=>p.evaluate(()=>{
    const c=$('.aerial canvas');
    const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    let sum=0;
    for(let i=0;i<data.length;i+=16)sum+=data[i];
    if(+c.dataset.cars!==game.week.session.cars.filter(qOnTrack).length)throw Error('map car count');
    return sum;
  });
  for(const width of [1366,375]){
    await p.setViewportSize({width,height:768});
    await qFrame();
    const image=await qSample();
    assert.ok(image>0);
    assert.equal(image,await qSample());
    await p.locator('[data-follow="3"]').click();
    await qFrame();
    assert.equal(await p.locator('canvas').getAttribute('data-follow'),'3');
    assert.notEqual(await qSample(),image);
    await click('qDisplay:1');
    assert.equal(await p.locator('#qRows .tr').count(),23);
    await click('qDisplay:0');
    await p.locator('[data-lens="-1"]').click();
    await qFrame();
    assert.equal(await qSample(),image);
    assert.equal(await p.evaluate(()=>game.week.session.clock),1020);
    await p.evaluate(()=>game.week.session.fraction=.75);
    await qFrame();
    assert.notEqual(await qSample(),image);
    await p.evaluate(()=>game.week.session.fraction=0);
  }
  await p.setViewportSize({width:1366,height:768});
  await click('qSend:17');
  for(let i=0;i<4;i++)await click('qJump');
  await click('qHold:0');
  const saved=await p.evaluate(()=>game.week.session.cars.find(x=>x.id===0).time);
  await p.reload();
  await p.evaluate(()=>{
    sound=false;
    const s=game.week.session;
    while(s.clock>40)qSecond(s);
    render();
  });
  await click('qSend:17');
  await click('qJump');
  assert.deepEqual(await p.evaluate(()=>{
    const s=game.week.session,v=s.cars.find(x=>x.id===0),h=s.cars.find(x=>x.id===17);
    return [v.time,v.hold,v.tries,h.state,h.tries,h.time>0,h.push,s.news.some(n=>n.message.includes('未赶上'))];
  }),[saved,true,1,'missed',2,true,true,true]);
  assert.ok(await p.evaluate(()=>{
    const s=game.week.session;
    while(!s.done)qSecond(s);
    return s.cars.every(x=>x.tries<=2)&&game.week.grid.length===22;
  }));
  await p.evaluate(()=>{
    const w=game.week;
    w.attempt=0;w.q=0;w.grid=[];
    const s=w.session=createSession();
    for(const x of s.cars)x.auto=false;
    const x=s.cars[0];
    s.clock=2;s.yellowAt=-1;x.state='out';x.tries=1;x.wait=1;
    qSecond(s);qSecond(s);
    if(x.state!=='fly'||s.done)throw Error('Flying lap interrupted by flag');
    render();
    if($('.aerial canvas').dataset.cars!=='1')throw Error('Missing post-flag runner');
    while(!s.done)qSecond(s);
    render();
    if($('.aerial')||!$('#qRows'))throw Error('Session results not displayed');
    if(!x.time||game.week.grid[0].id!==x.id)throw Error('No post-flag result');
  });
  const stats=await p.evaluate(()=>{
    const check=(ok,msg)=>{if(!ok)throw Error(current().place+': '+msg)};
    game=season([9],24);game.order=range(24);provision();
    const gaps=[],strategies={};
    for(game.round=0;game.round<24;game.round++){
      const load=tyreLoads[current().place];
      check(!!load,'missing tyre load');
      for(const fav of 'SMH'){
        game.week={weather:1,report:{start:0,end:0,stress:load,fav}};
        const time=(t,hp)=>tyreTime(t,hp,false);
        check(time('S',100)<time('M',100)&&time('M',100)<time('H',100),'fresh pace order');
        gaps.push(time('S',51)-time('M',100));
        check(time('S',51)>time('M',100)&&time('M',51)>time('H',100),'worn pace order');
        for(const t of 'SMH')for(let h=100;h>0;h--)check(time(t,h-1)>time(t,h),'wear curve');
        for(let roll=1;roll<=10;roll++){
          game.week.report.stress=load*(.82+roll*.032);
          const plan=forecastPlan(),spans=splitStints(plan,current().laps);
          check([...plan].every((t,i)=>spans[i]<=stintLife(t)),'plan outlasts tyres');
          check(new Set(plan).size>=2,'illegal dry plan');
          strategies[plan]=(strategies[plan]||0)+1;
        }
      }
    }
    return {min:Math.min(...gaps),max:Math.max(...gaps),strategies};
  });
  console.log('51% S vs 100% M delta and 720 plans:',stats);
  assert.ok(stats.min>.2&&stats.max<1&&stats.strategies.MH&&stats.strategies.SMH);
  await p.evaluate(()=>{
    game.round=1;
    for(let i=0;i<100;i++){
      const r={lap:1};
      neutralize(r,i%3,2);
      if(r.flag==='SC'?r.sc<3||r.sc>5:r.sc<1||r.sc>2)throw Error('flag duration');
      neutralize(r,1,current().laps-1);
      if(r.sc!==2||r.flag!=='SC')throw Error('flag past finish');
    }
  });
  const results=await p.evaluate(()=>{
    const check=(ok,why)=>{if(!ok)throw Error(why)};
    game=season([9],24);game.order=range(24);provision();game.round=1;
    game.week={weather:1,fp:[7,7,7],q:0,grid:[],strategies:{},owner:0,attempt:0};
    conditions();
    // Same qualifying decisions and random draws; only race compounds differ.
    const random=Math.random;
    function run(plan,seed){
      game.week.q=game.week.attempt=0;
      game.week.grid=[];
      strategy().tyres=[plan,plan];
      Math.random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
      const s=createSession();
      for(const car of s.cars)car.auto=true;
      while(!s.done)qSecond(s);
      return JSON.stringify(game.week.grid);
    }
    for(let i=0;i<24;i++){
      game.round=i;
      check(run('MH',713+i)===run('MSH',713+i),'race tyres affected Q1');
      const g=pitLoss(),v=pitLoss('VSC'),sc=pitLoss('SC');
      check(g===pitLoss('Y2')&&g>pitLoss('Y3')&&pitLoss('Y3')>v&&v>sc&&sc>0,'pit flags '+current().place);
      check(Math.abs(pitLoss('VSC',8)-v-5)<1e-6,'penalty discounted');
    }
    Math.random=random;game.round=1;
    const pace=performanceRows('pace');
    check(pace[0].pace<pace.at(-1).pace&&pace.every((x,i)=>!i||x.pace>=pace[i-1].pace),'pace sort');
    check(game.factories.every(f=>spec(f,0).reduce((sum,v)=>sum+v,0)===0),'balanced prototype');
    for(const f of game.factories)f.profile=false;
    check(performanceRows('speed').every(x=>x.placeRank===1),'identical prototype tie');
    game.factories[10].base=[25,25,25,0,0];
    game.factories[5].base[3]=10;
    check(performanceRows('speed')[0].team===teams[10]&&performanceRows('tyre')[0].team===teams[5],'spec sort');
    const train=[0,2,47,72].map((gap,id)=>({gap,id,team:id}));
    const middle=scGaps(train,1),end=scGaps(train,9);
    check(middle[3]<72&&middle[3]>end[3]&&end[3]<2&&end.every((v,i)=>!i||v>end[i-1]),'SC train');
    game.live={cars:train,lap:12,sector:0,flag:'SC'};
    check(pitForecast(train[0]).pos>1,'SC pit projection');
    game.live.flag='VSC';
    check(pitForecast(train[0]).pos===2,'VSC projection');
    let passed=0,missed=0,second=0,early=0,late=0,longer=0,shorter=0;
    for(let i=1;i<=500;i++){
      let f=game.week.report={start:12,end:17,radarSeed:Math.imul(i,987654321)>>>0,stress:1,fav:'S'};
      const history=[false,false];
      for(let lap=2;lap<=current().laps;lap++){
        const expected=wetAt(lap+1);
        if(lap===7){
          const save=JSON.stringify(f);
          const first=advanceRadar(lap);
          const changed=JSON.stringify(f);
          f=game.week.report=JSON.parse(save);
          check(first===advanceRadar(lap)&&changed===JSON.stringify(f),'weather changed on load');
          check(!advanceRadar(lap)&&changed===JSON.stringify(f),'duplicate radar');
          if(!f.start)missed++;
          else if(f.start<12)early++;
          else if(f.start>12)late++;
        }else advanceRadar(lap);
        check(expected===wetAt(lap+1)||f.sudden===lap&&!wetAt(lap-1)&&wetAt(lap),'late change');
        history.push(wetAt(lap));
      }
      check(history.every((v,l)=>wetAt(l)===v),'past rain rewritten');
      if(f.pastRain?.length)second++;
      const [a,b]=f.pastRain?.[0]||[f.start,f.end];
      if(a&&b-a>5)longer++;
      if(a&&b-a<5)shorter++;
      passed++;
    }
    check(missed&&early&&late&&longer&&shorter&&second,'insufficient weather variation');
    // Don't send an AI car for one dry lap when it can bridge the gap.
    game.week.report={start:14,end:19,stress:1,fav:'M',radarSeed:987654321};
    const car={id:0,tyre:'S',mode:'均衡',stops:0,plan:'SIH',used:'S',target:13};
    const rate=wearRate('S','均衡',false,'',0);
    game.live={lap:11,sc:0,cars:[car]};
    car.hp=2*rate+10;
    check(pitWindow(car).target===13&&pitWindow(car).tyre==='I','wait for rain');
    car.hp=rate+1;
    check(pitWindow(car).target===12&&pitWindow(car).tyre!=='I','unsafe extension');
    game.live.lap=8;
    checkRadar(game.live);
    check(!game.week.report.start&&!car.plan.includes('I')&&car.target!==13,'missed rain stop');
    const pair=()=>[{id:0,gap:0,split:30,team:9},{id:1,gap:.5,split:30,team:6}];
    const [front,back]=pair();
    const loss=duelLoss(front,back,.5,false,0,2);
    check(front.split>30&&back.split>front.split&&back.gap>front.gap,'defence costs');
    const repeat=duelLoss(front,back,.5,false,0,3);
    check(repeat.attack>loss.attack&&repeat.defend>loss.defend,'back-to-back battles');
    const [leader,chaser]=pair();
    duelLoss(leader,chaser,.5,true,0,6);
    check(chaser.split>30&&leader.split>chaser.split&&chaser.gap<leader.gap,'clean pass without time credit');
    check(duelLoss(...pair(),.5,false,8,2).attack>loss.attack,'wet battle');
    const duel={cars:pair(),lap:4,sc:0};
    Math.random=()=>0;
    battles(duel,false);
    Math.random=random;
    check(duel.cars[0].gap>duel.cars[1].gap&&duel.cars.every(x=>x.split>30)&&duel.duels.length===1,'battle timing');
    const neutral={cars:pair(),sc:2};
    battles(neutral,false);
    check(neutral.cars.every(x=>x.split===30),'SC battle');
    const f=game.week.report={start:0,end:0,stress:1,fav:'M'};
    const cars=pair().map(x=>({...x,tyre:'M',used:'M',hp:75,mode:'均衡',plan:'MH',stops:0,target:24}));
    const r=game.live={lap:11,cars,channels:{},prompts:[],sc:0};
    for(let seed=1;seed<1000;seed++){
      f.radarSeed=seed*99991;f.start=f.end=f.radarLap=0;
      advanceRadar(12);
      if(f.sudden===12)break;
    }
    check(f.sudden===12&&!wetAt(11)&&wetAt(12),'sudden rain onset');
    beginLap(r);
    const call=r.channels[9].onAir;
    check(call.weather&&call.question.includes(rainAt(12)+'/10')&&r.prompts[0].reason==='突降阵雨','rain call');
    check(!cars[0].box&&cars[1].box==='I','AI and player react together');
    check(pitRecommendation(cars[0],pitWindow(cars[0]))==='I','live wet recommendation');
    const state=JSON.stringify(f);
    check(!observeRain(12)&&state===JSON.stringify(f),'duplicate measurement');
    transmit(cars[0],'进站？','收到。',12);
    check(r.channels[9].onAir===call,'weather alert interrupted');
    check(tyreTime('M',100,true,8)-tyreTime('I',100,true,8)>tyreTime('M',100,true,2)-tyreTime('I',100,true,2),'wet grip');
    check(observeRain(f.end+1).includes('雨停')&&rainAt(f.end+1)===0,'rain ended');
    Object.assign(f,{start:12,end:17,rain:{14:1,15:1,16:1,17:1},radarLap:17});
    r.prompts=[];
    for(const x of cars)Object.assign(x,{tyre:'I',hp:80,plan:'SIH',used:'SI',target:17,stops:1,box:null});
    check(rainAt(18)===0&&[18,19,20,21].map(l=>waterAt(l)).join()==='40,25,10,0','drying curve');
    check(trackWear(cars[0],20)>trackWear(cars[0],18),'dry line overheats intermediates');
    check(tyreTime('M',100,true,0,40)>tyreTime('I',100,true,0,40)&&tyreTime('M',100,false,0,10)<tyreTime('I',100,false,0,10),'grip crossover');
    for(const lap of [17,18,19]){
      r.lap=lap-1;beginLap(r);
      check(pitWindow(cars[0]).target===19,'ignore old target');
      if(lap<19)check(!cars[1].box&&!r.prompts.length,'stay out on wet asphalt');
    }
    check(cars[1].box==='H'&&r.prompts[0]?.reason==='干线形成','dry change for player and AI');
    f.rain[16]=10;
    check(surfaceStop(18)===22,'heavy rain needs longer');
    f.pastRain=[[12,17]];f.start=21;f.end=24;
    check(surfaceStop(18)===surfaceStop(21)&&interAt(20),'second shower before crossover');
    f.end=current().laps-1;
    check(surfaceStop(f.end)===current().laps,'stay on intermediates to flag');
    Object.assign(r,{lap:current().laps,phase:0,cases:[]});
    cars.push({id:2,gap:3,out:12});
    cars[0].penalty=10;cars[1].gap=current().baseLap+4;
    showFlag(r);
    check(cars[0].crossAt===0&&Math.abs(cars[1].crossAt-4)<1e-6&&cars[2].crossAt==null,'lapped car / DNF');
    check(r.runIn.last===cars[1].crossAt&&cars[0].penalty===10,'penalty should not delay physical crossing');
    return {passed,missed,early,late,longer,shorter,second};
  });
  console.log('24 qualifying pairs, rankings, SC and wet forecasts:',results);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.evaluate(()=>{
    if(circuits.some(c=>!routeOrigins[c.place]))throw Error('Missing circuit alignment');
    const c=circuits.find(c=>c.place==='Shanghai'),v=makeVenue(c);
    const line=v.point(0),approach=v.point(.06),exit=v.point(.13);
    if(approach.y>=line.y||exit.x<=approach.x||Math.sin(v.bearing(.12)-v.bearing(.06))<=0)throw Error('Shanghai T1 direction');
    if(v.point(1).x!==line.x||Math.abs(5451*lapDistance(c,2/3)-2999)>.001)throw Error('Shanghai sectors');
  });
  // Legacy scores predate independent constructor records.
  await p.evaluate(()=>{
    game=season([4,6],5);
    game.round=1;
    game.scores[4]={pts:25,wins:1,pod:1};
    game.reports=[{rows:[{id:4,start:1,end:1,pts:25,stints:[{t:'M'}]}]}];
    render();
    sound=false;
  });
  await click('shop:crew');
  await click('market:1');
  await click('offer:1:22');
  await click('sign:1:22');
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>{
    sound=false;
    const prior=championship(false).find(x=>x.id===4);
    report(0);
    const own=!!$('.summaryLine.own');
    sheet.close();
    return [teams[4].crew,teamPts(teams[4]),prior.pts,prior.wins,game.reports[0].rows[0].team,own,player().money,teamOf(4)==null];
  }),[[3,22],25,25,1,4,true,38,true]);
  await click('driver:22');
  await click('market:1');
  await click('market:1:trade');
  assert.equal(await p.locator('[data-act="offer:1:1"]').count(),0);
  await click('offer:1:0');
  await click('sign:1:0');
  await click('offer:0:0');
  await click('sign:0:0');
  await click('close');
  assert.deepEqual(await p.evaluate(()=>{
    const check=(ok,why)=>{if(!ok)throw Error(why)};
    check(!transferOffer(0,1)&&transferOffer(0,23).fee>player().money,'player lock and budget');
    transferDriver(0,23);sheet.close();
    check(teams[4].crew[0]===0&&player().money===2,'recheck budget');
    player().money=20;
    game.stage='practice';
    game.week={weather:1,fp:[7,6,9],q:0,grid:[],strategies:{},owner:0};
    render();
    const plan=strategy();
    plan.tyres=['SHH','MSM'];plan.edited=[true,true];
    transferDriver(1,23);sheet.close();
    check(plan.tyres[0]==='SHH'&&plan.tyres[1]===forecastPlan(23),'replan changed seat only');
    game.stage='qualify';render();
    check(!transferOffer(0,4),'closed market in qualifying');
    const q=game.week.session;
    check(q.cars.length===22&&q.cars.some(x=>x.id===23&&!x.auto)&&!q.cars.some(x=>x.id===3),'Q1 field');
    for(let j=0;j<3;j++){
      const s=game.week.session;
      s.cars.forEach(x=>x.auto=true);
      while(!s.done)qSecond(s);
      qRun();
    }
    const r=game.live;
    check(r.cars.find(x=>x.id===23).team===4&&r.cars.find(x=>x.id===22).team===9,'race seats');
    r.auto=true;
    while(!r.runIn)stepSector();
    advanceFlag(r,8000);
    game.showAwards=false;render();
    check(game.teamScores.reduce((n,s)=>n+s.pts,0)===126,'team points');
    check(game.reports[1].rows.every(x=>teams[x.team].crew.includes(x.id)),'team at event');
    rollover();render();
    const saved=[teams[4].crew,teams[9].crew,teamPts(teams[4]),new Set(game.lineups.flat()).size];
    game=season();render();
    return [...saved,teams[4].crew];
  }),[[0,23],[22,17],0,22,[3,4]]);
  console.log('Free agents, trades, swaps, multiplayer locks, Q1, race, team history and rollover passed.');
  assert.deepEqual(errors,[]);
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{await verify(browser)}finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
