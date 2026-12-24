const {WebSocketServer}=require('ws');
const A=2200,MAX=15,FOOD=1100,R=Math.random,rooms=[];
const wss=new WebSocketServer({port:process.env.PORT||8080,maxPayload:256});
const pellet=(r,x=R()*A*2-A,y=R()*A*2-A,v=1)=>r.food.push({x,y,v,c:R()*7|0});
function spawn(r,i,ws){
  let x,y,n=0;
  do{x=R()*A*1.6-A*.8;y=R()*A*1.6-A*.8}while(n++<50&&r.s.some(o=>o&&o.alive&&Math.hypot(o.x-x,o.y-y)<500));
  r.s[i]={i,x,y,a:R()*6.28,want:null,t:0,len:20,body:[],alive:true,safe:2,ws,hold:false};
}
function room(){
  let r=rooms.find(r=>r.s.some(s=>!s.ws));
  if(!r){r={s:[],food:[]};for(let i=0;i<MAX;i++)spawn(r,i);for(let i=0;i<FOOD;i++)pellet(r);rooms.push(r)}
  return r;
}
wss.on('connection',ws=>{
  const r=room(),i=r.s.findIndex(s=>!s.ws);spawn(r,i,ws);
  ws.on('error',()=>{});
  ws.on('message',m=>{try{const d=JSON.parse(m),s=r.s[i];if(s.ws===ws&&Number.isFinite(d.a)){s.want=d.a;s.hold=!!d.h}}catch(e){}});
  ws.on('close',()=>{if(r.s[i].ws===ws)spawn(r,i);if(!r.s.some(s=>s.ws))rooms.splice(rooms.indexOf(r),1)});
});
function die(r,s){
  s.alive=false;s.back=3;
  s.body.forEach((p,k)=>{if(k%3===0)pellet(r,p.x,p.y,3)});
}
function bot(r,s){
  const fx=s.x+Math.cos(s.a)*90,fy=s.y+Math.sin(s.a)*90;s.t--;
  if(Math.abs(fx)>A||Math.abs(fy)>A)s.want=Math.atan2(-s.y,-s.x);
  else if(r.s.some(o=>o!==s&&o.alive&&o.body.some(p=>Math.hypot(p.x-fx,p.y-fy)<45))){s.want=s.a+2;s.t=10}
  else if(s.t<=0){
    let m,d=1e9;for(const f of r.food){const q=Math.hypot(f.x-s.x,f.y-s.y);if(q<d){d=q;m=f}}
    s.want=m?Math.atan2(m.y-s.y,m.x-s.x):R()*6.28;s.t=8+R()*12;
  }
}
function tick(r,d){
  for(const s of r.s){
    if(!s.alive){if(!s.ws&&(s.back-=d)<=0)spawn(r,s.i);continue}
    if(!s.ws)bot(r,s);
    const want=s.want??s.a,diff=Math.atan2(Math.sin(want-s.a),Math.cos(want-s.a)),turn=(s.ws?4.5:2.8)*d;
    s.a+=Math.max(-turn,Math.min(turn,diff));s.safe-=d;
    const fast=s.hold&&s.len>22,v=fast?300:170;if(fast)s.len-=d*6;
    s.x+=Math.cos(s.a)*v*d;s.y+=Math.sin(s.a)*v*d;
    s.body.unshift({x:s.x,y:s.y});
    let total=0,k=1;
    for(;k<s.body.length&&total<s.len*7;k++)total+=Math.hypot(s.body[k].x-s.body[k-1].x,s.body[k].y-s.body[k-1].y);
    s.body.length=k;
    r.food=r.food.filter(f=>{if(Math.hypot(f.x-s.x,f.y-s.y)<26){s.len+=f.v;return false}return true});
    const hit=s.safe<=0&&r.s.find(o=>o!==s&&o.alive&&o.body.some(p=>Math.hypot(p.x-s.x,p.y-s.y)<18));
    if(Math.abs(s.x)>A||Math.abs(s.y)>A||hit){die(r,s);if(hit)hit.kills=(hit.kills||0)+1}
  }
  while(r.food.length<FOOD)pellet(r);
}
setInterval(()=>{
  for(const r of rooms){
    tick(r,.05);
    const s=r.s.map(o=>[Math.round(o.x),Math.round(o.y),+o.a.toFixed(2),o.len|0,o.alive?1:0]);
    for(const p of r.s){
      if(!p.ws||p.ws.readyState!==1)continue;
      const f=r.food.filter(f=>Math.abs(f.x-p.x)<1100&&Math.abs(f.y-p.y)<900).map(f=>[Math.round(f.x),Math.round(f.y),f.v,f.c]);
      p.ws.send(JSON.stringify({me:p.i,k:p.kills||0,s,f}));
    }
  }
},50);
