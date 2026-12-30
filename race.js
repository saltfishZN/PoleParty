"use strict";

function startRace(){
  const w=game.week;
  const cars=w.grid.map(({id},i)=>{
    const team=teams.indexOf(teamOf(id));
    const plan=w.strategies[team]?.tyres[teams[team].crew.indexOf(id)]||
      forecastPlan(id);
    const launch=w.strategies[team]?.launch||['稳守','抢内线','绕外线'][dice(3)-1];
    return {id,team,start:i+1,stints:[{t:plan[0],lap:1}],plan,launch,used:plan[0],tyre:plan[0],age:0,hp:100,stops:0,gap:i*.32,pace:baseTime(id)+Math.random()*.55,mode:'均衡',last:0};
  });
  game.live={cars,lap:0,phase:0,speed:10,paused:false,feed:'暖胎圈 · 返回发车位',sc:0,formation:0,
    startLights:{lit:0,elapsed:0,hold:1000+Math.random()*900}};
  game.stage='race';render();
  stage.scrollIntoView({block:'nearest'});
}
function prepareWeekend(){
  const w=game.week;
  if(!w||!current())return;
  conditions();
  if(game.stage==='qualify')w.attempt??=w.q?2:0;
  const r=game.live;
  if(game.stage!=='race')return;
  w.report.radarSeed??=dice(2147483646);
  r.cases??=[];
  r.channels??={};
  for(const x of r.cars){
    x.start??=w.grid.findIndex(c=>c.id===x.id)+1;
    x.charge??=70;x.energyMode??='自动';
    // Older saves didn't track previous sets. Don't penalise unrecorded stops.
    x.used??=x.stops?'SM':x.tyre;
  }
  if(r.sector!=null)return;
  const initialRain=observeRain(r.lap+1);
  if(initialRain)news(r,initialRain,'ownRun');
  r.sector=Math.floor(r.phase*3);r.prompts=[];r.tab='间距';r.flag=r.sc?'SC':'';
  for(const x of r.cars){
    x.age=Math.min(r.lap,Math.round(x.age));
    x.hp??=Math.max(0,100-x.age*trackWear(x,r.lap+1));
    x.split=r.sector*x.pace/3;x.prior=x.gap;
  }
  for(const x of r.cars)x.target=plannedStop(x);
  for(const p of game.players){
    const x=r.cars.find(c=>c.team===p.id&&!c.out);
    if(!x)continue;
    if(initialRain)reportRain(x,r.lap+1);
    else transmit(x,'无线电检查，听得清吗？','非常清楚。起步 P'+(r.cars.indexOf(x)+1)+'，祝你好运！',1);
  }
}
function trackWear(x,lap,flag=''){
  return wearRate(x.tyre,x.mode,interAt(lap),flag,x.id,waterAt(lap));
}
function plannedStop(x){
  const lap=game.live.lap,n=current().laps,f=game.week.report;
  if(interAt(lap+1)&&x.tyre==='I')return surfaceStop(lap+1);
  const next=x.plan.slice(x.stops+1);
  if(next[0]==='I'&&f.start>lap+1)return f.start-1;
  return next?lap+splitStints(x.tyre+next,n-lap,x.id)[0]:n;
}
function pitWindow(x){
  const r=game.live,n=current().laps,lap=r.lap;
  const f=game.week.report,wet=interAt(lap+1),next=x.plan.slice(x.stops+1);
  const rate=trackWear(x,lap+1);
  const reserve=100-wearBudget;
  const slowRate=r.sc?trackWear(x,lap+1,r.flag):rate;
  const slowLaps=Math.min(r.sc,Math.max(0,Math.floor((x.hp-reserve)/slowRate)));
  let life=slowLaps+Math.floor((x.hp-reserve-slowRate*slowLaps)/rate);
  const change=surfaceStop(lap+1);
  if(x.tyre==='I'&&wet&&change<=lap+life+4){
    let left=x.hp;
    life=0;
    for(let l=lap+1;l<=change;l++){
      left-=trackWear(x,l,l<=lap+r.sc?r.flag:'');
      if(left<reserve)break;
      life++;
    }
  }
  // An old target on intermediates may still be the forecast last rainy lap.
  const planned=wet&&x.tyre==='I'?change:x.target??plannedStop(x);
  let target=Math.min(lap+life,change,planned);
  // A short extension can avoid a stop just before the rain arrives or clears.
  if(change<n&&target<change&&change-target<=2){
    let remaining=x.hp;
    for(let l=lap+1;l<=change;l++)remaining-=trackWear(x,l,l<=lap+r.sc?r.flag:'');
    if(remaining>=6)target=change;
  }
  if(wet!==(x.tyre==='I'))target=lap+1;
  target=Math.max(lap+1,target);
  if(lap+1===n)return {text:needsCompound(x)?'未满足用胎规则':'最后一圈',start:Infinity,target:n,tyre:'S'};
  // Don't send a car in for one lap just to protect the planning reserve.
  if(target===n-1&&change>=n&&!needsCompound(x)&&!next&&x.hp-(n-lap)*rate>=6)target=n;
  if(target>=n&&needsCompound(x)&&!f.start)target=n-1;
  if(target>=n)return {text:'预计可完赛',start:Infinity,target:n,tyre:'S'};
  const exact=target===change||wet!==(x.tyre==='I');
  const start=Math.max(lap+1,target-(exact?0:2)),end=Math.min(n-1,target+(exact?0:1));
  const fits=t=>n-target<=stintLife(t,x.id,x.mode);
  let tyre=next[0]||(fits('S')?'S':fits('M')?'M':'H');
  if(interAt(target+1))tyre='I';
  else if(tyre==='I')tyre='M';
  if(target===n-1&&needsCompound(x)&&tyre===x.tyre)tyre=x.tyre==='S'?'M':'S';
  return {text:`L${start}`+(end>start?`–${end}`:''),start,target,tyre};
}
function serviceTime(){
  return dice(10)===1?4+dice(40)/10:1.9+dice(21)/10;
}
// Both cars use one pit box. Give the crew a second to reset after release.
function pitStop(x,t,notes,boxes){
  const r=game.live,served=servePenalty(r,x,'进站'),service=serviceTime();
  const queue=Math.max(0,(boxes.get(x.team)??x.gap)-x.gap);
  boxes.set(x.team,x.gap+queue+served+service+1);
  const flag=pitFlag(r),loss=pitLoss(flag,service)+served+queue;
  const saved=pitLoss()-pitLoss(flag);
  (x.stints??=[]).push({t,lap:r.lap,service,queue,served,loss,flag,saved});
  x.last+=loss;x.gap+=loss;x.stops++;x.hp=100;x.age=0;x.tyre=t;x.box=null;
  if(!x.used.includes(t))x.used+=t;
  x.order=null;x.orderTyre=null;x.target=plannedStop(x);x.asked=null;x.pitLine=r.lap;
  x.receipt=(queue?'排队 '+queue.toFixed(1)+'s · ':'')+(served?'罚停 '+served+'s · ':'')+`换胎 ${service.toFixed(1)}s · 损失 ${loss.toFixed(1)}s${saved?' · '+savingText(flag):''}`;
  transmit(x,served?'罚停执行了吗？':'这次换胎怎么样？',x.receipt+'。',r.lap);
  notes.push(drivers[x.id].cn+' '+x.receipt);
  if(game.players.some(p=>p.id===x.team)&&!r.auto)toast(drivers[x.id].cn+' · '+x.receipt);
}

// Radio flavour has its own sequence so chatter never draws from the simulation dice.
const chatter=[
  ['刚才那个弯帅吗？','很帅。下次把四个轮子也带回来。'],
  ['我的水怎么是热的？','好消息，咖啡粉还在车库。'],
  ['是不是有人在吃薯条？','负面。请专注……番茄酱递一下。'],
  ['看台那面旗是给我的吧？','是的。你妈说别忘了回电话。'],
  ['帮我看看车尾，怎么老有人跟着？','确认过了，他们也在比赛。'],
  ['我刚上大屏幕了！','收到。麻烦看前面那块小屏幕。'],
  ['方向盘上哪个键能加速？','右脚，长按。'],
  ['车有点往左跑。','下一个弯正好向左。'],
  ['赛后能吃披萨吗？','可以，先把这圈切好。'],
  ['今天的车听起来像架飞机。','塔台收到，暂不批准起飞。'],
  ['我需要一点安静。','收到。我们现在开始保持安静。完毕。'],
  ['刚才那一下没被拍到吧？','导播正在放第三遍慢动作。'],
  ['后视镜里这位能不能换个频道？','他想看的也是第一视角。'],
  ['你还在吗？','在。刚才按着静音讲了半圈。'],
  ['能不能给我放点音乐？','不行，但你可以自己哼。'],
  ['为什么每次过这里都有人挥手？','那是我们的人，他们想下班。'],
  ['我刚才是不是压到什么了？','很可能是你自己的最佳路线。'],
  ['刹车点能不能往后挪一点？','牌子不能，脚可以。']
];
function transmit(x,question,reply,lap,weather=false){
  const r=game.live;
  if(r.auto||!x||!game.players.some(p=>p.id===x.team))return;
  const channel=r.channels[x.team]??={history:[]};
  const entry={id:x.id,lap,question,reply,weather};
  channel.history.unshift(entry);
  channel.history.length=Math.min(30,channel.history.length);
  // Keep a live weather call on air even when a pit receipt arrives.
  if(!weather&&channel.onAir?.weather&&channel.ms<7600)return;
  channel.onAir=entry;
  channel.ms=0;
}
function trafficReport(r,x,ahead){
  const other=r.cars[r.cars.indexOf(x)+(ahead?-1:1)];
  if(!other||other.out)return ahead?['前车离我多远？','你就是领跑者，前面是干净空气。']:['后车离我多远？','身后没有其他在跑的车，往前追吧。'];
  const gap=Math.abs(other.gap-x.gap);
  return [ahead?'前车离我多远？':'后面那辆是谁？',drivers[other.id].cn+(ahead?' 领先我们 ':' 落后我们 ')+gap.toFixed(2)+' 秒。'+(gap<1?(ahead?'就在眼前。':'留意后视镜。'):'')];
}
function reportRain(x,lap){
  const level=rainAt(lap);
  let call,reply;
  if(!level){
    if(wetAt(lap-1)){
      call='雨停了，弯心还有积水。';
      reply='收到，'+dryingNote(lap)+'。';
    }else if(waterAt(lap)){
      call='干线出来了，抓地力在恢复。';
      reply='下圈适合干胎，出线仍要小心。';
    }else{
      call='赛道干了，水雾没了。';
      reply='确认路面干燥。';
    }
  }else{
    const sudden=game.week.report.sudden===lap;
    const prev=rainAt(lap-1);
    const detail=level<=3?'头盔上有雨点。':level<=6?'刹车有点滑。':'水雾太大，看不清前车！';
    const trend=prev&&prev!==level?(level>prev?'雨变大了。':'雨小了点。'):detail;
    call=(sudden?'突然下雨了！':trend)+'雨量 '+level+'/10。';
    reply=x.tyre!=='I'?'收到，半雨胎已备好。':level>6?'收到，避开积水，提早刹车。':
      level>3?'收到，出弯注意后轮打滑。':'收到，注意湿滑的路肩。';
  }
  transmit(x,call,reply,lap,true);
}
function radio(r,incident,radar,weather){
  if(r.auto)return;
  const lap=r.lap+1,f=game.week.report;
  for(const p of game.players){
    const crew=r.cars.filter(x=>x.team===p.id&&!x.out);
    if(!crew.length)continue;
    const channel=r.channels[p.id]??={history:[]};
    const n=channel.history.length,x=crew[n%crew.length];
    if(weather){reportRain(x,lap);continue}
    let pair;
    if(radar){
      pair=['雷达上有变化吗？',radar+'。'];
    }else if(incident){
      pair=['黄旗，现在进站能省多少？',r.flag+' 期间预计省 '+(pitLoss()-pitLoss(r.flag)).toFixed(1)+' 秒。'];
    }else if(lap===f.start-2){
      pair=['远处的云有点黑，雷达怎么说？','预计两圈后下雨，半雨胎已备好。'];
    }else if(channel.ms<7600||lap<(channel.next||2))continue;
    else{
      const index=channel.index||0;
      const topic=index%7;
      if(topic===0||topic===4)pair=trafficReport(r,x,topic===0);
      else if(topic===2&&x.last)pair=['上一圈多少？',fmt(x.last)+'，目前 P'+(r.cars.indexOf(x)+1)+'。'];
      else if(topic===6&&r.fastest)pair=['现在最快圈是谁？',drivers[r.fastest.id].cn+'，'+fmt(r.fastest.ms/1000)+'。'];
      else{
        const offset=game.order[game.round]+game.step+p.id+game.year;
        pair=chatter[(offset+(channel.jokes||0)*7)%chatter.length];
        channel.jokes=(channel.jokes||0)+1;
      }
      channel.index=index+1;
      channel.next=lap+2+(index+game.round)%3;
    }
    transmit(x,...pair,lap);
  }
}
function radioHistory(){
  const list=game.live.channels[player().id]?.history||[];
  openSheet('车队无线电 · '+teams[player().id].cn,list.map(a=>`<h3>L${a.lap}　${drivers[a.id].cn}</h3><p>${a.question}<br>工程师　${a.reply}</p>`).join('')||'<p>暂无通话</p>');
}
function updateRadio(r,dt){
  const channel=r.channels[player().id],entry=channel?.onAir??channel?.history[0],el=$('#radioCast');
  if(!entry||channel.ms>=7600){
    el.hidden=true;
    return;
  }
  channel.ms+=dt;
  const key=entry.lap+':'+entry.id+':'+entry.question;
  if(el.dataset.key!==key){
    el.dataset.key=key;
    el.style.setProperty('--team',teams[player().id].color);
    el.innerHTML=`<div class="row">${icon(entry.weather?'CloudRain':'Radio',16)} ${entry.weather?'TEAM RADIO · 路况':'TEAM RADIO'} <b>L${entry.lap}</b><small></small></div>
      <div class="call">${avatar(entry.id)}<div><b>${drivers[entry.id].cn}</b>${entry.question}</div></div>
      <div class="call engineer">${icon('Headphones',19)}<div><b>工程师</b>${entry.reply}</div></div><i></i>`;
    el.hidden=false;
    el.animate([{opacity:0,transform:'translateX(32px)'},{opacity:1,transform:'none'}],{duration:240});
  }
  const left=Math.max(0,7600-channel.ms);
  el.querySelector('small').textContent=Math.ceil(left/1000)+'s';
  el.querySelector('.engineer').classList.toggle('replying',channel.ms>=2450);
  el.lastElementChild.style.transform='scaleX('+left/7600+')';
  el.style.opacity=Math.min(1,left/350);
}

function needsCompound(x){
  return !x.used.includes('I')&&x.used.length<2;
}
function neutralize(r,cause,lap){
  // Engine stoppages can be cleared locally. Recovery from the wall needs a full SC.
  const full=cause===1||(cause===2?dice(4)>1:dice(4)===1);
  r.flag=full?'SC':'VSC';
  r.sc=Math.min(current().laps-lap+1,full?2+dice(3):dice(2));
}
function flagLabel(r){
  if(!r.sc)return r.localYellow?'S'+r.localYellow+' 黄旗':'绿旗';
  if(r.lap+r.sc===current().laps)return r.flag+' 至终点';
  return r.flag+(r.sc===1?' 最后一圈':' 剩 '+r.sc+' 圈');
}
// Taking a cheap stop isn't worthwhile if the next stint then needs another stop.
function earlyStopFits(x,win,lap){
  if(win.target>=current().laps||win.target-lap>4||interAt(lap)||game.week.report.end>lap)return false;
  const remaining=win.tyre+x.plan.slice(x.stops+2);
  const life=[...remaining].reduce((n,t)=>n+stintLife(t,x.id,x.mode),0);
  return lap+life>=current().laps;
}
function checkRadar(r){
  const lap=r.lap+1,f=game.week.report,oldStart=f.start;
  const message=advanceRadar(lap);
  if(!message)return '';
  for(const x of r.cars){
    if(x.out)continue;
    const idx=x.stops+1;
    if(!f.start&&x.plan.slice(idx).includes('I')){
      x.plan=x.plan.slice(0,idx)+x.plan.slice(idx).replaceAll('I','');
    }
    if(x.tyre==='I'||oldStart>lap&&x.target===oldStart-1)x.target=plannedStop(x);
  }
  (f.updates??=[]).push({lap,message});
  r.feed='气象雷达 · '+message;
  news(r,r.feed,'ownRun');
  log('L'+lap+' '+r.feed);
  return message;
}
function beginLap(r){
  const radar=checkRadar(r);
  const lap=r.lap+1,active=r.cars.filter(x=>!x.out);
  let incident=!r.sc&&lap<current().laps-1&&active.length>3&&dice(100)<=4?active[dice(active.length)-1]:null;
  const cause=incident?dice(3)-1:-1;
  if(cause===0&&Math.random()<Math.min(.65,carSpec(incident.id)[4]*.018))incident=null;
  if(incident){
    incident.out=lap;neutralize(r,cause,lap);
    incident.cause=['引擎故障','撞墙','陷入砂石区'][cause]+' · '+r.flag;
    r.feed=drivers[incident.id].cn+' 退赛 · '+incident.cause;
    r.feed+=' · '+r.sc+' 圈';
    news(r,r.feed,'alert');
    log('L'+lap+' '+r.feed);
    r.cars.sort((a,b)=>Number(!!a.out)-Number(!!b.out));
  }
  const weather=observeRain(lap),sudden=game.week.report.sudden===lap;
  if(weather){
    news(r,weather,'ownRun');
    if(!incident)r.feed=weather;
  }
  radio(r,incident,radar,weather);
  if(lap===current().laps)return;
  for(const x of active){
    if(x.out||x.box)continue;
    const win=pitWindow(x);
    const human=game.players.some(p=>p.id===x.team)&&!r.auto;
    const nextWet=interAt(lap+1);
    const weatherChange=(sudden||nextWet!==interAt(lap))&&nextWet!==(x.tyre==='I');
    const mandatory=needsCompound(x)&&lap===current().laps-1;
    const planned=x.order===lap;
    const mismatch=planned&&interAt(lap+1)!==(x.orderTyre==='I');
    if(!human){
      if(weatherChange)x.box=nextWet?'I':win.tyre;
      else if(mandatory)x.box=x.tyre==='S'?'M':'S';
      else if(planned){
        if(!mismatch)x.box=x.orderTyre;
        else{x.order=null;x.orderTyre=null;if(lap>=win.target)x.box=win.tyre}
      }
      else if((!x.order&&lap>=win.target)||(incident&&earlyStopFits(x,win,lap)))x.box=win.tyre;
    }else{
      if(planned&&!mismatch&&!incident&&!weatherChange&&!mandatory){x.box=x.orderTyre;continue}
      const reason=sudden?'突降阵雨':mandatory?'最后换胎机会':incident?r.flag+' 出动':weatherChange?(nextWet?'即将下雨':'干线形成'):mismatch?'原计划与路况不符':(!x.order||x.hp<15)&&lap>=win.start&&(!x.asked||lap>=x.asked+4)?'进入进站窗口':'';
      if(reason){
        r.prompts.push({id:x.id,reason});x.asked=lap;
      }
    }
  }
}

function raceControl(r,message){
  r.control={lap:r.lap+1,message};
  news(r,message,'alert');
  log('L'+r.control.lap+' · '+message);
}
function contact(r,front,back){
  const lap=r.lap+1;
  const roll=dice(10);
  const fault=roll<=2?null:roll<=4?front:back;
  const reason=!fault?'正常争位':fault===front?'防守未留空间':'制动过晚';
  const heavy=dice(4)===1;
  r.cases.push({lap,front:front.id,back:back.id,due:lap+dice(2),
    fault:fault?.id??null,reason,seconds:fault?(heavy?10:5):0});
  for(const car of [front,back]){
    const lost=(heavy?3:1)+dice(20)/10;
    car.gap+=lost;car.split+=lost;
    car.hp=Math.max(0,car.hp-(heavy?7:3));
  }
  // A minor contact leaves a local slow zone, not a full-course neutralisation.
  r.localYellow=heavy?3:2;
  raceControl(r,drivers[back.id].cn+' 与 '+drivers[front.id].cn+' 碰撞 · S'+r.localYellow+' 黄旗 · 调查中');
}
// Charge both drivers for leaving the racing line. On a pass, the defender
// also has to yield the gap; the attacker never gets free lap time.
function duelLoss(front,back,gap,passed,rain,lap){
  const repeat=front.duelLap===lap-1&&front.rival===back.id;
  const base=(.12+(1-gap)*.16+(back.mode==='进攻'?.08:0)+(repeat?.18:0))*(1+rain*.06);
  const attack=base+(passed?0:.18);
  const defend=base+(passed?gap+.14:0);
  for(const [x,rival,loss] of [[front,back,defend],[back,front,attack]]){
    x.gap+=loss;x.split+=loss;
    x.rival=rival.id;x.duelLap=lap;
  }
  return {attack,defend};
}
// One contest per car per lap. A failed move risks contact; normal pace still counts.
function battles(r,wet){
  if(r.sc)return;
  let collision=false,pass='';
  for(let i=1;i<r.cars.length;i++){
    const front=r.cars[i-1],back=r.cars[i],gap=back.gap-front.gap;
    if(front.out||back.out||gap<0||gap>1)continue;
    const style=styleOf(back.id),d=drivers[back.id];
    const intent=back.mode==='进攻'?1.4:back.mode==='保胎'?.55:1;
    if(Math.random()>.18*style.attack*intent)continue;
    i++;
    const chance=.38+((d.overtaking??d.skill)-7)*.045+.19*(1-gap)+(style.attack-1)*.38+
      (back.deployed?.1:0)-(front.deployed?.1:0)+(back.overtake?.06:0);
    const passed=Math.random()<chance;
    if(!passed&&!collision&&Math.random()<.035*style.contact*intent*(wet?1.45:1)){
      contact(r,front,back);collision=true;
      continue;
    }
    const lap=r.lap+1;
    const {attack,defend}=duelLoss(front,back,gap,passed,rainAt(lap)||waterAt(lap)/10,lap);
    const own=game.players.some(p=>p.id===front.team||p.id===back.team);
    const move=drivers[back.id].cn+(passed?' 超越 ':' 进攻未果 · ')+drivers[front.id].cn;
    const cost=`缠斗损失 · 进攻 +${attack.toFixed(2)}s / 防守 +${defend.toFixed(2)}s`;
    const message=move+' · '+cost;
    news(r,message,own?'ownRun':'');
    if(own)(r.duels??=[]).push({lap,move,cost});
    if(own||!pass)pass=message;
  }
  if(!collision&&pass)r.feed=pass;
}
function decideCases(r,lap,final=false){
  for(const item of r.cases){
    if(item.decided||(!final&&item.due>lap))continue;
    item.decided=lap;
    const x=r.cars.find(c=>c.id===item.fault);
    if(x&&!x.out)x.penalty=(x.penalty||0)+item.seconds;
    const verdict=x?drivers[x.id].cn+' · '+item.reason+' · 罚时 '+item.seconds+'s':'正常争位 · 不予处罚';
    if(x&&!x.out)transmit(x,'赛会怎么说？','罚时 '+item.seconds+' 秒，下次进站先罚停。',lap);
    raceControl(r,'L'+item.lap+' 碰撞裁决 · '+verdict);
  }
}
function servePenalty(r,x,where){
  const seconds=x.penalty||0;
  if(!seconds)return 0;
  for(const item of r.cases){
    if(item.fault===x.id&&item.decided&&!item.served)item.served=where+' L'+r.lap;
  }
  x.penalty=0;
  log('L'+r.lap+' · '+drivers[x.id].cn+' '+where+'执行罚时 '+seconds+'s');
  return seconds;
}
function recordLap(r,x){
  const ms=Math.round(x.last*1000);
  if(x.bestMs!=null&&ms>=x.bestMs)return;
  x.bestMs=ms;
  if(!r.fastest||ms<r.fastest.ms){
    r.fastest={id:x.id,ms,lap:r.lap};
    news(r,drivers[x.id].cn+' 最快圈 '+fmt(ms/1000),'purple','L'+r.lap);
  }
}
function pitFlag(r){
  return r.flag||(r.localYellow?'Y'+r.localYellow:'');
}
function savingText(flag){
  const saving=pitLoss()-pitLoss(flag);
  return saving>0?'省 '+saving.toFixed(1)+'s':'无额外节省';
}
const scFactor=1.66;
function paceFactor(r){
  return r.flag==='SC'?scFactor:r.flag==='VSC'?1.31:1;
}
// Track the projected time of each car in order. Cars catching the train
// are still slower than green pace. A joined car follows its predecessor.
function scGaps(cars,sectors=1){
  const gain=(scFactor-1.29)*current().baseLap/3;
  let gaps=cars.map(c=>c.gap-cars[0].gap);
  for(let j=0;j<sectors;j++){
    const next=[0];
    for(let i=1;i<cars.length;i++){
      const interval=gaps[i]-gaps[i-1];
      const target=next[i-1]+Math.min(.55,Math.max(.3,interval));
      next.push(Math.max(target,gaps[i]-gain));
    }
    gaps=next;
  }
  return gaps;
}
function trainStatus(r){
  const active=r.cars.filter(x=>!x.out);
  const last=active.at(-1);
  const split=active.findIndex((x,i)=>i>0&&x.gap-active[i-1].gap>1);
  return `已跟队 ${split<0?active.length:split}/${active.length} · 首尾 ${(last.gap-active[0].gap).toFixed(1)}s`;
}
function pitForecast(x){
  const r=game.live,active=r.cars.filter(c=>!c.out);
  const gaps=r.flag==='SC'?scGaps(active,3-r.sector):active.map(c=>c.gap);
  const flags=pitFlag(r),boxes=new Map();
  let wait=0,loss=0;
  const projected=active.map((car,i)=>{
    if(car!==x&&!car.box)return gaps[i];
    const queue=Math.max(0,(boxes.get(car.team)??gaps[i])-gaps[i]);
    const stationary=3+(car.penalty||0)+queue;
    boxes.set(car.team,gaps[i]+stationary+1);
    const delta=pitLoss(flags,stationary);
    if(car===x){wait=queue;loss=delta}
    return gaps[i]+delta;
  });
  const own=active.indexOf(x);
  const pos=1+projected.filter((t,i)=>t<projected[own]||t===projected[own]&&i<own).length;
  return {wait,loss,pos,stack:active.some(c=>c!==x&&c.team===x.team&&c.box)};
}
function launchTime(x,wet){
  const roll=dice(10);
  if(x.launch==='抢内线')return roll<=(wet?4:2)?1.25:-.46;
  if(x.launch==='绕外线')return wet?.38:roll===1?.72:-.19;
  return 0;
}
function sectorEnergy(x,r){
  const boost=!r.sc&&x.charge>=12&&(x.energyMode==='释放'||(x.energyMode==='自动'&&x.overtake));
  x.deployed=boost;
  x.charge=Math.min(100,x.charge+(boost?-12:r.sc?10:x.energyMode==='回收'?9:4));
  return r.sc?0:boost?(x.overtake?-.21:-.14):x.energyMode==='回收'?.09:0;
}
// One sector updates timing. Only the final sector consumes a lap of rubber.
function stepSector(){
  const r=game.live,c=current(),lap=r.lap+1,wet=interAt(lap),end=++r.sector===3;
  const rain=rainAt(lap);
  const notes=[],boxes=new Map();
  const gaps=r.flag==='SC'?scGaps(r.cars.filter(x=>!x.out)):null;
  const yellow=r.localYellow===r.sector;
  let index=0;
  if(end){r.lap++;r.sector=0}
  for(const x of r.cars){
    if(x.out)continue;
    x.prior=displayGap(x,1);
    const pace=x.pace+3*(1-lap/c.laps)+tyreTime(x.tyre,x.hp,wet,rain,waterAt(lap))
      +({进攻:-.48-styleOf(x.id).pace,均衡:0,保胎:.36})[x.mode]+(wet?(10-drivers[x.id].wet)*.25:0);
    const start=!r.sc&&lap===1&&r.sector===1?launchTime(x,wet):0;
    const energy=sectorEnergy(x,r);
    let time;
    if(r.sc){
      time=c.baseLap*paceFactor(r)/3;
      if(gaps)time+=gaps[index++]-x.gap;
    }else if(yellow){
      time=c.baseLap/3+3;
    }else time=(pace+Math.random()*.8)/3+start+energy;
    x.gap+=time;x.split+=time;
  }
  if(end){
    const arrivals=r.cars.filter(x=>!x.out).sort((a,b)=>a.gap-b.gap);
    for(const x of arrivals){
      x.last=x.split;x.split=0;x.age++;
      x.hp=Math.max(0,x.hp-trackWear(x,lap,r.flag)*(1+(dice(11)-6)*.015));
      if(!x.hp&&!x.box&&lap<c.laps){
        const laps=c.laps-lap;
        const dry=['S','M','H'].filter(t=>!needsCompound(x)||t!==x.tyre);
        x.box=interAt(lap+1)?'I':dry.find(t=>stintLife(t,x.id,x.mode)>=laps)||dry.at(-1);
        const note=drivers[x.id].cn+' 轮胎耗尽 · 应急换胎';
        news(r,note,'alert','L'+lap);
        notes.push(note);
      }
      if(x.box&&lap<c.laps)pitStop(x,x.box,notes,boxes);
      recordLap(r,x);
    }
  }
  if(r.sector===1&&!yellow)battles(r,wet);
  if(yellow)delete r.localYellow;
  if(r.sector===2)decideCases(r,lap,lap===c.laps);
  sortRace(r);
  if(!end)return;
  r.cars.forEach((x,i)=>{
    x.overtake=!x.out&&!r.sc&&i>0&&x.gap-r.cars[i-1].gap<=1;
  });
  for(const note of notes)news(r,note,'','L'+lap);
  if(notes.length)log(`L${lap} · ${notes.join(' · ')}`);
  if(r.flag==='SC')news(r,'安全车 · '+trainStatus(r),'alert','L'+lap);
  if(r.sc)r.sc--;
  const restart=r.flag&&!r.sc;
  if(restart)r.flag='';
  r.feed=notes.length?`${notes.length} 辆进站 · ${notes[0]}`:r.flag|| (waterAt(lap+1)?forecast(lap+1):'绿旗 · 赛道畅通');
  if(restart)r.feed='绿旗 · 比赛恢复';
  else if(r.sc===1&&lap+1<c.laps)r.feed=r.flag==='SC'?'安全车本圈末驶离 · 准备重启':'VSC 最后一圈 · 准备重启';
  if(lap<c.laps&&(restart||r.sc===1&&lap+1<c.laps))news(r,r.feed,'alert');
  if(lap>=c.laps)return showFlag(r);
  beginLap(r);
}

function racePlan(){
  const r=game.live;
  openSheet('双车策略 · L'+(r.lap+1),`<div class="meteo">${forecast(r.lap+1)} · ${flagLabel(r)}</div>
    ${pitComparison()}${btn('pitData','分站进站损失 '+icon('ChevronRight',14),'link')}`+
    teams[player().id].crew.map(id=>{
      const x=r.cars.find(c=>c.id===id);
      const estimate=pitForecast(x);
      const status=x.box?'本圈换'+tyres[x.box][0]:x.order?`L${x.order} 换${tyres[x.orderTyre][0]}`:'等待窗口';
      return `<div class="plan">${avatar(id)}${drivers[id].cn}<b>${x.out?'退赛':status}</b></div>
        ${x.out?'':`<p>${rubber(x.tyre)} ${x.age} 圈 · 剩余 ${Math.ceil(x.hp)}% · ${pitWindow(x).text}<br>
        本圈进站预计损失 ${estimate.loss.toFixed(1)}s，返回 P${estimate.pos}。<br>
        ${needsCompound(x)?'待使用第二种干胎':'已满足用胎要求'}${x.penalty?' · 待执行罚时 '+x.penalty+'s':''}</p>
        ${btn('order:'+id,x.order?'修改计划':'设定计划','second',!!x.box||r.lap+1>=current().laps)}`}`;
    }).join(''));
}
function pitOrder(id){
  const r=game.live,x=r.cars.find(c=>c.id===id),win=pitWindow(x),n=current().laps;
  const due=x.order||Math.min(n-1,Math.max(r.lap+1,win.target));
  const next=x.orderTyre||(interAt(due+1)?'I':win.tyre==='I'?'M':win.tyre);
  openSheet(drivers[id].cn+' · 进站计划',`
    <div class="row split"><b>L${r.lap+1} / ${n}</b>${rubber(x.tyre)} ${Math.ceil(x.hp)}%<small>${forecast(r.lap+1)}</small></div>
    <div class="row split"><h3>目标圈末</h3><b id="orderLap"></b></div>
    <input type="range" id="orderSlider" aria-label="目标进站圈" min="${r.lap+1}" max="${n-1}" value="${due}">
    <div class="modes">${Object.keys(tyres).map(t=>btn('orderTyre:'+t,rubber(t),t===next?'chosen':'')).join('')}</div>
    <p id="orderEstimate"></p>
    ${btn('schedule:'+id,'确认计划','primary')}
    ${btn('clearOrder:'+id,'取消计划 · 恢复窗口提示','second',!x.order)}`);
  $('#orderSlider').oninput=()=>previewOrder(x);
  previewOrder(x);
}
function previewOrder(x){
  const lap=+$('#orderSlider').value,r=game.live,t=$('[data-act^="orderTyre:"].chosen').dataset.act.split(':')[1];
  let balance=x.hp;
  for(let l=r.lap+1;l<=lap;l++)balance-=trackWear(x,l,l<=r.lap+r.sc?r.flag:'');
  const warn=interAt(lap+1)!==(t==='I')?'目标轮胎与下圈路况不符。':needsCompound(x)&&t===x.tyre?'同配方仍不满足干地用胎要求。':'';
  $('#orderLap').textContent='L'+lap;
  const flag=lap<=r.lap+r.sc?r.flag:lap===r.lap+1?pitFlag(r):'';
  $('#orderEstimate').textContent=`正常换胎约 ${pitLoss(flag).toFixed(1)}s · 预计进站时余量 ${Math.max(0,Math.round(balance))}% · ${tyres[t][0]}出站。${balance<12?'轮胎可能提前耗尽。':''}${warn}`;
  $('#orderSlider').dataset.id=x.id;
}
function schedule(id,cancel){
  const r=game.live,x=r.cars.find(c=>c.id===id);
  x.order=cancel?null:+$('#orderSlider').value;
  x.orderTyre=cancel?null:$('[data-act^="orderTyre:"].chosen').dataset.act.split(':')[1];
  if(x.order===r.lap+1)x.box=x.orderTyre;
  sheet.close();
  toast(drivers[id].cn+(cancel?' · 已取消计划':` · L${x.order} 圈末换${tyres[x.orderTyre][0]}`));
  render();
}
function advanceToDecision(){
  const r=game.live;
  if(r.startLights||r.prompts.length||r.lap+1>=current().laps)return;
  r.phase=0;
  while(game.stage==='race'&&!r.prompts.length){
    stepSector();
    if(r.sector===0&&r.lap===current().laps-1)break;
  }
  if(game.stage==='race'){
    r.phase=r.sector/3;
    r.paused=true;
    if(!r.prompts.length)toast('最后一圈 · 已暂停');
  }
  render();
}

function pitRecommendation(x,win){
  const r=game.live;
  if(interAt(r.lap+2))return 'I';
  if(needsCompound(x)&&r.lap+2===current().laps)return x.tyre==='S'?'M':'S';
  return win.tyre==='I'?'M':win.tyre;
}
let pitTimer;
function pitChoice(id,reason){
  const r=game.live,x=r.cars.find(c=>c.id===id),win=pitWindow(x);
  const recommended=pitRecommendation(x,win);
  const wet=interAt(r.lap+2);
  const remaining=x.hp-trackWear(x,r.lap+1,r.flag);
  const rain=rainAt(r.lap+2),water=waterAt(r.lap+2);
  const keep=tyreTime(x.tyre,remaining,wet,rain,water);
  const options=Object.keys(tyres).map(t=>{
    const gain=keep-tyreTime(t,100,wet,rain,water);
    const delta=Math.abs(gain)<.005?'持平':(gain>0?'快':'慢')+Math.abs(gain).toFixed(2)+'s';
    const wear=wearRate(t,x.mode,wet,'',id,water).toFixed(1);
    return btn('box:'+id+':'+t,rubber(t)+(recommended===t?'推荐':'新胎')+
      `<small class="${gain>0?'gain':''}">${delta}</small><small>-${wear}%/圈</small>`,recommended===t?'chosen':'');
  }).join('');
  const flag=flagLabel(r);
  const estimate=pitForecast(x);
  const call=r.channels[x.team]?.onAir;
  const rainCall=call?.weather&&call.lap===r.lap+1?call:null;
  openSheet(teams[x.team].cn+' · '+(reason||'本圈进站'),`
    <div class="plan">${avatar(id)}${drivers[id].cn} ${rubber(x.tyre)} ${x.age} 圈<b>${Math.ceil(x.hp)}%</b></div>
    ${rainCall?`<div class="meteo">${icon('Radio',16)} ${drivers[rainCall.id].cn}：${rainCall.question}</div>`:''}
    <p>L${r.lap+1} · ${forecast(r.lap+1)}<br>${flag} 预计损失 <strong>${estimate.loss.toFixed(1)} 秒</strong>　预计出站 P${estimate.pos}<br>绿旗基准 ${pitLoss().toFixed(1)}s · ${savingText(pitFlag(r))}（按同等换胎用时）</p>
    ${remaining<=10?'<p class="sanction">胎量告急 · 轮胎耗尽将触发应急进站</p>':''}
    ${x.order?'<p>原计划 L'+x.order+' 换'+tyres[x.orderTyre][0]+'。本圈换胎将替换该计划。</p>':''}
    ${estimate.stack?'<p class="sanction">队友已安排进站 · '+(estimate.wait?'已计入排队约 '+estimate.wait.toFixed(1)+' 秒':'预计无需排队')+'</p>':''}
    ${needsCompound(x)?'<p class="sanction">'+(r.lap+2===current().laps?'末次机会！留场或再用同种干胎将取消成绩。':'干地仍需换另一种配方，用过半雨胎则豁免。')+'</p>':''}
    ${x.penalty?'<p class="sanction">含强制罚停 '+x.penalty+' 秒，执行完毕后换胎</p>':''}
    <small>下圈${water&&!rain?'路面湿度 '+water+'%':wet?'湿地':'干地'} · 新胎对比下圈留场，不含进站损失</small>
    <div class="modes tyrePick">${options}</div>
    ${btn('stay','留在赛道','second')}
    ${reason?'<div class="countdown"><progress max="15" value="15"></progress><small>15 秒后留在赛道</small></div>':''}`);
  if(!reason)return;
  let left=15;
  pitTimer=setInterval(()=>{
    if(document.hidden)return;
    if(--left===0)return answerPit();
    $('.countdown progress').value=left;
    $('.countdown small').textContent=left+' 秒后留在赛道';
  },1000);
}
function answerPit(id,t){
  const r=game.live;
  clearInterval(pitTimer);
  const x=r.cars.find(c=>c.id===(id??r.prompts[0]?.id));
  if(t)x.box=t;
  if(x&&(t||x.order===r.lap+1)){x.order=null;x.orderTyre=null}
  if(sheet.open&&$('.countdown'))r.prompts.shift();
  sheet.close();render();
}

function fastestStrip(f){
  if(!f)return '';
  return `<div class="purpleLap">${icon('Timer',17)}<b>最快圈</b><strong>${drivers[f.id].cn}</strong><span>L${f.lap}</span><em>${fmt(f.ms/1000)}</em></div>`;
}
function caseHistory(){
  const r=game.live;
  openSheet('赛会干事 · 碰撞调查',r.cases.slice().reverse().map(item=>{
    const x=r.cars.find(c=>c.id===item.fault);
    const ruling=!item.decided?'调查中':!x?'正常争位 · 不予处罚':
      drivers[x.id].cn+' · '+item.reason+' · 罚时 '+item.seconds+' 秒<br>'+
      (item.served?item.served+' 已执行':x.out?'已退赛':'待下次进站执行');
    return `<h3>L${item.lap}　${drivers[item.front].cn} / ${drivers[item.back].cn}</h3>
      <p>${item.decided?'L'+item.decided+' 裁决 · ':''}${ruling}</p>`;
  }).join('')||'<p>暂无碰撞调查</p>');
}
function compoundDelta(x,wet){
  const reference=x.tyre==='S'?'M':x.tyre==='M'?'H':null;
  const loss=penalty(x.hp,x.tyre).toFixed(2);
  if(wet||!reference)return `<small>衰减 +${loss}s</small>`;
  const water=waterAt(game.live.lap+1);
  const diff=tyreTime(x.tyre,x.hp,false,0,water)-tyreTime(reference,100,false,0,water);
  const text=Math.abs(diff)<.005?'持平':(diff>0?'慢':'快')+Math.abs(diff).toFixed(2)+'s';
  return `<small class="compoundDelta" title="同车绿旗配速 · 相对同配方新胎衰减 ${loss}s">比新${reference==='M'?'黄':'白'}胎${text}</small>`;
}
function timing(){
  const r=game.live,c=current();
  $('[data-act=advance]').disabled=!!r.startLights||r.lap+1>=c.laps;
  $('#lap').textContent=`L${r.lap+1}/${c.laps} · S${r.sector+1}`;

  const notice=r.control&&r.lap-r.control.lap<1;
  $('#ticker').textContent=notice?r.control.message:r.feed;
  const recent=r.news?.find(n=>n.message!==$('#ticker').textContent);
  $('#raceNews').textContent=recent?recent.when+' · '+recent.message:'';
  $('#raceNews').hidden=!recent;
  $('#ticker').classList.toggle('investigating',!!notice);
  $('#cases').textContent='赛会 · '+r.cases.length;
  const fastest=$('#fastest');
  if(r.fastest&&fastest.dataset.ms!==String(r.fastest.ms)){
    fastest.innerHTML=fastestStrip(r.fastest);
    fastest.dataset.ms=r.fastest.ms;
  }
  $('#forecast').textContent=forecast(r.lap+1);
  const flag=pitFlag(r);
  $('#loss').textContent=`${flagLabel(r)} · 进站 ${pitLoss(flag).toFixed(1)}s${flag?' · '+savingText(flag):''}`;
  $('#loss').classList.toggle('neutral',!!flag);
  $('#train').hidden=r.flag!=='SC';
  if(!$('#train').hidden)$('#train').textContent=trainStatus(r);
  $('#tower').innerHTML=r.cars.map((x,i)=>{
    const value={'间距':i?'+'+x.gap.toFixed(2):'领先','圈速':x.last?fmt(x.last):'—','余量':Math.ceil(x.hp)+'%','胎龄':x.age+' 圈'}[r.tab];

    const fastest=r.fastest?.id===x.id;
    const review=r.cases.some(a=>!a.decided&&(a.front===x.id||a.back===x.id));
    const badge=x.penalty&&!x.out?'+'+x.penalty+'s':review?'调查':'';
    return `<div class="${game.players.some(p=>p.id===x.team)?'own':''} ${teams[x.team].crew[1]===x.id?'secondCar':''}"><b>${i+1}</b>${strip(teams[x.team])}<strong>${drivers[x.id].cn}</strong>
      ${fastest?'<i class="flIcon" title="全场最快圈">'+icon('Timer',14)+'</i>':''}
      ${badge?btn('cases',badge,'stewardBadge'):''}${rubber(x.tyre)}<span>${x.out?'DNF':value}</span></div>`;
  }).join('');
  $('#miniStatus').innerHTML=teams[player().id].crew.map(id=>{
    const x=r.cars.find(c=>c.id===id);
    const status=x.out?'退赛':x.box?'本圈进站':x.order?'计划 L'+x.order:'窗口 '+pitWindow(x).text;
    return `<div>${strip(teams[x.team])}${drivers[id].cn} ${x.out?'':'P'+(r.cars.indexOf(x)+1)}<small>${rubber(x.tyre)} ${Math.ceil(x.hp)}% · ${status}</small></div>`;
  }).join('');
  $('#drivers').innerHTML=teams[player().id].crew.map(id=>{
    const x=r.cars.find(c=>c.id===id),win=pitWindow(x),hp=Math.ceil(x.hp);
    const rate=trackWear(x,r.lap+1,r.flag);
    return `<section class="command"><div class="plan">${avatar(id)}<div>${drivers[id].cn}<br><small>${x.out?'退赛':'P'+(r.cars.indexOf(x)+1)+' · '+x.stops+' 停 · '+styleOf(id).name}</small></div><b>${x.last?fmt(x.last):'—'}</b></div>
      ${x.out?'':`<div class="row health">${rubber(x.tyre)}${x.age} 圈<progress max="100" value="${hp}" style="accent-color:${hp>50?'#059976':hp>25?'#ec9807':'#ec3039'}"></progress>${hp}%<small>约 -${rate.toFixed(1)}%/圈</small></div>
      <div class="row split"><small>进站窗口　${win.text}</small>${compoundDelta(x,interAt(r.lap+1))}</div>
      <div class="modes">${['进攻','均衡','保胎'].map(m=>btn('mode:'+id+':'+m,m,x.mode===m?'chosen':'')).join('')}</div>
      <div class="energy"><b>${icon('Zap',13)}${x.charge}%</b>${x.overtake&&!r.sc?'<em title="超车模式可用">OT</em>':''}
        ${choiceRow('energy:'+id,['自动','释放','回收'],x.energyMode)}</div>
      <div class="boxActions">${btn('pit:'+id,x.box?'取消进站 '+rubber(x.box):'进站换胎 '+(interAt(r.lap+1)||interAt(r.lap+2)?rubber(pitRecommendation(x,win)):sequence(x.plan.slice(x.stops+1))),x.box?'primary':'second',r.lap+1===c.laps)}
      ${!x.box&&r.lap+1<c.laps?btn('order:'+id,icon('CalendarDays',15)+(x.order?'L'+x.order+rubber(x.orderTyre):'计划'),x.order?'scheduled':''):''}</div>
      ${x.penalty?btn('cases','待执行罚时 +'+x.penalty+'s · 下次进站先罚停','sanction'):x.receipt?`<small class="receipt">${x.receipt}</small>`:''}`}</section>`;
  }).join('');
}
// Spread a long pit delay over another timing interval instead of reversing the marker.
function displayGap(x,mix){
  return x.prior+mix*Math.min(x.gap-x.prior,current().baseLap*.29);
}
function startingGantry(r){
  const lights=r.startLights;
  const dialog=document.createElement('dialog');
  dialog.className='gantry';
  dialog.setAttribute('aria-label','起跑信号灯');
  dialog.innerHTML=`<div class="bulbs">${'<i></i>'.repeat(5)}</div><strong role="status"></strong>`;
  dialog.oncancel=e=>e.preventDefault();
  stage.append(dialog);
  dialog.showModal();
  const label=dialog.querySelector('strong'),bulbs=dialog.querySelectorAll('i');
  function show(){
    bulbs.forEach((bulb,i)=>bulb.classList.toggle('lit',i<lights.lit));
    label.textContent=lights.lit?'起跑灯　'+lights.lit+' / 5':'准备发车';
  }
  show();
  return elapsed=>{
    lights.elapsed+=elapsed;
    const delay=lights.lit===5?lights.hold:lights.lit===0?450:850;
    if(lights.elapsed<delay)return;
    lights.elapsed=0;
    if(lights.lit<5){
      lights.lit++;
      show();
    }else{
      delete r.startLights;
      bulbs.forEach(bulb=>bulb.classList.remove('lit'));
      label.textContent='GO!';
      dialog.classList.add('go');
      $('#ticker').textContent=r.feed='五盏红灯熄灭，正赛开始';
      news(r,r.feed);
      $('[data-act=advance]').disabled=false;
      setTimeout(()=>dialog.remove(),650);
    }
    save();
  };
}
// At the flag the timing simulator has run its last sector. Keep track order
// separate from the classification until every running car has taken the flag.
function showFlag(r){
  const lapTime=current().baseLap;
  let last=0;
  for(const x of r.cars){
    if(x.out)continue;
    const down=Math.floor(x.gap/lapTime);
    x.crossAt=x.gap-down*lapTime;
    last=Math.max(last,x.crossAt);
  }
  r.runIn={time:0,last,hold:0};
  r.phase=0;r.camera=-1;r.paused=false;
  delete r.startLights;delete r.formation;
  r.prompts=[];
}
function advanceFlag(r,ms){
  const clock=r.runIn;
  if(!clock)return;
  // Compress long gaps but leave a moment for the last finisher.
  const speed=Math.max(3,clock.last/6);
  const time=clock.time+ms*speed/1000;
  clock.time=Math.min(time,clock.last);
  clock.hold+=Math.max(0,time-clock.last)*1000/speed;
  if(clock.hold<1100)return;
  delete r.runIn;
  for(const x of r.cars){
    if(x.out)continue;
    x.gap+=servePenalty(r,x,'赛后');
    if(needsCompound(x)){x.out=r.lap;x.dsq=true;log(drivers[x.id].cn+' 未使用两种干胎，取消成绩')}
  }
  sortRace(r);
  finish();
}
function sortRace(r){
  r.cars.sort((a,b)=>a.out&&b.out?b.out-a.out:a.out?1:b.out?-1:a.gap-b.gap);
  const first=r.cars[0].gap;
  for(const x of r.cars)if(!x.out)x.gap-=first;
}
function flagView(r,draw){
  const runners=r.cars.filter(x=>!x.out);
  panel.scrollTop=0;
  $('#lap').textContent='方格旗 · L'+r.lap+'/'+r.lap;
  $('#forecast').textContent=drivers[runners[0].id].cn+' 率先冲线';
  $('#cases').textContent='赛会 · '+r.cases.length;
  $('.towerWrap .modes').outerHTML='<div class="flagBar">冲线顺序</div>';
  $('#raceNews').hidden=false;
  $('#raceNews').textContent='赛后罚时与用胎裁决将在全部冲线后计入';
  panel.innerHTML=`<div class="row split"><h2>冲线直播</h2><span class="checks"></span></div>
    <div class="flagProgress"><b id="finishCount"></b><progress max="${runners.length}"></progress></div>
    <h3>最新冲线</h3><div id="finishFeed"></div>
    <div class="bottom">${btn('allIn',icon('FastForward',17)+'快进至全员冲线','primary')}</div>`;
  const row=(x,i)=>`<div class="${game.players.some(p=>p.id===x.team)?'own':''}"><b>${i+1}</b>${strip(teams[x.team])}<strong>${drivers[x.id].cn}</strong><span>${x.out?'退赛':x.crossAt<=r.runIn.time?'冲线':'在赛'}</span></div>`;
  let shown=0;
  function tick(now){
    const dt=Math.max(0,now-lastFrame);lastFrame=now;
    if(!sheet.open&&!document.hidden)advanceFlag(r,dt);
    if(!r.runIn)return render();
    const {time}=r.runIn;
    const crossed=runners.filter(x=>x.crossAt<=time);
    if(shown!==crossed.length){
      shown=crossed.length;
      const items=crossed.sort((a,b)=>b.crossAt-a.crossAt);
      const done=shown===runners.length;
      $('#tower').innerHTML=r.cars.map(row).join('');
      $('#finishCount').textContent=$('#loss').textContent=shown+' / '+runners.length+' 已冲线';
      $('.flagProgress progress').value=shown;
      $('#ticker').textContent=done?'全部在赛车辆已冲线':drivers[items[0].id].cn+' 冲过终点线';
      $('#finishFeed').innerHTML=items.slice(0,5).map(x=>`<div class="plan">${avatar(x.id)}<div>${drivers[x.id].cn}<small>${teams[x.team].cn}</small></div><b>P${runners.indexOf(x)+1}</b></div>`).join('');
      $('#miniStatus').innerHTML=teams[player().id].crew.map(id=>{
        const x=r.cars.find(c=>c.id===id);
        return `<div>${strip(teams[x.team])}${drivers[id].cn}<small>${x.out?'退赛':x.crossAt<=time?'已冲线':'在赛'}</small></div>`;
      }).join('');
      save();
    }
    draw(dt);
    raf=requestAnimationFrame(tick);
  }
  lastFrame=performance.now();tick(lastFrame);
}
function raceView(){
  const r=game.live,c=current();
  stage.innerHTML=`<div class="broadcast"><div class="row split"><h2>${flag(c)} ${c.name}</h2><b id="lap"></b></div>
    <div class="raceInfo"><span id="forecast"></span><span id="loss"></span></div>
    <div class="live"><div class="towerWrap"><div class="modes">${['间距','圈速','余量','胎龄'].map(k=>btn('tab:'+k,k,r.tab===k?'chosen':'')).join('')}</div><div id="tower"></div></div>
    <div class="trackFeed"><div id="train" hidden></div><div id="fastest" aria-live="polite"></div>${circuitScreen(c)}</div></div>
    <div class="row split"><div class="raceNews"><div id="ticker" role="status"></div><div id="raceNews" hidden></div></div><div class="row"><button class="radioLog" data-act="news" title="实时播报" aria-label="实时播报">${icon('List',18)}</button><button data-act="cases" id="cases"></button><button class="radioLog" data-act="radio" title="查看车队无线电记录" aria-label="车队无线电记录">${icon('Radio',18)}</button></div></div>
    <div class="radioDock"><div id="radioCast" hidden></div><div id="miniStatus"></div></div></div>`;
  const draw=circuitCamera(c,r);
  if(r.runIn)return flagView(r,draw);
  panel.innerHTML=`<div class="row split"><h2>车队指令</h2>${btn('raceTeam',teams[player().id].cn+(game.players.length>1?' ⇄':''),'link',game.players.length===1)}</div>
    <div id="drivers"></div>
    <div class="bottom"><div class="modes">${[1,2,5,10].map(v=>btn('speed:'+v,v+'×',v===r.speed?'chosen':'')).join('')}</div>
    <div class="row raceActions">${btn('pause',icon(r.paused?'Play':'Pause',16)+(r.paused?'继续':'暂停'),'second')}${btn('advance',icon('FastForward',16)+'至决策','primary',!!r.startLights||r.lap+1>=c.laps)}${btn('skip','托管完赛','second')}</div></div>`;
  timing();
  const lights=r.startLights&&r.formation==null&&startingGantry(r);
  function tick(now){
    const elapsed=Math.max(0,now-lastFrame);lastFrame=now;
    if(r.formation!=null){
      $('#lap').textContent='暖胎圈';
      if(!document.hidden&&!r.paused&&!sheet.open)r.formation+=elapsed/5400;
      if(r.formation>=1){
        delete r.formation;r.feed='发车准备';return render();
      }
    }else if(r.startLights){
      if(!document.hidden)lights(elapsed);
    }else if(!r.paused&&!sheet.open&&!document.hidden&&!r.prompts.length){
      r.phase+=elapsed*r.speed/(90000*paceFactor(r));
      while(r.phase>=(r.sector+1)/3){
        if(r.sector===2)r.phase-=1;
        stepSector();
        if(r.runIn||game.stage!=='race')return render();
        timing();save();
        if(r.prompts.length)break;
      }
      if(now-saveAt>2000){save();saveAt=now}
    }
    if(!r.startLights)updateRadio(r,sheet.open||document.hidden||r.prompts.length?0:elapsed);
    if(!sheet.open&&r.prompts.length)pitChoice(r.prompts[0].id,r.prompts[0].reason);
    draw(elapsed);
    raf=requestAnimationFrame(tick);
  }
  lastFrame=performance.now();tick(lastFrame);
}
