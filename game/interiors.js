'use strict';
// Positions are floor coordinates. The artwork, routes and server use the same footprints.
const Interiors=(()=>{
  const floors={
    0:['#9d4a40','Counter','desk','Order food','booth','Order food','booth'],
    1:['#416659','Recruitment','desk','Office','computer','Records','books'],
    2:['#366181','Coach','desk','Weights','weights','Cardio','treadmill'],
    3:['#548040','Work','desk','Groceries','produce','Groceries','produce'],
    5:['#935569','Leasing','desk','Your room','bed','Shower','shower'],
    6:['#895836','Council','desk','Testimony','lectern','Council','bench'],
    7:['#934832','Bar','bar','Regulars','booth','Scuffle','pool'],
    8:['#237873','Reception','desk','Checkup','bed','Checkup','medical'],
    9:['#39695e','Teller','desk','Stock market','computer','Accounts','vault'],
    10:['#855735','Editor','desk','Headlines','books','Invoices','computer'],
    11:['#347691','Attendant','desk','Wash','washer','Regulars','bench'],
    12:['#896038','Bookings','desk','Sorting','crates','Bookings','computer'],
    13:['#985472','Tailor','desk','Tops','shirts','Bottoms','pants'],
    14:['#576837','Librarian','desk','Records','books','Study','computer'],
    15:['#94632b','Teacher','lectern','Class','school','Tuition','school'],
    16:['#395783','Front desk','desk','Records','computer','Surrender','bars']
  };
  const entry={x:240,y:272};
  function layout(id){
    const [accent,...items]=floors[id];
    const offset=[1,2,3,9,10,12,14].includes(id)?32:0;
    const station=(i,x,y,w,h)=>({i,x,y,w,h,label:items[i*2],kind:items[i*2+1],accent});
    return [station(0,240,112,148,26),station(1,96,196+offset,104,40),
      station(2,384,204-offset,104,40),{i:3,x:240,y:312,w:88,h:8,label:'Exit',kind:'exit'}];
  }
  function offers(id,i,k){
    if(k===99||i===0)return true;
    switch(id){
      case 0:return k>=6;
      case 1:return i===1?[3,4,6].includes(k):[1,2,5,7].includes(k);
      case 2:return i===1?k!==1:k===1;
      case 3:return k>=2;
      case 5:return i===1?[Town.leaseActions.sleep,Town.leaseActions.alarm].includes(k):k===Town.leaseActions.shower;
      case 6:return i===1?k===2:k===0;
      case 7:return k===i-1;
      case 9:return i===1?[2,3,4].includes(k):![2,3].includes(k);
      case 10:return k===i-1;
      case 11:return i===1?k===0:k>0;
      case 12:return i===1?k===1:k!==1;
      case 13:return Boolean(Town.outfits[Town.clothingStock[k]].bottom)===(i===2);
      case 15:return k===i-1;
      case 16:return k===i-1;
      default:return true;
    }
  }
  function gap(a,b){
    return Math.hypot(Math.max(0,Math.abs(a.x-b.x)-b.w/2),Math.max(0,Math.abs(a.y-b.y)-b.h/2));
  }
  function valid(boxes,x,y){
    return Number.isFinite(x)&&Number.isFinite(y)&&x>=16&&x<=464&&y>=76&&y<=304&&
      !boxes.some(b=>gap({x,y},b)<9)&&Math.hypot(x-240,y-84)>14;
  }
  // Flood the floor on a four-pixel grid. Taps on furniture stop in the aisle.
  function route(boxes,from,target){
    const queue=[{x:Math.round(from.x/4)*4,y:Math.round(from.y/4)*4}],seen=new Set();
    let best=queue[0],score=Infinity;
    for(let n=0;n<queue.length;n++){
      const point=queue[n],d=Math.hypot(point.x-target.x,point.y-target.y);
      if(d<score){best=point;score=d;}
      if(d<3)break;
      for(const [dx,dy] of [[0,4],[0,-4],[4,0],[-4,0],[4,4],[-4,4],[4,-4],[-4,-4]]){
        const x=point.x+dx,y=point.y+dy,key=y*512+x;
        if(seen.has(key))continue;
        seen.add(key);
        if(valid(boxes,x,y)&&valid(boxes,x-dx/2,y-dy/2))queue.push({x,y,parent:point});
      }
    }
    const path=[];
    for(let step=best;step.parent;step=step.parent)path.push(step);
    return path;
  }
  function create(canvas,id,activate){
    const boxes=layout(id),body={...entry,prevX:entry.x,prevY:entry.y};
    let path=[],goal=null;
    const paint=indoorRenderer(canvas,id,boxes);
    function near(){return boxes.find(b=>gap(body,b)<=32);}
    function go(box){
      goal=box;
      path=route(boxes,body,{x:box.x,y:box.kind==='exit'?292:box.y+box.h/2+16});
    }
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      canvas.focus({preventScroll:true});
      const rect=canvas.getBoundingClientRect();
      const point={x:480*(e.clientX-rect.left)/rect.width,y:320*(e.clientY-rect.top)/rect.height};
      const box=boxes.find(b=>Math.abs(point.x-b.x)<=b.w/2+5&&point.y>=b.y-b.h/2-48&&point.y<=b.y+b.h/2+6);
      if(box)go(box);
      else{goal=null;path=route(boxes,body,point);}
    };
    function move(dx,dy,speed){
      body.prevX=body.x;body.prevY=body.y;
      if(dx||dy){
        goal=null;path=[];
        const scale=speed/Math.hypot(dx,dy);
        dx*=scale;dy*=scale;
      }else if(path.length){
        const next=path.at(-1);
        dx=next.x-body.x;dy=next.y-body.y;
        const d=Math.hypot(dx,dy);
        if(d<=speed)path.pop();
        else{dx*=speed/d;dy*=speed/d;}
      }
      if(valid(boxes,body.x+dx,body.y+dy)){body.x+=dx;body.y+=dy;}
      else{
        if(valid(boxes,body.x+dx,body.y))body.x+=dx;
        if(valid(boxes,body.x,body.y+dy))body.y+=dy;
      }
      if(goal&&!path.length){
        const arrived=goal;goal=null;
        if(near()===arrived)activate(arrived);
      }
    }
    return {body,near,move,go,boxes,stop(){path=[];goal=null;},
      draw(time,player,guests,alpha){paint(time,body,player,guests,near(),path[0],alpha);}};
  }
  return {create,layout,offers,valid,entry,route,gap};
})();
if(typeof module!=='undefined')module.exports=Interiors;

function indoorRenderer(canvas,id,boxes){
  const ctx=canvas.getContext('2d'),host=interiorHosts[id];
  const wall=document.createElement('canvas');
  wall.width=480;wall.height=250;
  drawInterior(wall,id);
  const accent=boxes[0].accent,ink='#30282c',cream='#fff0cb',wood='#a46745',dark='#664434';
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);}
  function tag(x,y,text,active=false){
    ctx.font='bold 10px monospace';ctx.textAlign='center';
    const w=Math.ceil(ctx.measureText(text).width)+12;
    x=Math.max(w/2+3,Math.min(477-w/2,x));
    rect(x-w/2,y-11,w,15,active?'#ffca71':ink);
    ctx.fillStyle=active?ink:cream;ctx.fillText(text,Math.round(x),Math.round(y));
  }
  function furniture(b){
    const {x,y,w,h,kind}=b;
    ctx.save();ctx.translate(x,y);
    const l=-w/2,t=-h/2;
    rect(l+3,t+6,w,h,'#24152844');
    rect(l,t-8,w,h+8,ink);rect(l+2,t-6,w-4,h+4,accent);
    rect(l+2,t-7,w-4,h-7,wood);rect(l+2,t-7,w-4,3,'#f4c483');
    rect(l+3,h/2-12,w-6,2,'#fff2c066');
    const screen=x=>{
      rect(x-2,-9,4,10,ink);rect(x-13,-24,26,17,ink);
      rect(x-11,-22,22,13,'#72b6b1');rect(x-8,-19,9,2,cream);rect(x-8,-15,15,1,cream);
      rect(x-10,1,21,4,'#e8dabf');
    };
    if(kind==='booth'||kind==='bench'){
      for(const side of [-1,1]){
        rect(side*41-10,-29,20,46,ink);rect(side*41-8,-27,16,41,'#b74839');
        rect(side*41-7,-26,14,3,'#ffae74');rect(side*41-7,1,14,3,'#732f30');
      }
      rect(-31,-25,62,39,dark);rect(-29,-25,58,35,cream);
      for(const sx of [-16,16]){
        rect(sx-7,-13,14,11,'#d68952');rect(sx-5,-12,10,8,'#fff9ea');
        rect(sx-3,-10,6,4,'#e3a035');
      }
    }else if(kind==='desk'||kind==='bar'){
      screen(48);
      for(let n=0;n<3;n++){
        rect(-61+n*10,-12,7,10,kind==='bar'?'#94ba6f':cream);
        rect(-60+n*10,-16,4,4,accent);
      }
      rect(-12,-7,24,8,cream);rect(-9,-4,16,1,wood);
    }else if(kind==='books'||kind==='produce'||kind==='crates'){
      const goods=['#cd5143','#eda84c','#62885c','#f7db92','#397375'];
      for(let r=0;r<3;r++){
        rect(-49,-30+r*14,98,13,dark);
        for(let n=0;n<12;n++)rect(-47+n*8,-28+r*14,kind==='books'?5:7,10,kind==='crates'?wood:goods[(r+n)%5]);
      }
    }else if(kind==='computer'||kind==='school'){
      for(const n of [-25,25]){
        if(kind==='computer')screen(n);
        else{rect(n-14,-15,28,14,cream);rect(n,-15,1,14,wood);}
        rect(n-10,8,20,10,dark);
      }
    }else if(kind==='bed'||kind==='medical'){
      rect(-50,-24,100,36,'#f7ecd5');rect(-45,-19,20,26,'#cfdbd6');
      rect(-18,-23,67,34,'#76a8a5');rect(-18,-23,8,34,'#b4e4dd');
      if(id===8){rect(7,-9,18,6,cream);rect(13,-15,6,18,cream);}
    }else if(kind==='washer'||kind==='vault'){
      for(const n of [-32,0,32]){
        rect(n-15,-25,30,40,'#c8d6cc');rect(n-11,-14,22,22,ink);
        rect(n-8,-11,16,16,'#558395');rect(n-10,-21,8,3,accent);
      }
    }else if(kind==='shirts'||kind==='pants'){
      rect(-48,-31,96,4,ink);
      for(let n=0;n<5;n++){
        const sx=n*19-38,color=['#f8d48f','#bc544b','#527694','#e99d86','#345752'][n];
        rect(sx,-28,2,8,ink);rect(sx-7,-21,15,28,color);
        if(kind==='shirts')rect(sx-9,-20,19,9,color);
        else rect(sx-1,-10,3,17,ink);
      }
    }else if(kind==='weights'||kind==='treadmill'){
      rect(-47,-21,94,33,'#444857');
      for(const n of [-24,24]){
        rect(n-18,-6,36,4,cream);
        for(const side of [-1,1])rect(n+side*12-4,-16,8,24,'#171f2c');
        if(kind==='treadmill'){rect(n-10,-19,20,32,'#76828c');rect(n-12,-27,24,8,ink);}
      }
    }else if(kind==='pool'){
      rect(-45,-23,90,32,'#388469');
      for(let n=0;n<6;n++)rect(-29+n*10,-15+n%3*7,5,5,n%2?cream:'#f4ae4f');
    }else if(kind==='shower'||kind==='bars'){
      rect(-48,-32,96,46,kind==='bars'?ink:'#b0dbde');
      for(let x=-46;x<48;x+=12)rect(x,-32,4,46,'#77949a');
    }else{
      rect(-30,-22,60,33,dark);rect(-25,-19,50,22,wood);rect(-15,-16,30,14,cream);
    }
    ctx.restore();
  }
  function person(x,y,shirt,pants,skin,stride,name){
    x=Math.round(x);y=Math.round(y);
    rect(x-9,y-2,19,4,'#29192744');
    for(const d of [-1,1]){
      rect(x+d*4-2,y-10,5,10+d*stride,pants);
      rect(x+d*4-2,y-2+d*stride,6,3,ink);
      rect(x+d*8-2,y-19,4,9-d*stride,skin);
    }
    rect(x-7,y-22,15,13,ink);rect(x-6,y-21,13,11,shirt);
    rect(x-5,y-20,3,10,'#ffffff33');rect(x-6,y-32,13,12,skin);
    rect(x-7,y-34,15,5,ink);rect(x-7,y-31,3,6,ink);
    for(const d of [-3,3])rect(x+d,y-26,2,2,ink);
    if(name)tag(x,y-39,name);
  }
  return (time,body,p,guests,near,target,alpha)=>{
    const tiled=[0,3,8,11].includes(id);
    for(let y=64;y<320;y+=16)for(let x=0;x<480;x+=16){
      const odd=(x+y)%32===0;
      rect(x,y,16,16,tiled?(odd?'#edcca1':'#cb986e'):(odd?'#b58055':'#bf8b60'));
      if(!tiled)rect(x,y,16,1,'#6f422d44');
    }
    ctx.drawImage(wall,0,0,480,100,0,0,480,64);
    rect(0,62,480,6,dark);rect(0,68,480,5,'#45212733');
    for(const x of [0,472])rect(x,0,8,320,ink);
    rect(0,311,480,9,ink);rect(196,293,88,27,accent);rect(198,294,84,2,cream);
    for(const x of [31,449]){
      rect(x-7,80,15,15,'#9c4f38');rect(x-12,68,25,13,'#376147');
      rect(x-6,58,13,18,'#6e944e');rect(x+4,63,9,9,'#92ac53');
    }
    if(target)rect(target.x-3,target.y-2,7,4,cream);
    const layers=boxes.slice(0,3).map(b=>({y:b.y+b.h/2,draw:()=>furniture(b)}));
    layers.push({y:84,draw:()=>person(240,84,host.color,ink,host.skin,0,'')});
    for(const a of [...guests,body]){
      const local=a===body,look=local?p:a;
      const f=local?alpha:Math.min(1,(performance.now()-a.received)/65);
      const x=a.prevX+(a.x-a.prevX)*f,y=a.prevY+(a.y-a.prevY)*f;
      const moving=f<1&&(a.x!==a.prevX||a.y!==a.prevY);
      layers.push({y,draw:()=>{
        const skin='#e7ae83';
        person(x,y,Town.outfits[Town.outfitId(look)]?.style||skin,Town.outfits[Town.bottomId(look)]?.style||skin,
          skin,moving?Math.round(2*Math.sin(time/85)):0,local?'':a.username);
        if(local){rect(x-4,y-42,9,3,'#ffdb62');rect(x-2,y-39,5,2,'#ffdb62');}
      }});
    }
    layers.sort((a,b)=>a.y-b.y).forEach(layer=>layer.draw());
    for(const b of boxes)tag(b.x,b.i===0?39:b.i===3?311:b.y-41,b.label,b===near);
  };
}
