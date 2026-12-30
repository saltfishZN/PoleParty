"use strict";

// [green loss vs staying out, median lane duration], seconds. Sources and
// assumptions are documented in PIT_TIMING.md. These are not FIA fixed deltas.
const pitProfiles={
  Melbourne:[20.91,18.00],Shanghai:[23.22,22.90],Suzuka:[22.55,23.50],
  Sakhir:[24.12,24.91],Jeddah:[20.71,21.27],Miami:[19.73,22.69],
  Montreal:[20.27,23.90],Monaco:[20.67,24.32],Barcelona:[23.18,22.30],
  Spielberg:[21.28,21.60],Silverstone:[21.20,28.95],Spa:[19.27,23.30],
  Budapest:[21.14,21.80],Zandvoort:[21.80,19.39],Monza:[25.41,24.60],
  Madrid:[26.76,31.43],Baku:[21.54,20.63],Singapore:[26.09,25.71],
  Austin:[21.21,24.23],'Mexico City':[22.90,22.71],'Sao Paulo':[22.51,23.71],
  'Las Vegas':[22.43,21.41],Lusail:[27.55,28.54],'Yas Marina':[22.67,21.95]
};
function pitLoss(flag='',service=3,circuit=current()){
  const [green,lane]=pitProfiles[circuit.place];
  // VSC and SC slow the bypassed track, not the stationary service.
  const geometry=(lane-23.3)*.22;
  const vsc=({Melbourne:10,Singapore:11.25})[circuit.place]??green*.355+geometry;
  let saving=0;
  if(flag==='VSC')saving=vsc;
  if(flag==='SC')saving=Math.max(green*.453+geometry,vsc+.8);
  if(flag==='Y3')saving=lane*.045;
  return green-saving+(service-3);
}
function pitComparison(c=current()){
  return `<div class="pitComparison">${[['','绿旗'],['Y3','黄旗 S3'],['VSC','VSC'],['SC','安全车']].map(([flag,label])=>
    `<span>${label}<b>${pitLoss(flag,3,c).toFixed(1)}s</b></span>`).join('')}</div>`;
}
function pitReference(){
  const rows=circuits.map(c=>`<div class="pitData ${c===current()?'here':''}"><span>${c.name.replace('大奖赛','')}</span>${['','Y3','VSC','SC'].map(flag=>`<b>${pitLoss(flag,3,c).toFixed(1)}</b>`).join('')}</div>`).join('');
  openSheet('分站进站损失 · 秒',`<p>绿旗参考公开计时统计，其他旗况为游戏估算。按换胎 3 秒计，不含排队和罚停。局部黄旗只在绕过 S3 事发区时节省时间。</p>
    <div class="pitData pitHead"><span>分站</span><b>绿旗</b><b>黄旗 S3</b><b>VSC</b><b>安全车</b></div>${rows}`,true);
}
// Relative tyre loads for this game's circuits, before weather and practice rolls.
const tyreLoads={
  Melbourne:.97,Shanghai:1.08,Suzuka:1.18,Sakhir:1.24,Jeddah:.88,Miami:.99,
  Montreal:.92,Monaco:.73,Barcelona:1.21,Spielberg:1.08,Silverstone:1.17,Spa:1.03,
  Budapest:1.06,Zandvoort:1.13,Monza:.86,Madrid:.93,Baku:.79,Singapore:.96,
  Austin:1.16,'Mexico City':.95,'Sao Paulo':1.09,'Las Vegas':.85,Lusail:1.25,'Yas Marina':.98
};
const wearBudget=86;
function conditions(){
  const w=game.week,n=current().laps;
  if(!w.weather)return;
  if(w.report){
    if(w.report.tyreModel!==3&&(game.stage==='practice'||game.stage==='qualify')){
      for(const p of game.players)if(w.strategies[p.id])teamPlans(p.id);
      w.report.tyreModel=3;
    }
    return;
  }
  const start=w.weather===2?(dice(2)===1?1:Math.floor(n*(.18+dice(41)/100))):0;
  const end=start?Math.min(n,start+Math.floor(n*(.14+dice(18)/100))-1):0;
  const load=tyreLoads[current().place]??1;
  w.report={tyreModel:3,radarSeed:dice(2147483646),start,end,fav:'SMH'[dice(3)-1],stress:load*(0.82+dice(10)*0.032)*(w.weather===3?1.13:1)};
}
function wetAt(lap){
  const f=game.week.report;
  return (f.start>0&&lap>=f.start&&lap<=f.end)||!!f.pastRain?.some(([a,b])=>lap>=a&&lap<=b);
}
const rainName=level=>!level?'雨停':level<=3?'小雨':level<=6?'中雨':'大雨';
const rainLabel=level=>rainName(level)+' '+level+'/10';
// Actual intensity is shared by all cars. Future pit estimates use the
// latest observation, never the next roll. Old wet saves start at 4/10.
function rainAt(lap){
  const f=game.week.report;
  return wetAt(lap)?f.rain?.[lap]??f.rain?.[lap-1]??4:0;
}
// Rain is a weather observation; water is the grip left on the racing line.
// Only use observed rain, with the last reading as the forecast for unrun laps.
function waterAt(lap,f=game.week.report){
  let start=f.start,end=f.end;
  if(!start||lap<start){
    if(!f.pastRain?.length)return 0;
    [start,end]=f.pastRain[0];
  }
  if(lap<start||lap>end+6)return 0;
  const last=Math.min(lap,end);
  const observed=Math.min(last,f.radarLap||1);
  const estimate=observed>=start?f.rain?.[observed]??4:4;
  let peak=0;
  for(let i=last;i>=Math.max(start,last-3);i--)peak=Math.max(peak,f.rain?.[i]??estimate);
  return Math.max(0,50+5*peak-15*(lap-last));
}
const interAt=lap=>waterAt(lap)>=25;
// Stops are executed at the end of the lap before the new tyre is useful.
function surfaceStop(lap){
  const f=game.week.report,n=current().laps;
  if(!interAt(lap))return f.start>lap?f.start-1:Infinity;
  const end=Math.max(lap,f.start&&lap>=f.start?f.end:f.pastRain?.[0]?.[1]||0);
  const stop=end+Math.floor((waterAt(end)-25)/15);
  if(f.start>end&&f.start<=stop+1)return surfaceStop(f.start);
  return Math.min(n,stop);
}
function dryingNote(lap){
  const stop=surfaceStop(lap);
  return stop===current().laps?'预计湿地完赛':`预计 L${stop} 圈末换干胎`;
}
function observeRain(lap){
  const f=game.week.report,prev=rainAt(lap-1);
  if(!wetAt(lap)){
    if(prev)return `雨停 · 路面湿度 ${waterAt(lap)}% · ${dryingNote(lap)}`;
    if(interAt(lap)&&!interAt(lap+1)&&lap<current().laps)return '干线形成 · 下圈适合干胎';
    if(!waterAt(lap)&&waterAt(lap-1))return '赛道已完全干燥';
    return '';
  }
  const rain=f.rain??={};
  if(rain[lap]!=null)return '';
  f.rainSeed=(Math.imul(22695477,f.rainSeed??f.radarSeed)+1)>>>0;
  const draw=f.rainSeed/4294967296;
  let level;
  if(!prev)level=1+Math.floor(draw*(f.sudden===lap?8:5));
  else if(lap===f.end&&lap<current().laps)level=Math.max(1,prev-2);
  else level=Math.min(10,Math.max(1,prev+Math.floor(draw*7)-3));
  rain[lap]=level;
  const last=f.lastRainCall;
  if(prev&&last&&Math.abs(level-last.level)<2&&rainName(level)===rainName(last.level))return '';
  if(prev&&last&&lap-last.lap<2&&Math.abs(level-last.level)<3)return '';
  const trend=prev?(last?level>last.level?'雨势增强':'雨势减弱':'当前雨量'):
    f.sudden===lap?'突降阵雨':lap===1?'湿地发车':'开始降雨';
  f.lastRainCall={level,lap};
  return trend+' · '+rainLabel(level);
}
function forecast(lap=1){
  const w=game.week,f=w.report;
  if(!f)return '等待天气骰';
  if(game.stage==='race'&&!wetAt(lap)&&waterAt(lap)){
    const note=interAt(lap)?dryingNote(lap):'干线可用';
    return `雨停 · 湿度 ${waterAt(lap)}% · ${note}`;
  }
  if(!f.start)return (w.weather===3?'高温':'干地')+' · 暂无雨带';
  if(lap>f.end)return '雨停 · 暂无新雨带';
  if(lap>=f.start)return (game.stage==='race'?rainLabel(rainAt(lap)):lap===1?'湿地发车':'阵雨')+(f.end===current().laps?' · 或持续至终点':' · 预计 L'+(f.end+1)+' 雨停');
  return `干地 · 预计 L${f.start}–${f.end} 阵雨`;
}
// A separate, saved weather stream: no rolls on repaint, speed change or reload.
// Forecast updates leave time for a stop. A surprise shower is revealed to everyone at once.
function advanceRadar(lap){
  const w=game.week,f=w.report,n=current().laps;
  if(lap<2||lap<=(f.radarLap||0))return '';
  f.radarLap=lap;
  const roll=sides=>{
    f.radarSeed=(Math.imul(1664525,f.radarSeed)+1013904223)>>>0;
    return 1+Math.floor(f.radarSeed/4294967296*sides);
  };
  const {start,end}=f;
  if(start>=lap+2&&start<=lap+5&&!f.approach){
    f.approach=true;
    if(roll(8)===1){
      f.start=f.end=0;
      f.cleared=lap;
      return '雨带绕过赛道 · 暂无降雨';
    }
    f.start=Math.max(lap+2,Math.min(n-2,start+roll(8)-4));
    f.end=Math.min(n,end+f.start-start);
    const trend=f.start===start?'接近':f.start<start?'提前':'推迟';
    return `雨带${trend} · 预计 L${f.start}–${f.end} 阵雨`;
  }
  if(start&&lap>=start&&end>=lap+1&&end<=lap+4&&!f.durationChecked){
    f.durationChecked=true;
    f.end=Math.max(lap+1,Math.min(n,end+roll(9)-3));
    if(f.end===end)return '';
    const trend=f.end>end?'降雨延长':'雨带加快移出';
    return trend+(f.end===n?' · 或持续至终点':` · 预计 L${f.end+1} 雨停`);
  }
  // An initially dry race may develop a shower. A second front is more
  // likely following rain, but give the track a dry interval in between.
  if(lap%4||lap+10>n||lap<Math.max(end,f.cleared||0)+4||f.pastRain?.length)return '';
  if(roll(200)>(start?12:w.weather===3?1:2))return '';
  if(start)f.pastRain=[[start,end]];
  // Some newly formed showers reach the track before a radar warning.
  const sudden=roll(3)===1;
  f.start=sudden?lap:lap+4+roll(4);
  if(sudden)f.sudden=lap;
  f.end=Math.min(n,f.start+2+roll(9));
  f.approach=false;
  f.durationChecked=false;
  if(sudden)return '';
  return `发现新雨带 · 预计 L${f.start}–${f.end} 阵雨`;
}

// Fictional balance profiles. A driving order modifies, not replaces, the driver's style.
const drivingStyles={
  强攻:{name:'激进型',wear:1.10,soft:.05,push:.07,attack:1.32,contact:1.45,pace:.12},
  晚刹:{name:'晚刹型',wear:1.05,soft:.03,push:.04,attack:1.18,contact:1.20,pace:.07},
  均衡:{name:'均衡型',wear:1,soft:0,push:0,attack:1,contact:1,pace:0},
  流畅:{name:'流畅型',wear:.95,soft:-.03,push:-.02,attack:.94,contact:.88,pace:-.04},
  护胎:{name:'护胎型',wear:.90,soft:-.04,push:-.04,attack:.82,contact:.74,pace:-.08}
};
function styleOf(id){
  return drivingStyles[drivers[id]?.style]||drivingStyles.均衡;
}
function wearRate(t,mode='均衡',wet=false,flag='',id,water=wet?50:0){
  const f=game.week.report;
  const stress=Math.max(.68,Math.min(1.36,f.stress));
  const load=t==='I'?1+1.15*Math.max(0,1-water/50):stress*(t===f.fav?0.92:1);
  const drive=mode==='进攻'?{S:1.20,M:1.16,H:1.11,I:1.16}[t]:mode==='保胎'?.83:1;
  const style=styleOf(id);
  const factor=style.wear+(t==='S'?style.soft:0)+(mode==='进攻'?style.push*.5:0);
  const rate=wearBudget/(current().laps*tyres[t][2])*load*drive*factor;
  const protection=id==null?0:care(carSpec(id));
  const test=id==null?0:game.players.find(p=>teams[p.id].crew.includes(id))?.care||0;
  return (1-protection)*(1-Math.min(.24,test*.08))*rate*(flag==='SC'?.44:flag==='VSC'?.65:1);
}
function penalty(hp,t){
  const used=1-Math.max(0,hp)/100;
  // Compound-specific warm degradation, then a steep drop under 38% grip.
  const wear={S:1.25,M:0.74,H:0.42,I:.33}[t];
  const scale=t==='I'?1:current().baseLap/90;
  return wear*scale*used*(1+2*used)+5.2*(Math.max(0,used-.62)/.38)**2;
}
function tyreTime(t,hp,wet,rain=wet?4:0,water=wet?50:0){
  const base={S:-0.75,M:0,H:0.47,I:1}[t]-(game.week.report.fav===t?0.12:0);
  if(rain)return penalty(hp,t)+(t==='I'?.2+.2*rain:Math.max(water*.10,1.2+1.1*rain)+base*.3);
  if(water){
    const grip=Math.max(0,1-water/50);
    const loss=t==='I'?.5+.014*water+4.3*grip**2:water*.10+base*current().baseLap/90*grip;
    return penalty(hp,t)+loss;
  }
  return penalty(hp,t)+(t==='I'?4.8:base*current().baseLap/90);
}
function stintLife(t,id,mode='均衡'){
  return Math.max(1,Math.floor(wearBudget/wearRate(t,mode,t==='I','',id)));
}
const dryPlans=['SM','MS','MH','HM','SH','HS','SMH','SHS','SMS','MSM','MHM','HSM','MMS','MHH','HMH','SHH','SSH'];
// Price only plans that can reach the flag with a reserve. No safety car assumed.
function forecastPlan(id){
  const n=current().laps,{start}=game.week.report;
  const end=start?surfaceStop(start):0;
  const suit=len=>['S','M','H'].find(t=>stintLife(t,id)>=len);
  if(start>1)return (suit(start-1)||'H')+'I'+(end<n?suit(n-end)||'H':'');
  const laps=n-end;
  if(start&&suit(laps))return 'I'+suit(laps);
  const costs={};
  for(const t of 'SMH'){
    const rate=wearRate(t,'均衡',false,'',id);
    costs[t]=[0];
    const life=stintLife(t,id);
    for(let j=0;j<life;j++)costs[t].push(costs[t][j]+tyreTime(t,100-j*rate,false));
  }
  let best=start?'HH':'MHH',min=Infinity;
  for(const plan of (start?['SM','SH','MH','HH']:dryPlans)){
    const spans=splitStints(plan,laps,id);
    let cost=(plan.length-1)*pitLoss();
    for(let i=0;i<spans.length;i++)cost+=costs[plan[i]][spans[i]]??Infinity;
    if(cost<min){min=cost;best=plan}
  }
  return start?'I'+best:best;
}
// Split the remaining distance by usable life. Round one leg at a time,
// just as the pit wall recalculates the rest after an early or late stop.
function splitStints(plan,n,id){
  const life=[...plan].map(t=>stintLife(t,id));
  let total=life.reduce((a,b)=>a+b);
  return life.map(v=>{
    const span=Math.round(n*v/total);
    n-=span;total-=v;
    return span;
  });
}
function rubber(t){
  return `<i class="rubber" style="--rub:${tyres[t][1]}" title="${tyres[t][0]}" aria-label="${tyres[t][0]}">${t}</i>`;
}
function sequence(plan){
  return `<span class="sequence">${[...plan].map(rubber).join(icon('ChevronRight',13))}</span>`;
}
function teamPlans(team){
  const w=game.week;
  const plan=w.strategies[team]??={tyres:[]};
  // Recalculate unedited defaults with the same driver and equipment as FP3.
  teams[team].crew.forEach((id,i)=>{
    if(!plan.edited?.[i])plan.tyres[i]=forecastPlan(id);
  });
  return plan;
}
function strategy(){
  const team=player().id;
  return game.week.strategies[team]||teamPlans(team);
}
function practicePlans(){
  return teams[player().id].crew.map(id=>{
    const plan=forecastPlan(id);
    return `<b><span>${drivers[id].cn}</span>${sequence(plan)}<small>${plan.length-1} 停</small></b>`;
  }).join('');
}
function strategyRows(){
  return teams[player().id].crew.map((id,i)=>btn('plan:'+i,`${avatar(id)}<strong>${drivers[id].cn}<br><small>${styleOf(id).name}${strategy().edited?.[i]?' · 自选':''}</small></strong>${sequence(strategy().tyres[i])}${icon('Pencil',15)}`,'plan editPlan')).join('');
}
function stintSummary(plan,id){
  const n=current().laps;
  const capacity=[...plan].reduce((sum,t)=>sum+stintLife(t,id),0);
  if(wetAt(1)!==(plan[0]==='I'))return '起步胎与预报不符。';
  if(game.week.report.start)return '雨停后仍有积水，按干线形成时间安排换胎。';
  if(plan.includes('I'))return '暂无雨带，干地使用半雨胎会过热。';
  if(new Set(plan).size===1)return '干地必须使用两种配方。';
  if(capacity<n)return `预计只能跑 ${capacity} / ${n} 圈，差 ${n-capacity} 圈，建议换配方或再加一停。`;
  const laps=splitStints(plan,n,id);
  return `预计 ${plan.length-1} 停 · ${laps.slice(0,-1).map((_,i)=>'L'+laps.slice(0,i+1).reduce((a,b)=>a+b)).join(' / ')} 圈末进站`;
}
function editPlan(i){
  const plan=strategy().tyres[i],id=teams[player().id].crew[i];
  openSheet(drivers[teams[player().id].crew[i]].cn+' · 正赛配胎',`
    <b>${forecast()}</b>
    ${[...plan].map((t,j)=>`<div class="row split"><h3>${j?'第 '+j+' 停':'起步'} · 新胎 100%</h3><small>预计 ${stintLife(t,id)} 圈</small></div>
      <div class="modes">${Object.keys(tyres).map(k=>btn('fit:'+i+':'+j+k,rubber(k),k===t?'chosen':'')).join('')}</div>`).join('')}
    <div class="row">${btn('fit:'+i+':size',plan.length===2?'增加一停':'取消第二停','second')}${btn('fit:'+i+':best','推荐 '+sequence(forecastPlan(id)),'second')}</div>
    <p>${styleOf(id).name} · 均衡模式 · 留胎 14%<br>${stintSummary(plan,id)}</p>
    ${btn('close','完成','primary')}`);
}
function fit(i,option){
  const plans=strategy().tyres,plan=plans[i];
  if(option==='size')plans[i]=plan.length===2?plan+'S':plan.slice(0,2);
  else if(option==='best')plans[i]=forecastPlan(teams[player().id].crew[i]);
  else{
    const a=[...plan];a[+option[0]]=option[1];plans[i]=a.join('');
  }
  (strategy().edited??=[])[i]=option!=='best';
  render();editPlan(i);
}
function choiceRow(key,values,chosen){
  return '<div class="modes">'+values.map(v=>btn(key+':'+v,v,v===(chosen||values[0])?'chosen':'')).join('')+'</div>';
}
function practice(){
  const w=game.week,c=current(),fp=w.fp,n=fp.length,f=w.report;
  stage.innerHTML=`<div class="weekMap"><div class="weekHead"><h2>${flag(c)}${c.name}</h2>
    <span class="sessionMark">${n===3?'练习结束':'FP'+(n+1)+' · 双车试跑'}</span></div>
    ${circuitScreen(c)}
    <div class="weekFoot"><h3>${c.place} · ${c.label} · ${c.laps} 圈</h3>
    <div class="sectors">${splitColors.map((v,i)=>`<span style="--zone:${v}">S${i+1}</span>`).join('')}</div></div>
    <div class="intel">
    <div class="${n>=1?'known':''}">FP1 · 适配<b>${n?rubber(f.fav):'待测'}</b></div>
    <div class="${n>=2?'known':''}">FP2 · 磨损<b>${n>1?(f.stress>1.08?'偏高':f.stress<.94?'较低':'正常'):'待测'}</b></div>
    <div class="${n>=3?'known fpPlans':''}">FP3 · 分车推荐${n>2?practicePlans():'<b>待测</b>'}</div></div></div>`;
  practiceCamera(c);
  panel.innerHTML=`<div class="row split"><h2>${teams[player().id].cn} · 练习赛</h2><b>P${game.turn+1}</b></div>
    <div class="meteo">${icon(f?.start?'CloudRain':'Sun')}${forecast()}</div>
    ${garageLink()}${activeBenefits(player())}
    <section><div class="row split"><h3>调车适应性</h3><b>${score(fp)} / 10</b></div><div class="fp">${range(3).map(i=>`<div>FP${i+1}<strong>${fp[i]||'–'}</strong></div>`).join('')}</div></section>
    ${n===3?`<section><h3>正赛配胎 · 不影响排位赛</h3>${strategyRows()}</section>`:w.weather?`<section><h3>FP${n+1} 测试方向</h3>
      ${choiceRow('focus',['长跑','单圈'],w.focus)}<small>${w.focus==='单圈'?'排位模拟 · 排位圈速提升 0.09 秒':'重载长跑 · 正赛每圈提升 0.055 秒'}</small></section>`:''}
    ${n?fpReport():''}
    <div class="bottom">${btn('fp',icon(n===3?'Check':'Dices',26)+(n===3?'确认策略':w.weather?'掷骰调车 FP'+(n+1):'掷天气骰'),'primary')}</div>`;
}
function fpRoll(){
  const w=game.week;
  if(!w.weather){
    const d=dice(20);
    w.weather=d<=(['Spa','Silverstone','Suzuka'].includes(current().place)?8:3)?2:d>16||['Jeddah','Lusail'].includes(current().place)?3:1;
    conditions();
    toast('D20 · '+d+'　'+forecast());
  }else if(w.fp.length<3){
    (strategy().focus??=[]).push(w.focus||'长跑');
    w.focus=null;
    const d=dice(10);w.fp.push(d);
    toast('FP'+w.fp.length+' 掷出 '+d+' 点，适应性 +'+d*(w.fp.length===1?.5:.25));
  }else{
    strategy().setup=score(w.fp);
    game.turn=(game.turn+1)%game.players.length;
    if(game.turn===w.owner){game.stage='qualify';w.attempt=0}
    else{w.fp=[];toast('轮到 '+teams[player().id].cn+' 调车')}
  }
  render();
}
