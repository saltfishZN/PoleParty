"use strict";

function podium(){
  const seasonEnd=game.stage==='end';
  const winners=seasonEnd?championship(false):game.live.cars.filter(x=>!x.out);
  const title=seasonEnd?'第 '+game.year+' 赛季 · 车手总冠军':current().name+' · 颁奖典礼';
  const dialog=document.createElement('dialog');
  dialog.className='ceremony';
  dialog.setAttribute('aria-label',title);
  const places=[1,0,2];
  const ids=places.map(i=>winners[i]?.id);
  dialog.innerHTML=`<div class="prizeHeader">${icon('Trophy',23)}${title}<span class="prizeCue">颁奖典礼</span></div>
    <div class="prizeStage"><div class="cupFallback">${ids.map((id,i)=>id==null?'<div></div>':
      `<div style="--team:${driverColors(id).color}">${avatar(id)}${icon('Trophy',45)}<b>${places[i]+1}</b></div>`).join('')}</div></div>
    <div class="prizeNames">${places.map(i=>{
      const x=winners[i];
      if(!x)return '<div></div>';
      const t=driverColors(x.id);
      return `<div style="--team:${t.color}">${avatar(x.id)}<span>P${i+1} · #${crewNumbers[x.id]}</span><strong>${drivers[x.id].cn}</strong><small>${t.cn} · ${seasonEnd?x.pts:points[i]} 分</small></div>`;
    }).join('')}</div>
    <button class="prizeClose">${seasonEnd?'查看最终积分':'查看赛果'}${icon('ChevronRight',18)}</button>`;
  document.body.append(dialog);
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.showModal();
  const holder=dialog.querySelector('.prizeStage');
  let release;
  dialog.onclose=()=>{release?.();dialog.remove()};
  try{
    release=awardStage(holder,ids,dialog.querySelector('.prizeCue'));
  }catch(error){
    console.warn('3D podium unavailable',error);
  }
}
function awardStage(holder,ids,caption){
  const colors=ids.map(id=>id==null?null:driverColors(id).color);
  const T=THREE,scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,70);
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const metal=(color,shininess=.25)=>new T.MeshStandardMaterial({color,metalness:shininess,roughness:.28});
  const gold=metal(0xffba24,.58),dark=metal(0x172438),edge=metal(0x91b7dc,.42);
  const white=new T.MeshBasicMaterial({color:0xfff9dc});
  function mesh(parent,geometry,mat,x=0,y=0,z=0){
    const m=new T.Mesh(geometry,mat);m.position.set(x,y,z);parent.add(m);return m;
  }
  const block=(parent,w,h,d,mat,x,y,z)=>mesh(parent,new T.BoxGeometry(w,h,d),mat,x,y,z);
  const cylinder=(parent,a,b,h,mat,y)=>mesh(parent,new T.CylinderGeometry(a,b,h,48),mat,0,y);
  scene.add(new T.HemisphereLight(0xfff8e6,0x607797,1.6));
  for(const [x,y,z,c,p] of [[-4,6,4,0xffeac4,2],[5,4,1,0xbddcff,1.25],[0,4,-4,0xffcc92,4]]){
    const l=new T.DirectionalLight(c,p);l.position.set(x,y,z);scene.add(l);
  }
  cylinder(scene,5.4,5.7,.24,dark,-.18);
  cylinder(scene,5.42,5.42,.04,white,-.09);
  for(let i=-12;i<=12;i++){
    const bar=block(scene,.55,6,.24,i%2?dark:metal(0x1f3556),i*.56,2.75,-3.6);
    bar.rotation.y=.28;
    for(let j=0;j<2;j++)if((i+j)%2)block(scene,.56,.56,.15,edge,i*.56,1.85+j*.56,-3.35);
  }
  function group(parent,x=0,y=0,z=0){
    const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g;
  }
  function oval(parent,mat,x,y,z,w,h,d){
    const o=mesh(parent,new T.SphereGeometry(1,28,20),mat,x,y,z);
    o.scale.set(w,h,d);return o;
  }
  const suitBlack=metal(0x101827),ivory=metal(0xf3f5fa,.09);
  // Reuse the local portrait atlas as a projected head. File URLs can display
  // these images in CSS even on browsers that won't upload them to WebGL.
  const faces=document.createElement('div');
  faces.className='prizeFaces';
  const anchor=new T.Vector3();
  function portrait(head,id){
    const el=document.createElement('div');
    el.innerHTML=avatar(id);
    faces.append(el);
    // Chin height in each portrait, indexed by driver rather than grid cell.
    const chin=[.83,.83,.80,.82,.85,.8,.8,.86,.83,.82,.8,.8,.8,.79,.83,.82,.86,.82,.8,.81,.82,.85,.8,.82,.86][id];
    el.firstChild.style.height=(100/chin)+'%';
    el.firstChild.style.left=(50-50/chin)+'%';
    return ()=>{
      el.hidden=!head.parent.visible;
      if(el.hidden)return;
      anchor.set(0,0,.2).applyMatrix4(head.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const depth=-anchor.z;
      anchor.applyMatrix4(camera.projectionMatrix);
      const size=1.21*height*camera.projectionMatrix.elements[5]/(2*depth);
      const x=(anchor.x+1)*width/2,y=(1-anchor.y)*height/2;
      el.style.transform=`translate(${x}px,${y}px) rotate(${head.rotation.z}rad) scale(${size/100}) translate(-50%,-50%)`;
    };
  }
  // Small raised racing numbers stay legible even on two identical team suits.
  function numberPlate(parent,num,x,y,z,width){
    const c=document.createElement('canvas');c.width=160;c.height=96;
    const ctx=c.getContext('2d');
    ctx.font='italic 900 82px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.strokeStyle='#0b1726';ctx.lineWidth=12;ctx.lineJoin='round';
    ctx.strokeText(num,80,52);ctx.fillStyle='#fff';ctx.fillText(num,80,52);
    const map=new T.CanvasTexture(c);
    const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
    mesh(parent,new T.PlaneGeometry(width,width*.6),mat,x,y,z);
  }
  function figurine(stand,i,id,paint,height){
    const body=group(stand,0,height+.03,0);
    const side=i===0?-1:1;
    const accent=metal([0xffcc43,0x66f3d3,0xff573d,0xf6faff,0x64adff][id%5],.15);
    for(const s of [-1,1]){
      oval(body,paint,s*.157,.35,0,.156,.32,.18);
      oval(body,suitBlack,s*.17,.11,.05,.166,.115,.24);
      oval(body,ivory,s*.17,.068,.05,.172,.049,.244);
      oval(body,accent,s*.158,.25,0,.16,.055,.185);
    }
    oval(body,paint,0,.79,0,.385,.45,.292);
    cylinder(body,.343,.31,.09,suitBlack,.575).scale.z=.79;
    block(body,.12,.075,.03,edge,0,.575,.277);
    cylinder(body,.305,.29,.08,ivory,1.076);
    numberPlate(body,crewNumbers[id],0,.835,.301,.46);
    const head=group(body,0,1.659,.018);
    const project=portrait(head,id);
    const arms=[side,-side].map(s=>{
      const arm=group(body,.329*s,.991,0);
      oval(arm,paint,0,-.139,0,.145,.236,.156);
      oval(arm,ivory,0,-.27,0,.136,.069,.151);
      oval(arm,paint,0,-.366,0,.133,.114,.14);
      oval(arm,suitBlack,0,-.504,.022,.153,.146,.161);
      oval(arm,accent,0,-.507,.137,.093,.082,.06);
      return arm;
    });
    return {body,head,arms,side,project,height};
  }
  const stands=colors.map((color,i)=>{
    const stand=new T.Group();
    scene.add(stand);
    const height=[1.05,1.58,.76][i],mat=[metal(0xd9edff,.55),gold,metal(0xdf8241,.45)][i];
    stand.position.set((i-1)*2.48,0,i===1?.2:0);
    block(stand,2.42,height,2.18,dark,0,height/2,0);
    const paint=metal(color||0x888888,.1);
    block(stand,2.43,.16,2.19,paint,0,height-.1,0);
    block(stand,2.45,.05,2.21,mat,0,height,0);
    // Raised place numbers on the face of each step.
    const segments=[[0,.23,.27,.056],[.12,.12,.055,.24],[.12,-.12,.055,.24],[0,-.23,.27,.056],[-.12,-.12,.055,.24],[0,0,.27,.056]];
    for(const j of [[0,1,5,4,3],[1,2],[0,1,2,3,5]][i]){
      const [x,y,w,h]=segments[j];
      block(stand,w,h,.05,white,x-(i===1?.12:0),height/2+y-.05,1.10);
    }
    if(!color)return {stand};
    const figure=figurine(stand,i,ids[i],paint,height);
    const cup=group(figure.body);
    cylinder(cup,.51,.58,.18,dark,.09);
    cylinder(cup,.43,.48,.08,mat,.21);
    cylinder(cup,.1,.34,.31,mat,.4);
    cylinder(cup,.14,.095,.36,mat,.68);
    const bowl=[[.09,.8],[.27,.89],[.48,1.1],[.59,1.38],[.67,1.93],[.71,2],[.66,2],[.58,1.46],[.44,1.2],[.05,.98]];
    mesh(cup,new T.LatheGeometry(bowl.map(([x,y])=>new T.Vector2(x,y)),56),mat);
    mesh(cup,new T.TorusGeometry(.69,.04,12,56),mat,0,2).rotation.x=Math.PI/2;
    for(const side of [-1,1]){
      const curve=new T.CatmullRomCurve3([[.62,1.8],[.96,1.85],[.9,1.45],[.52,1.18]].map(([x,y])=>new T.Vector3(side*x,y,0)));
      mesh(cup,new T.TubeGeometry(curve,28,.057,10),mat);
    }
    return {stand,cup,figure};
  });
  const confetti=new T.InstancedMesh(new T.BoxGeometry(.058,.16,.012),white,190);
  const dummy=new T.Object3D();
  for(let i=0;i<confetti.count;i++)confetti.setColorAt(i,new T.Color([colors[1]||'#ffffff','#ffca38','#ffffff','#62e6cd'][i%4]));
  scene.add(confetti);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let width,height;
  const resize=()=>{
    width=holder.clientWidth;height=holder.clientHeight;
    camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height,false);
  };
  resize();
  const start=performance.now();
  let frame;
  let swoop=0;
  function draw(){
    camera.position.z=Math.max(8.55,15.5/camera.aspect)+swoop;
    camera.lookAt(0,1.89,0);
    renderer.render(scene,camera);
    stands.forEach(({figure})=>figure?.project());
  }
  function paint(now){
    const t=reduced?6.4:Math.min(11,(now-start)/1000);
    const ease=v=>1-(1-Math.max(0,Math.min(1,v)))**3;
    const sweep=1-ease(t/4.5);
    swoop=sweep*1.35;
    camera.position.set(sweep*2.25,3.28+sweep*.6,0);
    stands.forEach(({stand,cup,figure},i)=>{
      if(!figure)return;
      const {body,head,arms,side}=figure;
      const local=t-[1.02,2.02,.04][i];
      const enter=ease(local/.83),lift=ease((local-.68)/.76);
      const cheer=ease((t-3.65)/.46);
      const bounce=Math.max(0,Math.sin(Math.max(0,t-3.8)*8))*Math.max(0,1-Math.abs(t-4.63)/1.1);
      stand.position.y=-(1-enter)*1.9;
      body.visible=local>0;
      body.position.y=figure.height+.03+Math.sin(enter*Math.PI)*.48+bounce*(i===1?.29:.12);
      body.position.z=(enter-1)*1.4;
      body.rotation.y=(1-enter)*side*1.2+(1-i)*.12;
      body.rotation.z=Math.sin(t*4+i)*.035*cheer;
      head.rotation.x=.23*Math.sin(lift*Math.PI)+.055*Math.sin(t*5+i);
      head.rotation.z=body.rotation.z+.085*Math.sin(t*2.4+i)*cheer+side*.16*(1-enter);
      arms[0].rotation.set(-.98+.84*lift,0,side*(.41+1.4*lift+cheer*.18*Math.sin(t*4+i)));
      arms[1].rotation.set(-.25,0,-side*(.34+cheer*(1.87+.39*Math.sin(t*6+i))));
      const receive=ease((local-.42)/.43);
      cup.scale.setScalar(receive*(i===1?.385:.315));
      cup.position.set(0,-.49,.09).applyQuaternion(arms[0].quaternion).add(arms[0].position);
      cup.position.y+=.04;
      cup.rotation.set(-.08,.23*Math.sin(t*3+i),-side*(.18+.1*Math.sin(t*4+i)));
    });
    const index=t<1.02?2:t<2.02?0:1;
    const label=t>=3.7?'庆祝时刻':ids[index]==null?'颁奖典礼':['亚军','冠军','季军'][index]+' · '+drivers[ids[index]].cn;
    if(caption.textContent!==label)caption.textContent=label;
    for(let i=0;i<confetti.count;i++){
      const y=6.3-((t-3.65)*(1.5+(i%7)*.19)+i*.61)%8;
      dummy.position.set(Math.sin(i*78.3)*5+.3*Math.cos(t*2+i),y,Math.sin(i*36.2)*2.4);
      dummy.rotation.set(t*2+i,i*t*.1,t*3+i);dummy.updateMatrix();
      confetti.setMatrixAt(i,dummy.matrix);
    }
    confetti.visible=t>3.65;
    confetti.instanceMatrix.needsUpdate=true;
    draw();
    if(!reduced&&t<11)frame=requestAnimationFrame(paint);
  }
  paint(start);
  holder.replaceChildren(renderer.domElement,faces);
  const observer=new ResizeObserver(()=>{resize();draw()});
  observer.observe(holder);
  return ()=>{
    observer.disconnect();cancelAnimationFrame(frame);
    scene.traverse(x=>{x.geometry?.dispose();x.material?.map?.dispose();x.material?.dispose()});
    confetti.dispose();renderer.dispose();renderer.forceContextLoss();
  };
}
