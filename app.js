"use strict";

const $ = selector => document.querySelector(selector);
const stage = $('#stage'), panel = $('#panel'), sheet = $('#sheet');
const key = 'pole-party-1';
const range = n => Array.from({length:n}, (_,i) => i);
const dice = n => 1 + Math.floor(Math.random()*n);
const shuffle = list => {
  const a = [...list];
  for(let i=a.length-1;i>0;i--){
    const j = dice(i+1)-1;
    [a[i],a[j]] = [a[j],a[i]];
  }
  return a;
};
const points = [25,18,15,12,10,8,6,4,2,1];
const weather = ['晴朗','小雨','高温'];
// Typical dry stint as a fraction of the race distance, to 14% grip remaining.
const tyres = {S:['软胎','#ff4654',0.25],M:['中胎','#ffd131',0.44],H:['硬胎','#f1f5fa',0.68],I:['半雨','#00ce90',0.60]};
const crewNumbers = [1,4,81,16,44,63,12,14,18,55,23,10,43,27,5,87,31,6,30,41,11,77,24,22,3];
const starters = [4,6,9,7];
const makeTeam = id => ({id,money:40,boost:0});
function season(players=[4],length=10,year=1,first=false) {
  const order=first ? [2,1,7,10,14,...shuffle(range(24).filter(i=>![2,1,7,10,14].includes(i)))] : shuffle(range(24));
  return {players:players.map(makeTeam),order:order.slice(0,length),year,turn:0,round:0,pos:0,step:0,
    stage:'board',history:['第 '+year+' 赛季开幕，车队已就位'], scores:drivers.map(()=>({pts:0,wins:0,pod:0})), finished:[]};
}
let game;
try {game=JSON.parse(localStorage.getItem(key))} catch {}
game ||= season(undefined,10,1,true);
let busy=false, sound=true, audioCtx, toastTimer, draft, lastFrame, raf, saveAt=0;
const player=()=>game.players[game.turn];
const current=()=>circuits[game.order[game.round]];
const teamOf=id=>teams.find(t=>t.crew.includes(id));
// Older saves had a fixed grid. Keep constructor points with the team that
// earned them, including when one of its drivers later leaves the grid.
const originalGrid=teams.map(t=>t.crew.slice());
function restoreGrid(){
  game.lineups??=originalGrid.map(pair=>pair.slice());
  teams.forEach((t,i)=>t.crew=game.lineups[i]);
  if(game.teamScores)return;
  game.teamScores=teams.map((t,team)=>{
    const total={pts:0,pod:0,wins:0};
    for(const id of t.crew){
      const s=game.scores[id];
      for(const k of Object.keys(total))total[k]+=s[k];
      if(s.pts||s.pod||s.wins)s.lastTeam=team;
    }
    return total;
  });
  for(const report of game.reports||[]){
    for(const row of report?.rows||[]){
      row.team??=teams.indexOf(teamOf(row.id));
      game.scores[row.id].lastTeam=row.team;
    }
  }
}
const teamPts=t=>game.teamScores[teams.indexOf(t)].pts;
const driverColors=id=>teamOf(id)||teams[game.scores[id].lastTeam];
const teamTitle=t=>t.cn+'车队';
function save(){
  if(busy)return;
  try {localStorage.setItem(key,JSON.stringify(game))}
  catch {toast('浏览器无法保存进度，请保持页面打开')}
}
function log(msg){game.history.unshift(msg); game.history.length=Math.min(80,game.history.length)}
function toast(msg){
  $('#notice').textContent=msg;
  $('#notice').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>$('#notice').classList.remove('show'),2200);
}
function tone(freq=560, duration=.09) {
  if(!sound||!window.AudioContext)return;
  audioCtx ||= new AudioContext();
  const osc=audioCtx.createOscillator(), gain=audioCtx.createGain();
  osc.frequency.value=freq;
  gain.gain.setValueAtTime(.055,audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+duration);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(); osc.stop(audioCtx.currentTime+duration);
}
const icon=(name,size=20)=>lucide.createElement(lucide[name],{width:size,height:size,'stroke-width':2.3,'aria-hidden':true}).outerHTML;
const btn=(a,text,cls='',disabled=false)=>`<button class="${cls}" data-act="${a}" ${disabled?'disabled':''}>${text}</button>`;
const tool=(a,name,title)=>`<button class="tool" data-act="${a}" title="${title}" aria-label="${title}">${icon(name)}</button>`;
const flag=c=>`<img class="flag" src="assets/grid/flags/${c.flag}.svg" alt="">`;
function avatar(id) {
  const f=drivers[id].face,n=f<9?3:4,i=n===3?f:f-9;
  return `<span class="head" style="background-image:url(assets/grid/drivers-${n===3?'a':'b'}.png);background-size:${n*100}%;background-position:${i%n*100/(n-1)}% ${Math.floor(i/n)*100/(n-1)}%"></span>`;
}
const strip=t=>`<i class="strip" style="background:${t.color}"></i>`;
function renderHeader(){
  const session={practice:'练习赛',qualify:'排位赛',race:'正赛直播',result:'分站赛果',end:'赛季总结'}[game.stage];
  $('#nav').innerHTML=[['board',session?'Flag':'Map',session||'赛季棋盘'],[game.stage==='race'?'racePlan':'garage',game.stage==='race'?'List':'Warehouse',game.stage==='race'?'策略':'车库'],['calendar','CalendarDays','赛历'],['rank','Trophy','积分榜']].map(([a,i,t])=>btn(a,icon(i,18)+t,a==='board'?'active':'')).join('');
  if(game.live?.runIn)$('[data-act=racePlan]').disabled=true;
  $('#tools').innerHTML=tool('help','CircleHelp','游戏规则')+tool('sound',sound?'Volume2':'VolumeX',sound?'关闭音效':'打开音效')+tool('settings','Settings','游戏设置');
}
function openSheet(title,content,wide=false){
  sheet.className=wide?'wide':'';
  sheet.innerHTML=`<div class="sheetTitle"><h2>${title}</h2>${tool('close','X','关闭')}</div><div class="sheetBody">${content}</div>`;
  if(!sheet.open)sheet.showModal();
  $('.sheetBody').scrollTop=0;
}
function track(c,cls=''){
  return `<svg class="track ${cls}" viewBox="-20 -20 540 540" aria-label="${c.place}"><path d="${c.path}"/></svg>`;
}
function racer(id,i){
  const d=drivers[id];
  return btn('driver:'+id,`${avatar(id)}<div><small>${i+1} 号车手</small><h3>${d.cn}</h3><small>${d.name}</small></div><em>${crewNumbers[id]}</em>${icon('ChevronRight',16)}`,'racer');
}
function teamHeading(){
  const p=player(),t=teams[p.id];
  return `<div class="team"><div class="row"><span class="tag">P${game.turn+1}</span><h2>${teamTitle(t)}</h2></div>${btn('shop:crew',icon('Repeat2',16)+'更换车手','smallBtn')}</div>
    <div class="wallet"><span>${icon('Coins')}资金 <b>$${p.money}M</b></span><span>${icon('Trophy')}积分 <b>${teamPts(t)}</b></span></div>`;
}
function fmt(t){
  const ms=Math.round(t*1000);
  return Math.floor(ms/60000)+':'+((ms%60000)/1000).toFixed(3).padStart(6,'0');
}
const score=fp=>fp.reduce((s,x,i)=>s+x*(i?0.25:0.5),0);
function baseTime(id,q=false,reference=false){
  const t=teamOf(id),d=drivers[id],c=garageCircuit(),w=game.week;
  const p=ownerOf(factoryOf(id));
  const car=advantage(carSpec(id),c);
  const skill=q?(d.oneLap||d.skill):(d.longRun||d.skill);
  const bends=c.type==='street'?d.lowSpeedCorner:d.highSpeedCorner;
  const plan=reference?null:w.strategies[teams.indexOf(t)];
  const setup=!reference&&game.stage==='practice'&&p===player()?score(w.fp):plan?.setup??6;
  const focus=plan?.focus?.filter(v=>v===(q?'单圈':'长跑')).length||0;
  return c.baseLap + (10-skill)*.18 + (10-(bends||d.skill))*.06 - car - focus*(q?.09:.055) - setup*.083 - d.setup*.024
    - (d.specialties.includes(c.type)?.18:0) - (p?.boost||0)*.3 - (q?(p?.qualify||0)*.25:0);
}
function ranking(rows,head,columns){
  return `<div class="table"><div class="tr th"><span>名次</span>${head.map(x=>'<span>'+x+'</span>').join('')}</div>${rows.map((row,i)=>`<div class="tr ${game.players.some(p=>row.team===teams[p.id]||teams[p.id].crew.includes(row.id))?'own':''}"><b>${row.placeRank??i+1}</b>${columns(row,i).map(v=>'<span>'+v+'</span>').join('')}</div>`).join('')}</div>`;
}
function finish(){
  const r=game.live;
  r.cars.forEach(({id,out,team},i)=>{
    game.scores[id].lastTeam=team;
    if(out)return;
    for(const s of [game.scores[id],game.teamScores[team]]){
      s.pts+=points[i]||0;
      if(i<3)s.pod++;
      if(!i)s.wins++;
    }
  });
  game.players.forEach(p=>{
    p.boost=0;p.qualify=0;p.care=0;
    p.prize=8+Math.floor(r.cars.reduce((sum,x,i)=>sum+(x.team===p.id&&!x.out?(points[i]||0):0),0)/4);
    p.money+=p.prize;
  });
  completeRound(r);
  game.finished[game.round]=r.cars[0].id;
  log(current().name+' · '+drivers[r.cars[0].id].cn+' 获胜');
  game.showAwards=true;game.stage='result';tone(820,.35);
}
function result(){
  const cars=game.live.cars;
  stage.innerHTML=`<div class="tableStage"><h2>${flag(current())}${current().name} · 赛果</h2><div class="resultControl">${game.reports?.[game.round]?btn('report:'+game.round,icon('List',17)+'分站复盘','link'):''}${btn('podium',icon('Trophy',17)+'颁奖回放','link')}${fastestStrip(game.live.fastest)}${game.live.cases?.length?btn('cases','查看赛会裁决 · '+game.live.cases.length,'link'):''}</div>${ranking(cars,['车手','车队','进站','积分'],(x,i)=>[drivers[x.id].cn,teams[x.team].cn,x.stops,x.dsq?'用胎违规':x.out?'退赛':points[i]||0])}</div>`;
  panel.innerHTML=`<h2>分站冠军</h2><div class="star">${avatar(cars[0].id)}<h2>${drivers[cars[0].id].cn}</h2><small>${teams[cars[0].team].name}</small></div><section><h3>奖金与研发</h3>${devRewards()}</section>
  <div class="bottom">${btn('finish',game.round+1===game.order.length?'赛季总结':'返回棋盘','primary')}</div>`;
}

function collection(){
  openSheet('车手图鉴',`<div class="gallery">${drivers.map((d,id)=>btn('driver:'+id,
    avatar(id)+'<b>'+d.cn+'</b><small>'+ (teamOf(id)?.cn||'自由车手')+'</small>',
    'figure')).join('')}</div>`,true);
}
const driverStats={单圈:'oneLap',高速弯:'highSpeedCorner',低速弯:'lowSpeedCorner',长距离:'longRun',超车:'overtaking',调车:'setup',雨战:'wet'};
function driverActions(id){
  if(!canTransfer())return '';
  const t=teams[player().id],from=teamOf(id);
  if(from===t)return btn('market:'+t.crew.indexOf(id),icon('Repeat2',18)+'更换车手','primary');
  if(!transferOffer(0,id))return '<p>其他玩家的签约车手</p>';
  return `<h3>${from?'车队交换':'签约至'} · ${t.cn}</h3><div class="crewTools">${t.crew.map((who,i)=>
    btn(`offer:${i}:${id}`,`${i+1} 号车 · 换下${drivers[who].cn}`,'second')).join('')}</div>`;
}
function driver(id){
  const d=drivers[id],style=styleOf(id);
  const delta=v=>(v>1?'+':'')+Math.round((v-1)*100)+'%';
  openSheet(d.cn+' · '+d.name,`<div class="star">${avatar(id)}<h3>#${crewNumbers[id]}　${teamOf(id)?.name||'自由车手'}</h3></div>
    <p><b>${style.name}</b> · 基础胎耗 ${delta(style.wear)}<br>超车尝试 ${delta(style.attack)} · 失手后接触风险 ${delta(style.contact)}</p>
    ${Object.entries(driverStats).map(([name,k])=>`<div class="stat">${name}<progress max="10" value="${d[k]||d.skill}"></progress><b>${d[k]||d.skill}</b></div>`).join('')}${driverActions(id)}${btn('collection','查看全部车手','second collection')}`);
}
function calendar(){
  openSheet('第 '+game.year+' 赛季 · 赛历',btn('pitData',icon('Timer',16)+' 分站进站损失 '+icon('ChevronRight',14),'link')+game.order.map((id,i)=>{
    const c=circuits[id],report=game.reports?.[i];
    const winner=drivers[report?.rows[0]?.id??game.finished[i]]?.cn;
    const outcome=report?btn('report:'+i,(winner||'复盘')+icon('ChevronRight',13),'link'):winner||(i===game.round?'本站':'');
    return `<div class="cal ${i===game.round?'own':''}">${i+1}${flag(c)}<div>${c.name}<small>${c.laps} 圈 · ${c.label}</small></div>${track(c)}<b>${outcome}</b></div>`;
  }).join(''));
}
function championship(byTeam){
  const rows=byTeam?teams.map((team,i)=>({team,...game.teamScores[i]})):
    game.scores.flatMap((s,id)=>teamOf(id)||s.lastTeam!=null?[{id,...s}]:[]);
  return rows.sort((a,b)=>b.pts-a.pts||b.wins-a.wins||b.pod-a.pod);
}
function standings(byTeam=false){
  const rows=championship(byTeam);
  return `<div class="modes">${btn('rank','车手榜',byTeam?'':'chosen')}${btn('teams','车队榜',byTeam?'chosen':'')}</div>${ranking(rows,[byTeam?'车队':'车手','冠军','领奖台','积分'],x=>[strip(x.team||driverColors(x.id))+(byTeam?x.team.cn:drivers[x.id].cn+(teamOf(x.id)?'':' · 离队')),x.wins,x.pod,x.pts])}`;
}
function end(byTeam=false){
  stage.innerHTML='<div class="tableStage"><h2>第 '+game.year+' 赛季 · 最终排名</h2>'+standings(byTeam)+'</div>';
  const win=championship(true)[0].team;
  panel.innerHTML=`${btn('podium',icon('Trophy',18)+'年度颁奖回放','link')}<div class="star">${icon('Trophy',60)}<p>车队总冠军</p><h2>${teamTitle(win)}</h2><b>${teamPts(win)} 分</b></div>${win.crew.map(racer).join('')}<div class="bottom">${btn('next','下一赛季','primary')}</div>`;
}
function settings(){
  openSheet('新游戏',`<h3>本地玩家</h3><div class="modes">${[1,2,3,4].map(v=>btn('count:'+v,v+' 人',draft.ids.length===v?'chosen':'')).join('')}</div>
    ${draft.ids.map((id,i)=>`<div class="row split choose"><b>P${i+1}</b>${originalGrid[id].map(avatar).join('')}<select data-player="${i}">${teams.map((t,j)=>`<option value="${j}" ${j===id?'selected':draft.ids.includes(j)?'disabled':''}>${t.cn}</option>`).join('')}</select></div>`).join('')}
    <h3>随机赛历</h3><div class="modes">${[5,10,24].map(v=>btn('length:'+v,v+' 站',draft.length===v?'chosen':'')).join('')}</div>
    <p>新游戏将替换当前赛季进度。</p>${btn('new','开始新游戏','primary')}`);
}
function help(){
  openSheet('方程式派对 · 游戏规则',`<h3>01　赛前掷骰</h3><p>大奖赛按右侧赛历进行。每站每队只行动一次，先手逐站轮换。两颗六面骰的总点数就是步数，经过的格子不触发事件，只抽落点的一张牌，自动结算。全部玩家行动后直接进入本站练习赛。</p><p>赞助、研发、事件、状态各有 4 张奖励和 2 张处罚，挑战格各 3 张，起点只发奖励。点击格子查看牌池。圈速与胎耗只影响本站双车，资金和研发资源保留。集齐四种普通印章额外获得 $8M 和 2 张研发卡。</p>
  <h3>02　经营车队</h3><p>每队 $40M、3 张研发卡和 2 份风洞时数起步。棋盘和赛后都能获得资源。电脑与玩家使用相同牌池、三练骰、研发投入上限和赛后奖励。各队原型一项 +3、另一项 −3，研发可能附带额外特性。车库性能榜中的车队情报会显示投入与交付情况。第 2 站起可在车库立项，掷骰越高，版本越强。项目最多花 $5M 加速一次，工期缩短一站。临近收官必须加速的项目会把加速费计入报价。比赛结束结算进度，完工后在车库分别装车。练习结束后锁定装配。<br>同类部件仅当前版本生效，库存允许双车使用。每季重置库存和项目，原型继承双车平均技术的 40%（一项新规降至 15%，每项最高 12 点），研发卡和风洞各最多额外结转 2 份。</p>
  <h3>车手市场</h3><p>在棋盘或练习赛期间，可从车库的车手页签下自由车手、与电脑车队交换车手，或免费互换队内席位。签约和转会只收一次费用。其他玩家的车手受保护。排位赛开始后，阵容锁定至下一站。部件留在赛车上，换人后重新估算相应席位的配胎。个人积分跟随车手，已获车队积分保留。下一赛季沿用阵容，新建游戏恢复初始名单。</p>
  <h3>03　比赛周</h3><p>共同掷一次天气骰。各队各掷三次十面骰，调车分为 FP1 × 50% + FP2 × 25% + FP3 × 25%。三练依次揭示适配干胎、磨损和两位车手的推荐策略。FP3 与配胎页都按各自驾驶风格、装配和护胎加成估算；手动修改的方案标为自选。双车测试按当前调车和起步天气，估算均衡模式下空油新胎的基准圈速，不含随机波动。每段正赛用胎都是全新胎。正赛配胎和停站次数不影响排位赛。排位赛 Q1 / Q2 / Q3 分别计时 18 / 15 / 13 分钟，每人每节最多两次飞驰，取最佳成绩，前两轮各淘汰 6 人。</p>
  <h3>排位指挥</h3><p>每辆车独立放车，可提前排队或单车托管。多人切队会暂停公用时钟，同秒排队随机决定先后，每隔 4 秒放行一辆。倒计时归零前过线才可开始飞驰，过线后可以跑完。压哨最多快 0.18 秒，但会遇到车流或黄旗；极限圈可快约 0.4 秒，20% 概率单段失误。收车保留已有最快圈，直至本节结束前可以撤回。</p>
  <h3>04　正赛</h3><p>预报是估计值，雨带可能提前、推迟、绕开或再次出现，雨停时间也会变化。车队和对手共用同一份滚动预报，雷达更新会进入实时播报。车手用 0–10 报告雨量，雨越大，干胎损失越大。突发阵雨没有提前预警，所有车队在落雨当圈同时获知。雨停后路面湿度每圈下降 15 个百分点，通常仍需用半雨胎跑 2–5 圈。下圈湿度低于 25% 时，车队会建议本圈末换干胎。每圈只掷一次磨损骰，胎龄固定加一。软胎最快，硬胎最耐久。各站磨损、气温、车手风格和车况影响可跑圈数。配胎预估保留 14% 余量，不预支安全车省下的胎耗。圈速随磨损逐渐变慢，余量低于 38% 后衰减加速。进攻更费胎，尤其是软胎。胎量耗尽且未冲线时会应急换胎。进站指令在圈末执行，执行前可取消；弹窗超时默认留在赛道。绿色虚线为维修区示意路线。赛道全景和双车跟拍使用相同计时，周围景物为示意。1 倍速每圈 90 秒，托管时自动决策。领跑车冲线后自动快进，所有在赛车辆各自过线再结算罚时与积分。</p>
  <h3>进站计划</h3><p>在每位车手的计划中指定圈末和轮胎。计划到期会执行，天气变化、安全车或最后换胎机会须重新确认。快进至决策会暂停，托管完赛才会由工程师接管。</p>
  <h3>策略与能量</h3><p>干地必须用过两种干胎，使用过半雨胎则豁免。两车共用维修位，先到先换。争位时攻防双方都损失时间，连续缠斗和湿地损失更大，单纯跟车不扣时。实体安全车收拢车阵，通常持续 3–5 圈，虚拟安全车维持间距，持续 1–2 圈；赛末以剩余圈数为限。过线时距前车不超过 1 秒，下一圈可用 OT 超车增益。自动模式在 OT 时释放电量，也可手动选择释放或回收。</p>
  <h3>05　赛会裁决</h3><p>紫色秒表标记全场最快圈。车手风格影响胎耗和争位。碰撞后调查 1 至 2 圈，冲线前结案。判罚后下次进站先罚停，再换胎；不再进站则在完赛时加时。</p>
  <h3>06　争冠</h3><p>完赛前十按 25、18、15、12、10、8、6、4、2、1 计分。两车相加为车队积分，同分看冠军数，再看领奖台数。本站奖金为 $8M 加每 4 分 $1M。</p>
  <small>赛道轮廓改编自 Jules Roy / F1DB · CC BY 4.0。人偶和能力为游戏艺术设定。</small>`);
}
function render(){
  cancelAnimationFrame(raf);
  restoreGrid();
  prepareBoard();
  provision();
  prepareWeekend();
  practiceRivals();
  renderHeader();
  if(document.body.dataset.phase!==game.stage){
    panel.scrollTop=0;
    if(game.stage==='qualify')$('#notice').classList.remove('show');
    document.body.dataset.phase=game.stage;
  }
  if(game.stage==='board'){drawBoard();boardPanel()}
  else ({practice,qualify:qView,race:raceView,result,end})[game.stage]();
  if(game.showAwards){delete game.showAwards;podium()}
  save();
}
sheet.addEventListener('cancel',e=>{
  if($('.countdown')){e.preventDefault();answerPit()}
});
document.addEventListener('change',e=>{
  if(e.target.dataset.player!=null){draft.ids[e.target.dataset.player]=+e.target.value;settings()}
});
document.addEventListener('click',e=>{
  const el=e.target.closest('button[data-act]');
  if(!el||busy||el.disabled)return;
  const [a,v,m]=el.dataset.act.split(':'),i=Number(v),r=game.live;
  if(a!=='sound')tone(485,.045);
  switch(a){
    case 'close':return $('.countdown')?answerPit():sheet.close();
    case 'board':stage.scrollIntoView({block:'nearest'});return sheet.close();
    case 'racePlan':return racePlan();
    case 'expand':return (document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen())?.catch(()=>toast('当前窗口不支持全屏'));
    case 'sound':sound=!sound;if(sound)tone();return renderHeader();
    case 'help':return help();
    case 'tile':return tile(i);
    case 'passport':return passport();
    case 'scene':return changeScene();
    case 'sceneMode':game.scene=v==='auto'?null:v;sheet.close();break;
    case 'calendar':return calendar();
    case 'pitData':return pitReference();
    case 'rank':case 'teams':return game.stage==='end'?end(a==='teams'):openSheet('赛季积分榜',standings(a==='teams'),true);
    case 'settings':draft={ids:game.players.map(p=>p.id),length:game.order.length};return settings();
    case 'count':
      draft.ids.length=Math.min(i,draft.ids.length);
      while(draft.ids.length<i)draft.ids.push([...starters,...range(11)].find(j=>!draft.ids.includes(j)));
      return settings();
    case 'length':draft.length=i;return settings();
    case 'new':return openSheet('替换当前赛季？',`<p>第 ${game.year} 赛季的进度、积分和车库记录会被替换。新赛季共 ${draft.length} 站，${draft.ids.length} 人参加。</p>${btn('confirmNew','确认新建','primary')}${btn('backSettings','返回设置','second')}`);
    case 'backSettings':return settings();
    case 'confirmNew':sheet.close();game=season(draft.ids,draft.length);break;
    case 'next':rollover();toast('赛季新规 · '+engineeringStats[game.rule]+' 技术继承降至 15%');break;
    case 'market':return transferMarket(i,m);
    case 'offer':return reviewTransfer(i,+m);
    case 'sign':return transferDriver(i,+m);
    case 'driver':return driver(i);
    case 'collection':return collection();
    case 'history':return openSheet('回合记录',game.history.map(x=>'<p>'+x+'</p>').join(''));
    case 'garage':return garage();
    case 'compare':return garage('fit','',true);
    case 'performance':case 'shop':case 'seat':case 'kind':case 'design':case 'path':case 'adjust':case 'commit':case 'rush':case 'equip':return workshopAction(a,v,m);
    case 'report':return report(i,m);
    case 'roll':return roll();
    case 'fp':return fpRoll();
    case 'plan':return editPlan(i);
    case 'fit':return fit(i,m);
    case 'news':return newsLog();
    case 'qDisplay':case 'qPause':case 'qSpeed':case 'qTeam':case 'qJump':case 'qEnd':
    case 'qSend':case 'qRisk':case 'qAuto':case 'qHold':return qControl(a,i,m);
    case 'q':return qRun();
    case 'tab':r.tab=v;break;
    case 'podium':return podium();
    case 'focus':game.week.focus=v;break;
    case 'launch':strategy().launch=v;break;
    case 'energy':r.cars.find(c=>c.id===i).energyMode=m;break;
    case 'cases':return caseHistory();
    case 'radio':return radioHistory();
    case 'raceTeam':game.turn=(game.turn+1)%game.players.length;break;
    case 'mode':r.cars.find(x=>x.id===i).mode=m;break;
    case 'speed':r.speed=i;break;
    case 'advance':return advanceToDecision();
    case 'order':return pitOrder(i);
    case 'orderTyre':
      $('[data-act^="orderTyre:"].chosen').classList.remove('chosen');
      el.classList.add('chosen');
      return previewOrder(r.cars.find(c=>c.id===+$('#orderSlider').dataset.id));
    case 'schedule':case 'clearOrder':return schedule(i,a==='clearOrder');
    case 'pit':{
      const car=r.cars.find(x=>x.id===i);
      if(car.box){car.box=null;car.order=null;car.orderTyre=null;toast('已取消进站');break}
      return pitChoice(i);
    }
    case 'stay':return answerPit();
    case 'box':return answerPit(i,m);
    case 'pause':r.paused=!r.paused;break;
    case 'skip':return openSheet('托管完赛','<p>由工程师接管剩余进站决策，按当前模式模拟至终点。</p>'+btn('auto','确认托管','primary'));
    case 'allIn':advanceFlag(r,8000);break;
    case 'auto':
      sheet.close();r.auto=true;
      if(r.lap+2===current().laps)for(const x of r.cars){
        if(!x.out&&needsCompound(x)&&(!x.box||x.box===x.tyre))x.box=interAt(r.lap+2)?'I':x.tyre==='S'?'M':'S';
      }
      while(game.stage==='race'&&!r.runIn)stepSector();
      break;
    case 'finish':
      game.round++;game.turn=game.week.owner;delete game.week;delete game.live;
      if(game.round===game.order.length){game.stage='end';game.showAwards=true}
      else startBoardRound();
      break;
  }
  render();
});
document.addEventListener('fullscreenchange',()=>{if(!busy&&$('#pawn'))drawBoard()});
document.addEventListener('visibilitychange',()=>{lastFrame=performance.now();save()});
window.addEventListener('pagehide',save);
render();




