"use strict";

const qMinutes=[18,15,13],qSizes=[22,16,10];
const clockText=sec=>String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');
const outDuration=()=>Math.round(current().baseLap*1.15)+10;
const qOwner=id=>game.players.findIndex(p=>teams[p.id].crew.includes(id));
const qActive=x=>['queue','out','fly'].includes(x.state);
function news(session,message,kind='',time){
  const when=time??(session.clock!=null?clockText(session.clock):'L'+(session.lap+1));
  const entries=session.news??=[];
  entries.unshift({when,message,kind});
  if(entries.length>150)entries.length=150;
}
function newsLog(){
  const q=game.stage==='qualify'?game.week.session:null;
  const items=(q||game.live).news||[];
  openSheet(q?'Q'+(q.round+1)+' · 实时播报':'正赛 · 实时播报',items.map(item=>
    `<div class="newsLine ${item.kind}"><b>${item.when}</b><span>${item.message}</span></div>`).join('')||'<p>暂无播报</p>');
}
function createSession(){
  const w=game.week,done=w.attempt===2,round=w.q-(done?1:0),seconds=qMinutes[round]*60;
  // Preserve posted laps when upgrading a save from the two-click qualifying screen.
  const field=w.grid.length?w.grid:teams.flatMap(t=>t.crew.map(id=>({id})));
  const cars=field.slice(0,qSizes[round]).map((prev,index)=>{
    const id=prev.id,auto=qOwner(id)<0;
    return {id,index,auto,state:'box',tries:w.attempt||0,risk:'稳健',
      time:w.attempt?prev.time:null,sectors:w.attempt?prev.sectors||[]:[],best:w.attempt?prev.sectors||[]:[],
      first:seconds-dice(Math.floor(seconds*.29)),last:outDuration()+dice(85)+7};
  });
  const s={round,cars,clock:done?0:w.attempt?Math.floor(seconds/2):seconds,speed:10,
    paused:true,done,gate:0,news:[],yellowAt:dice(3)===1?dice(seconds-100)+25:-1,yellow:0};
  news(s,done?'本节结束，成绩已确认':'维修区开放 · '+cars.length+' 辆赛车参赛');
  return s;
}
function queueCar(s,x){
  if(!s.clock||s.done||!x||x.hold||x.state!=='box'||x.tries>=2)return;
  x.state='queue';x.joined=s.clock;x.tries++;
  x.push=qOwner(x.id)<0?dice(2)===1:x.risk==='极限';
  x.traffic='';x.sectors=[];x.miss=-1;
  news(s,drivers[x.id].cn+' 申请出场 · '+(x.push?'极限':'稳健'),qOwner(x.id)>=0?'ownRun':'');
}
function startFlying(s,x){
  x.state='fly';x.elapsed=0;x.slowAt=null;
  const id=x.id,remaining=s.clock/(qMinutes[s.round]*60);
  const crowded=s.cars.filter(y=>y!==x&&y.state==='fly'&&y.elapsed<10).length;
  // More grip late on, but timing the gap matters more than the clock alone.
  const pace=baseTime(id,true)+(wetAt(1)?(12-drivers[id].wet)*.25:0)-.18*(1-remaining);
  x.miss=x.push&&dice(20)<=4?dice(3)-1:-1;
  x.lap=[.32,.36,.32].map((part,i)=>part*pace+Math.random()*.26+(x.push?-.092:.04)+(i===x.miss?1.6:0));
  if(crowded&&dice(10)<=crowded*3){
    x.traffic='遇慢车';x.lap[0]+=.45+dice(60)/100;
    news(s,drivers[id].cn+' 在首段遇到慢车','alert');
  }
  if(qOwner(id)>=0)news(s,drivers[id].cn+' 开始第 '+x.tries+' 次飞驰','ownRun');
}
function qOrder(s){
  return [...s.cars].sort((a,b)=>(a.time??Infinity)-(b.time??Infinity)||a.index-b.index);
}
function flySecond(s,x){
  x.elapsed++;
  const i=x.sectors.length;
  if(s.yellow&&i===s.yellowSector&&!x.yellow){
    x.slowAt={sector:i,time:Math.max(0,x.elapsed-1-x.sectors.reduce((a,b)=>a+b,0))};
    x.lap[i]+=1.35;x.yellow=true;x.traffic='黄旗减速';
    news(s,drivers[x.id].cn+' 在 S'+(i+1)+' 遇黄旗','alert');
  }
  if(x.elapsed<x.lap.slice(0,i+1).reduce((a,b)=>a+b))return;
  x.sectors.push(x.lap[i]);
  if(x.miss===i)news(s,drivers[x.id].cn+' 在 S'+(i+1)+' 锁死，损失 1.6 秒','alert');
  if(i<2)return;
  const time=x.lap.reduce((a,b)=>a+b),better=x.time==null||time<x.time;
  const before=qOrder(s),cut=s.cars.length-6;
  if(better){x.time=time;x.best=x.sectors}
  (x.history??=[]).push({time,push:x.push,detail:[x.traffic,x.miss>=0?'S'+(x.miss+1)+' 锁死':''].filter(Boolean).join('、')});
  x.runTime=time;x.state='in';x.wait=outDuration()+22;
  x.yellow=false;
  const after=qOrder(s),pos=after.indexOf(x)+1;
  const top=better&&pos===1;
  news(s,`${drivers[x.id].cn} ${fmt(time)} · ${top?'刷新最快圈':better?'升至 P'+pos:'未能提升'}`,top?'purple':qOwner(x.id)>=0?'ownRun':'');
  if(s.round<2&&before[cut-1]!==after[cut-1]&&before[cut-1].time&&before[cut-1]===after[cut])
    news(s,drivers[after[cut].id].cn+' 掉入淘汰区 · P'+(cut+1),'alert');
}
function closeSession(s){
  const w=game.week,rows=qOrder(s);
  w.grid=rows.map(x=>({id:x.id,time:x.time,sectors:x.best})).concat(w.grid.slice(rows.length));
  w.attempt=2;w.q=s.round+1;s.done=true;s.paused=true;
  news(s,`Q${w.q} 结束 · ${rows[0].time?drivers[rows[0].id].cn+' 最快 '+fmt(rows[0].time):'无有效成绩'}`,'purple');
}
// Advance in simulated seconds, not render frames. A tie at pit exit is drawn
// only after everyone at the same clock time has had a chance to join.
function qSecond(s){
  if(s.done)return;
  if(s.clock){
    for(const x of s.cars){
      if(!x.hold&&x.auto&&x.state==='box'&&x.tries<2&&s.clock<=(x.tries?x.last:x.first))queueCar(s,x);
    }
    if(s.gate)s.gate--;
    if(!s.gate){
      const queue=s.cars.filter(x=>x.state==='queue');
      if(queue.length){
        const first=Math.max(...queue.map(x=>x.joined));
        const tied=queue.filter(x=>x.joined===first);
        const x=tied.length===1?tied[0]:tied[dice(tied.length)-1];
        s.gate=4;x.state='out';x.wait=outDuration()+dice(7)-4;
        x.outTime=x.wait-1; // This tick also consumes the first second.
        if(qOwner(x.id)>=0)news(s,drivers[x.id].cn+' 驶出维修区 · 等待 '+(x.joined-s.clock)+' 秒','ownRun');
      }
    }
    if(s.clock===s.yellowAt){
      s.yellow=22;s.yellowSector=dice(3)-1;
      news(s,'S'+(s.yellowSector+1)+' 黄旗 · 赛道清理中','alert');
    }
    s.clock--;
    if(!s.clock)news(s,'方格旗 · 已开始的飞驰圈仍有效','alert');
  }
  if(s.yellow&&--s.yellow===0)news(s,'恢复绿旗');
  for(const x of s.cars){
    if(!s.clock&&(x.state==='queue'||x.state==='out')){
      x.state='missed';x.traffic='错过计时线';
      news(s,drivers[x.id].cn+' 未赶上计时线 · '+(x.time?'保留原成绩':'无成绩'),'alert');
    }else if(x.state==='out'&&--x.wait===0)startFlying(s,x);
    else if(x.state==='fly')flySecond(s,x);
    else if(x.state==='in'&&--x.wait===0)x.state='box';
  }
  if(!s.clock&&!s.cars.some(x=>x.state==='fly'))closeSession(s);
}
function qRun(){
  const w=game.week,s=w.session;
  if(!s.done)return;
  game.turn=w.owner;
  if(w.q===3)return startRace();
  w.attempt=0;delete w.session;render();
}
function qControl(action,id,value){
  const s=game.week.session,x=s.cars.find(c=>c.id===id);
  if(s.done)return;
  if(action==='qDisplay')s.table=!!id;
  if(action==='qPause')s.paused=!s.paused;
  if(action==='qSpeed'&&[1,5,10,30].includes(id))s.speed=id;
  if(action==='qJump'){
    s.paused=true;
    for(let i=0;i<60&&!s.done;i++)qSecond(s);
  }
  if(action==='qEnd'){
    sheet.close();
    while(!s.done)qSecond(s);
  }
  if(action==='qTeam'){
    s.paused=true;
    game.turn=(game.turn+1)%game.players.length;
  }
  if(x&&teams[player().id].crew.includes(id)){
    if(action==='qRisk'&&x.state==='box')x.risk=value;
    if(action==='qSend'&&!x.auto)queueCar(s,x);
    if(action==='qAuto'){x.auto=!x.auto;x.hold=false}
    if(action==='qHold'&&x.time&&x.tries<2&&!qActive(x)){x.hold=!x.hold;x.auto=false}
  }
  render();
}
function qStatus(x){
  if(x.hold)return '已收车';
  if(x.state==='fly')return '飞驰 S'+(x.sectors.length+1);
  if(x.state==='missed')return '错过计时线';
  if(x.state==='in')return x.tries===2?'已完成':'回场 '+clockText(x.wait);
  if(x.state==='out')return '暖胎 '+clockText(x.wait);
  if(x.state==='queue')return '出口排队';
  return x.tries===2?'已完成':x.auto?'托管中':'车库';
}
function qMargin(rows,x,round){
  const cut=rows[round===2?0:rows.length-7].time;
  if(!x.time||!cut)return x.time?fmt(x.time):'暂无成绩';
  const diff=x.time-cut;
  return diff===0?(round===2?'暂列榜首':'压线'):diff<0?'快 '+(-diff).toFixed(3)+'s':'慢 '+diff.toFixed(3)+'s';
}
const qOnTrack=x=>x.state==='out'||x.state==='fly'||x.state==='in';
const qPhases={out:'暖胎',fly:'飞驰',in:'回场'};
const qColors={out:'#ffc547',fly:'#59f2be',in:'#9ab3d0'};

// Keep the map on the session clock, including the final flying laps after zero.
// The pit boxes sit halfway along the same 7% pit bypass used in the race.
function qLocation(x,fraction=0){
  const clamp=v=>Math.max(0,Math.min(1,v));
  if(x.state==='out'){
    const duration=x.outTime||outDuration();
    const t=.035+.965*clamp(1-(x.wait-fraction)/duration);
    return {t,pit:t<.07?t/.07:null};
  }
  if(x.state==='in'){
    const t=1.035*clamp(1-(x.wait-fraction)/(outDuration()+22));
    return {t,pit:t>=1?(t-1)/.07:null};
  }
  if(x.state!=='fly')return null;
  const i=x.sectors.length;
  const elapsed=x.elapsed+fraction-x.sectors.reduce((a,b)=>a+b,0);
  // A yellow extends the part of the sector still ahead of this car.
  let progress=elapsed/x.lap[i];
  if(x.slowAt?.sector===i){
    const before=x.slowAt.time/(x.lap[i]-1.35);
    progress=before+(1-before)*(elapsed-x.slowAt.time)/(x.lap[i]-x.slowAt.time);
  }
  return {t:(i+clamp(progress))/3,pit:null};
}
function qTower(s,rows,cut){
  const tower=$('#qTower');
  const crew=teams[player().id].crew;
  // Keep the same buttons through timing updates so focus and taps survive.
  for(const [i,x] of rows.entries()){
    const node=tower.querySelector(`[data-follow="${x.id}"]`);
    const seat=crew.indexOf(x.id),live=qOnTrack(x);
    const state=live?qPhases[x.state]+(x.state==='fly'?' '+(x.sectors.length+1):''):
      x.state==='queue'?'排队':x.state==='missed'?'超时':x.hold?'收车':'车库';
    const stamp=[i,state,x.time].join(':');
    if(node.dataset.stamp===stamp)continue;
    node.dataset.stamp=stamp;
    node.style.order=i;
    node.disabled=!live;
    node.title=drivers[x.id].cn+' · '+state+(live?' · 跟拍':'');
    node.className=(seat===0?'seatOne':seat===1?'seatTwo':'')+(i===cut&&s.round!==2?' limit':'');
    node.style.setProperty('--phase',qColors[x.state]||'#8192a9');
    node.innerHTML=`<b>${i+1}</b>${strip(teamOf(x.id))}<strong>${drivers[x.id].cn}</strong><span>${state}</span><em>${x.time?fmt(x.time):'—'}</em>`;
  }
}
function qResults(s,rows,cut){
  const splitsFor=x=>s.done?x.best:x.sectors;
  const best=range(3).map(i=>Math.min(...rows.map(r=>splitsFor(r)[i]??Infinity)));
  const results=ranking(rows,['车手','S1 / S2 / S3','最快圈','状态'],(x,i)=>{
    const splits=range(3).map(j=>{
      const v=splitsFor(x)[j];
      const cls=!s.done&&x.miss===j?'error':v===best[j]?'purple':v&&v<=x.best[j]?'green':'';
      return `<i class="${cls}">${v?v.toFixed(3):'·'}</i>`;
    }).join('');
    const result=s.round===2?'P'+(i+1):i<=cut?'晋级':'淘汰';
    return [strip(teamOf(x.id))+drivers[x.id].cn,splits,x.time?fmt(x.time):'—',
      s.done?result:!qActive(x)&&x.state!=='missed'&&x.time&&s.round!==2&&i>cut?'淘汰区':qStatus(x)];
  });
  const table=$('#qRows'),top=table.scrollTop;
  table.innerHTML=results;
  table.scrollTop=top;
  if(s.round!==2)$('#qRows .table').children[cut+1].classList.add('cutline');
}
function qPaint(s){
  const rows=qOrder(s);
  const cut=s.round===2?0:rows.length-7;
  const waiting=rows.filter(x=>x.state==='queue').length;
  const eta=outDuration()+s.gate+waiting*4;
  $('#qClock').textContent=clockText(s.clock);
  $('#qClock').classList.toggle('danger',s.clock<=eta+10&&!s.done);
  $('#qState').textContent=s.done?'成绩确认':!s.clock?'方格旗':s.yellow?'S'+(s.yellowSector+1)+' 黄旗':s.paused?'暂停':'计时中';
  $('#qLine').textContent=(s.round===2?'最快圈':'晋级线 P'+(cut+1))+' · '+(rows[cut].time?fmt(rows[cut].time):'待定');
  $('#qNews').innerHTML=s.news.slice(0,2).map(n=>`<div class="newsLine ${n.kind}"><b>${n.when}</b><span>${n.message}</span></div>`).join('');
  if(!s.done&&!s.table)qTower(s,rows,cut);
  else qResults(s,rows,cut);
  if(s.done)return;
  const best=range(3).map(i=>Math.min(...rows.map(x=>x.sectors[i]??Infinity),...rows.map(x=>x.best[i]??Infinity)));
  const traffic=rows.filter(qOnTrack).length;
  $('#qDensity').textContent=`赛道 ${traffic} 辆 · 排队 ${waiting} 辆`;
  if(!s.table){
    $('#qTrafficLive').innerHTML=Object.entries(qPhases).map(([state,title])=>
      `<span style="--phase:${qColors[state]}">${title} <b>${rows.filter(x=>x.state===state).length}</b></span>`).join('');
    $('#qTrackClock').textContent=clockText(s.clock);
    $('#qTrackClock').classList.toggle('caution',!!s.yellow);
  }
  $('#qETA').textContent=!s.clock?'已封闭出场':`现在放车约 ${clockText(eta)} 过线 · ${s.clock<=eta?'可能超时':'余量 '+clockText(s.clock-eta)}`;
  $('#qETA').classList.toggle('danger',s.clock<=eta+10);
  for(const id of teams[player().id].crew){
    const x=rows.find(c=>c.id===id);
    if(!x)continue;
    const box=$('#qDriver'+id),ready=!x.hold&&x.state==='box'&&x.tries<2&&s.clock>0;
    box.querySelector('.qP').textContent=x.time?'P'+(rows.indexOf(x)+1):'—';
    box.querySelector('.qGap').textContent=qMargin(rows,x,s.round);
    const status=qStatus(x);
    box.querySelector('.qInfo').textContent=`${x.tries}/2 · ${x.time?fmt(x.time):'—'}${x.traffic?' · '+x.traffic:''}`;
    const splits=box.querySelector('.qSplits');
    for(let j=0;j<3;j++){
      const part=splits.children[j],time=x.sectors[j];
      const active=x.state==='fly'&&x.sectors.length===j;
      const tone=!time?(active?'running':''):time===best[j]?'purple':time<=(x.best[j]??Infinity)?'green':'slower';
      const text=time?time.toFixed(3):active?'•••':'—';
      if(part.className!==tone)part.className=tone;
      if(part.lastChild.textContent!==text)part.lastChild.textContent=text;
    }
    const last=x.history?.at(-1);
    box.querySelector('.qLast').textContent=x.state==='missed'?'错过计时线 · '+(x.time?'保留最快圈':'未计时'):
      last?'上次 · '+(last.push?'极限':'稳健')+' '+fmt(last.time)+(last.detail?' · '+last.detail:''):
      x.state==='out'?'预计过线 '+(x.wait<s.clock?clockText(s.clock-x.wait):'超时'):x.state==='queue'?'等待出口放行':'';
    const send=box.querySelector('.qSend');
    const plan=box.querySelector('.qPlan');
    plan.disabled=!s.clock||x.tries===2||qActive(x);
    const canHold=x.time&&!x.auto;
    plan.dataset.act=(canHold?'qHold:':'qAuto:')+id;
    plan.textContent=canHold?(x.hold?'撤回':'收车'):x.auto?'托管中':'托管';
    send.disabled=!ready||x.auto;
    send.textContent=ready&&!x.auto?'放车':status;
    for(const option of box.querySelectorAll('.modes button'))option.disabled=!ready;
  }
  const complete=!s.clock||s.cars.every(x=>x.auto||x.hold||x.tries>=2||x.state==='missed');
  $('#qSkip').textContent=complete?'模拟至结束':'+60 秒';
  $('#qSkip').dataset.act=complete?'qEnd':'qJump';
}
function qDriver(s,id){
  const x=s.cars.find(row=>row.id===id);
  if(!x)return `<div class="plan">${avatar(id)}${drivers[id].cn}<b>已淘汰</b></div>`;
  return `<section class="qDriver" id="qDriver${id}">
    <div class="row">${avatar(id)}<div><b>${drivers[id].cn}</b><small class="qInfo"></small></div>
      <div class="qResult"><b class="qP"></b><small class="qGap"></small></div></div>
    <div class="qSplits">${[1,2,3].map(j=>`<span>S${j}<b>—</b></span>`).join('')}</div>
    <div class="qActions"><div class="modes">${['稳健','极限'].map(k=>btn('qRisk:'+id+':'+k,k,k===x.risk?'chosen':'')).join('')}</div>
    ${btn('qAuto:'+id,x.auto?'托管中':'托管','qPlan'+(x.auto||x.hold?' managed':''))}${btn('qSend:'+id,'放车','qSend')}</div>
    <small class="qLast"></small></section>`;
}
function qSummary(s,id){
  const rows=qOrder(s),x=rows.find(c=>c.id===id);
  const pos=game.week.grid.findIndex(c=>c.id===id)+1;
  if(!x)return `<div class="plan">${avatar(id)}${drivers[id].cn} · Q1 淘汰<b>P${pos}</b></div>`;
  const result=pos<=qSizes[s.round+1]?'晋级':'淘汰';
  const margin=x.time&&rows[rows.length-7].time?qMargin(rows,x,s.round):'';
  const runs=(x.history||[]).map((run,i)=>`<small>第 ${i+1} 圈 · ${fmt(run.time)} · ${run.push?'极限':'稳健'}${run.detail?' · '+run.detail:''}</small>`).join('');
  const missed=x.state==='missed'?'错过计时线':!x.time&&!x.tries?'未放车':'';
  return `<section class="qDriver">
    <div class="row">${avatar(id)}<div>${drivers[id].cn}<small>${x.time?fmt(x.time):'无成绩'} · ${result}</small></div>
      <div class="qResult"><b>P${pos}</b><small>${margin==='压线'?margin:margin?'较晋级线'+margin:''}</small></div></div>
    ${runs}${missed?`<small>第 ${x.tries||1} 次 · ${missed}</small>`:''}</section>`;
}
function qView(){
  const w=game.week,s=w.session??=createSession(),final=s.round===2&&s.done;
  const c=current(),crew=teams[player().id].crew;
  const live=!s.done&&!s.table;
  stage.innerHTML=`<div class="tableStage qual ${live?'qMapView':''}">
    <div class="row split qHeading"><h2>${flag(c)} ${c.name} · Q${s.round+1}</h2>
      ${s.done?'':`<div class="qViews" role="group" aria-label="排位视图">
        <button data-act="qDisplay:0" aria-pressed="${live}">${icon('Map',15)}赛道</button>
        <button data-act="qDisplay:1" aria-pressed="${!live}">${icon('Timer',15)}分段</button></div>`}
      <b id="qLine"></b></div>
    ${live?`<div class="qBroadcast">
      <div id="qTower" aria-label="排位计时塔">${s.cars.map(x=>`<button data-follow="${x.id}"></button>`).join('')}</div>
      <div class="qCircuit">${circuitScreen(c)}
        <div class="qMapFoot"><b id="qTrackClock"></b><div id="qTrafficLive"></div></div>
      </div></div>`:''}
    <div class="newsBox"><div id="qNews" aria-live="polite"></div>${tool('news','List','全部播报')}</div>
    ${live?'':'<div id="qRows"></div>'}</div>`;
  const team=teams[player().id].cn;
  panel.innerHTML=`<div class="row split"><h3>P${game.turn+1} · ${team}</h3>${game.players.length>1?btn(s.done?'raceTeam':'qTeam',icon('Repeat2',16)+' 切换车队','link'):''}</div>
    <div class="qTimer"><b id="qClock"></b><span id="qState"></span></div>
    ${s.done?`<div class="meteo">${icon(wetAt(1)?'CloudRain':'Sun')}正赛 · ${forecast()}</div>
      ${final?`<section><h3>发车配胎 · 新胎 100%</h3>${strategyRows()}</section>
        <section><h3>一号弯</h3>${choiceRow('launch',['稳守','抢内线','绕外线'],strategy().launch)}
        <small>抢内线起步收益高，也更易锁死。外线干地更稳。</small></section>`:crew.map(id=>qSummary(s,id)).join('')}<div class="bottom">${btn('q',final?'正赛发车':'进入 Q'+(s.round+2),'primary')}</div>`:
      `<div class="qTraffic"><b id="qDensity"></b><small id="qETA"></small></div>
       ${crew.map(id=>qDriver(s,id)).join('')}
       <div class="bottom"><div class="modes qRate">${[1,5,10,30].map(n=>btn('qSpeed:'+n,n+'×',s.speed===n?'chosen':'')).join('')}</div>
        <div class="row qTimeActions">${btn('qPause',icon(s.paused?'Play':'Pause',17)+(s.paused?s.clock===qMinutes[s.round]*60?'开始计时':'继续':'暂停'),'primary')}
        <button data-act="qJump" id="qSkip" class="second">+60 秒</button></div></div>`}`;
  qPaint(s);
  if(s.done)return;
  const draw=live?circuitCamera(c,null,s):null;
  if(s.paused&&!draw)return;
  lastFrame=performance.now();
  draw?.(0);
  function tick(now){
    if(game.stage!=='qualify'||game.week?.session!==s||s.done)return;
    if(!s.paused&&!document.hidden&&!sheet.open){
      s.fraction=(s.fraction||0)+Math.max(0,now-lastFrame)*s.speed/1000;
      if(s.fraction>=1){
        while(s.fraction>=1&&!s.done){s.fraction--;qSecond(s)}
        if(s.done)return render();
        qPaint(s);
        if(now-saveAt>2000){save();saveAt=now}
      }
    }
    draw?.(now-lastFrame);
    lastFrame=now;
    raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
}
