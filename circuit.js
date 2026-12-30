"use strict";

// Decorative scenery is deterministic and independent of the racing dice.
// All track paint and vehicle positions share the circuit's original coordinates.
// SVG contour origin (800 samples per lap), signed for travel direction.
// Match the control straight, not the first vertex in the illustration.
const routeOrigins={
  Melbourne:67,Shanghai:-495,Suzuka:468,Sakhir:-720,Jeddah:62,Miami:774,
  Montreal:334,Monaco:237,Barcelona:43,Spielberg:-694,Silverstone:751,Spa:758,
  Budapest:688,Zandvoort:68,Monza:554,Madrid:523,Baku:746,Singapore:42,
  Austin:426,'Mexico City':6,'Sao Paulo':156,'Las Vegas':380,Lusail:763,'Yas Marina':-303
};
// Simulation phase advances by one third per timing checkpoint. Map that
// phase onto circuit distance before drawing cars, flags or track ribbons.
const shanghaiSplits=[0,1430/5451,2999/5451,1];
function lapDistance(c,phase){
  if(c.place!=='Shanghai')return phase;
  const lap=Math.floor(phase),s=(phase-lap)*3,i=Math.min(2,Math.floor(s));
  return lap+shanghaiSplits[i]+(s-i)*(shanghaiSplits[i+1]-shanghaiSplits[i]);
}
const splitColors=['#54f7dc','#ffbb45','#f17cfa'];
let cachedVenue;
function makeVenue(c){
  if(cachedVenue?.circuit===c)return cachedVenue;
  let seed=circuits.indexOf(c)+132;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');
  path.setAttribute('d',c.path);
  const length=path.getTotalLength(),count=Math.ceil(length/3);
  const origin=routeOrigins[c.place];
  const route=range(count).map(i=>{
    const fraction=Math.abs(origin)/800+Math.sign(origin)*i/count;
    return path.getPointAtLength(length*(fraction-Math.floor(fraction)));
  });
  const xs=route.map(p=>p.x),ys=route.map(p=>p.y);
  const box={x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)};
  function point(t){
    const v=(t-Math.floor(t))*count,i=Math.floor(v),a=route[i],b=route[(i+1)%count];
    return {x:a.x+(b.x-a.x)*(v-i),y:a.y+(b.y-a.y)*(v-i)};
  }
  function bearing(t){
    const a=point(t-3/length),b=point(t+3/length);
    return Math.atan2(b.y-a.y,b.x-a.x);
  }
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  const scale=2.5;
  canvas.width=1200*scale;canvas.height=900*scale;
  ctx.scale(scale,scale);ctx.translate(350,200);
  function block(color,x,y,w,h){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  function stroke(p,color,width,dash=[]){
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke(p);ctx.setLineDash([]);
  }
  function lamp(x,y,color='#fff6c5'){
    ctx.shadowBlur=7;ctx.shadowColor=color;
    block(color,x-1,y-1,2,2);ctx.shadowBlur=0;
  }
  function segment(start,len,offset=0){
    const p=new Path2D(),steps=Math.ceil(len/2);
    for(let i=0;i<=steps;i++){
      const t=start+len*i/steps/length,v=point(t),a=bearing(t);
      p.lineTo(v.x-Math.sin(a)*offset,v.y+Math.cos(a)*offset);
    }
    return p;
  }

  const sand=['Sakhir','Lusail','Yas Marina','Jeddah'].includes(c.place);
  const urban=c.type==='street'||['Shanghai','Baku','Miami','Las Vegas','Jeddah'].includes(c.place);
  const green=sand?'#534c46':'#165450',grass=sand?'#655950':'#206354';
  block('#0b1928',-350,-200,1200,900);
  ctx.save();
  ctx.translate(250,250);ctx.rotate((random()-.5)*1.05);
  // Streets, infield parks and lit roofs in the surrounding city.
  for(let y=-800;y<800;y+=68)for(let x=-840;x<840;x+=94){
    block('#293c4d',x,y,93,67);block('#132536',x+1,y+1,91,65);
    block('#344858',x+4,y+4,85,59);
    const park=random()<(urban?.18:.51);
    block(park?'#123438':'#142434',x+5,y+5,83,57);
    if(!park){
      for(let i=0;i<3;i++)for(let j=0;j<2;j++){
        const a=x+9+i*26,b=y+9+j*26,w=10+random()*14,h=8+random()*15;
        block('#091625',a+3,b+4,w,h);block('#354c5d',a,b,w,h);
        block(random()>.5?'#23374b':'#263d50',a+1,b+1,w-1,h-1);
        block('#152938',a+3,b+3,w*.42,h*.28);
        for(let k=1;k<w-1;k+=3)if(random()<.62)block(random()>.45?'#76a0ae':'#c2955d',a+k,b+h-1,1.6,1);
      }
    }
    for(let j=0;j<4;j++)if(random()<.7)block('#b69768',x+7+21*j,y+3,1.7,1);
  }
  ctx.restore();
  for(let i=0;i<5;i++){
    const p=new Path2D(),y=-170+random()*830;
    p.moveTo(-360,y);
    p.bezierCurveTo(50,y+300*random(),430,y-340*random(),890,y+random()*130);
    stroke(p,'#0a1828',11);stroke(p,'#395268',8);stroke(p,'#172d42',6);stroke(p,'#63819a',.65,[4,6]);
  }
  block('#06142857',-350,-200,1200,900);

  const line=new Path2D(c.path);
  ctx.lineJoin='round';
  stroke(line,'#071623',106);
  stroke(line,'#345365',99);stroke(line,'#182d38',96);
  stroke(line,green,86);
  ctx.fillStyle=green;ctx.fill(line);
  stroke(line,grass,53);
  // Tree belts and small service buildings follow the verge.
  for(let i=0;i<800;i++){
    const t=random(),a=bearing(t),v=point(t),dist=(random()<.5?-1:1)*(19+random()*37);
    const x=v.x-Math.sin(a)*dist,y=v.y+Math.cos(a)*dist,d=1.2+random()*3;
    ctx.beginPath();ctx.arc(x+1,y+1,d+.6,0,Math.PI*2);ctx.fillStyle='#081e2ea6';ctx.fill();
    ctx.beginPath();ctx.arc(x,y,d,0,Math.PI*2);ctx.fillStyle=random()<.5?'#0c413e':'#146055';ctx.fill();
    block('#377c65',x-d*.48,y-d*.65,d*.88,1);
  }
  for(let i=0;i<18;i++){
    const t=(i+.25)/18,p=point(t),a=bearing(t);
    const bend=Math.abs(Math.sin(a-bearing(t+.016)));
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(a);
    const side=i%2?1:-1;
    ctx.scale(1,side);
    if(bend<.38){
      const len=34+Math.floor(random()*22);
      block('#071a2b',-len/2,20,len,16);
      block('#8498a5',-len/2,19,len,1.2);
      block('#344e63',-len/2,21,len,11);
      for(let j=0;j<4;j++)for(let k=1;k<len;k+=2)
        block(['#f3cc62','#ed7377','#84c8df','#fff6dd','#355772'][Math.floor(random()*5)],k-len/2,21+j*2.3,1.2,1.1);
      block('#738a9a',-len/2,30,len,3);block('#b6d5dd',-len/2,30,len,1);
      for(let k=-len/2;k<len/2;k+=11)lamp(k,19);
    }else{
      block('#152f42',-11,25,22,9);block('#6e8392',-11,24,21,7);
      for(let k=-10;k<10;k+=5)block('#aec3cd',k,24,1,7);
    }
    ctx.restore();
  }

  // The pit road is illustrative; both drawing and timing use the same curve.
  const entry=point(0),exit=point(lapDistance(c,.07)),mx=(entry.x+exit.x)/2,my=(entry.y+exit.y)/2;
  const a=Math.atan2(exit.y-entry.y,exit.x-entry.x);
  const side=(250-mx)*Math.sin(a)-(250-my)*Math.cos(a)>0?1:-1;
  const mid={x:mx+Math.sin(a)*side*48,y:my-Math.cos(a)*side*48};
  function pit(t){
    const u=Math.min(1,Math.max(0,t)),v=1-u;
    return {x:entry.x*v*v+2*u*v*mid.x+exit.x*u*u,y:entry.y*v*v+2*u*v*mid.y+exit.y*u*u};
  }
  const lane=new Path2D();
  lane.moveTo(entry.x,entry.y);lane.quadraticCurveTo(mid.x,mid.y,exit.x,exit.y);
  stroke(lane,'#0a2636',8);stroke(lane,'#65edba',5);stroke(lane,'#344652',4);
  stroke(lane,'#b2ffe0',.9,[2,3]);
  for(let i=0;i<11;i++){
    const u=.23+i*.054,p=pit(u),q=pit(u+.01);
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(q.y-p.y,q.x-p.x));ctx.scale(1,-side);
    block('#112635',-2,3,5,10);block('#c8d5df',-2,4,4,8);block(teams[i].color,-2,4,4,3);
    ctx.restore();
  }

  // Three timing zones, with thin luminous borders outside the kerbs.
  stroke(line,'#0b2732',23);stroke(line,'#46636a',21);
  for(let i=0;i<3;i++){
    ctx.shadowColor=splitColors[i];ctx.shadowBlur=10;
    const start=lapDistance(c,i/3),end=lapDistance(c,(i+1)/3);
    stroke(segment(start,length*(end-start)),splitColors[i],16);
    ctx.shadowBlur=0;
  }
  stroke(line,'#182d3a',13.5);
  for(let i=0;i<count;i+=4){
    const t=i/count,turn=Math.sin(bearing(t+6/length)-bearing(t-6/length));
    if(Math.abs(turn)<.19)continue;
    const curb=segment(t,12,Math.sign(turn)*5.7);
    stroke(curb,'#fff0d9',2.7);stroke(curb,'#ed4849',2.8,[3,3]);
  }
  stroke(line,'#e5f3ee',10.7);stroke(line,'#3c4e5d',9.1);
  stroke(line,'#314250',5.5);
  for(let i=0;i<length;i+=28){
    const t=i/length,v=point(t),angle=bearing(t),side=i%56?1:-1;
    lamp(v.x-11*Math.sin(angle)*side,v.y+11*Math.cos(angle)*side);
  }
  ctx.save();ctx.translate(entry.x,entry.y);ctx.rotate(bearing(0));
  for(let i=0;i<2;i++)for(let j=0;j<8;j++)block((i+j)%2?'#fff':'#112236',i*1.4,j*1.4-5.6,1.4,1.4);
  ctx.restore();
  for(const distance of [.018,.025,.032]){
    const p=point(distance);
    ctx.save();ctx.translate(p.x,p.y);ctx.rotate(bearing(distance));
    ctx.beginPath();ctx.moveTo(-2,-2.8);ctx.lineTo(1.2,0);ctx.lineTo(-2,2.8);
    ctx.strokeStyle='#ffffff';ctx.lineWidth=1.5;ctx.stroke();ctx.restore();
  }
  cachedVenue={circuit:c,canvas,box,length,point,bearing,pit};
  return cachedVenue;
}

function circuitScreen(c){
  const r=game.stage==='race'?game.live:game.stage==='qualify'?game.week.session:null;
  const crew=teams[player().id].crew;
  const mode=crew.includes(r?.camera)?r.camera:-1;
  const tabs=[-1,...crew].map((id,i)=>{
    const title=i?drivers[id].cn:'全景';
    return `<button data-lens="${id}" title="${i?'跟拍 · ':''}${title}" aria-pressed="${id===mode}">
      ${i?`<b>${crewNumbers[id]}</b>${title}`:icon('Scan',15)+title}</button>`;
  }).join('');
  return `<div class="aerial"><canvas aria-label="${c.name} · 实时赛道"></canvas>
    <div class="lenses" role="group" aria-label="赛道镜头">${tabs}</div>
    <div class="camInfo" hidden></div></div>`;
}
function paintCar(ctx,x,y,angle,size,color,spray){
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(size,size);
  const rect=(c,x,y,w,h)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
  if(spray){
    ctx.fillStyle=`rgba(232,255,255,${.50*spray})`;ctx.beginPath();ctx.moveTo(-6,0);ctx.lineTo(-23,-6);
    ctx.lineTo(-20,0);ctx.lineTo(-24,5);ctx.fill();
  }
  rect('#060f1c',-7,-3,11,6);
  for(const i of [-1,1]){
    rect('#050d18',-6,i*3-1.6,4,3.2);
    rect('#050d18',3,i*3-1.45,3.5,2.9);
    rect('#cdd5e1',3,i*3-1.25,.6,2.5);
  }
  rect('#e9f8ff',-8,-4,1.9,8);rect(color,-7.6,-4,1.1,8);
  rect('#fff',-5,-2.1,7,4.2);rect(color,-5,-1.55,7,3.1);
  rect('#ebf8ff',2,-1.1,5,2.2);rect(color,1,-.8,6,1.6);
  rect('#efffff',6.8,-4,1.5,8);rect(color,6.8,-3,.8,6);
  rect('#0e1f33',-.7,-1.4,2.8,2.8);rect('#ffda45',0,-.8,1.6,1.6);
  rect('#ff4736',-8.4,-1,1.3,2);
  ctx.restore();
}
function circuitCamera(c,r,q=null){
  const root=$('.aerial'),canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
  const info=root.querySelector('.camInfo'),lenses=[...root.querySelectorAll('[data-lens]')];
  const venue=makeVenue(c),{box,point,bearing,pit}=venue;
  const crew=teams[player().id].crew;
  const cars=(q||r)?.cars??crew.map((id,i)=>({id,team:player().id,offset:i*.41+.12}));
  const reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
  let focus=q?.camera??Number(root.querySelector('[aria-pressed=true]').dataset.lens);
  let elapsed=0,zoom=1,transition=0,cx=box.x+box.w/2,cy=box.y+box.h/2,lastKey='',lastInfo='';
  const tower=q?$('#qTower'):null;
  function highlight(id){
    for(const button of lenses)button.setAttribute('aria-pressed',String(+button.dataset.lens===id));
    if(tower)for(const button of tower.children)button.setAttribute('aria-pressed',String(+button.dataset.follow===id));
  }
  const choose=id=>{
    transition=reduce?0:380;
    focus=id;
    if(r)r.camera=id;
    if(q)q.camera=id;
    highlight(id);
    lastKey='';
  };
  for(const button of lenses)button.onclick=()=>choose(+button.dataset.lens);

  if(tower){
    highlight(focus);
    tower.onclick=e=>{
      const button=e.target.closest('[data-follow]');
      if(button&&!button.disabled)choose(focus===+button.dataset.follow?-1:+button.dataset.follow);
    };
  }

  // Animation uses the live simulation clock, not an independent race timer.
  function locate(x){
    let t=0;
    if(r){
      const mix=Math.min(1,Math.max(0,r.phase*3-r.sector));
      t=r.runIn?r.lap+(r.runIn.time-x.gap)/c.baseLap:
        (r.formation??0)+r.lap+r.phase-displayGap(x,mix)/c.baseLap;
    }
    const qualifying=q?qLocation(x,q.fraction||0):null;
    if(qualifying)t=qualifying.t;
    else if(!r)t=x.offset+elapsed/(x.id===crew[0]?19100:19800);
    const u=(t-x.pitLine)/.07,boxing=qualifying?qualifying.pit!==null:u>=0&&u<=1;
    const p=qualifying?qualifying.pit:boxing?(u<.38?u/.76:u>.62?1-(1-u)/.76:.5):0;
    const distance=lapDistance(c,t);
    let angle=bearing(distance);
    if(boxing){
      const a=pit(p-.01),b=pit(p+.01);
      angle=Math.atan2(b.y-a.y,b.x-a.x);
    }
    return {car:x,t,distance,angle,boxing,...(boxing?pit(p):point(distance))};
  }
  const entries=crew.map(id=>cars.find(x=>x.id===id));
  function draw(dt){
    if(!r&&!q&&!reduce&&!sheet.open&&!document.hidden)elapsed+=Math.min(dt,80);
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    const dpr=Math.min(2,devicePixelRatio),small=width<480;
    if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){
      canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);lastKey='';
    }
    const available=x=>x&&(q?qOnTrack(x):!x.out&&(!r?.runIn||r.runIn.time<x.crossAt));
    const selected=cars.find(x=>x.id===focus);
    if(focus!==-1&&!available(selected))choose(-1);
    lenses.slice(1).forEach((button,i)=>{
      const disabled=!available(entries[i]);
      if(button.disabled!==disabled)button.disabled=disabled;
    });
    const tracking=focus!==-1;
    const animating=transition>0;
    const key=q?[width,height,q.clock,q.fraction,q.yellow,focus,...(!q.clock?cars.map(x=>x.elapsed):[])].join(':'):
      r?[width,height,r.lap,r.phase,r.sector,r.runIn?.time,r.formation,r.flag,r.localYellow,focus].join(':'):width+':'+height+':'+elapsed;
    if(!animating&&key===lastKey)return;
    lastKey=key;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const locations=cars.filter(available).map(locate);
    if(q){
      if(canvas.dataset.cars!==String(locations.length))canvas.dataset.cars=locations.length;
      if(canvas.dataset.follow!==String(focus))canvas.dataset.follow=focus;
    }
    const target=tracking?locations.find(p=>p.car.id===focus):null;
    const baseZoom=Math.min((width-(small?40:78))/box.w,(height-(small?72:94))/box.h);
    const view=tracking?3.1:1,smooth=reduce?1:1-Math.exp(-Math.min(dt,120)/95);
    transition=Math.max(0,transition-dt);
    zoom=transition?zoom+smooth*(view-zoom):view;
    const scale=Math.max(.15,baseZoom)*zoom;
    const aimX=target?target.x:box.x+box.w/2,aimY=target?target.y:box.y+box.h/2;
    cx+=smooth*(aimX-cx);cy+=smooth*(aimY-cy);
    if(!transition){cx=aimX;cy=aimY}
    const ox=width/2-cx*scale,oy=height/2-cy*scale+(tracking?0:14);
    const project=p=>({x:p.x*scale+ox,y:p.y*scale+oy});
    ctx.fillStyle='#0a1926';ctx.fillRect(0,0,width,height);
    ctx.drawImage(venue.canvas,ox-350*scale,oy-200*scale,1200*scale,900*scale);
    if(q?.yellow){
      ctx.beginPath();
      for(let i=0;i<=128;i++){
        const p=project(point(lapDistance(c,(q.yellowSector+i/128)/3)));
        ctx.lineTo(p.x,p.y);
      }
      ctx.strokeStyle='#ffda588c';ctx.lineWidth=Math.max(3,scale*6);ctx.stroke();
    }
    const lap=r?.runIn?r.lap:r?.lap+1;
    const wet=r?rainAt(lap):game.week.report?.start===1?3:0;
    const spray=r?waterAt(lap)/100:wet?.65:0;
    if(spray){
      ctx.fillStyle='rgba(30,68,101,'+(.32*spray)+')';ctx.fillRect(0,0,width,height);
    }
    if(wet){
      ctx.beginPath();
      const time=reduce?0:q?(qMinutes[q.round]*60-q.clock+(q.fraction||0))/c.baseLap:r?r.lap+r.phase+(r.runIn?.time||0)/c.baseLap:elapsed/19000;
      for(let i=0;i<wet*29;i++){
        const x=(i*159.8+time*760)%width,y=(i*i*17.7+time*2200)%height;
        ctx.moveTo(x,y);ctx.lineTo(x-2,y-6);
      }
      ctx.strokeStyle='#c3eaff61';ctx.lineWidth=.85;ctx.stroke();
    }
    const carSize=Math.min(2.5,Math.max(small?.72:1,scale*.78));
    const taken=[],pad=small?5:8,top=small?35:46;
    const occupied=locations.map(p=>({...project(p),radius:carSize*(crew.includes(p.car.id)?12:8)}));
    function tag(pos,label,accent,above=false){
      const h=small?16:20;
      ctx.font=(small?'bold 11px':'bold 13px')+' Barlow, Microsoft YaHei, sans-serif';
      const w=Math.ceil(ctx.measureText(label).width)+13;
      const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
      const x=clamp(pos.x-w/2,pad,width-pad-w);
      const margin=tracking?38:6;
      const space=Math.max(5,Math.ceil(carSize*12+3-h/2));
      for(const offset of (above?[-1,1,-2,2,-3,3,-4,4]:[1,-1,2,-2,3,-3,4,-4])){
        const y=clamp(pos.y+Math.sign(offset)*(Math.abs(offset)*h+space)-h/2,top,height-h-margin);
        if(occupied.some(v=>x<v.x+v.radius&&x+w>v.x-v.radius&&y<v.y+v.radius&&y+h>v.y-v.radius))continue;
        if(taken.some(b=>x<b.x+b.w+2&&x+w+2>b.x&&y<b.y+h+2&&y+h+2>b.y))continue;
        taken.push({x,y,w});
        ctx.beginPath();ctx.moveTo(pos.x,pos.y);ctx.lineTo(x+w/2,y+h/2);ctx.strokeStyle=accent;ctx.lineWidth=1;ctx.stroke();
        ctx.beginPath();ctx.roundRect(x,y,w,h,4);ctx.fillStyle='#061626f5';ctx.fill();
        ctx.strokeStyle=accent;ctx.stroke();ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(label,x+w/2,y+h/2+.5);return;
      }
    }
    const onScreen=p=>p.x>0&&p.y>0&&p.x<width&&p.y<height;
    // Highlight the actual pair from the last timing update, including failed attacks.
    if(r&&!r.sc&&r.sector){
      for(const p of locations){
        const x=p.car;
        if(x.duelLap!==r.lap+1||x.id>x.rival)continue;
        const rival=locations.find(q=>q.car.id===x.rival);
        if(!rival)continue;
        const a=project(p),b=project(rival);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
        ctx.strokeStyle='#ffbf44';ctx.lineWidth=3;ctx.stroke();
      }
    }
    const important=p=>p.car.id===focus?3:crew.includes(p.car.id)?2:(q?p.car.state==='fly':p===locations[0])?1:0;
    const lead=locations[0];
    // Draw highlighted cars above the rest without changing the timing order.
    for(const p of [...locations].sort((a,b)=>important(a)-important(b))){
      const v=project(p),x=p.car;
      if(!onScreen(v))continue;
      const color=q?teamOf(x.id).color:teams[x.team].color;
      const mine=crew.indexOf(x.id),accent=q?qColors[x.state]:mine===0?'#54f7dc':mine===1?'#ffc547':color;
      const size=carSize*(mine>=0||p===target?1.34:1);
      if(!p.boxing){
        ctx.beginPath();
        for(let j=0;j<=8;j++){
          const z=project(point(p.distance-j*size*3/(scale*venue.length)));
          ctx.lineTo(z.x,z.y);
        }
        ctx.lineWidth=(mine>=0?4:2.5)*size;ctx.strokeStyle=accent+'af';ctx.stroke();
      }
      if((r&&x===lead?.car)||mine>=0||p===target){
        ctx.beginPath();ctx.arc(v.x,v.y,8*size,0,Math.PI*2);
        ctx.strokeStyle=mine<0?'#fff':mine?'#ffc547':'#54f7dc';ctx.lineWidth=1.5;ctx.stroke();
      }
      paintCar(ctx,v.x,v.y,p.angle,size,color,spray);
    }
    const own=locations.filter(p=>crew.includes(p.car.id)||p===target);
    if(target)own.sort((a,b)=>Number(b===target)-Number(a===target));
    for(const p of own){
      const pos=project(p);
      if(!onScreen(pos))continue;
      const x=p.car,idx=crew.indexOf(x.id),label=(r?'P'+(cars.indexOf(x)+1)+' ':'')+drivers[x.id].cn;
      const fighting=r&&!r.sc&&r.sector&&x.duelLap===r.lap+1;
      const name=p.boxing?'PIT · '+label:q?label+' · '+qPhases[x.state]:fighting?'缠斗 · '+label:label;
      tag(pos,name,idx<0?'#fff':idx?'#ffc547':'#54f7dc',!idx);
    }
    if(r?.flag==='SC'&&!r.runIn){
      const p=project(point(lapDistance(c,r.lap+r.phase+2.6/c.baseLap)));
      if(onScreen(p)){
        ctx.fillStyle='#ffda58';ctx.beginPath();ctx.arc(p.x,p.y,6,0,Math.PI*2);ctx.fill();
        tag(p,'SC','#ffda58',true);
      }
    }
    if(!tracking){
      for(let i=0;i<3;i++){
        const p=project(point(lapDistance(c,i/3)));
        const yellow=q?q.yellow&&q.yellowSector===i:r?.localYellow===i+1;
        tag(p,yellow?'黄旗':i?'S'+(i+1):r?.runIn?'FINISH':'S1 · START',yellow?'#ffda58':splitColors[i]);
      }
    }

    if(q){
      // Leave room for the player's labels first, then mark nearby flying cars.
      const others=locations.filter(p=>!own.includes(p)&&onScreen(project(p)));
      const limit=tracking?4:small?2:5;
      for(const p of others.sort((a,b)=>Number(b.car.state==='fly')-Number(a.car.state==='fly')).slice(0,limit)){
        const x=p.car;
        tag(project(p),'#'+crewNumbers[x.id]+' '+drivers[x.id].cn,qColors[x.state]);
      }
    }
    const ahead=target&&cars[cars.indexOf(selected)-1];
    const status=target&&q?(selected.state==='fly'?'飞驰 '+fmt(selected.elapsed+(q.fraction||0)):
      qPhases[selected.state]+' '+clockText(selected.wait)):target?(target.boxing?'维修区':r?(ahead?'距 '+drivers[ahead.id].cn+'　'+(selected.gap-ahead.gap).toFixed(2)+'s':'领跑'):'试跑'):'';
    const caption=target?drivers[focus].cn+'　S'+(Math.floor((target.t-Math.floor(target.t))*3)+1)+'　'+status:'';
    if(caption!==lastInfo){info.hidden=!caption;info.textContent=caption;lastInfo=caption}
  }
  return draw;
}
function practiceCamera(c){
  const draw=circuitCamera(c,null);
  let last=performance.now();
  function tick(now){
    draw(now-last);last=now;
    raf=requestAnimationFrame(tick);
  }
  tick(last);
}
