"use strict";

// Part vectors are [straight, fast corner, slow corner, tyre care, cooling].
const components=[
  {name:'前翼',code:'FW',cost:8,time:2,paths:[['弯心响应',[-2,4,12,-1,0]],['高速平衡',[0,9,5,2,0]]]},
  {name:'尾翼',code:'RW',cost:9,time:3,paths:[['低风阻',[16,-4,-2,0,0]],['大下压力',[-4,13,6,1,0]]]},
  {name:'底板',code:'FL',cost:15,time:5,paths:[['地效增压',[1,17,6,-2,0]],['宽域稳定',[3,9,7,5,0]]]},
  {name:'底盘',code:'CH',cost:14,time:4,paths:[['轻量化',[9,6,7,0,-4]],['重心优化',[1,5,10,6,1]]]},
  {name:'悬挂',code:'SU',cost:11,time:3,paths:[['机械抓地',[0,4,11,2,0]],['柔和行程',[0,-1,4,12,0]]]},
  {name:'冷却系统',code:'CL',cost:9,time:2,paths:[['高温强化',[-2,0,0,3,18]],['紧凑风道',[7,3,1,0,7]]]}
];
const engineeringStats=['直线','高速弯','低速弯','护胎','散热'];
const teamCodes=['ALP','AMR','AUD','CAD','SF','HAA','MCL','MER','VCB','RBR','WIL'];
const zeroStats=()=>[0,0,0,0,0];
const factoryOf=id=>game.factories[teams.indexOf(teamOf(id))];
const ownerOf=f=>game.players.find(p=>p.id===f.team)||f;
const canBuild=()=>['practice','board'].includes(game.stage);
const canDesign=()=>canBuild()&&game.round>0&&game.round<game.order.length-1;
const partDuration=i=>Math.ceil(components[i].time*(game.order.length===5?.4:game.order.length===10?.65:1));
const garageCircuit=()=>current()||circuits[game.order.at(-1)];
// Each team transfers three points between two stats. No free net points.
// These are game balance choices, not ratings of the real teams.
const technicalProfiles=[[2,0],[2,1],[4,2],[1,4],[0,3],[3,1],[3,0],[4,1],[2,4],[1,2],[0,1]];
const partTraits=[
  ['轻量化',2,3],['稳定气流',3,3],['低阻涂层',0,3],['弯中稳定',1,3],
  ['散热强化',4,3],['极限设计',1,5,4,-3],['额外阻力',0,-2]
];
function baseDesign(k,dir,level,factor=1){
  return components[k].paths[dir][1].map(v=>Math.round(v*factor*(1+.27*(level-1))));
}
function rollTrait(gains){
  const roll=dice(12);
  if(roll>partTraits.length)return '';
  const [label,stat,bonus,trade,cost]=partTraits[roll-1];
  gains[stat]+=bonus;
  if(trade!=null)gains[trade]+=cost;
  return label;
}
function profileText(team){
  const [plus,minus]=technicalProfiles[team];
  return engineeringStats[plus]+' +3 · '+engineeringStats[minus]+' −3';
}
function provision(){
  if(game.factories)return;
  game.factories=teams.map((_,team)=>{
    const old=game.players.find(p=>p.id===team)?.parts||range(3).map(()=>game.round*.56);
    const base=old.map(v=>Math.round(Math.sqrt(v)*9));
    return {team,profile:true,base:[...base,0,0],cards:3,tunnel:2,money:40,inventory:[],jobs:[],
      slots:[components.map(()=>0),components.map(()=>0)]};
  });
}
function spec(f,seat,change){
  const vector=f.base.slice();
  if(f.profile){
    const [plus,minus]=technicalProfiles[f.team];
    vector[plus]+=3;vector[minus]-=3;
  }
  f.slots[seat].forEach((number,k)=>{
    const part=change?.kind===k?change:f.inventory[number-1];
    if(part)part.gains.forEach((gain,j)=>vector[j]+=gain);
  });
  return vector;
}
function carSpec(id){
  const f=factoryOf(id);
  return spec(f,teams[f.team].crew.indexOf(id));
}
function advantage(vector,c=garageCircuit(),hot=game.week?.weather===3){
  const [straight,fast,slow,,cooling]=vector;
  const {power,aero,chassis}=c.traits;
  return (straight*power+fast*aero+slow*chassis)*.031+cooling*(hot?.012:.002);
}
const care=v=>Math.min(.24,v[3]*.006);
const pitCode=(f,k,no)=>teamCodes[f.team]+'-'+(25+game.year)+'-'+components[k].code+'-'+String(no).padStart(2,'0');
function nextDesign(f,k){
  const versions=f.inventory.filter(p=>p.kind===k);
  const rushNeeded=partDuration(k)>1&&game.round+partDuration(k)===game.order.length;
  return {level:versions.length+1,cost:components[k].cost+versions.length*2+(rushNeeded?5:0),rushNeeded};
}
function design(f,k,dir,cards,tunnel){
  const part=components[k],owner=ownerOf(f);
  if(!part?.paths[dir]||f.jobs.length>=2||f.jobs.some(j=>j.kind===k))return;
  const {level,cost,rushNeeded}=nextDesign(f,k);
  if(owner.money<cost||cards<1||cards>Math.min(3,f.cards)||tunnel<0||tunnel>Math.min(2,f.tunnel))return;
  const die=dice(10),score=die+cards-1+tunnel;
  const factor=score<=2?-.25:score<6?.74:score<10?1:1.38;
  const quality=score<=2?'偏差':score<6?'合格':score<10?'优良':'突破';
  const duration=partDuration(k);
  const gains=baseDesign(k,dir,level,factor),trait=rollTrait(gains);
  const job={code:pitCode(f,k,level),kind:k,dir,level,die,score,gains,quality,trait,duration,left:duration-Number(rushNeeded),rushed:rushNeeded};
  owner.money-=cost;f.cards-=cards;f.tunnel-=tunnel;
  f.jobs.push(job);
  return job;
}
function deliver(f,job){
  f.jobs.splice(f.jobs.indexOf(job),1);
  f.inventory.push({...job,ready:game.round+Number(game.stage==='race'),no:f.inventory.length+1});
  return f.inventory.at(-1);
}
function rush(f,job){
  const owner=ownerOf(f);
  if(!job||job.rushed||owner.money<5||job.duration===1)return;
  job.rushed=true;owner.money-=5;
  if(--job.left===0)return deliver(f,job);
}
function equip(f,seat,part){
  f.slots[seat][part.kind]=part.no;
}
function partValue(v,c){
  return advantage(v,c,c===current()&&game.week.weather===3)+care(v)*1.45+v[4]*.002;
}
function autoEngineer(f){
  // Compare against both fitted cars over the first races after delivery.
  const left=game.order.length-game.round;
  if(canDesign()){
    for(const job of [...f.jobs]){
      if(!job.rushed&&job.duration>1&&f.money>=15&&(job.left===1||left<=job.left+1))rush(f,job);
    }
    while(f.jobs.length<2&&f.cards){
      let best;
      components.forEach((c,k)=>{
        const {level,cost,rushNeeded}=nextDesign(f,k);
        const eta=game.round+partDuration(k)-Number(rushNeeded);
        if(f.money<cost||eta>=game.order.length||f.jobs.some(j=>j.kind===k))return;
        c.paths.forEach((_,dir)=>{
          const part={kind:k,gains:baseDesign(k,dir,level)};
          let value=0;
          for(const seat of [0,1]){
            const before=spec(f,seat),after=spec(f,seat,part);
            for(const id of game.order.slice(eta,eta+4)){
              const track=circuits[id];
              value+=partValue(after,track)-partValue(before,track);
            }
            // Favour improvements that also address the car's weakest area.
            const weak=before.indexOf(Math.min(...before));
            value+=.012*(after[weak]-before[weak]);
          }
          value/=cost;
          if(value>0&&(!best||value>best.value))best={k,dir,value};
        });
      });
      if(!best)break;
      const cards=Math.min(f.cards,(f.jobs.length||f.cards>=4)?3:2);
      if(!design(f,best.k,best.dir,cards,Math.min(f.tunnel,4-cards)))break;
    }
  }
  for(const seat of [0,1]){
    for(const part of [...f.inventory,...components.map((_,kind)=>({kind,no:0,gains:zeroStats()}))]){
      if(partValue(spec(f,seat,part),current())>partValue(spec(f,seat),current()))equip(f,seat,part);
    }
  }
}
function practiceRivals(){
  const w=game.week;
  if(game.stage!=='practice'||!w?.report||w.rivalsReady)return;
  w.rivalsReady=true;
  for(const f of game.factories){
    if(ownerOf(f)!==f)continue;
    autoEngineer(f);
    const fp=[dice(10),dice(10),dice(10)];
    const focus=fp.map(()=>dice(10)<=(current().type==='street'?6:3)?'单圈':'长跑');
    w.strategies[f.team]={fp,focus,setup:score(fp),tyres:teams[f.team].crew.map(forecastPlan)};
  }
}
function completeRound(r){
  const order=championship(true);
  for(const f of game.factories){
    const t=teams[f.team],owner=ownerOf(f);
    const human=owner!==f;
    if(!human)f.money+=8+Math.floor(r.cars.reduce((v,x,i)=>v+(x.team===f.team&&!x.out?(points[i]||0):0),0)/4);
    const done=[];
    for(const project of [...f.jobs])if(--project.left===0)done.push(deliver(f,project).code);
    const roll=dice(10),bonus=roll===1?0:roll>=9?2:1;
    const hours=Number(roll===1||roll===8)+Number(order.findIndex(x=>x.team===t)>=7);
    f.cards+=bonus;f.tunnel+=hours;
    const reward=['风洞复测','材料样件','遥测报告','模拟器数据','测试记录','供应商样件','赛道数据','联合测试','灵感突破','专利授权'][roll-1];
    f.summary={reward,bonus,hours,done};
    if(human){
      if(done.length)f.newParts=true;
      log(t.cn+' · '+reward+' · 研发卡 +'+bonus+' · 风洞 +'+hours+(done.length?' · 交付 '+done.join('、'):''));
    }else{f.boost=0;f.care=0;f.qualify=0}
  }
  game.reports??=[];
  game.reports[game.round]={fastest:r.fastest,cases:r.cases,duels:r.duels,laps:current().laps,weather:game.week.report,
    rows:r.cars.map((x,i)=>({
    id:x.id,team:x.team,start:x.start,end:i+1,outLap:x.out,cause:x.cause,out:x.dsq?'用胎违规':x.out?'退赛':'',gap:x.gap,
    best:x.bestMs,stops:x.stops,stints:x.stints||[],pts:x.out?0:points[i]||0
  }))};
}
function rollover(){
  const previous=game,rule=dice(3)-1;
  game=season(previous.players.map(p=>p.id),previous.order.length,previous.year+1);
  game.lineups=previous.lineups;
  provision();
  game.rule=rule;
  for(const f of game.factories){
    const old=previous.factories[f.team],a=spec(old,0),b=spec(old,1);
    // The permanent profile is applied once by spec, not inherited twice.
    const [plus,minus]=technicalProfiles[f.team];
    f.base=a.map((v,j)=>{
      const offset=old.profile?(j===plus?3:j===minus?-3:0):0;
      return Math.max(-3,Math.min(12,Math.round((v+b[j]-2*offset)*(j===rule?.075:.2))));
    });
    f.cards+=Math.min(2,old.cards);f.tunnel+=Math.min(2,old.tunnel);
  }
  log('新规 · '+engineeringStats[rule]+' 继承 15%，其余技术继承 40%。旧部件停用。');
}

// Original schematic silhouettes used on the part cards.
const componentShapes=[
 'M4 12 35 16 42 23 58 23 65 16 96 12 94 41 60 39 53 33 47 33 40 39 6 41Z M8 21 34 24 39 29 9 30Z M92 21 66 24 61 29 91 30Z',
 'M7 9 16 14 84 14 93 9 90 45 83 40 83 32 54 32 54 46 46 46 46 32 17 32 17 40 10 45Z M19 20H81V24H19Z',
 'M15 7 40 7 46 13 54 13 60 7 85 7 92 46 8 46Z M21 13 16 40 24 40 28 13Z M79 13 84 40 76 40 72 13Z M46 21H54V40H46Z',
 'M5 23 36 19 49 9 79 10 94 20 94 35 79 44 49 45 36 34 5 30Z M47 22 54 16 68 16 68 38 54 38 47 32Z',
 'M6 8 17 8 17 17 49 24 83 17 83 8 94 8 94 46 83 46 83 35 49 30 17 35 17 46 6 46Z M20 11 31 8 44 19Z M80 11 69 8 56 19Z',
 'M14 8H86V46H14Z M22 14H27V40H22Z M32 14H37V40H32Z M42 14H47V40H42Z M52 14H57V40H52Z M62 14H67V40H62Z M72 14H77V40H72Z'
];
const diagram=k=>`<svg class="partArt" viewBox="0 0 100 54" aria-hidden="true"><path fill-rule="evenodd" d="${componentShapes[k]}"/></svg>`;
const signed=(v,places=0)=>(v>0?'+':'')+v.toFixed(places);
const valueLabel=(v,places=0,suffix='')=>`<b class="${v>0?'positive':v<0?'negative':''}">${signed(v,places)}${suffix}</b>`;
const workshop=()=>game.factories[player().id];
function garageLink(){
  const f=workshop();
  const text=f.jobs.length?f.jobs.map(j=>components[j.kind].name+' '+j.left+'站').join(' · '):f.newParts?'新部件待装配':game.round?'研发与装配':'原型车 · 第 2 站研发';
  return btn('garage',`${icon('Wrench',17)}<span>${text}</span><small>库存 ${f.inventory.length}</small>${icon('ChevronRight',15)}`,'shopLink');
}
function setupDelta(id){
  const v=carSpec(id);
  return `圈速 ${signed(-advantage(v),3)}s · 胎耗 ${signed(-care(v)*100,1)}%`;
}
function fpReport(){
  const ids=teams[player().id].crew,wet=wetAt(1),plan=strategy();
  const showWear=game.week.fp.length>=2;
  return `<div class="testData"><div class="row split"><h3>新胎模拟圈速</h3>${btn('compare','装配对比 '+icon('ChevronRight',15),'link')}</div>
    ${ids.map((id,seat)=>{
      const t=game.week.fp.length<3?(wet?'I':'M'):plan.tyres[seat][0];
      const lap=baseTime(id)+tyreTime(t,100,wet)+(wet?(10-drivers[id].wet)*.25:0);
      const wear=wearRate(t,'均衡',wet,'',id);
      return `<div class="row split"><b>${drivers[id].cn}</b>${rubber(t)}<b>${fmt(lap)}</b><small>${showWear?'−'+wear.toFixed(1)+'%/圈':'胎耗待测'}</small></div>`;
    }).join('')}</div>`;
}
function devRewards(){
  return game.players.map(p=>{
    const s=game.factories[p.id].summary;
    return `<div class="reward"><div class="row split">${strip(teams[p.id])}${teams[p.id].cn}<b>+$${p.prize}M</b></div>
      ${s?`<small>${s.reward} · 研发卡 +${s.bonus} · 风洞 +${s.hours}</small>${s.done.map(code=>`<strong>${code} 已交付</strong>`).join('')}`:''}</div>`;
  }).join('');
}
function performanceRows(metric){
  const rows=game.factories.map(f=>{
    const team=teams[f.team],cars=[spec(f,0),spec(f,1)];
    const speed=Math.round((advantage(cars[0])+advantage(cars[1]))*500);
    const tyre=Math.round((care(cars[0])+care(cars[1]))*500);
    const laps=team.crew.map(id=>baseTime(id,false,true));
    const pace=Math.round((laps[0]+laps[1])*500);
    return {team,speed,tyre,pace,n:f.inventory.length,score:{pace:-pace,speed,tyre}[metric]};
  }).sort((a,b)=>b.score-a.score||Number(b.team===teams[player().id])-Number(a.team===teams[player().id]));
  rows.forEach((row,i)=>{
    row.placeRank=i&&row.score===rows[i-1].score?rows[i-1].placeRank:i+1;
  });
  return rows;
}
function scouting(){
  const round=game.round;
  return `<div class="scoutList">${game.factories.map(f=>{
    const p=ownerOf(f),t=teams[f.team],card=p.boardCard,plan=game.week?.strategies[f.team];
    const jobs=f.jobs.map(j=>components[j.kind].name+' V'+j.level+' · 余 '+j.left+' 站');
    const recent=f.inventory.slice(-2).reverse().map(j=>`${j.code} · ${j.quality}${j.trait?' · '+j.trait:''}`);
    const changes=f.inventory.filter(j=>j.ready===round);
    return `<details ${f===workshop()?'open':''}>
      <summary><span>${strip(t)}${t.cn}</span><small>${changes.length?'新交付 '+changes.length+' 件':'已交付 '+f.inventory.length+' 件'}</small><b>${jobs.length?jobs.length+' 项研发':'空闲'}</b></summary>
      <div><strong>${f.profile?profileText(f.team):'标准原型'}</strong> · $${p.money}M · 研发卡 ${f.cards} · 风洞 ${f.tunnel}
      ${card?.round===round?`<p>棋盘 · ${card.rolls?.join(' + ')||''} ${card.name} · ${card.text} ${card.bonus||''}</p>`:''}
      ${plan?.setup!=null?`<p>调车 ${plan.setup}/10 · 单圈 ${plan.focus?.filter(v=>v==='单圈').length||0} 次 · 长跑 ${plan.focus?.filter(v=>v==='长跑').length||0} 次</p>`:''}
      ${jobs.length?`<p>研发中 · ${jobs.join(' / ')}</p>`:''}
      ${recent.length?`<p>最近交付 · ${recent.join(' / ')}</p>`:''}
      ${t.crew.map((id,i)=>`<p>${drivers[id].cn} · ${f.slots[i].filter(Boolean).length} 件升级 · ${setupDelta(id)}</p>`).join('')}</div>
    </details>`;
  }).join('')}</div>`;
}
function developmentTable(metric='pace'){
  const labels={pace:'本站配速',speed:'纯赛车',tyre:'护胎',intel:'车队情报'};
  const rows=performanceRows(metric);
  const counts=new Set(rows.map(r=>r.score)).size;
  const overview=metric==='pace'?'双车平均基准圈速，含车手、已装部件和本站配速卡，统一调校及胎况。':
    '双车已装部件与底车相对原型的增益，不计车手、调校和事件卡。';
  const heading=metric==='pace'?['车队','平均圈速','差距','装车增益']:['车队','圈速增益','节省胎耗','已交付'];
  return `<div class="row split"><h3>${garageCircuit().name} · 车队性能</h3>${flag(garageCircuit())}</div>
    <div class="modes">${Object.entries(labels).map(([k,title])=>btn('performance:'+k,title,metric===k?'chosen':'')).join('')}</div>
    ${metric==='intel'?scouting():`<small>${overview}${counts===1?' 当前所有车队并列。':''}</small>
    <div class="performance">${ranking(rows,heading,x=>{
      const name=strip(x.team)+x.team.cn,delta=valueLabel(x.speed/1000,3,'s');
      return metric==='pace'?[name,fmt(x.pace/1000),x.pace===rows[0].pace?'—':'+'+((x.pace-rows[0].pace)/1000).toFixed(3),delta]:
        [name,delta,valueLabel(x.tyre/10,1,'%'),x.n];
    })}</div>`}`;
}
let partKind=0,partSeat=0,proposal=null;
function garage(tab,notice='',reset=false,metric='pace'){
  const f=workshop(),p=player();
  if(!tab||reset){
    partSeat=0;partKind=f.inventory.at(-1)?.kind??0;
    tab??=f.newParts?'fit':'design';
  }
  const tabs=[['design','部件研发'],['fit','双车装配'],['rank','性能榜'],['crew','车手']];
  const resources=`<div class="supplies"><span>${icon('Coins',16)} $${p.money}M</span><span>${icon('Layers',16)} 研发卡 ${f.cards}</span><span>${icon('Wind',16)} 风洞 ${f.tunnel}</span></div>`;
  const body=tab==='rank'?developmentTable(metric):tab==='crew'?crewPanel():
    tab==='fit'?fitPanel(f):designPanel(f);
  openSheet(teamTitle(teams[p.id])+' · 车库',`<div class="shop" style="--paint:${teams[p.id].color}">${resources}
    <div class="modes">${tabs.map(([a,t])=>btn('shop:'+a,t,tab===a?'chosen':'')).join('')}</div>
    ${notice?`<div class="workMessage" role="status">${notice}</div>`:''}${body}</div>`,true);
  sheet.classList.add('factory');
}
const canTransfer=()=>canBuild()&&!busy&&!game.draw;
function crewPanel(){
  const crew=teams[player().id].crew,locked=!canTransfer();
  const pair=crew.map((id,i)=>`<div class="driverSlot">${racer(id,i)}
    ${btn('market:'+i,icon('Repeat2',16)+'更换','smallBtn',locked)}</div>`).join('');
  return `${pair}
    ${locked?`<p class="workMessage">${game.draw?'掷骰结算中':game.stage==='end'?'下赛季开放换人':'本站阵容已锁定，下站棋盘开放换人'}</p>`:''}
    <div class="crewTools">${btn('offer:0:'+crew[1],icon('Repeat2',16)+'互换一二号','second',locked)}
    ${btn('collection','车手图鉴','second')}</div>`;
}
function transferOffer(seat,id){
  if(!canTransfer()||![0,1].includes(seat)||!drivers[id])return;
  const t=teams[player().id],old=t.crew[seat],from=teamOf(id);
  if(id===old||from&&from!==t&&game.players.some(p=>teams[p.id]===from))return;
  const swap=from===t;
  // Scale salaries to the board's $40M starting budget; exchanges include a buyout.
  const value=d=>Math.round(d.salary*.45)+Math.max(0,d.skill-6)*2;
  const fee=swap?0:from?5+Math.max(0,value(drivers[id])-value(drivers[old])):value(drivers[id]);
  return {t,old,from,swap,fee};
}
function transferMarket(seat,tab='free'){
  if(!canTransfer()||![0,1].includes(seat))return garage('crew');
  const p=player(),old=teams[p.id].crew[seat];
  const free=tab==='free',rows=[];
  drivers.forEach((d,id)=>{
    const deal=transferOffer(seat,id);
    if(deal&&!deal.swap&&free===!deal.from)rows.push({id,d,...deal});
  });
  rows.sort((a,b)=>b.d.skill-a.d.skill||a.fee-b.fee);
  const list=rows.map(({id,d,from,fee})=>btn(`offer:${seat}:${id}`,`
    ${avatar(id)}<span><strong>${d.cn}</strong><small>${from?strip(from)+from.cn:'自由车手'}</small></span>
    <span class="marketValues"><b>${d.oneLap||d.skill}</b><b>${d.longRun||d.skill}</b><b>${d.wet}</b></span>
    <span class="marketFee ${p.money<fee?'short':''}">$${fee}M</span>${icon('ChevronRight',15)}`,'marketRow')).join('');
  openSheet('车手市场 · '+(seat+1)+' 号车',`
    <div class="marketTop">${btn('shop:crew',icon('ChevronRight',15)+'阵容','link marketBack')}
    <span>换下 ${drivers[old].cn}</span><b>资金 $${p.money}M</b></div>
    <div class="modes">${btn('market:'+seat+':free','自由车手',free?'chosen':'')}${btn('market:'+seat+':trade','车队交换',free?'':'chosen')}</div>
    <div class="marketRow marketHead"><span>车手</span><span class="marketValues"><b>单圈</b><b>长跑</b><b>雨战</b></span><span>费用</span></div>
    ${list||'<p>暂无可用车手</p>'}`,true);
}
function reviewTransfer(seat,id){
  const deal=transferOffer(seat,id);
  if(!deal)return garage('crew','此席位当前不可更换');
  const {t,old,from,swap,fee}=deal,balance=player().money-fee;
  const action=swap?'队内换位':from?'交换车手':'签约车手';
  const card=(who,label)=>`<div>${avatar(who)}<strong>${drivers[who].cn}</strong><small>${label} · ${styleOf(who).name}</small></div>`;
  const stats=Object.entries(driverStats).map(([label,k])=>{
    const a=drivers[old][k]||drivers[old].skill,b=drivers[id][k]||drivers[id].skill;
    return `<div><b>${a}</b><span>${label}</span><b class="${b>a?'positive':b<a?'negative':''}">${b}</b></div>`;
  }).join('');
  const target=from?from.cn+' '+(from.crew.indexOf(id)+1)+' 号车':'自由车手';
  const detail=swap?'两位车手互换席位，赛车部件不动。':
    drivers[id].cn+' 接手 '+t.cn+' '+(seat+1)+' 号车，'+drivers[old].cn+(from?' 转至 '+target:' 成为自由车手')+'。';
  openSheet(action+' · '+t.cn,`<div class="transferDuo">${card(old,(seat+1)+' 号车')}${icon('Repeat2',22)}${card(id,from?.cn||'自由')}</div>
    <div class="transferStats">${stats}</div><p>${detail}${game.week?.report?' 换人席位将恢复推荐配胎。':''}</p>
    <div class="row split transferPrice"><b>${fee?'一次性费用 $'+fee+'M':'免费换位'}</b>
      <span>${balance<0?'资金不足 · 还差 $'+(-balance)+'M':'剩余 $'+balance+'M'}</span></div>
    <div class="transferConfirm">${btn(swap?'shop:crew':'market:'+seat+':'+(from?'trade':'free'),'返回','second')}
      ${btn('sign:'+seat+':'+id,'确认'+action,'primary',balance<0)}</div>`);
}
function transferDriver(seat,id){
  const deal=transferOffer(seat,id);
  if(!deal||deal.fee>player().money)return garage('crew','阵容已锁定或资金不足');
  const {t,old,from,swap,fee}=deal;
  // Change seats in place: the live crew arrays are the saved lineups.
  if(from)from.crew[from.crew.indexOf(id)]=old;
  t.crew[seat]=id;
  player().money-=fee;
  const plan=game.week?.strategies?.[player().id];
  if(plan){
    for(const i of swap?[0,1]:[seat]){
      if(plan.edited)plan.edited[i]=false;
      if(game.week.report)plan.tyres[i]=forecastPlan(t.crew[i]);
    }
  }
  const note=swap?`${t.cn} · ${drivers[id].cn} 与 ${drivers[old].cn} 互换席位`:
    `${t.cn} ${seat+1} 号车 · ${drivers[id].cn} 替换 ${drivers[old].cn} · −$${fee}M`;
  log('第 '+(game.round+1)+' 站 · '+note);
  render();garage('crew',note);
}
function designPanel(f){
  const locked=!canBuild()?'排位开始后封车，本站仅可查看。':!game.round?'第二站开放立项。首站赛后抽取研发奖励。':
    game.round===game.order.length-1?'收官站不再立项，可加速交付或装配已有部件。':'';
  const jobs=f.jobs.map((j,i)=>`<div class="project">
    ${diagram(j.kind)}<div><strong>${components[j.kind].name} · ${j.code}</strong>
    <small>${j.quality}${j.trait?' · '+j.trait:''} · ${components[j.kind].paths[j.dir][0]} · 还需 ${j.left} 站</small>
    <progress max="${j.duration}" value="${j.duration-j.left}"></progress></div>
    ${btn('rush:'+i,j.rushed?'已加速':j.duration===1?'快速项目':'−1 站 · $5M','smallBtn',!canBuild()||player().money<5||j.rushed||j.duration===1)}</div>`).join('');
  const list=components.map((c,k)=>{
    const {level,cost,rushNeeded}=nextDesign(f,k),time=partDuration(k);
    const reason=f.jobs.some(j=>j.kind===k)?'研发中':f.jobs.length===2?'工位已满':!f.cards?'缺研发卡':player().money<cost?'资金不足':
      time-Number(time>1)>=game.order.length-game.round?'赛季内无法交付':'';
    return btn('design:'+k,`${diagram(k)}<div><strong>${c.name} <small>V${level}</small></strong><small>${c.paths.map(a=>a[0]).join(' / ')}</small>
      <b>${!locked&&reason?reason:`$${cost}M　${time-Number(rushNeeded)} 站${rushNeeded?' · 含加速':''}`}</b></div>${icon('ChevronRight',14)}`,'partOption',!!locked||!!reason);
  }).join('');
  return `<div class="row split"><h3>研发工位 · ${f.jobs.length}/2</h3><small>第 ${Math.min(game.round+1,game.order.length)} / ${game.order.length} 站</small></div>
    ${jobs}${locked?`<p>${locked}</p>`:''}<div class="partGrid">${list}</div>
    <small>${f.profile?profileText(f.team)+'。 ':''}每站结算一次进度，交付后可为两台车分别装配。车队榜后四名额外获得 1 份风洞时数。</small>`;
}
function projectPanel(){
  const f=workshop(),{k,dir,cards,tunnel}=proposal,c=components[k],{level,cost}=nextDesign(f,k);
  const mod=cards+tunnel-1;
  const step=(name,label,n,min,max)=>`<div class="row resourceStep">${label}<div class="row">${btn('adjust:'+name+':-1',icon('Minus',16),'smallBtn',n<=min)}${n}${btn('adjust:'+name+':1',icon('Plus',16),'smallBtn',n>=max)}</div></div>`;
  const eta=game.round+1+partDuration(k);
  openSheet(`${c.name} · ${pitCode(f,k,level)}`,`<div class="shop" style="--paint:${teams[f.team].color}">
    <div class="row split">${btn('shop:design',icon('ArrowLeft',16)+' 研发工位','link')}<b>资金 $${player().money}M</b></div>
    <div class="modes">${c.paths.map(([n],i)=>btn('path:'+i,n,i===dir?'chosen':'')).join('')}</div>
    <div class="specPreview">${diagram(k)}<div>${c.paths[dir][1].map((v,i)=>`<div class="row split">${engineeringStats[i]}${valueLabel(Math.round(v*(1+.27*(level-1))))}</div>`).join('')}</div></div>
    ${step('cards','研发卡 · 剩余 '+f.cards,cards,1,Math.min(3,f.cards))}
    ${step('tunnel','风洞 · 剩余 '+f.tunnel,tunnel,0,Math.min(2,f.tunnel))}
    <p>D10 + ${mod}　≤2 偏差　3–5 合格　6–9 优良　≥10 突破<br>上方为优良版基础值，另有随机特性。${eta>game.order.length?'已含 $5M 加速费，收官站可用。':'预计第 '+eta+' 站可用。'}</p>
    ${btn('commit',icon('Dices',20)+' 掷骰立项 · $'+cost+'M','primary',player().money<cost||f.cards<cards||f.tunnel<tunnel)}
    </div>`);
}

function fitPanel(f){
  const crew=teams[f.team].crew,slot=f.slots[partSeat],currentSpec=spec(f,partSeat);
  const slots=components.map((c,i)=>btn('kind:'+i,`${diagram(i)}${c.name}<small>${slot[i]?'V'+f.inventory[slot[i]-1].level:'原型'}${f.inventory.some(x=>x.kind===i)?' •':''}</small>`,partKind===i?'chosen':'')).join('');
  const list=f.inventory.filter(x=>x.kind===partKind).reverse();
  list.push({kind:partKind,no:0,gains:zeroStats(),code:'原型件'});
  const old=f.inventory[slot[partKind]-1]?.gains||zeroStats();
  return `<div class="modes seats">${crew.map((id,i)=>btn('seat:'+i,avatar(id)+drivers[id].cn,partSeat===i?'chosen':'')).join('')}</div>
    <div class="row split"><b>${garageCircuit().name}</b><small>${setupDelta(crew[partSeat])}</small></div>
    <div class="sockets">${slots}</div>
    ${!canBuild()?'<small>本站已封车</small>':''}
    ${list.map(item=>{
      const installed=item.no===slot[partKind],next=spec(f,partSeat,item);
      const diff=advantage(next)-advantage(currentSpec);
      return `<div class="partRow">
        <div class="row split"><strong>${item.code}</strong><small>${item.no?components[item.kind].paths[item.dir][0]+' · '+item.quality+(item.trait?' · '+item.trait:''):'基准版本'}</small></div>
        <div class="metrics">${item.gains.map((v,i)=>`<div>${engineeringStats[i]}${valueLabel(v)}${!installed&&old[i]!==v?`<small>较现件 ${signed(v-old[i])}</small>`:''}</div>`).join('')}</div>
        <div class="row split"><small>${installed?'当前版本':'圈速 '+signed(-diff,3)+'s · 胎耗 '+signed((care(currentSpec)-care(next))*100,1)+'%'}</small>
        ${btn('equip:'+item.no,installed?icon('Check',15)+' 已装配':'装至 '+(partSeat+1)+' 号车','smallBtn',installed||!canBuild())}</div>
      </div>`;
    }).join('')}`;
}
function workshopAction(action,v,m){
  const f=workshop();
  switch(action){
    case 'shop':return garage(v);
    case 'performance':return garage('rank','',false,v);
    case 'seat':partSeat=+v;return garage('fit');
    case 'kind':partKind=+v;return garage('fit');
    case 'design':
      if(!canDesign())return;
      proposal={k:+v,dir:0,cards:1,tunnel:0};
      return projectPanel();
    case 'path':proposal.dir=+v;return projectPanel();
    case 'adjust':proposal[v]+=Number(m);return projectPanel();
    case 'commit':{
      if(!canDesign()||!proposal)return;
      const {k,dir,cards,tunnel}=proposal;
      proposal=null;
      const job=design(f,k,dir,cards,tunnel);
      if(!job)return garage('design','资源不足或工位已满');
      const outcome=`${job.code} · D10 掷出 ${job.die} + ${job.score-job.die} = ${job.score} · ${job.quality}${job.trait?' · '+job.trait:''}`;
      log(teams[f.team].cn+' '+outcome);render();garage('design',outcome);
      $('.workMessage').animate([{transform:'translateY(-8px)',opacity:0},{transform:'none',opacity:1}],{duration:250});
      return;
    }
    case 'rush':{
      if(!canBuild())return;
      const job=f.jobs[+v],done=rush(f,job);
      if(done)partKind=done.kind;
      const result=job.code+(done?' 已提前交付':' 工期缩短 1 站');
      log(result);render();return garage(done?'fit':'design',result);
    }
    case 'equip':{
      if(!canBuild())return;
      const part=+v?f.inventory[+v-1]:{kind:partKind,no:0,code:components[partKind].name+'原型'};
      if(!part||part.kind!==partKind)return;
      const id=teams[f.team].crew[partSeat];
      const plan=game.week?.strategies?.[f.team];
      const updatePlan=plan&&!plan.edited?.[partSeat];
      equip(f,partSeat,part);
      if(updatePlan)plan.tyres[partSeat]=forecastPlan(id);
      f.newParts=false;
      const message=drivers[id].cn+' · 已装配 '+part.code;
      log(message);render();return garage('fit',message);
    }
  }
}
function raceHighlights(report){
  const events=[];
  const add=(lap,title,detail,tone='')=>events.push({lap,title,detail,tone});
  const fast=report.fastest;
  if(fast)add(fast.lap,'全场最快圈',drivers[fast.id].cn+' · '+fmt(fast.ms/1000),'purple');
  const weather=report.weather;
  for(const update of weather?.updates||[])add(update.lap,'气象雷达',update.message,'wet');
  const showers=[...(weather?.pastRain||[])];
  if(weather?.start)showers.push([weather.start,weather.end]);
  for(const [start,end] of showers){
    const levels=Object.entries(weather.rain||{}).filter(([l])=>l>=start&&l<=end).map(([,v])=>v);
    const intensity=levels.length?' · 峰值 '+Math.max(...levels)+'/10':'';
    add(start,weather.sudden===start?'突降阵雨':'开始降雨','赛道转湿'+intensity,'wet');
    if(end<report.laps){
      add(end+1,'雨停','路面湿度 '+waterAt(end+1,weather)+'% · 仍有积水','wet');
      for(let l=end+2;l<=report.laps;l++){
        if(weather.start===l)break;
        if(waterAt(l,weather)<25){add(l,'干线形成','开始适合干胎。','wet');break}
      }
    }
  }
  for(const duel of report.duels||[])add(duel.lap,duel.move,duel.cost);
  for(const item of report.cases||[]){
    const ruling=item.fault==null?'正常争位，不予处罚':drivers[item.fault].cn+' · '+item.reason+' · 罚时 '+item.seconds+'s · '+(item.served||'未执行');
    add(item.lap,'碰撞调查',drivers[item.front].cn+' / '+drivers[item.back].cn+'<br>L'+item.decided+' 裁决：'+ruling,'alert');
  }
  for(const row of report.rows){
    const name=drivers[row.id].cn;
    if(row.out)add(row.outLap||report.laps,name+' · '+row.out,row.cause||row.out,'alert');
    if(!game.players.some(p=>p.id===row.team))continue;
    for(const s of row.stints.slice(1)){
      const detail=s.loss==null?'':`换胎 ${s.service.toFixed(1)}s${s.queue?' · 排队 '+s.queue.toFixed(1)+'s':''}${s.served?' · 罚停 '+s.served+'s':''} · 合计损失 ${s.loss.toFixed(1)}s${s.saved?' · 较绿旗省 '+s.saved.toFixed(1)+'s':''}`;
      add(s.lap,`${strip(teams[row.team])}${name} 进站 ${rubber(s.t)} ${s.flag||''}`,detail);
    }
  }
  return `<div class="moments">${events.sort((a,b)=>a.lap-b.lap).map(e=>`<div class="moment ${e.tone}"><b>L${e.lap}</b><div><strong>${e.title}</strong><small>${e.detail}</small></div></div>`).join('')||'<p>暂无关键事件</p>'}</div>`;
}
function report(round,tab='stint'){
  const report=game.reports[round],c=circuits[game.order[round]];
  const times=tab==='time',title=c.name+' · 第 '+(round+1)+' 站复盘';
  const tabs='<div class="modes reviewTabs">'+[['stint','轮胎与名次'],['time','圈速与差距'],['events','关键事件']].map(([v,label])=>btn('report:'+round+':'+v,label,v===tab?'chosen':'')).join('')+'</div>';
  if(tab==='events')return openSheet(title,tabs+raceHighlights(report),true);
  const rows=report.rows.map(x=>{
    const delta=x.start-x.end;
    const status=x.out||(!delta?'保持':delta>0?'↑ '+delta:'↓ '+(-delta));
    const stint=x.stints.map((s,i)=>rubber(s.t)+(i===0?'':`<small>L${s.lap}</small>`)).join('');
    return `<div class="summaryLine ${game.players.some(p=>p.id===x.team)?'own':''}"><b>${x.end}</b>
    <span>${strip(teams[x.team])}${drivers[x.id].cn}</span>
    <span>${times?(x.best?fmt(x.best/1000):'—'):stint||x.stops+'停'}</span>
    <span>${times?(x.out||(!x.gap?'领先':'+'+x.gap.toFixed(2))):status}</span><b>${x.pts}</b></div>`;
  }).join('');
  openSheet(title,tabs+`
    <div class="summaryLine th"><b>P</b><span>车手</span><span>${times?'最快圈':'轮胎 / 进站圈'}</span><span>${times?'差距':'净升降'}</span><b>分</b></div>${rows}`,true);
}
