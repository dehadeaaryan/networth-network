'use strict';
// Positions are floor coordinates. The artwork, routes and server use the same footprints.
const Interiors=(()=>{
  const jail=17;
  const floors={
    [jail]:['#4b6474','Guard','bars','Bunk','bed','Bench','bench'],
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
      station(2,384,204-offset,104,40),{i:3,x:240,y:312,w:88,h:8,label:id===jail?'Gate':'Exit',kind:'exit'}];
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
  // Give the full width of the sprite clearance. The strip behind the
  // service counter belongs to the host, not a narrow walkable pocket.
  function obstacles(boxes){
    return boxes.map(b=>({
      left:b.x-b.w/2-10,right:b.x+b.w/2+10,
      top:b.i===0?0:b.y-b.h/2-9,bottom:b.y+b.h/2+9
    }));
  }
  function onFloor(x,y){
    return Number.isFinite(x)&&Number.isFinite(y)&&x>=16&&x<=464&&y>=76&&y<=304;
  }
  function valid(boxes,x,y){
    return onFloor(x,y)&&!obstacles(boxes).some(b=>x>b.left&&x<b.right&&y>b.top&&y<b.bottom);
  }
  // Test the entire segment, including diagonal shortcuts across corners.
  function clear(walls,from,x,y){
    if(!onFloor(x,y))return false;
    const dx=x-from.x,dy=y-from.y;
    for(const b of walls){
      if(Math.max(from.x,x)<=b.left||Math.min(from.x,x)>=b.right||
         Math.max(from.y,y)<=b.top||Math.min(from.y,y)>=b.bottom)continue;
      if(!dx||!dy)return false;
      const l=(b.left-from.x)/dx,r=(b.right-from.x)/dx,t=(b.top-from.y)/dy,u=(b.bottom-from.y)/dy;
      if(Math.max(0,Math.min(l,r),Math.min(t,u))<Math.min(1,Math.max(l,r),Math.max(t,u)))return false;
    }
    return true;
  }
  // Anchor the grid at the actual position. Rounding to a grid cell can
  // put a player who walked up to a counter inside its collision box.
  function route(boxes,from,target){
    const walls=obstacles(boxes);
    const queue=[{x:from.x,y:from.y,col:0,row:0}],seen=new Set([0]);
    let best=queue[0],score=Infinity;
    const directions=[[0,1],[0,-1],[1,0],[-1,0],[1,1],[-1,1],[1,-1],[-1,-1]];
    for(let n=0;n<queue.length;n++){
      const point=queue[n],d=Math.hypot(point.x-target.x,point.y-target.y);
      if(d<score){best=point;score=d;}
      if(d<3)break;
      for(const [dx,dy] of directions){
        const col=point.col+dx,row=point.row+dy,key=row*512+col;
        const x=from.x+4*col,y=from.y+4*row;
        if(seen.has(key)||!clear(walls,point,x,y))continue;
        seen.add(key);
        queue.push({x,y,col,row,parent:point});
      }
    }
    const path=[];
    for(let step=best;step.parent;step=step.parent)path.push(step);
    return path;
  }
  function create(canvas,id,activate){
    const boxes=layout(id),body={...entry,prevX:entry.x,prevY:entry.y};
    const walls=obstacles(boxes);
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
      if(clear(walls,body,body.x+dx,body.y+dy)){
        body.x+=dx;body.y+=dy;
      }else if(dx&&clear(walls,body,body.x+dx,body.y)){
        body.x+=dx;
      }else if(dy&&clear(walls,body,body.x,body.y+dy)){
        body.y+=dy;
      }else{
        path=[];goal=null;
      }
      if(goal&&!path.length){
        const arrived=goal;goal=null;
        if(near()===arrived)activate(arrived);
      }
    }
    return {body,near,move,go,boxes,stop(){path=[];goal=null;},
      draw(time,player,guests,alpha,night=false){paint(time,body,player,guests,near(),path[0],alpha,night);}};
  }
  return {jail,create,layout,offers,valid,entry,route,gap};
})();
if(typeof module!=='undefined')module.exports=Interiors;

// Wall, floor, trim and material. Paint the fixed set once per visit.
const roomFinishes={
  0:['#e59577','#f8e3be','#be6659','tile'],
  1:['#96b1ac','#637e78','#57716e','carpet'],
  2:['#6d8fa0','#506373','#435565','rubber'],
  3:['#c4d492','#e5cf98','#d8b880','tile'],
  5:['#c9a5a0','#bf8760','#b47a54','wood'],
  6:['#e8cd9a','#cb9965','#bf885d','wood'],
  7:['#925647','#966040','#804d38','wood'],
  8:['#b7dad7','#e4e9db','#c9ddcf','tile'],
  9:['#d5bc8c','#d8d2b6','#c6bfa1','marble'],
  10:['#cba687','#b68665','#a77857','wood'],
  11:['#91c6d8','#c2dbe0','#aaced0','tile'],
  12:['#dca873','#b6997c','#b29578','marble'],
  13:['#eeb1b2','#d2a984','#c79774','wood'],
  14:['#8caa8b','#a27350','#986446','wood'],
  15:['#deb972','#ca9761','#bd8957','wood'],
  16:['#98adbf','#778795','#687986','marble'],
  17:['#556675','#67737b','#627078','stone']
};
function roomBackdrop(id,boxes,night){
  const canvas=document.createElement('canvas');
  canvas.width=480;canvas.height=320;
  const ctx=canvas.getContext('2d');
  const [wall,floor,trim,material]=roomFinishes[id];
  const accent=boxes[0].accent,ink='#30282c',gold='#f6c779',ivory='#fff0d1';
  const cell=id===Interiors.jail;
  function r(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  function frame(x,y,w,h,edge,fill){
    r(x,y,w,h,edge);r(x+2,y+2,w-4,h-4,fill);
  }
  function rug(x,y,w,h,color){
    r(x+2,y+3,w,h,'#28182432');
    frame(x,y,w,h,ink,color);
    frame(x+4,y+4,w-8,h-8,'#ffdfa280',color);
    for(const dx of [9,w-14])for(const dy of [9,h-14])r(x+dx,y+dy,5,5,'#ffe7b8b0');
    for(let i=6;i<w-4;i+=5)r(x+i,y+h,2,2,'#f4dbad90');
  }
  r(0,0,480,320,floor);
  if(material==='wood'){
    for(let j=0;j<22;j++)for(let k=-1;k<7;k++){
      const x=k*78+(j%3)*26,y=64+j*12;
      r(x,y,78,12,(j+k)%2?floor:trim);
      r(x,y,78,1,'#4d261c44');r(x,y+1,78,1,'#ffe4ba33');r(x,y,1,12,'#40202044');
      r(x+7+(j*9+k*5)%26,y+5,19,1,'#642f191c');r(x+54,y+8,12,1,'#fff5d41c');
    }
  }else{
    const size=material==='tile'?16:24;
    for(let j=0;j<256/size;j++)for(let k=0;k<480/size;k++){
      const x=k*size,y=64+j*size;
      r(x,y,size,size,(k+j)%2?floor:trim);
      r(x,y,size,1,'#2a25351a');r(x,y,1,size,'#2a25351a');
      if(material==='marble')r(x-1,y-1,3,3,accent);
      if(material==='stone'||material==='rubber'||material==='carpet'){
        for(let n=0;n<5;n++)r(x+2+(j*9+n*7)%20,y+3+(k*3+n*9)%18,2,1,'#20233425');
      }
    }
  }
  if([1,5,6,7,9,10,13,14,15,16].includes(id)){
    const runner=[6,9,16].includes(id);
    rug(runner?199:174,144,runner?82:132,runner?145:103,accent);
    for(let n=0;n<5;n++){
      const w=4+n*5;
      for(const sign of [-1,1])r(240-w,197+sign*(16-n*4),2*w,4,'#ffdfa22b');
    }
    r(237,194,6,6,gold);
  }
  if(id===2||id===12){
    for(const b of boxes.slice(1,3)){
      frame(b.x-69,b.y-42,138,79,id===2?'#8ebec9':gold,'#34384b66');
      for(let n=0;n<13;n++)r(b.x-60+n*10,b.y+29,5,3,gold);
    }
  }
  if([0,3,8,11].includes(id)){
    for(const x of [14,458])r(x,66,8,243,accent);
    r(14,300,452,5,accent);
    for(let i=0;i<4;i++)r(8,76+i*63,464,1,'#ffffff20');
  }
  // Baseboards, wainscoting and a pair of recessed windows.
  r(0,0,480,67,wall);
  for(let y=0;y<64;y+=10)for(let x=-24;x<480;x+=24){
    const left=x+(y%20?12:0);
    r(left,y,23,9,(left+y)%3?'#ffffff0b':'#2c162314');
    if(cell){r(left,y,24,1,'#21313e77');r(left,y,1,10,'#21313e77');}
  }
  r(0,45,480,20,accent);
  for(let x=0;x<480;x+=12)r(x,46,2,18,'#2f1a2f38');
  r(0,44,480,2,'#fff5c681');r(0,62,480,6,ink);r(0,0,480,6,ink);
  for(let n=0;n<6;n++)r(0,68+n*3,480,3,'#231629'+['44','34','26','1c','11','09'][n]);
  for(const x of [26,374]){
    frame(x,11,80,44,ink,night||cell?'#304364':'#82c7dd');
    for(let i=0;i<10;i++){
      const h=7+((i+id)*13)%18;
      r(x+2+i*7,53-h,8,h,night||cell?'#1e2c47':'#629997');
      r(x+4+i*7,56-h,2,3,night||cell?gold:'#bfe4cf');
    }
    if(night||cell){r(x+55,16,7,7,ivory);r(x+53,15,6,6,'#304364');}
    else{
      r(x+11,19,19,3,'#f4fff3');r(x+15,17,11,2,'#f4fff3');
      for(let n=0;n<50;n++)r(x+Math.floor(n*.64),68+2*n,72,2,n<36?'#fff4b929':'#fff4b914');
    }
    r(x+39,11,3,42,ink);r(x,31,80,2,ink);
    r(x-3,54,86,4,cell?'#8998a2':ivory);
    if(cell)for(let n=7;n<78;n+=9)r(x+n,10,4,45,'#1a2635');
    else if([0,5,7,13].includes(id)){
      for(let i=0;i<8;i++){r(x+i*10,10,10,9,i%2?accent:ivory);r(x+i*10+1,19,8,2,i%2?accent:ivory);}
    }else for(let n=0;n<3;n++)r(x,11+4*n,80,2,accent);
  }
  // Framed trade-specific displays, flanking the host.
  for(const x of [136,288]){
    frame(x,13,56,38,ink,accent);
    const paper=[6,8,10,12,15,16].includes(id);
    if(cell){
      for(let i=0;i<4;i++)r(x+14+i*7,21,2,18,'#cad7dc');
      for(let i=0;i<22;i++)r(x+14+i,34-Math.floor(i/3),1,2,'#cad7dc');
    }else if([3,7,14].includes(id)){
      for(const y of [17,32]){
        r(x+3,y+12,50,2,gold);
        for(let k=0;k<6;k++){
          const sx=x+5+8*k,color=[gold,'#98c7b4','#e18266',ivory][(id+k+y)%4];
          r(sx,y+3,6,9,color);r(sx+2,y,2,4,color);r(sx+1,y+6,4,2,accent);
        }
      }
    }else if(paper){
      r(x+7,18,41,27,id===15?'#275446':ivory);
      const pen=id===15?ivory:accent;
      if(id===8){r(x+24,21,7,20,'#ce5642');r(x+17,28,21,7,'#ce5642');}
      else{
        r(x+11,21,29,3,pen);
        for(let k=0;k<4;k++)r(x+11,28+k*4,18+(k*5+id)%14,1,pen);
        r(x+37,35,5,6,'#d48349');
      }
    }else if(id===1||id===9){
      for(let k=0;k<7;k++){const h=5+(k*9+id)%20;r(x+5+k*7,44-h,5,h,k%2?gold:'#8fceb6');}
    }else{
      ctx.fillStyle=ivory;ctx.font='bold 11px monospace';ctx.textAlign='center';
      ctx.fillText(({0:'DINER',2:'GYM',5:'ROOMS',11:'WASH',13:'STYLE'})[id],x+28,36);
      r(x+9,21,38,2,gold);r(x+9,41,38,2,gold);
    }
  }
  for(const x of [0,472]){r(x,0,8,320,ink);r(x===0?8:470,68,2,245,'#22182550');}
  r(0,311,480,9,ink);
  if(cell){
    for(let n=8;n<475;n+=13){r(n,291,5,29,'#1f2d38');r(n,291,1,29,'#94aabc');}
    r(0,291,480,4,ink);r(194,294,92,26,'#445667');
  }else rug(196,292,88,28,accent);
  for(const x of [124,356]){
    r(x-1,0,2,23,ink);r(x-6,22,12,6,accent);r(x-10,27,20,4,ink);
    r(x-7,31,14,2,gold);r(x-3,33,6,3,ivory);
    for(let i=0;i<6;i++)r(x-8-i*3,36+6*i,16+i*6,6,'#ffe9a61c');
  }
  if(!cell)for(const x of [30,450]){
    r(x-10,87,24,5,'#3523294d');r(x-7,77,15,13,'#874932');r(x-9,75,19,5,'#ce7750');
    for(const [dx,dy,color] of [[-13,63,'#27604a'],[4,62,'#42714b'],[-5,54,'#669549'],[-8,67,'#87aa55']]){
      r(x+dx,dy,10,10,color);r(x+dx+3,dy-3,5,4,color);r(x+dx+2,dy+1,3,5,'#d8e98b66');
    }
  }
  return canvas;
}

function indoorRenderer(canvas,id,boxes){
  const cell=id===Interiors.jail,ctx=canvas.getContext('2d'),host=interiorHosts[cell?Town.station:id];
  let backdrop,darkOutside;
  const accent=boxes[0].accent,ink='#30282c',gold='#f6c779',cream='#fff0cb',wood='#a46745',dark='#664434';
  function rect(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);}
  function tag(x,y,text,active=false){
    ctx.font='bold 10px monospace';ctx.textAlign='center';
    const w=Math.ceil(ctx.measureText(text).width)+12;
    x=Math.max(w/2+3,Math.min(477-w/2,x));
    rect(x-w/2+1,y-10,w,16,'#21192544');
    rect(x-w/2,y-11,w,15,active?'#ffca71':ink);
    rect(x-w/2+2,y-11,w-4,1,active?cream:'#ffffff42');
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
    if(kind==='bench'){
      rect(-51,-28,102,42,ink);
      for(let row=0;row<5;row++){
        const top=-26+row*8;
        rect(-48,top,96,6,cell?'#849098':wood);
        rect(-48,top,96,1,cell?'#b0bdbe':'#efb479');
        for(const x of [-44,42])rect(x,top+2,2,2,ink);
      }
      for(const x of [-46,42])rect(x,-10,4,27,ink);
      rect(6,-10,22,15,cream);rect(8,-8,18,3,ink);
      for(const x of [9,17])for(const y of [-3,0,3])rect(x,y,7,1,dark);
    }else if(kind==='booth'){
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
      for(let sx=-69;sx<67;sx+=28){
        rect(sx,1,26,9,'#24132433');rect(sx+1,2,24,7,accent);rect(sx+10,3,6,2,cream);
      }
      screen(48);
      for(let n=0;n<3;n++){
        rect(-61+n*10,-12,7,10,kind==='bar'?'#94ba6f':cream);
        rect(-60+n*10,-16,4,4,accent);
      }
      rect(-12,-9,24,8,cream);rect(-9,-6,16,1,wood);
      if(id===0||id===7){
        rect(-27,-13,9,9,cream);rect(-26,-12,7,3,dark);rect(-19,-11,4,5,cream);
        rect(-24,-18,2,4,'#ffffffaa');rect(-22,-22,2,4,'#ffffffaa');
      }else if(id===9){
        for(let i=0;i<3;i++){rect(16,-9-i*3,14,3,'#447451');rect(21,-9-i*3,4,3,gold);}
      }else{
        rect(18,-13,10,10,ink);rect(19,-19,2,8,cream);rect(24,-17,2,6,'#f2b349');
      }
    }else if(kind==='books'||kind==='produce'||kind==='crates'){
      const goods=['#cd5143','#eda84c','#62885c','#f7db92','#397375'];
      for(let r=0;r<3;r++){
        rect(-49,-30+r*14,98,13,dark);
        for(let n=0;n<12;n++){
          const left=-47+n*8,top=-28+r*14,color=goods[(r+n+b.i)%5];
          if(kind==='produce'){
            rect(left,top+3,7,6,color);rect(left+1,top+2,5,8,color);
            rect(left+3,top,3,2,'#91c35f');rect(left+1,top+4,2,2,'#fff9cfaa');
          }else if(kind==='crates'){
            if(n%3)continue;
            rect(left,top,22,11,'#d09655');rect(left+9,top,4,11,'#f8cf88');
            rect(left+2,top+3,6,5,cream);
          }else{
            const dy=(n+r)%3;
            rect(left,top+dy,6,10-dy,color);rect(left,top+dy+1,6,1,cream);rect(left,top+8,6,1,ink);
          }
        }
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
      if(cell||id===5){
        rect(-17,-23,65,34,cell?'#60768b':accent);
        for(let n=0;n<5;n++)rect(-15+n*13,-23,3,34,'#ffffff28');
        rect(-15,-23,7,34,'#f0ddc6');rect(-48,-20,24,2,'#fffaeb');
        for(const end of [-51,46])rect(end,-28,5,45,cell?'#353e48':dark);
      }
    }else if(kind==='vault'){
      rect(-50,-29,100,45,ink);rect(-47,-26,94,39,'#677880');
      for(const side of [-41,30])for(let k=0;k<3;k++){
        rect(side,-23+12*k,12,9,'#344550');rect(side+4,-20+12*k,5,2,gold);
      }
      rect(-22,-25,44,36,ink);rect(-20,-23,40,32,'#94a7a5');
      rect(-12,-14,24,15,'#395258');rect(-8,-18,16,23,'#395258');
      rect(-2,-19,4,25,gold);rect(-13,-9,26,4,gold);rect(-3,-10,6,6,cream);
    }else if(kind==='washer'){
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
      if(kind==='bars'){
        rect(l,-25,w,39,ink);
        for(let x=l+4;x<w/2;x+=10){rect(x,-24,4,36,'#72818e');rect(x,-24,1,36,'#a9bac3');}
        rect(l,-22,w,3,'#738594');rect(l,5,w,3,'#738594');
        rect(6,-11,14,12,gold);rect(11,-8,4,6,ink);
      }else{
        rect(-48,-32,96,46,'#b0dbde');
        for(let x=-46;x<48;x+=12)rect(x,-32,3,46,'#77949a');
        rect(-50,-33,100,4,ink);rect(-36,-26,22,30,cream);rect(-36,-2,22,2,accent);
        rect(21,-29,3,10,ink);rect(15,-20,15,4,ink);
        for(let i=0;i<4;i++)rect(15+i*4,-12+i%2*5,2,9,cream);
      }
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
  return (time,body,p,guests,near,target,alpha,night)=>{
    if(!backdrop||darkOutside!==night){
      backdrop=roomBackdrop(id,boxes,night);
      darkOutside=night;
    }
    ctx.drawImage(backdrop,0,0);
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
    for(const b of boxes){
      const labelY=b.i===0?33:b.i===3?311:b.y-41;
      const overlaps=[body,...guests].some(a=>Math.abs(a.x-b.x)<50&&a.y>labelY-10&&a.y<labelY+42);
      tag(b.x,overlaps&&b.i!==3?labelY-36:labelY,b.label,b===near);
    }
  };
}
