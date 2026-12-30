"use strict";

const scenes={sakura:'樱花赛场',coast:'蔚蓝海岸',marina:'滨海夜赛'};
const scenery=()=>game.scene||(['jp','cn','au','ca','at','be','gb','hu'].includes(current().flag)?'sakura':
  ['sg','qa','sa','ae','bh','us','az'].includes(current().flag)?'marina':'coast');

const tokenArt=key=>`<i class="model ${key}" aria-hidden="true"></i>`;
const board=['start','funds','lab','chance','boost','funds','risk','lab','chance','boost','risk','funds',
  'chance','lab','boost','risk','lab','funds','risk','chance','boost','lab','risk','funds'];
const stampKinds=['funds','lab','chance','boost'];
// Cards in a deck are equally likely. Positive pace/care units use the same
// scales as baseTime and wearRate, and expire at the chequered flag.
const decks={
  funds:{name:'赞助',art:'funds',color:'#ffc226',shade:'#b36606',cards:[
    ['冠名合同',{money:20}],
    ['门票售罄',{money:12}],
    ['联名款热卖',{money:15}],
    ['技术赞助',{money:8,cards:2}],
    ['违约赔偿',{money:-10}],
    ['空运超支',{money:-8}]
  ]},
  lab:{name:'研发',art:'lab',color:'#238bf9',shade:'#074db5',cards:[
    ['底板突破',{cards:4}],
    ['风洞加班',{tunnel:3}],
    ['模拟器升级',{cards:2,tunnel:2}],
    ['合作研发',{cards:2,money:8}],
    ['样件报废',{cards:-2}],
    ['风洞检修',{tunnel:-2}]
  ]},
  chance:{name:'事件',art:'chance',color:'#a461f5',shade:'#6525ad',cards:[
    ['车迷众筹',{money:16}],
    ['轮胎秘方',{care:2}],
    ['测试日邀请',{cards:2,tunnel:2}],
    ['完美尾流',{qualify:2}],
    ['备件滞留',{boost:-1}],
    ['维修区罚单',{money:-10}]
  ]},
  boost:{name:'状态',art:'boost',color:'#12c691',shade:'#058366',cards:[
    ['引擎解锁',{boost:1}],
    ['飞驰圈特训',{qualify:2}],
    ['胎温甜点区',{care:2}],
    ['调校命中',{care:1,qualify:1}],
    ['悬挂偏硬',{care:-1.5}],
    ['单圈失准',{qualify:-1.6}]
  ]},
  risk:{name:'挑战',art:'cup',color:'#ff484e',shade:'#bc1734',cards:[
    ['独家大单',{money:28}],
    ['秘密升级包',{cards:5,tunnel:3}],
    ['极限调校',{boost:1.5,care:1.5}],
    ['赞助商撤资',{money:-16}],
    ['冷却受限',{boost:-1.5}],
    ['底板损坏',{qualify:-2,care:-1.5}]
  ]},
  start:{name:'起点',art:'cup',cards:[
    ['开门红',{money:15}],
    ['车队补给',{money:8,cards:2}],
    ['季前数据',{tunnel:2,cards:2}]
  ]}
};
const isPenalty=prize=>Object.values(prize).some(n=>n<0);
function prizeText(prize){
  return Object.entries(prize).map(([type,n])=>{
    const sign=n>0?'+':'−';
    if(type==='money')return sign+'$'+Math.abs(n)+'M';
    if(type==='cards'||type==='tunnel')return (type==='cards'?'研发卡 ':'风洞 ')+sign+Math.abs(n);
    if(type==='care')return '胎耗 '+signed(-n*8)+'%';
    return (type==='boost'?'每圈':'排位')+(n>0?'快 ':'慢 ')+(Math.abs(n)*(type==='boost'?.3:.25)).toFixed(2)+'s';
  }).join(' · ');
}
function applyPrize(prize,f=workshop()){
  const p=ownerOf(f),applied={};
  for(const [key,n] of Object.entries(prize)){
    const target=key==='cards'||key==='tunnel'?f:p;
    const stock=target[key]||0;
    const amount=['money','cards','tunnel'].includes(key)?Math.max(-stock,n):n;
    if(!amount)continue;
    target[key]=stock+amount;
    applied[key]=amount;
  }
  // A team without any of the forfeited resource takes a small grid setback instead.
  if(!Object.keys(applied).length)return applyPrize({qualify:-1},f);
  return prizeText(applied);
}
function activeBenefits(p){
  const card=p.boardCard;
  if(card?.round===game.round)return `<div class="receipt ${card.bad?'loss':''}">${tokenArt(decks[card.kind].art)}
    <div><b>${card.name}</b> · ${card.text}${card.bonus?`<small>${card.bonus}</small>`:''}</div></div>`;
  const legacy={};
  for(const k of ['boost','qualify','care'])if(p[k])legacy[k]=p[k];
  return Object.keys(legacy).length?`<div class="receipt">本站双车 · ${prizeText(legacy)}</div>`:'';
}
function planDraw(rolls,pos=game.pos){
  const steps=rolls.reduce((a,b)=>a+b,0);
  const target=(pos+steps)%board.length;
  const cards=decks[board[target]].cards;
  return {rolls,steps,target,card:dice(cards.length)-1};
}
function prepareBoard(){
  if(game.rest){
    const owner=game.players[game.week?.owner??game.turn];
    owner.money+=game.rest;
    log(`${teams[owner.id].cn} · 旧版余步 ${game.rest} 格折抵 $${game.rest}M`);
    delete game.rest;
  }
  game.boardLead??=game.week?.owner??game.turn;
  game.played??=0;
  // Resume old route/stop saves without replaying a completed leg or spending a turn.
  if(game.stage==='decision'||game.dice||game.pendingDie){
    const rolls=game.stage==='decision'?(game.secondLeg?[game.secondLeg]:[]):game.dice||[game.pendingDie,dice(6)];
    game.draw??=planDraw(rolls);
    game.stage='board';
    for(const k of ['dice','pendingDie','secondLeg','trim','lucky','challengeDie'])delete game[k];
  }
}

function completeAction(){
  game.played++;
  if(game.played===game.players.length){
    game.turn=game.boardLead;
    game.stage='practice';
    game.week={weather:0,fp:[],q:0,grid:[],strategies:{},owner:game.turn};
    for(const f of game.factories){
      if(ownerOf(f)!==f)continue;
      const draw=planDraw([dice(6),dice(6)],f.pos??0);
      f.pos=draw.target;
      settleCard(draw,f);
    }
    log(`整备完成 · ${current().name} 开始`);
  }else{
    game.turn=(game.turn+1)%game.players.length;
    game.stage='board';
  }
}
function startBoardRound(){
  game.boardLead=(game.boardLead+1)%game.players.length;
  game.turn=game.boardLead;
  game.played=0;
  game.stage='board';
}

function stampBoard(p){
  const stamps=p.stamps||[];
  return btn('passport',`<strong>围场集章</strong>${stampKinds.map(k=>`<span class="${stamps.includes(k)?'inked':''}">${tokenArt(k)}</span>`).join('')}<b>${stamps.length}/4</b>${icon('ChevronRight',15)}`,'passport');
}
function stamp(kind,f=workshop()){
  const p=ownerOf(f),stamps=p.stamps??=[];
  if(!stampKinds.includes(kind)||stamps.includes(kind))return '';
  stamps.push(kind);
  if(stamps.length<4)return '';
  p.stamps=[];
  p.sets=(p.sets||0)+1;
  return '集齐四章 · '+applyPrize({money:8,cards:2},f);
}
function passport(){
  const p=player();
  openSheet('围场集章 · 已完成 '+(p.sets||0)+' 轮',`<div class="stampBook">${stampKinds.map(kind=>{
    const done=p.stamps?.includes(kind);
    return `<div class="${done?'inked':''}">${tokenArt(kind)}${decks[kind].name}<small>${done?'已收集':'待收集'}</small></div>`;
  }).join('')}</div><p>落在这四种格子时自动盖章。每集齐四种，额外获得 $8M 和 2 张研发卡。每位玩家独立收集，赛季结束清零。</p>`);
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function settleCard({target,card,rolls},f){
  const kind=board[target],p=ownerOf(f);
  const [name,prize]=decks[kind].cards[card];
  const text=applyPrize(prize,f),bonus=stamp(kind,f);
  return p.boardCard={round:game.round,kind,name,rolls,bad:isPenalty(prize),text,bonus};
}
function settleDraw(){
  const {target,rolls,steps}=game.draw;
  const {name,kind,text,bonus}=settleCard(game.draw,workshop());
  const deck=decks[kind],p=player();
  const distance=steps?rolls.join(' + ')+' 点':'继续结算';
  log(`第 ${game.round+1} 站 · P${game.turn+1} ${teams[p.id].cn} · ${distance} · ${deck.name} / ${name} · ${text}${bonus?' · '+bonus:''}`);
  game.pos=target;
  delete game.draw;
  completeAction();
  return p.boardCard;
}
async function roll(){
  if(game.stage!=='board'||busy)return;
  $('#notice').classList.remove('show');
  // Persist the dice AND the card before animating. Commit them together once.
  if(!game.draw){
    game.draw=planDraw([dice(6),dice(6)]);
    game.step++;
    save();
  }
  busy=true;
  const {rolls,steps}=game.draw;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const who='P'+(game.turn+1)+' · '+teams[player().id].cn;
  $('.roll').disabled=true;
  try{
    if(steps){
      await diceShow(...rolls);
      showPath(steps);
      $('#pawn').classList.add('driving');
      $('.roll').textContent='前进 '+steps+' 格';
      for(let i=1;i<=steps;i++){
        movePawn((game.pos+i)%board.length);
        tone(460+i*40);
        await wait(reduced?15:140);
      }
      $('#pawn').classList.remove('driving');
      if(!reduced)await wait(160);
    }
    const outcome=settleDraw();
    const holder=$('#dieStage');
    const deck=decks[outcome.kind];
    $('.roll').textContent=game.stage==='practice'?'进入练习赛':'轮到 P'+(game.turn+1)+' 掷骰';
    holder.innerHTML=`<div role="status" class="drawCard ${outcome.bad?'loss':''}">
      <div>${who} · ${deck.name}${outcome.bad?'处罚':'奖励'}</div>
      ${tokenArt(deck.art)}<h2>${outcome.name}</h2><b>${outcome.text}</b>
      ${outcome.bonus?`<small>${outcome.bonus}</small>`:''}</div>`;
    holder.hidden=false;
    tone(outcome.bad?210:880,.26);
    await wait(reduced?300:1850);
  }finally{
    busy=false;
    render();
  }
}

function drawBoard(){
  const theme=scenery();
  stage.innerHTML=`<div class="world ${theme}" data-scene="${theme}">
    <svg id="ring" viewBox="0 0 1000 760" preserveAspectRatio="none" aria-hidden="true">
      <defs><path id="line" d="M162 633 Q72 633 72 544 V224 Q72 129 172 129 H825 Q928 129 928 232 V531 Q928 633 828 633 Z"/></defs>
      <use href="#line" class="edge"/><use href="#line" class="rim"/><use href="#line" class="kerbs"/>
      <use href="#line" class="rail"/><use href="#line" class="road"/><use href="#line" class="dash"/>
      <use href="#line" class="guide"/>
    </svg>
    <div id="tiles"></div>
    <div id="pawn"><b>P${game.turn+1}</b><img src="assets/grid/car.png" alt="玩家赛车"></div>
    <div class="season">${tokenArt('cup')}<div>第 ${game.year} 赛季</div></div>
    <div class="expand">${btn('scene',icon('Map',17)+scenes[theme]+icon('ChevronDown',14),'place')}${tool('expand',document.fullscreenElement?'Shrink':'Expand','切换全屏')}</div>
    <div class="legend">${[...stampKinds,'risk'].map(k=>btn('tile:'+board.indexOf(k),tokenArt(decks[k].art)+decks[k].name)).join('')}</div>
    <div id="dieStage" hidden></div>
    </div>`;
  const line=$('#line'),len=line.getTotalLength(),step=len/board.length;
  $('#tiles').innerHTML=board.map((kind,i)=>{
    const {x,y}=line.getPointAtLength(i*step);
    const {name,art,color,shade}=decks[kind];
    const content=kind==='start'?'<strong>START</strong>':tokenArt(art);
    const label=name+'格 · 查看牌池';
    return `<button data-act="tile:${i}" title="${label}" aria-label="${label}" class="tile ${kind}${i===game.pos?' occupied':''}" style="left:${x/10}%;top:${y/7.6}%;--t:${color||'white'};--b:${shade||'#a6b4c9'}">${content}</button>`;
  }).join('');
  movePawn(game.pos);
  if(game.draw)showPath(game.draw.steps);
}
function showPath(n){
  const step=$('#line').getTotalLength()/board.length;
  $('.guide').style.strokeDasharray=`${n*step} ${(board.length-n)*step}`;
  $('.guide').style.strokeDashoffset=-game.pos*step;
  for(let i=1;i<=n;i++){
    $('#tiles').children[(game.pos+i)%board.length].classList.add(i===n?'targeted':'onPath');
  }
}

function movePawn(pos){
  const el=$('#tiles').children[pos],pawn=$('#pawn');
  pawn.classList.toggle('upper',parseFloat(el.style.top)<25);
  pawn.classList.toggle('leftward',pos>=13||pos===0);
  Object.assign(pawn.style,{left:el.style.left,top:el.style.top,filter:'hue-rotate('+[0,195,270,110][game.turn]+'deg)'});
  if(busy){
    const hit=$('.tile.occupied');
    hit?.classList.remove('occupied');
    el.classList.add('occupied');
    el.animate([{scale:1},{scale:.85},{scale:1}],{duration:250});
  }
}
function changeScene(){
  openSheet('棋盘场景',`<div class="backdrops">${btn('sceneMode:auto',icon('Map',18)+' 跟随分站',!game.scene?'chosen':'')}
    ${Object.keys(scenes).map(k=>btn('sceneMode:'+k,`<img src="assets/grid/${k}.png" alt=""><b>${scenes[k]}</b>${game.scene===k?icon('Check',20):''}`,game.scene===k?'chosen':'')).join('')}</div>`);
}

function turnOrder(){
  const n=game.players.length;
  const order=range(n).map(j=>{
    const i=(game.boardLead+j)%n;
    const team=teams[game.players[i].id];
    return `<span class="${j<game.played?'done':i===game.turn?'active':''}" title="${team.cn}" style="--team:${team.color}">${j<game.played?icon('Check',13):''}P${i+1}</span>`;
  });
  return `<div class="turnOrder">${n===1?'赛前整备':order.join('')}${icon('ChevronRight',15)}${icon('Flag',14)} FP1</div>`;
}

function boardPanel(){
  const p=player(),t=teams[p.id],c=current(),next=circuits[game.order[game.round+1]];
  const dest=`<section class="raceStop">
    <div class="row split"><b>第 ${game.round+1} / ${game.order.length} 站</b>${turnOrder()}</div>
    ${btn('calendar',flag(c)+`<div><h2>${c.name}</h2><small>${c.place} · ${c.laps} 圈</small></div>${track(c)}`,'destination')}
    ${btn('calendar',`${next?'下一站 '+flag(next)+next.name:'收官战 · 赛季总结'}<span>赛历 ${icon('ChevronRight',14)}</span>`,'nextRace')}
    </section>`;
  const controls=`<div class="bottom"><div class="rollnote"><span></span>P${game.turn+1} · ${t.cn}</div>
    ${btn('roll',tokenArt('die')+(game.draw?'继续结算':'掷双骰'),'primary roll')}</div>`;
  const f=workshop();
  const resources=`<div class="suppliesBoard"><span>${icon('Layers',15)}研发卡 ${f.cards}</span><span>${icon('Wind',16)}风洞 ${f.tunnel}</span>${btn('history',icon('List',16)+' 记录','link')}</div>`;
  const roster=`<section class="lineup">${t.crew.map(racer).join('')}</section>`;
  panel.innerHTML=dest+teamHeading()+resources+roster+garageLink()+stampBoard(p)+controls;
  panel.scrollTop=0;
}
function tile(i){
  const deck=decks[board[i]];
  const losses=deck.cards.filter(([,prize])=>isPenalty(prize)).length;
  const list=deck.cards.map(([name,prize])=>`<li class="${isPenalty(prize)?'loss':''}"><span>${name}</span><b>${prizeText(prize)}</b></li>`).join('');
  openSheet(deck.name+'格 · 奖惩牌池',`<div class="drawOdds">${tokenArt(deck.art)}<b>奖励 ${deck.cards.length-losses} 张</b> · 处罚 ${losses} 张</div>
    <ul class="deckList">${list}</ul><p>落点等概率抽一张。圈速和胎耗只影响本站双车。资源最多扣至 0，缺少该资源时改为本站排位慢 0.25 秒。</p>`);
}

let dieView;
function buildDie(){
  const T=THREE;
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});
  renderer.setSize(360,360,false);
  const root=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,30);
  camera.position.z=6.4;
  root.add(new T.HemisphereLight(0xfffbfa,0xd2c0d5,1.7));
  const light=new T.DirectionalLight(0xfffaed,2.05);
  light.position.set(-2,4,6);root.add(light);
  // Round the edges of a subdivided box. Opposite faces always sum to seven.
  const geometry=new T.BoxGeometry(2,2,2,24,24,24);
  const pos=geometry.attributes.position,point=new T.Vector3(),inner=new T.Vector3();
  for(let i=0;i<pos.count;i++){
    point.fromBufferAttribute(pos,i);
    inner.copy(point).clampScalar(-.8,.8);
    point.sub(inner).setLength(.2).add(inner);
    pos.setXYZ(i,point.x,point.y,point.z);
  }
  geometry.computeVertexNormals();
  const makeFaces=color=>[3,4,2,5,1,6].map(value=>{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=256;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=color;ctx.fillRect(0,0,256,256);
    const dots=[];
    if(value%2)dots.push([0,0]);
    if(value>1)dots.push([-1,-1],[1,1]);
    if(value>=4)dots.push([1,-1],[-1,1]);
    if(value===6)dots.push([1,0],[-1,0]);
    for(const [x,y] of dots){
      ctx.beginPath();ctx.arc(128+x*70,128+y*70,value===1?37:23,0,Math.PI*2);
      ctx.fillStyle='#fff';ctx.fill();
      ctx.lineWidth=3;ctx.strokeStyle='#14223a88';ctx.stroke();
    }
    return new T.MeshStandardMaterial({map:new T.CanvasTexture(canvas),roughness:.29});
  });
  const diceMeshes=[0,1].map(i=>{
    const mesh=new T.Mesh(geometry,makeFaces(i?'#0059c7':'#d40a16'));
    root.add(mesh);
    return mesh;
  });
  const orientations=[null,[0,0],[1,0],[0,-1],[0,1],[-1,0],[0,2]];
  return {canvas:renderer.domElement,paint(values,t){
    if(camera.aspect!==values.length){
      camera.aspect=values.length;
      camera.updateProjectionMatrix();
      renderer.setSize(values.length*330,330,false);
    }
    diceMeshes.forEach((mesh,i)=>{
      mesh.visible=!!values[i];
      if(!mesh.visible)return;
      const [x,y]=orientations[values[i]],dir=i?-1:1,spin=(1-t)**2*Math.PI*2*dir;
      mesh.rotation.set(x*Math.PI/2+.28-spin*1.8,y*Math.PI/2-.33*dir+spin*2.6,-.07*dir+spin*.48);
      mesh.position.x=values.length===1?0:-dir*1.68;
      mesh.position.y=.36*Math.abs(Math.sin(t*Math.PI*(3+i)))*(1-t);
    });
    renderer.render(root,camera);
  }};
}
async function diceShow(...values){
  const holder=$('#dieStage');
  holder.hidden=false;
  holder.innerHTML=`<div class="toss"></div><strong role="status">掷骰中</strong>`;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const toss=holder.firstElementChild;
  toss.classList.toggle('pair',values.length===2);
  try{
    dieView??=buildDie();
    toss.append(dieView.canvas);
    dieView.paint(values,reduced?1:0);
  }catch{
    dieView=null;
  }
  const start=performance.now();
  for(let j=0;j<8&&!reduced;j++){
    tone(305+40*j);
    if(!dieView)toss.innerHTML=values.map((_,i)=>icon('Dice'+((j+i)%6+1),66)).join('');
    const end=(j+1)*100;
    while(performance.now()-start<end){
      if(dieView)dieView.paint(values,Math.min(1,(performance.now()-start)/800));
      await wait(16);
    }
  }
  if(dieView)dieView.paint(values,1);
  else toss.innerHTML=values.map(n=>icon('Dice'+n,66)).join('');
  holder.lastElementChild.textContent=values.length===2?values.join(' + ')+' = '+(values[0]+values[1])+' 点':values[0]+' 点';
  tone(720);
  await wait(reduced?140:480);
  holder.hidden=true;
}
