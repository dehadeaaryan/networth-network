'use strict';
const stillView=matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active), (prefers-contrast: more)');
function fatigueStrength(energy){
  return energy>0&&energy<10&&!stillView.matches?(10-energy)/9:0;
}
// The same sampling function maps pointer positions back to the undistorted street.
function fatigueSourceX(x,y,width,height,time,strength){
  if(!strength)return x;
  const phase=time/580;
  const wave=.65*Math.sin(phase)+.35*Math.sin(y/height*7+phase*1.6);
  const margin=Math.min(width,height)*(.012+.032*strength);
  return margin+x*(1-2*margin/width)+wave*margin;
}
let fatigueBuffer;
function drawFatigue(canvas,ctx,time,strength){
  if(!strength)return;
  const {width,height}=canvas;
  fatigueBuffer??=document.createElement('canvas');
  if(fatigueBuffer.width!==width)fatigueBuffer.width=width;
  if(fatigueBuffer.height!==height)fatigueBuffer.height=height;
  fatigueBuffer.getContext('2d').drawImage(canvas,0,0);
  const strip=Math.max(1,Math.ceil(height/180));
  const sampleWidth=width-2*Math.min(width,height)*(.012+.032*strength);
  for(let y=0;y<height;y+=strip){
    const left=fatigueSourceX(0,y,width,height,time,strength);
    const h=Math.min(strip,height-y);
    ctx.drawImage(fatigueBuffer,left,y,sampleWidth,h,0,y,width,h);
  }
}
// Tiny shared glyphs for the wheel and the reactions above residents.
const emoteArt={
  Wave:['#ffd18b','001010100','101010101','101010101','011111101','001111111','101111111','011111110','001111110','000111100'],
  Dance:['#8febe2','000111111','000111111','000100001','000100001','000100111','011101111','111100110','111000000','010000000'],
  Laugh:['#ffcf57','001111100','011111110','110111011','101010101','111111111','100000001','010000010','011000110','001111100'],
  Heart:['#ff8295','000000000','011101110','111111111','111111111','111111111','011111110','001111100','000111000','000010000'],
  Cheer:['#ffe489','000010000','000111000','000111000','111111111','011111110','001111100','001111100','011101110','010000010'],
  Shrug:['#c9b5ff','001111100','011000110','011000110','000001100','000111000','000110000','000000000','000110000','000110000'],
  Clap:['#ffbb78','010010010','001000100','000010000','001001000','011001100','111001110','111111111','011111110','001101100'],
  Cry:['#89cffa','000010000','000111000','000111000','001111100','011111110','010111110','010111110','011111110','001111100']
};
function drawEmoteIcon(ctx,name,x,y){
  const [color,...rows]=emoteArt[name];
  ctx.fillStyle=color;
  rows.forEach((row,j)=>{
    for(let i=0;i<row.length;i++)if(row[i]==='1')ctx.fillRect(x+i,y+j,1,1);
  });
}
function actorMoving(actor,fraction){
  // Repeated network frames retain the last segment even after it ends.
  if(Number.isFinite(actor.received)&&fraction>=1)return false;
  return actor.x!==actor.prevX||actor.y!==actor.prevY;
}
function emotePose(actor,tick){
  const action=actor.emote;
  if(!action||tick<action.start||tick>=action.end)return null;
  const name=action.name;
  const phase=stillView.matches ? .75 : Math.sin((tick-action.start)*.42);
  const bounce=Math.abs(phase);
  const hands={
    Wave:[[-7,7],[10+phase*3,-9]],
    Dance:[[-10,-4+phase*7],[10,-4-phase*7]],
    Laugh:[[-3,2],[4,2]],
    Heart:[[-1,1],[1,1]],
    Cheer:[[-9,-10+bounce*4],[9,-10+bounce*4]],
    Shrug:[[-12,-2+bounce*4],[12,-2+bounce*4]],
    Clap:[[-1-bounce*6,1],[1+bounce*6,1]],
    Cry:[[-3,-5],[3,-5]]
  };
  return {name,hands:hands[name],stride:name==='Dance'?Math.round(phase*3):0,
    lift:Math.round(bounce*({Dance:3,Cheer:4,Laugh:2,Shrug:1}[name]||0)),
    sway:name==='Dance'?Math.round(phase*3):0};
}
function renderer(canvas,minimap){
  // Leave room for crowns and shadows that extend past the central block.
  const margin=canvas.id==='street'?36:0;
  const bg=document.createElement('canvas');
  bg.width=760+2*margin;bg.height=400+2*margin;
  let c=bg.getContext('2d');
  if(margin)c.translate(margin,margin);
  // Draw the local sprite once, then stamp its alpha mask behind it.
  const sprite=document.createElement('canvas'),mask=document.createElement('canvas');
  sprite.width=sprite.height=mask.width=mask.height=56;
  const body=sprite.getContext('2d'),silhouette=mask.getContext('2d');
  function outlinePlayer(x,y){
    silhouette.globalCompositeOperation='copy';
    silhouette.drawImage(sprite,0,0);
    silhouette.globalCompositeOperation='source-in';
    for(const [radius,color] of [[3,'#562a18'],[2,'#ff841f']]){
      silhouette.fillStyle=color;
      silhouette.fillRect(0,0,56,56);
      const diagonal=radius-1;
      for(const [dx,dy] of [[0,radius],[0,-radius],[radius,0],[-radius,0],
        [diagonal,diagonal],[diagonal,-diagonal],[-diagonal,diagonal],[-diagonal,-diagonal]]){
        c.drawImage(mask,x-28+dx,y-40+dy);
      }
    }
    c.drawImage(sprite,x-28,y-40);
  }
  // Composite at pixel-art resolution so overlapping lobes fade as one silhouette.
  const mist=document.createElement('canvas');
  mist.width=96;mist.height=28;
  const gas=mist.getContext('2d');
  const lobes=[[10,17,7,5],[20,14,10,8],[32,11,9,8],[45,14,14,11],
    [58,10,10,8],[71,15,11,8],[83,16,8,6],[63,19,11,6],
    [36,19,13,6],[24,19,8,5],[49,18,10,7]];
  function drawCloud(cloud,elapsed){
    const t=stillView.matches?0:Math.max(0,Math.floor(elapsed/100));
    gas.clearRect(0,0,96,28);
    function puff(x,y,w,h,color){
      gas.fillStyle=color;
      for(let dy=-h;dy<=h;dy++){
        const half=Math.round(w*Math.sqrt(1-(dy/(h+.3))**2));
        gas.fillRect(x-half,y+dy,2*half+1,1);
      }
    }
    const billows=lobes.map(([x,y,w,h],i)=>[x,y+Math.round(Math.sin(t*.38+i*2)),w,h]);
    for(const [pad,color] of [[1,'#355722'],[0,'#629834']]){
      for(const [x,y,w,h] of billows)puff(x,y,w+pad,h+pad,color);
    }
    for(const [x,y,w,h] of billows){
      puff(x,y-1,w-1,h-1,'#8fc943');
      puff(x-1,y-2,w-2,h-2,'#afe052');
      puff(x-2,y-h+2,Math.max(2,w-5),1,'#d9f586');
    }
    for(const [x,y,w,h] of [[18,17,6,3],[43,12,9,5],[55,18,6,4],[76,15,5,3]]){
      puff(x,y,w,h,'#85bd39');
      puff(x+1,y+1,w-1,h-1,'#afe052');
    }
    const scale=stillView.matches?1:.27+.73*smoothStep(elapsed/350);
    const w=Math.floor(canvas.width*1.1/3*scale);
    const h=Math.floor(Math.min(w*28/96,canvas.height*.176));
    const view=c.getTransform();
    const x=cloud.x*view.a+view.e,y=(cloud.y-12)*view.d+view.f;
    c.save();
    c.resetTransform();
    c.imageSmoothingEnabled=false;
    c.globalAlpha=1-smoothStep((elapsed-1000)/2000);
    c.drawImage(mist,Math.round(x-w/2),Math.round(y-h/2),w,h);
    c.restore();
  }
  const signs=[],scenery=[],footprints=[];
  // Cache silhouettes once. Only replay a foreground layer when a moving
  // character overlaps it, keeping the full-town background inexpensive.
  function layer(left,top,width,height,y,paint){
    if(canvas.id!=='street')return paint();
    const parent=c,image=document.createElement('canvas');
    image.width=width;image.height=height;
    c=image.getContext('2d');
    c.translate(-left,-top);
    const first=signs.length;
    paint();
    c=parent;
    c.drawImage(image,left,top);
    scenery.push({left,top,right:left+width,y,image,labels:signs.slice(first)});
  }
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function label(str,x,y,size,color){
    c.fillStyle=color;c.font='bold '+size+'px monospace';c.textAlign='center';c.fillText(str,x,y);
  }
  // All road passes share centerlines so curbs join cleanly at forks.
  const avenue=Town.avenue;
  const lamps=[],windows=[];
  let seed=837;
  function rand(n){seed=(1664525*seed+1013904223)>>>0;return Math.floor(seed/4294967296*n);}
  function oval(x,y,w,h,color){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill();
  }
  function polygon(points,color){
    c.fillStyle=color;c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    c.closePath();c.fill();
  }
  const roadPath=typeof Path2D==='function'?new Path2D():null;
  function streets(left,top,right,bottom){
    rect(left,top,right-left,bottom-top,'#98b377');
    for(let i=0;i<(right-left)*(bottom-top)/180;i++){
      const x=left+rand(right-left),y=top+rand(bottom-top);
      rect(x,y,3+rand(7),2,rand(2)?'#a7bf80':'#8da970');
      if(i%6===0)rect(x+2,y-1,2,2,'#e6d88b');
    }
    const main=[];
    for(let x=left-40;x<=right+40;x+=8)main.push([x,avenue(x)]);
    const roads=[main,...Town.sideRoads];
    function trace(ctx,path){
      ctx.moveTo(...path[0]);
      for(let i=1;i<path.length-1;i++){
        const [x,y]=path[i],next=path[i+1];
        ctx.quadraticCurveTo(x,y,(x+next[0])/2,(y+next[1])/2);
      }
      ctx.lineTo(...path.at(-1));
    }
    if(roadPath)roads.forEach(path=>trace(roadPath,path));
    function stroke(path,width,color){
      c.lineWidth=width;c.strokeStyle=color;c.beginPath();trace(c,path);c.stroke();
    }
    c.save();c.lineJoin='round';c.lineCap='round';
    for(const [width,color] of [[76,'#829463'],[73,'#decaa6'],[49,'#aba38b'],[46,'#f8dfb6'],[43,'#525e65'],[39,'#657077']]){
      roads.forEach((path,i)=>stroke(path,i===0&&width>70?width+27:width,color));
    }
    c.setLineDash([17,20]);c.lineCap='butt';
    roads.forEach(path=>stroke(path,2,'#f2ca78'));
    c.restore();
    for(const x of [-353,-49,801,1116])rect(x-19,avenue(x)-17,38,34,'#657077');
    for(const x of [88,362,615,930]){
      const y=avenue(x);
      // Keep lane paint out of the zebra stripes.
      rect(x-19,y-4,38,8,'#657077');
      for(let j=-18;j<21;j+=7)rect(x-10,y+j,20,4,'#f4e6c8');
      for(const d of [-1,1])rect(x-10,y+23*d-2,20,4,'#efb85d');
    }
    for(let x=left+13;x<right;x+=23){
      const y=avenue(x);
      if([-353,-49,801,1116].some(v=>Math.abs(v-x)<37))continue;
      for(const d of [-1,1])rect(x,y+34*d-9,1,18,'#cdb998');
      if(x%3===0)rect(x,y+16,9,3,'#566068');
    }
  }
  function drawSleeper(x,y,t,time,shirt,pants,skin,ink,bottom){
    // Reverse the same joint poses to sit back up and pack away the quilt.
    const phase=Math.min(t,(1-t)*1.8);
    const sit=smoothStep(phase/.14),lie=smoothStep((phase-.18)/.17);
    const pull=smoothStep((phase-.15)/.23);
    const hip=x-Math.round(2*sit),base=y-8+Math.round(5*sit);
    const shoulder=hip-Math.round(4*lie),neck=base-7+Math.round(6*lie);
    const head=shoulder-Math.round(6*lie),face=neck-6+Math.round(5*lie);
    function limb(ax,ay,bx,by,size,color){
      const steps=Math.max(1,Math.abs(ax-bx),Math.abs(ay-by));
      for(let i=0;i<=steps;i++){
        const l=Math.round(ax+(bx-ax)*i/steps)-Math.floor(size/2);
        const top=Math.round(ay+(by-ay)*i/steps)-Math.floor(size/2);
        rect(l,top,size,size,color);
      }
    }
    oval(x,y+2,9+11*sit,2+2*sit,'#15232955');
    if(sit>.6){
      const w=Math.round(8*smoothStep((sit-.6)/.4));
      rect(x-12-w,y-7,2*w,11,'#685052');
      rect(x-12-w,y-9,2*w,12,'#dec8ac');
      if(w>1)rect(x-11-w,y-10,2*w-2,10,'#fff4d8');
    }
    for(const d of [-1,1]){
      const knee=x+Math.round(d*3*(1-sit)+6*sit),ky=y-5+Math.round(sit*(d*2-4+5*lie));
      const toe=x+Math.round(d*3*(1-sit)+13*sit),ty=y-1+Math.round((d*2-1)*sit);
      for(const [size,color] of [[5,ink],[3,pants]]){
        limb(hip,base,knee,ky,size,color);
        limb(knee,ky,toe,ty,size,color);
      }
      rect(toe-2,ty-1,5,3,bottom==='none'?skin:ink);
    }
    limb(hip,base,shoulder,neck,11,ink);
    limb(hip,base,shoulder,neck,9,shirt);
    if(bottom==='none'&&lie<.6)rect(hip-5,base-1,11,4,'#fff6db');
    rect(head-5,face-5,11,11,ink);rect(head-4,face-4,9,9,skin);
    rect(head-4,face-5,9,3,'#53413a');rect(head-3,face-6,7,1,'#77594a');
    for(const d of [-2,2]){
      if(lie>.9)rect(head+d-1,face+1,3,1,ink);
      else rect(head+d,face,1,2,ink);
    }
    // Both fists grip the binding. The far edge stays on the ground at the toes.
    const edge=x+7-Math.round(14*pull),grip=y-8+Math.round(2*lie);
    if(sit>.55){
      const breathe=stillView.matches?0:Math.round(lie*Math.sin(time/310));
      for(let dx=edge;dx<=x+17;dx++){
        const i=dx-edge,seam=i%6===5;
        const top=y-10+(dx<x+3?breathe:0)+Math.max(0,dx-x-13)+(seam?1:0);
        const hem=y+4+(seam?0:1);
        rect(dx,top-1,1,hem-top+2,'#632c34');
        rect(dx,top,1,hem-top,seam?'#94313b':'#c03e41');
        for(let row=0;row<2;row++){
          rect(dx,top+row*5,1,4,seam?'#9e3440':(Math.floor(i/6)+row)%2?'#ef6951':'#d94a42');
          if(i%6<4)rect(dx,top+row*5,1,1,'#ff9870');
        }
        if(i<4)rect(dx,top,1,hem-top,i===3?'#e4be90':'#fff1cf');
      }
    }
    for(const d of [-1,1]){
      const reach=smoothStep(phase/.10);
      const ax=shoulder+Math.round(d*4*(1-lie)),ay=neck+1;
      const hx=Math.round(ax+(edge+1-ax)*reach),hy=Math.round(ay+6+(grip+d*3-ay-6)*reach);
      if(pull<.93){
        limb(ax,ay,hx,hy,4,ink);limb(ax,ay,hx,hy,2,shirt);
      }
      rect(hx-2,hy-2,5,5,ink);rect(hx-1,hy-1,3,3,skin);
      rect(hx-1,hy-1,2,1,'#ffdbb1');
    }
    if(lie>.95){
      const drift=stillView.matches?3:Math.floor(time/90)%9;
      label('z',x-13,y-16-drift,8,'#fff5d9');
      label('Z',x-7,y-23-drift,10,'#fff5d9');
    }
  }
  function lamp(x,y){
    footprints.push([x-6,y-4,x+6,y+3]);
    lamps.push({x,y,lamp:true});
    oval(x+4,y,8,2,'#3b454641');
    if(canvas.id!=='street')drawLamp(x,y);
  }
  function drawLamp(x,y){
    rect(x-3,y-4,7,5,'#344543');rect(x-1,y-27,3,24,'#344543');
    rect(x-4,y-34,9,9,'#354543');rect(x-3,y-33,7,6,'#ffe4a0');rect(x-5,y-36,11,3,'#344543');rect(x-2,y-38,5,3,'#344543');
  }
  function busShelter(stop){
    const {x,y}=stop;
    footprints.push([x-37,y+20,x+30,y+24],[x+30,y+24,x+38,y+34]);
    layer(stop.x-40,stop.y-5,84,43,stop.y+29,()=>paint_busShelter(stop));
  }
  function paint_busShelter({x,y}){
    const dark='#1d4043',cream='#fff2cd';
    rect(x-36,y+30,78,6,'#25363a55');
    rect(x-34,y+4,61,26,dark);
    rect(x-32,y+6,57,22,'#86b5b4');
    for(const dx of [-30,-10,10]){
      polygon([[x+dx,y+26],[x+dx+9,y+6],[x+dx+14,y+6],[x+dx+5,y+26]],'#c9e2d8');
    }
    for(const dx of [-34,6,24,34])rect(x+dx,y+3,3,31,dark);
    rect(x+11,y+9,11,16,cream);
    for(let i=0;i<4;i++)rect(x+13,y+11+i*3,7,1,i?'#42717b':'#ce5e34');
    polygon([[x-38,y],[x-32,y-4],[x+24,y-4],[x+29,y]],'#659d8f');
    rect(x-38,y,67,8,dark);rect(x-38,y+8,67,2,'#eba958');
    rect(x+29,y-4,13,14,dark);rect(x+30,y-3,11,12,'#e67733');
    signs.push({name:'63',x:x+35,y:y+6,size:7});
    signs.push({name:'BUS STOP',x:x-5,y:y+7,size:8});
    rect(x-32,y+34,60,2,'#efbd68');
  }
  function bench(x,y){
    footprints.push([x-4,y-7,x+34,y-1]);
    layer(x-4,y-13,40,18,y,()=>paint_bench(x,y));
  }
  function paint_bench(x,y){
    oval(x+16,y,19,3,'#45392446');
    for(const dx of [2,25])rect(x+dx,y-12,3,13,'#31453e');
    for(const dy of [-12,-8,-4])rect(x,y+dy,30,3,'#a36141');
    rect(x,y-5,30,1,'#ebad66');
  }
  const canopies=[];
  function tree(x,y,kind=0){
    footprints.push([x-8,y-5,x+8,y+4]);
    layer(x-32,y-64,66,74,y,()=>paint_tree(x,y,kind));
  }
  function paint_tree(x,y,kind=0){
    const shades=[['#345d4b','#52804d','#739c50','#9ab85d'],['#294f49','#386951','#50885b','#80ab69'],['#744858','#b26869','#d99087','#ffc1a2']][kind];
    oval(x+8,y+2,23,6,'#283e3440');
    rect(x-4,y-26,8,27,'#594236');rect(x-3,y-20,3,19,'#936046');
    const crown=[];
    for(const [dx,dy,r] of [[0,-29,20],[-13,-27,11],[13,-32,13],[-7,-40,14],[6,-44,11]]){
      for(let i=0;i<4;i++)crown.push([x+dx-r+i,y+dy-r-i,r*2-i*3,r*2-i*4,shades[i]]);
    }
    for(let j=0;j<44;j++)crown.push([x-18+rand(36),y-46+rand(26),2+rand(5),3,shades[1+rand(3)]]);
    const foliage=document.createElement('canvas');
    foliage.width=64;foliage.height=64;
    const paint=foliage.getContext('2d');
    for(const [a,b,w,h,color] of crown){
      paint.fillStyle=color;paint.fillRect(a-x+32,b-y+64,w,h);
    }
    c.drawImage(foliage,x-32,y-64);
    canopies.push({x,y});
  }
  function building(x,y,w,h,wall,accent,name){
    layer(x-12,y-40,w+34,h+55,y+h,()=>paint_building(x,y,w,h,wall,accent,name));
  }
  function paint_building(x,y,w,h,wall,accent,name){
    const ink='#303d41',cream='#ffedc8',right=x+w,bottom=y+h,mid=x+w/2;
    const glass=name==='THE CORP'||name==='GYM',civic=['TOWN HALL','BANK','LIBRARY','SCHOOL'].includes(name);
    const tile=civic||['MARKET','APARTMENTS','CLOTHES SHOP'].includes(name);
    const diner=name==='DINER',flats=name==='APARTMENTS';
    const trim=diner?'#bb4338':name==='MARKET'?'#287356':name==='CLOTHES SHOP'?'#9b4867':glass?'#255463':name==='BAR'?'#623242':ink;
    polygon([[x,bottom],[right,bottom],[right+18,bottom+10],[x+18,bottom+10]],'#2936344a');
    polygon([[right-1,y],[right+9,y+8],[right+9,bottom+7],[right-1,bottom]],'#524c46');
    polygon([[right,y+8],[right+7,y+14],[right+7,bottom+3],[right,bottom-2]],'#826354');
    rect(x,y,w,h,ink);rect(x+2,y+3,w-4,h-6,glass?'#426671':wall);
    rect(x+3,y+4,3,h-9,'#ffffff42');rect(x+4,bottom-6,w-7,3,'#45373675');
    for(let i=0;i<w*h/160;i++)rect(x+4+rand(w-16),y+6+rand(h-16),5+rand(5),2,'#35251f18');
    if(tile){
      for(let row=0;row<6;row++){
        const span=6-row*2;
        rect(x+span,y-11+row*3,w-2*span,3,row%2?'#ad5037':'#d6784b');
        for(let j=x+span+4;j<right-span;j+=7)rect(j,y-11+row*3,2,3,'#f09261');
      }
      rect(x-5,y+6,w+10,3,'#683f34');rect(x,y+9,w,4,'#58373345');
    }else{
      polygon([[x-3,y],[x+7,y-10],[right-7,y-10],[right+3,y]],glass?'#91a8a7':'#83766d');
      rect(x-4,y,w+8,6,trim);rect(x-4,y,w+8,2,cream);
      for(const j of [x+10,right-25]){
        rect(j,y-12,14,10,'#445354');rect(j+1,y-11,12,8,'#a2aca4');
        for(let k=0;k<3;k++)rect(j+3,y-10+k*2,8,1,'#536668');
      }
    }
    const signY=y+(h<90?28:37),sill=bottom-9;
    const pane=(a,b,width,height)=>{
      rect(a,b,width,height,ink);
      rect(a+2,b+2,width-4,height-4,glass?'#76a8b0':'#658486');
      rect(a+2,b+2,width-4,3,'#38565d');
      polygon([[a+3,b+height-3],[a+width*.45,b+5],[a+width*.78,b+5],[a+width*.4,b+height-3]],'#c9ece73d');
      rect(a+3,b+5,2,height-8,'#a3c6bc');
      windows.push([a+2,b+3,width-4,height-6]);
    };
    const count=Math.max(2,Math.floor((w-10)/(glass?22:32))),step=Math.floor((w-12)/count);
    for(let i=0;i<count;i++){
      const a=x+6+i*step,b=y+(tile?14:8),height=signY-b-3;
      pane(a,b,step-3,height);
      if(!glass)rect(a+Math.floor(step/2)-2,b,2,height,ink);
      if(flats){
        rect(a-1,signY-5,step,3,cream);rect(a,signY-13,step-2,2,ink);
        for(let j=2;j<step-2;j+=5)rect(a+j,signY-12,1,8,ink);
        rect(a+4,signY-9,8,4,'#b35e3c');rect(a+3,signY-12,10,4,'#689943');
      }
    }
    if(civic){
      polygon([[mid-31,y+9],[mid,y-17],[mid+31,y+9]],'#854b37');
      polygon([[mid-26,y+7],[mid,y-13],[mid+26,y+7]],cream);
      oval(mid,y,7,7,ink);oval(mid,y,5,5,accent);
      if(name==='SCHOOL'){rect(mid,y-4,1,5,ink);rect(mid,y,4,1,ink);}
      if(name==='LIBRARY'){rect(mid-4,y-2,8,5,ink);rect(mid,y-2,1,6,cream);}
    }
    const band=18;
    rect(x+3,signY,w-6,band+2,'#382e2d');
    rect(x+4,signY+1,w-8,band-1,trim);
    rect(x+6,signY+1,w-12,1,accent);
    const size=Math.min(14,Math.floor((w-15)/(.63*name.length)));
    signs.push({name,x:mid,y:signY+10+Math.floor(size*.32),size});
    const start=signY+21;
    const sections=Math.max(2,Math.floor(w/40)),span=Math.floor((w-12)/sections);
    for(let i=0;i<sections;i++){
      const a=x+6+i*span;
      pane(a,start,span-2,sill-start);
      if(flats){
        rect(a+4,start+4,span-10,3,'#543a39');
        for(const edge of [a+4,a+span-14]){
          rect(edge,start+7,8,sill-start-10,i%2?'#ce906c':'#ddbb8b');
          rect(edge+2,start+7,2,sill-start-10,'#ffe3b6');
        }
      }else if(name==='BANK'||name==='TEMP AGENCY'){
        rect(a+6,sill-15,span-13,13,'#425153');
        rect(a+9,sill-13,span-19,6,name==='BANK'?'#84b79c':cream);
        rect(a+10,sill-5,span-21,1,ink);
      }else if(diner){
        rect(a+3,sill-9,span-8,6,'#cf5241');rect(a+6,sill-12,span-14,3,cream);
        rect(a+11,start,1,8,ink);rect(a+8,start+8,7,4,'#ffd378');
      }else if(name==='CLOTHES SHOP'){
        rect(a+13,sill-20,6,6,cream);rect(a+10,sill-14,12,11,['#da7561','#ffce70','#5272a4'][i]);
        rect(a+7,sill-14,18,4,cream);
      }else if(name==='MARKET'){
        rect(a+1,sill-7,span-3,10,'#9e5e37');rect(a+1,sill-6,span-3,2,'#f4b66f');
        for(let j=4;j<span-4;j+=6)rect(a+j,sill-11-rand(3),5,6,['#f08038','#c74631','#99bb4b','#eec442'][i%4]);
      }else if(name==='GYM'){
        rect(a+4,sill-10,span-10,2,cream);
        for(const dx of [6,span-10])rect(a+dx,sill-15,4,12,ink);
      }else if(name==='LIBRARY'||name==='NEWSPAPER'){
        for(let j=3;j<span-6;j+=4)rect(a+j,sill-12,3,10,[cream,'#cc6946','#d5a251'][rand(3)]);
      }
    }
    if(civic){
      for(const a of [x+4,right-13]){
        rect(a,start,9,bottom-start-3,cream);rect(a+6,start,3,bottom-start-3,'#ceb28c');
        rect(a-2,start,13,4,accent);rect(a-2,bottom-7,13,4,accent);
      }
    }else if(diner||['MARKET','CLOTHES SHOP','BAR'].includes(name)){
      rect(x+4,start,w-8,12,'#1c2c3652');
      for(let j=0;j<w-8;j+=9){
        const a=x+4+j,width=Math.min(9,w-8-j);
        rect(a,start-1,width,8,j%18?cream:trim);rect(a+1,start+7,width-1,2,j%18?'#e2bd93':trim);
      }
    }
    if(name==='DOCTOR'){
      rect(mid-11,y+7,22,26,cream);rect(mid-3,y+11,6,18,'#cf483c');rect(mid-9,y+17,18,6,'#cf483c');
    }
    if(name==='THE CORP'){
      rect(mid-15,y-18,30,20,ink);rect(mid-10,y-13,5,10,accent);rect(mid-2,y-10,5,7,accent);rect(mid+6,y-15,5,12,accent);
    }
    if(name==='BAR'){rect(x+9,start+12,15,3,'#ff8693');rect(x+12,start+15,9,2,'#ff8693');}
  }
  function drawCar(car,night,tick){
    const {direction:d,color,blocked}=car;
    c.save();c.translate(Math.round(car.x),car.y);
    if(car.route){
      // A centered overhead sprite keeps the wheels inside the lane on bends.
      c.rotate(car.angle);
      oval(1,1,31,10,'#17272850');
      rect(-29,-9,58,18,'#233038');
      rect(-28,-8,56,16,color);
      rect(-19,-7,32,14,'#263f4e');
      rect(-16,-6,26,12,'#91bcc4');
      rect(-12,-7,17,14,color);
      rect(-11,-6,15,2,'#ffffff55');
      for(const y of [-7,4]){
        rect(-29,y,3,3,blocked?'#ff503c':'#942f2c');
        rect(26,y,3,3,'#fff2ad');
        if(night>.2)polygon([[29,y],[68,y-6],[68,y+8],[29,y+3]],'#fff6be40');
      }
      c.restore();
      return;
    }
    c.scale(d,1);
    const ink='#233038';
    oval(1,3,Town.carHalfWidth+1,6,'#17273250');
    // Wheel centers sit at road level. The roof rises behind the footprint.
    rect(-29,-12,58,13,ink);rect(-30,-9,60,9,ink);
    rect(-23,-17,39,9,ink);rect(-19,-21,30,5,ink);
    rect(-16,-23,24,2,ink);rect(-15,-22,23,3,color);
    rect(-21,-16,36,7,color);rect(-18,-19,29,4,color);
    rect(-17,-19,12,8,'#365161');rect(-3,-19,13,8,'#365161');
    rect(-19,-16,3,5,'#365161');rect(10,-16,3,5,'#365161');
    rect(-16,-18,10,2,'#93bbc4');rect(-2,-18,10,2,'#93bbc4');
    rect(8,-16,2,5,'#638795');rect(11,-14,4,3,ink);
    rect(-28,-11,54,5,color);rect(-29,-8,58,6,color);
    rect(-26,-11,52,1,'#ffffff91');rect(-28,-4,56,2,'#44200c40');
    rect(-3,-10,1,8,'#24333666');rect(-10,-9,4,1,ink);rect(1,-9,4,1,ink);
    rect(-29,-9,4,4,blocked?'#ff5237':'#973e36');
    rect(24,-9,5,4,'#fff2b7');rect(26,-4,4,2,'#c6d1ca');
    for(const dx of [-18,18]){
      rect(dx-6,-4,12,7,ink);rect(dx-4,-6,8,11,ink);
      rect(dx-3,-3,6,6,'#99a7a8');rect(dx-1,-2,3,3,'#44535d');
      rect(dx-6,-6,12,1,'#ffffff66');
    }
    if(night>.25)light(32,-6,21,.6*night);
    if(car.beepUntil>tick){
      for(const dy of [-1,0,1])for(let j=0;j<4;j++)rect(31+j*2,-10+dy*(4+j),2,2,'#ffce44');
    }
    c.restore();
  }
  function dinerFight(t){
    const ink='#302831',paper='#fff1ce';
    const ease=(a,b)=>smoothStep((t-a)/(b-a));
    const beat=(a,b,end)=>ease(a,b)-ease(b,end);
    const shove=beat(2.65,2.86,3.2),swing=beat(3.78,3.96,4.22);
    const duck=beat(3.72,3.94,4.31),hit=beat(4.39,4.57,4.94);
    const exit=ease(6.1,8.2);
    const cookX=Math.round(146+6*ease(1.75,2.48)-12*ease(2.86,3.23)+8*ease(3.2,3.78)+2*hit-105*exit);
    const repX=Math.round(181-11*ease(.72,1.55)-3*shove-2*ease(3.38,3.93)+19*ease(4.57,4.94)+33*ease(6.28,8.18));
    function person(x,dir,cook,lean,bend,reach,handY,walking){
      const y=175;
      const stride=walking?Math.round(Math.sin(t*18)*4):0;
      const shoulder=lean,hip=Math.round(lean*.35),rise=bend-Math.round(Math.abs(stride)*.45);
      const shirt=cook?'#e9dfc5':'#335674',skin=cook?'#bc7b56':'#e7b28b';
      oval(x+2,y,10,2,'#14202755');
      c.save();c.translate(x,y);c.scale(dir,1);
      function limb(ax,ay,bx,by,w,color){
        const n=Math.max(1,Math.abs(bx-ax),Math.abs(by-ay));
        for(let j=0;j<=n;j++)rect(Math.round(ax+(bx-ax)*j/n)-Math.floor(w/2),Math.round(ay+(by-ay)*j/n)-Math.floor(w/2),w,w,color);
      }
      for(const d of [-1,1]){
        const foot=d*(5+stride),knee=(foot+hip)/2+Math.round(bend*.7);
        limb(hip,-10+rise,knee,-6,5,ink);limb(knee,-6,foot,-2,4,ink);
        rect(foot-2,-2,7,3,ink);rect(foot-1,-1,6,1,'#907468');
      }
      const sy=-17+rise;
      limb(hip,-10+rise,shoulder,sy,12,ink);
      limb(hip,-10+rise,shoulder,sy,10,shirt);
      rect(hip+1,sy+2,4,9,cook?'#b54c32':'#ebdaab');
      const hx=shoulder+1;
      rect(hx-5,sy-11,11,11,ink);rect(hx-4,sy-10,9,9,skin);
      rect(hx-4,sy-11,9,3,'#583629');rect(hx+2,sy-6,2,2,ink);
      rect(hx+1,sy-8,3,1,ink);rect(hx+3,sy-3,2,1,ink);
      if(cook){
        rect(hx-6,sy-14,13,6,ink);rect(hx-5,sy-13,11,4,paper);
        rect(hx-4,sy-15,8,3,paper);rect(hx-5,sy-10,11,1,'#c7bca5');
      }
      const elbowX=shoulder+Math.round(reach*.4)-3,elbowY=sy+6;
      limb(shoulder-3,sy,elbowX,elbowY,6,ink);
      limb(elbowX,elbowY,shoulder+reach,sy+handY,5,ink);
      limb(shoulder-3,sy,elbowX,elbowY,4,shirt);
      limb(elbowX,elbowY,shoulder+reach,sy+handY,3,cook?skin:shirt);
      rect(shoulder+reach-2,sy+handY-2,5,5,skin);
      c.restore();
    }
    const recoil=beat(4.57,4.77,5.46);
    person(repX,t>6.3?1:-1,false,Math.round(3*shove+4*swing-6*recoil),Math.round(4*recoil),
      Math.round(6+6*shove+9*swing),Math.round(-4*swing+3*recoil),t>6.3);
    person(cookX,t>6.1?-1:1,true,Math.round(3*hit-5*beat(2.86,3.07,3.54)),Math.round(8*duck),
      Math.round(5+7*hit),Math.round(-4*hit+4*exit),t>6.1);
    // The disputed slip tumbles to the pavement when the rep lunges.
    const fall=ease(2.6,3.6);
    const px=Math.round(161-28*fall),py=Math.round(157+18*fall-21*Math.sin(Math.PI*fall));
    c.save();c.translate(px,py);c.rotate(fall*6.7);
    rect(-4,-5,9,11,ink);rect(-3,-4,7,9,paper);
    for(const y of [-2,0,2])rect(-2,y,4,1,'#954e3b');
    c.restore();
    for(const [at,x,y] of [[2.86,156,159],[4.57,163,153]]){
      const u=(t-at)/.2;
      if(u<0||u>1)continue;
      for(let i=0;i<7;i++){
        const r=4+u*10;
        rect(Math.round(x+Math.cos(i*.9)*r),Math.round(y+Math.sin(i*.9)*r),2,2,'#ffe8a3');
      }
    }
    const line=t<.68?'':t<1.78?'Sign for 120.':t<2.8?'I packed 40!':t<5.06?'':t<6.34?'I quit!':'';
    if(line){
      const x=t<1.78?repX:cookX;
      const w=line.length*5+12;
      rect(x-w/2,116,w,16,ink);rect(x-w/2+1,117,w-2,14,paper);
      polygon([[x-4,131],[x+4,131],[x,136]],paper);
      label(line,x,127,8,ink);
    }
  }
  function drawEntrance({footprint:[left,,,bottom],door:{x,y},room}){
    const top=bottom-25;
    // The threshold and street interaction share the same centerline.
    rect(x-13,bottom,26,y-bottom+5,'#88745f');
    for(let i=0;i<3;i++){
      const step=bottom+Math.round(i*(y-bottom+4)/3);
      rect(x-11-i,step,22+2*i,3,'#d2bb98');
      rect(x-11-i,step,22+2*i,1,'#fff0cd');
    }
    rect(x-11,top,22,25,'#293439');
    rect(x-9,top+1,18,23,'#90563a');
    rect(x-7,top+3,14,13,'#47372b');
    rect(x-6,top+4,12,11,'#84a6a3');
    polygon([[x-6,top+4],[x+2,top+4],[x-6,top+12]],'#bdd8ca');
    rect(x-6,top+18,12,4,'#70422f');
    rect(x+6,top+15,2,4,'#ffcd68');
    rect(x-13,top-2,26,3,'#f6dfb0');
    rect(x-12,top+1,24,1,'#553a2d');
    signs.push({room,x:x-left>=41?x-27:x+27,y:bottom-13,size:5});
  }
  function garden(x,y,w){
    footprints.push([x-3,y-1,x+w+3,y+8]);
    layer(x-2,y-11,w+9,23,y+7,()=>paint_garden(x,y,w));
  }
  function paint_garden(x,y,w){
    rect(x+2,y+3,w,6,'#674e3959');rect(x,y,w,7,'#955b40');rect(x-1,y,w+2,2,'#e39e69');
    for(let i=0;i<w;i+=4){
      const dy=rand(4);
      rect(x+i,y-3-dy,5,5+dy,'#417346');rect(x+i,y-4-dy,4,3,'#82a842');
      rect(x+i+1,y-5-dy,2,2,['#fbbe4b','#ffe1ac','#f98978'][rand(3)]);
    }
  }
  function light(x,y,r,opacity){
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,'rgba(255,199,100,'+opacity+')');glow.addColorStop(1,'rgba(255,162,69,0)');
    rect(x-r,y-r,r*2,r*2,glow);
  }
  function sideBuilding(footprint,style){
    const [l,t,r,b]=footprint;
    layer(l-4,t-25,r-l+24,b-t+40,b,()=>paint_sideBuilding(footprint,style));
  }
  function paint_sideBuilding(footprint,style){
    const [x,y,right,bottom]=footprint;
    const width=right-x,height=bottom-y;
    const palettes=[
      ['#a87d68','#594942','#d2b48b'],
      ['#a7a18d','#505953','#c6c3ab'],
      ['#809294','#435862','#c0bda6']
    ];
    const [wall,roof,trim]=palettes[style];
    polygon([[x,bottom],[right,bottom],[right+15,bottom+8],[x+15,bottom+8]],'#25332d52');
    polygon([[right,y],[right+7,y+7],[right+7,bottom+5],[right,bottom]],'#615249');
    rect(x,y,width,height,'#3a4747');
    rect(x+3,y+5,width-6,height-9,wall);
    rect(x+5,y+24,width-10,height-51,roof);
    rect(x+5,y+24,width-10,3,trim);
    const ridge=y+Math.floor(height/2);
    polygon([[x+5,y+24],[x+23,ridge],[right-23,ridge],[right-5,y+24]],'#ffffff21');
    for(let row=y+28;row<bottom-27;row+=5)rect(x+6,row,width-12,1,'#1a16152b');
    rect(x+21,ridge,width-42,2,trim);
    garden(x+3,bottom-3,24);garden(right-28,bottom-3,24);
    const door=Town.decorativeDoor(footprint);
    rect(door.x-10,y,20,17,'#404b4c');
    rect(door.x-6,y+3,12,10,'#869997');
    rect(door.x-13,door.y+3,26,3,'#aca692');
    for(let col=x+12;col<right-18;col+=25){
      rect(col,bottom-22,15,13,'#455354');
      rect(col+3,bottom-20,9,8,'#91a4a2');
    }
    rect(right-21,y+32,11,8,trim);
    if(style===0)rect(x+10,y+34,18,9,'#71695b');
    if(style===2)rect(x+10,y+31,28,4,'#81929a');
  }
  if(canvas.id!=='street')streets(0,0,760,400);
  building(35,43,198,105,'#bf7865','#ff7a30','DINER');
  building(275,35,207,112,'#a6ae94','#cfcca2','THE CORP');
  building(540,42,106,105,'#b7a48e','#dbc7a4','GYM');
  building(657,42,92,105,'#a7bcc2','#c6e0df','DOCTOR');
  building(238,272,70,88,'#9e7168','#e1a065','BAR');
  building(38,272,194,97,'#8da990','#e0c988','MARKET');
  building(532,270,183,104,'#ae887c','#d4a993','APARTMENTS');
  building(445,275,78,85,'#b5a891','#e5d5a4','TOWN HALL');
  footprints.push([254,174,264,180]);
  layer(222,149,75,31,178,()=>{
    rect(258,161,2,17,'#343e43');rect(224,151,70,13,'#f2e9c6');rect(225,152,68,11,'#2a6356');
    signs.push({name:'MAIN STREET',x:259,y:160,size:7});
  });
  for(const [x,y,w] of [[40,151,29],[338,149,28],[418,151,17],[542,150,23],[44,372,46],[175,372,40],[559,377,34],[658,377,43]])garden(x,y,w);
  for(const [x,y] of [[15,99],[505,131],[333,319],[431,319],[8,328]])tree(x,y,x%3);
  for(const x of [27,111,322,519,664])lamp(x,avenue(x)-42);
  for(const x of [112,304,456,698])lamp(x,avenue(x)+44);

  for(const entrance of Town.entrances){
    const [x,y]=entrance.footprint;
    if(x>=0&&x<760&&y>=0&&y<400)drawEntrance(entrance);
  }
  let district;
  let miniContext;
  let miniBackground;
  if(canvas.id==='street'){
    const {left,right,top,bottom}=Town.bounds;
    district=document.createElement('canvas');
    district.width=right-left;
    district.height=bottom-top;
    c=district.getContext('2d');
    c.translate(-left,-top);
    streets(left,top,right,bottom);
    // Keep groves off sidewalks and away from shop signs.
    const parcels=[...Town.entrances.map(e=>e.footprint),...Town.extraBuildings.map(([f])=>f),...Town.busStops.map(({x,y})=>[x-40,y-4,x+42,y+36])];
    const terrain=c.getImageData(0,0,district.width,district.height)?.data;
    for(let i=0;i<1150&&terrain;i++){
      const x=left+rand(right-left),y=top+rand(bottom-top);
      if(parcels.some(([l,t,r,b])=>x>l-30&&x<r+30&&y>t-6&&y<b+57))continue;
      if(Town.streetItems.some(item=>Math.abs(item.x-x)<46&&Math.abs(item.y-y)<60))continue;
      if(canopies.some(tree=>Math.hypot(tree.x-x,tree.y-y)<46))continue;
      if([[0,0],[-22,0],[22,0],[0,10],[-22,-25],[22,-25],[0,-48]].some(([dx,dy])=>{
        const offset=((y+dy-top)*district.width+x+dx-left)*4;
        return !(terrain[offset+1]>terrain[offset]+14&&terrain[offset+1]>terrain[offset+2]+33);
      }))continue;
      tree(x,y,rand(7)===0?2:rand(2));
    }
    for(const x of [18,159,360,618])lamp(x,x===618?-87:x===18?-80:-59);
    for(const [x,y] of [[-17,-109],[375,-83]])tree(x,y,Math.abs(x)%3);

    for(const [x,y] of [[51,-101],[231,-84],[423,-63],[612,-134],[909,376]])garden(x,y,29);
    for(const [footprint,style] of Town.extraBuildings)sideBuilding(footprint,style);
    c.drawImage(bg,-margin,-margin);
    building(881,-204,137,96,'#708597','#93d0e8','POLICE STATION');
    rect(932,-221,34,15,'#283847');rect(935,-218,13,9,'#ed7862');rect(951,-218,12,9,'#77c3ef');
    building(850,47,120,105,'#9baaa6','#ff7a30','BANK');
    building(29,-207,139,100,'#78998d','#ffe2a3','LIBRARY');
    building(600,-220,122,80,'#ae6357','#ffbc64','SCHOOL');
    building(205,-186,147,97,'#aa7c8b','#ffca9c','CLOTHES SHOP');
    building(390,-167,120,99,'#a99d89','#d9c37f','NEWSPAPER');
    building(-255,274,125,99,'#8ba7ac','#c2dfda','LAUNDROMAT');
    building(885,274,120,99,'#c0997d','#ffad66','TEMP AGENCY');
    for(const stop of Town.busStops)busShelter(stop);
    for(const item of Town.streetItems){
      if(item.kind==='bench')bench(item.x-15,item.y);
      if(item.kind==='apple')tree(item.x,item.y,0);
    }
    layer(402,-89,21,21,-68,()=>{
    rect(402,-89,21,21,'#53473d');
      rect(405,-87,15,7,'#efddbc');
  });
    for(const x of [-241,-222,-203]){
      rect(x,345,16,14,'#b9cbd0');
      rect(x+4,348,8,8,'#496777');
    }
    for(const entrance of Town.entrances){
      const [x,y]=entrance.footprint;
      if(x<0||x>=760||y<0||y>=400)drawEntrance(entrance);
    }
    footprints.push([398,-73,426,-64]);
    Town.setScenery(footprints);
    // Include details painted later (doors, vents and overlapping trim).
    for(const prop of scenery){
      for(const sign of signs){
        if(sign.room!=null&&!prop.labels.includes(sign)&&sign.x>prop.left&&sign.x<prop.right&&
           sign.y>=prop.top&&sign.y<=prop.y)prop.labels.push(sign);
      }
      const ctx=prop.image.getContext('2d');
      ctx.globalCompositeOperation='source-in';
      ctx.drawImage(district,left,top);
    }
    if(minimap){
      miniContext=minimap.getContext('2d',{alpha:false});
      miniBackground=document.createElement('canvas');
      miniBackground.width=minimap.width;
      miniBackground.height=minimap.height;
      const map=miniBackground.getContext('2d');
      map.drawImage(district,0,0,minimap.width,minimap.height);
      map.fillStyle='#17171533';
      map.fillRect(0,0,minimap.width,minimap.height);
      for(const stop of Town.busStops){
        const x=Math.round((stop.x-left)*minimap.width/district.width);
        const y=Math.round((stop.y-top)*minimap.height/district.height);
        map.fillStyle='#192e3c';map.fillRect(x-3,y-3,7,7);
        map.fillStyle='#78ebed';map.fillRect(x-2,y-2,5,5);
      }
    }
  }
  c=canvas.getContext('2d',{alpha:false});
  c.imageSmoothingEnabled=false;
  const render=(s,time,alpha,lightTime=s.time,arrivalProgress=1,fight=null,sleepProgress=null)=>{
    c.save();
    if(district){
      const camera=streetCamera(s,alpha,canvas,arrivalProgress);
      if(fight!==null){
        const mix=smoothStep(fight/.8)*(1-smoothStep((fight-6.55)/1.45));
        const focusX=160-35*smoothStep((fight-6)/1.5);
        const cx=(camera.x+canvas.width/(2*camera.zoom))*(1-mix)+focusX*mix;
        const cy=(camera.y+canvas.height/(2*camera.zoom))*(1-mix)+152*mix;
        camera.zoom+=(Math.min(canvas.width/148,canvas.height/108)-camera.zoom)*mix;
        camera.x=cx-canvas.width/(2*camera.zoom);
        camera.y=cy-canvas.height/(2*camera.zoom);
      }
      c.imageSmoothingEnabled=false;
      c.setTransform(camera.zoom,0,0,camera.zoom,-camera.x*camera.zoom,-camera.y*camera.zoom);
      rect(Town.bounds.left-760,Town.bounds.top-400,district.width+1520,district.height+800,'#929d83');
      c.drawImage(district,Town.bounds.left,Town.bounds.top);
      if(miniContext){
        const scaleX=minimap.width/district.width;
        const scaleY=minimap.height/district.height;
        const mapX=(camera.x-Town.bounds.left)*scaleX;
        const mapY=(camera.y-Town.bounds.top)*scaleY;
        const viewWidth=canvas.width/camera.zoom*scaleX;
        const viewHeight=canvas.height/camera.zoom*scaleY;
        miniContext.drawImage(miniBackground,0,0);
        const viewLeft=Math.max(.5,mapX);
        const viewTop=Math.max(.5,mapY);
        const viewRight=Math.min(minimap.width-.5,mapX+viewWidth);
        const viewBottom=Math.min(minimap.height-.5,mapY+viewHeight);
        miniContext.strokeStyle='#fff4e6';
        miniContext.strokeRect(viewLeft,viewTop,viewRight-viewLeft,viewBottom-viewTop);
        if(s.trackedRoom!=null){
          const door=Town.places[s.trackedRoom].door;
          miniContext.fillStyle='#ffcd8a';
          miniContext.fillRect((door.x-Town.bounds.left)*scaleX-2,(door.y-Town.bounds.top)*scaleY-2,4,4);
        }
        miniContext.fillStyle='#ff7a30';
        miniContext.beginPath();
        miniContext.arc(
          Math.max(3,Math.min(minimap.width-3,(s.player.x-Town.bounds.left)*scaleX)),
          Math.max(3,Math.min(minimap.height-3,(s.player.y-Town.bounds.top)*scaleY)),3,0,Math.PI*2
        );
        miniContext.fill();
      }
    }else{
      const cover=Math.max(canvas.width/bg.width,canvas.height/bg.height);
      c.imageSmoothingEnabled=false;
      c.setTransform(cover,0,0,cover,
        Math.round((canvas.width-bg.width*cover)/2),Math.round((canvas.height-bg.height*cover)/2));
      c.drawImage(bg,0,0);
    }
    // Paint sign text at display resolution over the cached pixel-art scenery.
    function paintSign(sign){
      if(sign.room==null)label(sign.name,sign.x,sign.y,sign.size,'#ffedc5');
      else{
        const open=Town.isOpen({time:lightTime},sign.room);
        const {x,y}=sign,tint=open?'#94efb0':'#ffab85';
        rect(x-13,y-7,27,13,'#162326');
        rect(x-12,y-6,25,11,tint);
        rect(x-11,y-5,23,9,open?'#174139':'#502c2a');
        label(open?'OPEN':'CLOSED',x+.5,y+1.5,sign.size,tint);
      }
    }
    signs.forEach(paintSign);
    if(district&&s.objectiveRoom!=null){
      const {x,y}=Town.places[s.objectiveRoom].door;
      const rise=Math.round(Math.sin(time/220)*3);
      rect(x-5,y-37+rise,11,7,'#ff7a30');
      rect(x-3,y-30+rise,7,2,'#ff7a30');
      rect(x-1,y-28+rise,3,2,'#ff7a30');
    }
    if(s.player.target){const {x,y}=s.player.target;rect(x-4,y,9,2,'#fff1bf');}
    const residents=Town.streetResidents(s);
    // Remote knocks are visual only. Keep private story and retaliation local.
    for(const hit of s.residentHits||[]){
      const a=s.people[hit.id];
      if(!a||a.wakeAt>s.tick)continue;
      const index=residents.indexOf(a);
      const fallen={...a,x:hit.x,y:hit.y,prevX:hit.x,prevY:hit.y,down:true,
        hitAt:hit.hitAt,strike:null,emote:null};
      if(index<0)residents.push(fallen);
      else residents[index]=fallen;
    }
    const visitors=s.visitors||[];
    const visitorEffects=s.visitorEffects||[];
    for(const effect of visitorEffects){
      const cop=effect.officer;
      if(cop)residents.push({...cop,color:'#345387',visitorOfficer:true});
    }
    if(s.officer)residents.push(s.officer);
    if(s.returning)residents.push(...s.returning);
    const actors=s.player.hidden?residents:[...residents,...visitors,s.player];
    if(district){
      const foreground=scenery.filter(prop=>actors.some(actor=>
        actor.y<prop.y&&actor.y>=prop.top-6&&actor.x>prop.left-20&&actor.x<prop.right+20));
      actors.push(...lamps,...foreground);
    }
    const {day,hour,minute}=Town.clock({time:lightTime});
    const daytime=hour+minute/60;
    const night=1-Math.max(0,Math.min(1,(daytime-5)/2,(21-daytime)/3));
    if(district){
      if(fight===null){
        for(const walker of Town.walkers(s))actors.push(walker);
        for(const car of Town.traffic(s)){
          const x=car.prevX+(car.x-car.prevX)*alpha;
          actors.push({...car,vehicle:true,x,y:car.route?car.prevY+(car.y-car.prevY)*alpha:avenue(x)+10*car.direction});
        }

      }
      for(const tree of Town.streetItems){
        if(tree.kind==='apple'&&s.player.picked?.[tree.id]!==day)actors.push(tree);
      }
    }
    const cloud=Town.fartCloud(s);
    if(cloud)drawCloud(cloud,Math.max(0,s.realMs-cloud.start));
    for(const effect of visitorEffects){
      const age=performance.now()-effect.cloud?.start;
      if(age>=0&&age<3000)drawCloud(effect.cloud,age);
    }
    const rubTime=Town.bellyRub(s);
    const order=a=>a.image||a.lamp?0:a.kind==='apple'?1:2;
    actors.sort((a,b)=>a.y-b.y||order(a)-order(b));
    for(const a of actors){
      if(a.kind==='apple'){
        for(const [dx,dy] of [[-12,-29],[9,-35],[-3,-43],[16,-26]]){
          rect(a.x+dx,a.y+dy,5,5,'#b03528');
          rect(a.x+dx,a.y+dy,3,3,'#ff7956');
        }
        continue;
      }
      if(a.image){
        c.save();
        if(!s.player.hidden&&s.player.y<a.y&&s.player.y>=a.top&&
           s.player.x>a.left&&s.player.x<a.right&&a.y-a.top>30)c.globalAlpha=.62;
        c.drawImage(a.image,a.left,a.top);
        c.restore();
        a.labels.forEach(paintSign);
        continue;
      }
      if(a.lamp){drawLamp(a.x,a.y);continue;}
      if(a.vehicle){drawCar(a,night,s.tick);continue;}
      if(fight!==null&&a.id===5)continue;
      const anchor=a===s.player&&s.officer?.escorting?s.officer:a.remote&&a.officer?.escorting?a.officer:a;
      const fraction=Number.isFinite(anchor.received)?Math.max(0,Math.min(1,(performance.now()-anchor.received)/65)):alpha;
      const x=Math.round(anchor.prevX+(anchor.x-anchor.prevX)*fraction),y=Math.round(anchor.prevY+(anchor.y-anchor.prevY)*fraction),player=a===s.player||a.remote;
      const sleeping=a===s.player?sleepProgress:null;
      const carried=a===s.player?s.officer?.escorting:a.remote&&a.officer?.escorting;
      if(carried&&a.remote){
        c.save();
        c.translate(x-10,y-39);
        c.rotate(Math.PI/2);
        c.translate(-x,-y);
      }
      const moving=sleeping===null&&!carried&&actorMoving(a,fraction);
      const phase=stillView.matches?0:Math.sin(time/94+(a.id||0));
      const knockedDown=a.down||s.tick<a.wakeAt;
      const onlineReaction=a===s.player?s.visitorReaction:a.reaction;
      const reaction=knockedDown?'faint':onlineReaction?.kind||cloud?.reactions.get(a);
      const rubbing=a===s.player?rubTime>0:!!a.rubbing;
      const pose=reaction||rubbing?null:emotePose(a,s.tick+alpha);
      const stride=pose?pose.stride:moving?Math.round(phase*2):0;
      const facing=Math.sign(a.x-a.prevX),back=!reaction&&!rubbing&&a.y<a.prevY&&Math.abs(a.y-a.prevY)>Math.abs(a.x-a.prevX);
      const seated=a.seated&&!knockedDown&&reaction!=='faint';
      const lift=pose?pose.lift:seated?-2:Math.abs(stride)===2?1:0;
      const outfit=player?Town.outfitId(a):null;
      const bottom=player?Town.bottomId(a):null;
      const ink='#273239',skin='#e8b797';
      const cloth=player?Town.outfits[outfit].style||skin:a.color;
      const bare=['none','shorts','skirt'].includes(bottom);
      const trousers=bare?skin:player?Town.outfits[bottom].style:'#435162';
      if(sleeping!==null&&!carried){
        drawSleeper(x,y,sleeping,time,cloth,trousers,skin,ink,bottom);
        continue;
      }
      oval(x+4,y,10,2.6,'#17272840');oval(x,y,7,1.8,'#14242e66');
      polygon([[x-5,y],[x+4,y],[x+12,y+4],[x+10,y+6],[x+6,y+6]],'#24333636');
      const streetContext=c;
      if(a===s.player){
        c=body;
        c.resetTransform();
        c.clearRect(0,0,56,56);
        c.translate(28-x,40-y);
      }
      if(reaction==='faint'){
        c.save();
        const fall=knockedDown&&Number.isFinite(a.hitAt)&&!stillView.matches?smoothStep((s.tick+alpha-a.hitAt)/4):1;
        c.translate(x-12*fall,y-5*fall);
        c.rotate(fall*Math.PI/2);
        c.translate(-x,-y);
      }
      for(const d of [-1,1]){
        if(seated){
          rect(x+d*4-2,y-4,5,8,trousers);
          rect(x+d*4-2,y+3,6,3,ink);
          continue;
        }
        const foot=x+d*3+stride*d,base=y-Math.max(0,d*stride);
        rect(foot-2,y-9,5,base-y+9,ink);
        rect(foot-1,y-8,3,base-y+6,trousers);
        if(bottom==='baggy')rect(foot-3,y-8,7,6,trousers);
        if(bottom==='none')rect(foot-2+facing,base-1,5,2,skin);
        else{rect(foot-2+facing,base-2,5,3,ink);rect(foot-2+facing,base,4,1,'#decbb2');}
      }
      const flinch=!stillView.matches&&s.tick-a.hitAt<6;
      c.save();c.translate(flinch?2:pose?.sway||0,-lift);
      if(a===s.player&&cloud&&!stillView.matches){
        const ms=s.realMs-cloud.start;
        const bend=smoothStep(ms/115)*(1-smoothStep((ms-200)/330));
        // Pivot at the hips so the feet stay planted through the release.
        c.translate(x,y-8);
        c.rotate(.48*bend);
        c.translate(-x,8-y);
      }
      rect(x-6,y-17,13,11,ink);rect(x-5,y-16,11,9,cloth);
      if(!pose&&!a.escorting)for(const d of [-1,1]){
        if(rubbing&&d===1)continue;
        const arm=x+6*d-stride;
        rect(arm-1,y-15,3,8,ink);
        rect(arm-1,y-14,3,4,outfit==='vest'?skin:cloth);
        rect(arm-1,y-10,3,3,skin);
      }
      if(outfit==='track'||outfit==='varsity')for(const dx of [-5,4])rect(x+dx,y-16,2,9,'#eee3ce');
      if(outfit==='knit'||outfit==='jacket')rect(x-4,y-(outfit==='knit'?14:10),9,2,'#ffe0a1');
      if(outfit==='blazer')rect(x,y-16,2,7,'#f0e1ce');
      rect(x-5,y-16,9,1,'#ffffff66');rect(x+3,y-16,3,9,'#18243444');rect(x-4,y-8,9,1,'#1824343d');
      if(bare){
        const fabric=Town.outfits[bottom].style||'#fdf3db';
        rect(x-6,y-10,13,5,fabric);
        rect(x-6,y-10,13,1,'#283c5a');
        if(bottom==='skirt'){
          rect(x-7,y-8,15,4,fabric);
          rect(x-8,y-5,17,2,fabric);
          for(let i=-5;i<7;i+=4)rect(x+i,y-7,1,4,'#7b3554');
        }else{
          rect(x,y-7,1,2,ink);rect(x-6,y-6,13,1,'#31445777');
        }
      }
      if(rubbing){
        const angle=stillView.matches?Math.PI:rubTime*Math.PI/220;
        const handX=x+Math.round(2.5*Math.cos(angle)),handY=y-11+Math.round(1.4*Math.sin(angle));
        rect(x+5,y-16,4,7,ink);rect(x+6,y-15,2,4,cloth);
        for(let k=0;k<=6;k++){
          const ax=Math.round(x+7+(handX-x-7)*k/6),ay=Math.round(y-10+(handY-y+10)*k/6);
          rect(ax-1,ay-1,3,4,ink);
        }
        for(let k=0;k<=6;k++){
          const ax=Math.round(x+7+(handX-x-7)*k/6),ay=Math.round(y-10+(handY-y+10)*k/6);
          rect(ax,ay,1,2,skin);
        }
        rect(handX-2,handY-2,5,5,ink);rect(handX-1,handY-1,3,3,skin);
      }
      rect(x-5,y-26,11,10,ink);rect(x-4,y-27,9,1,ink);
      rect(x-4,y-25,9,8,back?'#50413b':skin);
      rect(x-4,y-25,9,2,'#53413a');rect(x-3,y-26,6,1,'#77594a');
      rect(x+3,y-25,2,8,'#4d2e2444');
      if(!back){
        rect(x-4,y-23,1,5,'#ffd8ad');
        if(reaction==='love'){
          for(const dx of [-3,3]){
            const cx=x+dx;
            rect(cx-2,y-22,2,1,'#bd1341');rect(cx+1,y-22,2,1,'#bd1341');
            rect(cx-2,y-21,5,2,'#f22654');rect(cx-1,y-19,3,1,'#d51347');
            rect(cx,y-18,1,1,'#a90032');rect(cx-1,y-21,1,1,'#fff6eb');
          }
        }else for(const dx of [-2,2]){
          if(reaction==='faint')rect(x+dx-1,y-20,3,1,ink);
          else rect(x+dx+facing,y-21,1,2,ink);
        }
      }
      if(pose){
        for(const [i,[dx,dy]] of pose.hands.entries()){
          const shoulder=i?5:-5;
          for(let k=0;k<=8;k++){
            const ax=x+Math.round(shoulder+(dx-shoulder)*k/8);
            const ay=y-15+Math.round(dy*k/8+Math.sin(k*Math.PI/8)*3);
            rect(ax-1,ay-1,3,3,k<4?cloth:skin);
          }
        }
      }
      if(a.visitorOfficer||a===s.officer||s.returning?.includes(a)){
        rect(x-6,y-28,13,5,'#213a5c');rect(x-1,y-27,3,3,'#efc668');
        rect(x+2,y-14,2,3,'#efc668');label('POLICE',x,y-32,7,ink);
      }
      if(a.strike?.until>s.tick&&!stillView.matches){
        const dx=a.strike.x-x,dy=a.strike.y-y;
        const f=Math.sin((a.strike.until-s.tick)*Math.PI/8);
        const n=12*f/(Math.hypot(dx,dy)||1);
        for(let i=0;i<8;i++)rect(x-2+Math.round(dx*n*i/8),y-15+Math.round((dy-4)*n*i/8),5,4,cloth);
        rect(x-2+Math.round(dx*n),y-16+Math.round((dy-4)*n),5,5,skin);
      }
      if(flinch)label('!',x+9,y-25,10,'#cb3925');
      c.restore();
      if(a===s.player){
        c=streetContext;
        if(carried){
          c.save();
          c.translate(x-10,y-39);
          c.rotate(Math.PI/2);
          c.translate(-x,-y);
        }
        outlinePlayer(x,y);
        if(carried)c.restore();
      }
      if(reaction==='faint')c.restore();
      if(carried&&a.remote)c.restore();
      if(carried){
        // Paint the officer's raised sleeves and fingers in front of the passenger.
        for(const side of [-1,1]){
          const elbow=x+side*9;
          const hand=x+side*10;
          rect(elbow-2,y-30,5,15,'#233c66');
          rect(elbow-1,y-30,2,13,'#42608d');
          rect(hand-2,y-37,5,8,'#273239');
          rect(hand-1,y-38,4,8,'#e8b797');
          rect(hand,y-37,2,2,'#ffe0ba');
        }
      }
      if(reaction==='flee')label('!',x,y-31,11,'#b93719');
      if(pose){
        const top=y-43;
        rect(x-7,top,15,13,'#263334');rect(x-2,top+13,5,2,'#263334');
        drawEmoteIcon(c,pose.name,x-4,top+2);
      }
      if(player){
        const odor=a.remote?0:Town.hygiene(s).level;
        for(let i=0;i<odor*2;i++){
          const base=x+(i%2?1:-1)*(9+Math.floor(i/2)*5);
          for(let j=0;j<8+odor*4;j++){
            const wave=Math.round(1.5*Math.sin(j*.65+time/230+i));
            rect(base+wave,y-11-j,2,1,odor===2?'#a9e23b':'#cde785');
          }
        }
        if(a.remote&&!pose&&!carried){label(a.username,x,y-31,10,'#233336');rect(x-2,y-29,4,2,'#e1ac36');}
      }
    }
    if(fight!==null)dinerFight(fight);
    const dusk=Math.max(0,1-Math.abs(daytime-17.75)/2.25);
    if(dusk>0){
      c.save();c.resetTransform();
      rect(0,0,canvas.width,canvas.height,'rgba(248,129,46,'+dusk*.17+')');
      c.restore();
    }
    if(night>0){
      c.save();
      c.resetTransform();
      rect(0,0,canvas.width,canvas.height,'rgba(13, 23, 60,'+night*.62+')');
      c.restore();
      c.globalAlpha=night*.9;
      for(const [x,y,w,h] of windows){
        if((x+y)%3===0&&h<22)rect(x,y,w,h,'#ffbd625e');
      }
      for(const {x,y} of lamps){
        light(x,y-31,19,.78);light(x,y-1,38,.43);
      }
      for(const {room,door:{x,y}} of Town.entrances){
        if(Town.isOpen({time:lightTime},room))light(x,y,26,.53);
      }
    }
    if(district&&day%5===3&&hour>=7&&hour<15){
      c.save();c.resetTransform();c.globalAlpha=1;
      rect(0,0,canvas.width,canvas.height,'#41607b30');
      if(!stillView.matches){
        for(let i=0;i<150;i++){
          const y=(i*233+time*.48)%(canvas.height+20);
          const x=(i*193+canvas.width-y*.18)%canvas.width;
          rect(x,y,1,9,'#e6fafb66');
        }
      }
      c.restore();
    }
    for(const visitor of visitors){
      const line=visitor.callout;
      if(!line||line.until<=performance.now())continue;
      const content=Array.from(line.text);
      const text=content.length>30?content.slice(0,29).join('')+'…':line.text;
      const x=visitor.x,y=visitor.y-41,w=Array.from(text).length*5.5+10;
      rect(x-w/2,y-11,w,16,'#fff6da');
      label(text,x,y+1,9,'#392c28');
    }
    const speech=Town.speaking(s);
    const speaker=speech&&actors.find(a=>a===s.people[speech.id]);
    if(speaker){
      const x=Math.round(speaker.x),y=Math.round(speaker.y)-42;
      const lines=[];
      for(const word of speech.line.split(/\s+/)){
        const last=lines.at(-1);
        if(last&&last.length+word.length<26)lines[lines.length-1]+=' '+word;
        else lines.push(...(word.match(/.{1,26}/gu)||[]));
      }
      if(lines.length>3){lines.length=3;lines[2]=lines[2].slice(0,24)+'…';}
      const w=Math.ceil(Math.max(...lines.map(line=>line.length))*5.5)+8;
      const h=lines.length*10+4;
      rect(x-w/2-1,y+4-h,w+2,h+2,'#392c28');
      rect(x-w/2,y+5-h,w,h,'#fff6da');
      polygon([[x-3,y+5],[x+3,y+5],[x,y+9]],'#fff6da');
      lines.forEach((line,i)=>label(line,x,y+2-(lines.length-i-1)*10,9,'#392c28'));
    }
    c.restore();
    if(district&&!s.player.ending)drawFatigue(canvas,c,time,fatigueStrength(s.player.energy));
  };
  render.onRoad=({x,y})=>{
    if(!roadPath)return Math.abs(y-avenue(x))<=20;
    c.save();c.resetTransform();c.lineWidth=40;c.lineCap='round';
    const result=c.isPointInStroke(roadPath,x,y);
    c.restore();
    return result;
  };
  return render;
}

function smoothStep(value){
  const u=Math.max(0,Math.min(1,value));
  return u*u*(3-2*u);
}

function streetCamera(state,alpha,canvas,arrivalProgress=1){
  const {player}=state;
  const wide=1-arrivalProgress*arrivalProgress*(3-2*arrivalProgress);
  const zoom=(1.28-.59*wide)*Math.max(canvas.width,canvas.height)/760;
  const centerX=player.prevX+(player.x-player.prevX)*alpha-115*wide;
  const centerY=player.prevY+(player.y-player.prevY)*alpha-30*wide;
  const {left,right,top,bottom}=Town.bounds;
  const clampAxis=(center,size,min,max)=>Math.max(min,Math.min(max-size/zoom,Math.round(center*zoom-size/2)/zoom));
  return {
    zoom,
    x:clampAxis(centerX,canvas.width,left,right),
    y:clampAxis(centerY,canvas.height,top,bottom)
  };
}

function drawInterior(canvas,room){
  const ctx=canvas.getContext('2d',{alpha:false});
  function block(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  const palette={
    0:['#e3ad85','#945e57'],1:['#b6ba92','#65776e'],2:['#a4bcc4','#4b6674'],
    3:['#beda9e','#737e59'],5:['#c19f9b','#765960'],6:['#d3bc96','#77644f'],7:['#be8b77','#654a4a'],8:['#d2e0d8','#65827d'],9:['#e3d4b7','#596b68'],
    10:['#d2b591','#866f63'],11:['#b6cfd2','#738a95'],12:['#d2aa8c','#887867'],13:['#e7b7a8','#866565'],
    14:['#c7cfae','#836550'],15:['#e2c793','#91694d'],16:['#aabcd1','#56697a']
  };
  const [wall,floor]=palette[room];
  block(0,0,480,153,wall);
  block(0,153,480,97,floor);
  block(0,145,480,8,'#39454a');
  for(let x=0;x<=480;x+=40){
    for(let depth=0;depth<97;depth++)block(Math.round(x+(x-240)*depth/190),153+depth,1,1,'#29191b44');
  }
  for(const y of [163,177,196,221])block(0,y,480,1,'#29191b44');
  block(0,153,480,7,'#271a202d');block(0,0,480,7,'#44343150');
  block(0,7,480,2,'#f6dfbb');
  function windowAt(x){
    block(x+4,29,88,67,'#49392c40');block(x,24,88,65,'#39454a');block(x+5,29,78,55,'#a9d2ce');
    for(let i=0;i<7;i++)block(x+5+i*11,84-(i*7%19),11,i*7%19,'#89aa90');
    block(x-4,89,96,4,'#fff0cf');
    block(x+43,29,4,55,'#39454a');block(x+5,54,78,4,'#39454a');
  }
  windowAt(26);windowAt(367);
  if(room===0){
    block(133,35,209,49,'#513c36');
    ctx.save();
    ctx.fillStyle='#ffe8bc';ctx.font='bold 18px monospace';ctx.textAlign='center';
    ctx.fillText('DINER',237.5,64);
    ctx.restore();
    block(128,109,227,45,'#9e5149');block(120,103,243,12,'#ffe0ad');
    for(const x of [150,221,292]){block(x+10,173,6,44,'#37454b');block(x,166,26,10,'#cd695b');}
  }else if(room===1){
    block(132,110,218,48,'#3e5154');block(124,103,234,10,'#697d78');
    for(const x of [150,220,290]){
      block(x,74,40,26,'#293d42');block(x+4,78,32,17,'#a9c6b9');
      block(x+16,100,8,6,'#293d42');block(x+8,169,25,24,'#899b8e');
    }
  }else if(room===2){
    block(145,33,187,57,'#506974');block(151,39,175,45,'#b8d8da');
    for(const x of [97,249]){
      block(x,176,124,11,'#303e48');block(x+24,191,80,6,'#cad3cb');
      for(const end of [x+17,x+104])block(end,181,8,26,'#303e48');
      block(x+25,119,7,58,'#536677');block(x+92,119,7,58,'#536677');block(x+20,115,84,6,'#283e4a');
    }
  }else if(room===3){
    for(const x of [117,251]){
      block(x,50,111,112,'#624d37');
      for(let y=65;y<151;y+=27){
        block(x+4,y+16,103,4,'#c19b67');
        for(let i=0;i<5;i++)block(x+8+i*19,y,13,15,['#d38160','#e5c777','#7bac72'][i%3]);
      }
    }
  }else if(room===7){
    block(113,96,250,50,'#644139');block(106,92,265,11,'#dba477');
    for(const x of [145,218,291]){
      block(x,175,24,31,'#493135');block(x-4,170,32,10,'#bf755e');
      block(x+6,72,10,20,'#738b59');
    }
  }else if(room===9){
    block(124,24,68,83,'#525c58');block(130,31,56,70,'#718380');
    block(153,60,14,14,'#d6b77c');block(159,55,2,24,'#344745');
    block(212,88,157,58,'#354b47');block(206,81,169,10,'#ff7a30');
    block(251,56,36,25,'#283d3b');block(255,59,28,17,'#a2c6a7');
  }else if(room===8){
    block(118,123,144,35,'#577b7b');block(114,115,152,15,'#e7e7cf');
    block(304,48,44,44,'#f6eee0');block(321,56,10,28,'#b95b53');block(312,65,28,10,'#b95b53');
    block(311,109,42,50,'#7d9890');
  }else if(room===10){
    block(118,98,229,40,'#503f39');
    for(const x of [132,240,284]){
      block(x,87,42,19,'#f4e3be');
      block(x+4,90,29,3,'#514d4b');
      block(x+4,96,25,2,'#998671');
    }
    block(309,44,42,31,'#3d474e');block(315,50,30,19,'#9eb3a9');
  }else if(room===11){
    for(const x of [116,185,254,323]){
      block(x,96,60,66,'#e1e7dd');
      block(x+5,101,50,8,'#60727b');
      block(x+13,115,34,32,'#587886');
      block(x+18,120,24,22,'#a2c3cb');
    }
  }else if(room===14){
    block(124,24,232,125,'#654631');
    for(let row=0;row<4;row++){
      const y=51+row*29;
      block(126,y,228,4,'#bc8b58');
      for(let i=0;i<22;i++){
        const h=15+(i*7+row)%9;
        block(131+i*10,y-h,8,h,['#e2a555','#6e9f90','#be6554','#97acca'][(i+row)%4]);
        block(131+i*10,y-5,8,2,'#ffe2aa');
      }
    }
  }else if(room===16){
    block(255,24,99,132,'#273745');
    for(let i=0;i<8;i++)block(257+13*i,24,5,132,'#8596a0');
    block(255,81,99,5,'#526273');block(263,77,10,12,'#dbb361');
    block(118,135,126,43,'#405565');block(114,129,134,9,'#a67d57');
    block(128,100,43,28,'#22303a');block(132,104,35,20,'#759ca7');
  }else if(room===15){
    block(125,21,230,103,'#875535');block(131,27,218,91,'#34594f');
    for(const x of [149,260]){
      for(let i=0;i<4;i++)block(x,47+i*13,72-i*11,3,'#dce7ce');
      block(x-9,158,92,12,'#bb814e');
      for(const leg of [x,x+67])block(leg,170,6,29,'#503e36');
    }
  }else if(room===13){
    block(119,42,242,6,'#523b42');
    for(const x of [120,354])block(x,48,5,115,'#523b42');
    for(const [i,id] of Town.clothingStock.slice(0,3).entries()){
      const x=151+68*i,color=Town.outfits[id].style;
      block(x+14,41,4,19,'#65474b');
      block(x-4,58,41,5,'#835745');
      block(x,63,33,50,color);
      if(id==='baggy'){
        block(x,113,13,25,color);block(x+20,113,13,25,color);
        block(x,65,33,5,'#384756');
      }else{
        for(const offset of [-9,34])block(x+offset,67,8,40,color);
        block(x+15,63,3,50,'#493d49');
        block(x+5,80,8,6,'#ffdfba');
      }
    }
  }else if(room===12){
    block(112,101,234,55,'#4e5659');block(107,95,246,10,'#c8a476');
    for(const x of [258,294,330]){
      block(x,65,27,30,'#bc8e62');
      block(x+10,65,7,30,'#e5bb82');
    }
    block(120,46,67,29,'#f0dbc1');block(126,52,55,3,'#9d7c60');
  }else if(room===6){
    block(116,112,244,55,'#644a36');block(110,105,256,9,'#997653');
    for(const x of [145,220,295]){block(x,83,37,22,'#54615f');block(x+12,102,4,12,'#303c3b');}
  }else{
    block(123,116,164,53,'#5e4747');block(119,112,171,35,'#d2ab82');
    block(126,108,46,21,'#f1dbc8');block(176,113,113,30,'#9d6376');
    block(320,111,68,54,'#81684d');block(326,117,56,10,'#b99670');
    block(350,78,6,28,'#624e42');block(337,68,31,19,'#f8cc84');
  }
}


const interiorHosts={
  16:{name:'Officer Cassian',color:'#365477',skin:'#c4885e'},
  0:{name:'Jessica',color:'#b65748',skin:'#dba17c'},
  1:{name:'Leto, recruiter',color:'#465e6c',skin:'#e8b58d'},
  2:{name:'Luke',color:'#517eac',skin:'#ad7357'},
  3:{name:'Virginia',color:'#557e55',skin:'#e4b592'},
  5:{name:'Baron, landlord',color:'#806080',skin:'#c89272'},
  6:{name:'Thufir, clerk',color:'#6a6b8e',skin:'#d4a581'},
  7:{name:'Han, bartender',color:'#9c634d',skin:'#c58b6b'},
  8:{name:'Dr. Kynes',color:'#e7e8d1',skin:'#af7758'},
  9:{name:'Lando, teller',color:'#587b72',skin:'#dcac89'},
  10:{name:'Irulan, the editor',color:'#815748',skin:'#dfab84'},
  11:{name:'Finn, the attendant',color:'#537782',skin:'#b98261'},
  14:{name:'Paul, the librarian',color:'#547764',skin:'#b37251'},
  15:{name:'Ms. Atreides, the teacher',color:'#964d47',skin:'#e2ab7d'},
  13:{name:'Chani, the tailor',color:'#8d5776',skin:'#c88c67'},
  12:{name:'Sevro, the dispatcher',color:'#626b4d',skin:'#d39c78'}
};
function createInteriorScene(canvas,room){
  const backdrop=document.createElement('canvas');
  backdrop.width=canvas.width;
  backdrop.height=canvas.height;
  drawInterior(backdrop,room);
  const ctx=canvas.getContext('2d',{alpha:false});
  const host=interiorHosts[room];
  let lastFrame=-1;
  let lastTalking=false;
  let lastStrength=0;
  return (time,talking,energy)=>{
    const strength=fatigueStrength(energy);
    const frame=Math.floor(time/85);
    if(!strength&&!lastStrength&&frame===lastFrame&&talking===lastTalking)return;
    lastStrength=strength;
    lastFrame=frame;
    lastTalking=talking;
    const x=196+Math.round(Math.sin(time/850)*3);
    const y=147+Math.round(Math.sin(time/410));
    const gesture=talking?Math.round(Math.sin(time/105)*5):0;
    function block(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
    ctx.drawImage(backdrop,0,0);
    ctx.fillStyle='#291b2366';ctx.beginPath();ctx.ellipse(x+6,y+29,24,5,0,0,Math.PI*2);ctx.fill();
    block(x-11,y+8,8,22,'#34353e');block(x+4,y+8,8,22,'#34353e');
    block(x-15,y-17,30,31,host.color);
    block(x-15,y-17,4,31,'#fff8cc44');block(x+8,y-17,7,31,'#241b2544');
    block(x-10,y-11,9,5,'#f6e8ce');
    block(x-20,y-13,6,22,host.skin);block(x+15,y-13-gesture,6,21,host.skin);
    block(x-10,y-40,21,24,host.skin);
    block(x-12,y-43,24,8,'#3c2e30');
    block(x-6,y-31,3,3,'#302627');block(x+4,y-31,3,3,'#302627');
    block(x-3,y-23,7,talking&&frame%2?4:1,'#593738');
    if(talking){
      block(x+17,y-57,34,16,'#fff3da');
      block(x+18,y-41,4,4,'#fff3da');
      for(let i=0;i<3;i++)block(x+24+i*8,y-50,3,3,frame%3===i?'#ae561e':'#705b48');
    }
    drawFatigue(canvas,ctx,time,strength);
  };
}

function drawActivity(canvas,kind,progress,outfit){
  const shirt=Town.outfits[outfit].style||'#e8ac87';
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  const step=Math.floor(progress*10);
  function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  box(0,0,width,height,kind==='sleep'?'#242944':'#5b4a3c');
  box(0,71,width,25,'#252323');
  if(kind==='sleep'){
    box(52,61,135,12,'#748a98');
    box(60,51,28,10,'#e8ac87');
    box(88,48,82,13,shirt);
    if(outfit==='baggy')box(125,48,45,13,Town.outfits.baggy.style);
    ctx.fillStyle='#f4e5c9';
    ctx.font='bold 12px monospace';
    for(let i=0;i<3;i++)ctx.fillText('z',83+i*12,44-(step+i*5)%20);
    return;
  }
  const bob=step%2*3;
  box(96,51-bob,28,20,shirt);
  if(outfit==='knit'||outfit==='jacket')box(96,58-bob,28,4,'#ffe0a1');
  if(outfit==='blazer'||outfit==='varsity')box(108,51-bob,4,20,'#f0e1ce');
  if(outfit==='track'||outfit==='varsity')for(const x of [96,119])box(x,51-bob,5,20,'#eee3ce');
  box(102,32-bob,16,17,'#e8ac87');
  box(101,28-bob,18,7,'#352c30');
  if(kind==='lift'){
    box(70,47-bob*4,80,4,'#c1bfbd');
    box(74,38-bob*4,8,22,'#383739');box(138,38-bob*4,8,22,'#383739');
    return;
  }
  box(65,63,120,8,'#dec28f');
  if(['study','records','office'].includes(kind)){
    box(125,51,32,12,'#f0e8d2');box(140,51,2,12,'#a78964');
    box(137+bob,54,12,2,'#695d54');
  }else if(kind==='meal'){
    box(131,57,32,5,'#eee0c4');box(137,53,20,4,'#e5ac69');
    box(126+bob,49-bob*2,9,2,'#c1bfbd');
  }else if(kind==='cook'){
    box(127,56,38,6,'#252323');box(137,53-bob,17,4,'#ffb754');
    box(132,42-bob,3,7,'#fff3ca');
  }else if(kind==='laundry'){
    box(133,36,48,34,'#dce4df');box(142,41,30,22,'#587886');
    box(149+bob,47,14,8,'#b2c9cf');
  }else if(kind==='stock'||kind==='temp'){
    box(130,45-bob,29,18,'#d2a06a');box(141,45-bob,5,18,'#f6d68e');
  }else{
    box(142,42+bob,25,14,'#8fadb0');box(148,31+bob,14,12,'#c59273');
  }
}

// Low-resolution product sprites for the clickable Market shelf.
function shelfProduct(id){
  const canvas=document.createElement('canvas');
  canvas.width=32;
  canvas.height=24;
  canvas.className='product';
  canvas.setAttribute('aria-hidden','true');
  const ctx=canvas.getContext('2d');
  const ink='#382b29',cream='#fff1bf',orange='#ed8839',green='#74af51';
  function box(x,y,w,h,color){
    ctx.fillStyle=color;
    ctx.fillRect(x,y,w,h);
  }
  box(4,22,24,2,'#301e1980');
  if(Object.hasOwn(Town.outfits,id)){
    const color=Town.outfits[id].style;
    if(id==='skirt'){
      for(let i=0;i<6;i++){
        box(8-i,4+3*i,16+2*i,3,ink);box(9-i,5+3*i,14+2*i,2,color);
      }
      for(let x=8;x<26;x+=5)box(x,10,2,11,'#84314e');
    }else if(Town.outfits[id].bottom){
      const h=id==='shorts'?13:20,w=id==='baggy'?20:16;
      box(16-w/2,2,w,h,ink);box(17-w/2,4,w-2,h-3,color);box(14,10,4,h-8,ink);
      for(const x of [10,18])box(x,6,4,3,'#ffffff55');
    }else{
      box(7,3,18,19,ink);box(8,4,16,17,color);
      if(id!=='vest')for(const x of [2,24]){
        const h=id==='casual'?7:14;
        box(x,5,6,h,ink);box(x+1,6,5,h-2,id==='varsity'?cream:color);
      }
      box(12,3,8,2,ink);box(14,5,4,2,ink);
      if(['jacket','blazer','varsity','track'].includes(id))box(15,7,2,14,cream);
      if(id==='jacket'||id==='knit')box(8,id==='knit'?10:17,16,2,cream);
      if(id==='track')for(const x of [4,27])box(x,6,1,12,cream);
      if(id==='blazer')for(let i=0;i<4;i++)box(12+i,5+i,8-i*2,1,cream);
      if(id==='varsity')box(19,8,3,4,cream);
    }
  }else if(id==='yogurt'){
    box(7,5,18,13,cream);box(9,17,14,5,cream);box(5,4,22,3,'#a45e99');
    box(7,10,18,6,'#e890aa');box(14,11,4,4,'#983956');
  }else if(id==='apple'){
    box(15,2,2,6,ink);box(17,2,6,3,green);
    box(8,7,16,14,'#d03932');box(6,10,20,8,'#d03932');box(10,9,3,4,cream);
  }else if(id==='bagel'){
    box(5,7,22,12,'#ac5929');box(8,4,16,17,'#ac5929');
    box(6,7,20,10,'#efaa54');box(9,5,14,14,'#efaa54');box(12,9,8,6,ink);
    for(const x of [9,13,18,22])box(x,7+x%3,2,1,cream);
  }else if(id==='rice'||id==='salad'){
    box(6,8,20,6,id==='rice'?cream:green);box(10,5,12,4,id==='rice'?cream:green);
    for(const x of [7,12,17,21])box(x,7+x%3,4,3,x%2?orange:'#418345');
    box(4,13,24,4,cream);box(7,17,18,4,id==='rice'?'#b74536':'#4ca095');box(10,21,12,2,ink);
  }else if(id==='snacks'){
    box(7,2,18,21,ink);
    box(8,3,16,19,'#cc4b32');
    for(const y of [4,19])box(8,y,16,2,orange);
    box(9,8,14,9,cream);
    box(11,12,4,3,'#ac6738');box(16,10,4,3,green);box(18,13,3,2,orange);
  }else if(id==='fruit'){
    box(5,10,22,8,ink);box(7,18,18,5,ink);
    box(6,12,20,5,'#d5f0ed');box(8,17,16,5,'#85bcb6');
    for(const [x,y,color] of [[6,7,green],[11,4,orange],[18,5,'#ce4641'],[14,9,'#974778'],[21,9,green]]){
      box(x,y,6,6,color);box(x+1,y+1,2,1,cream);
    }
    box(4,14,24,2,'#fff9dc');
  }else if(id==='drink'){
    box(11,1,10,6,ink);box(9,6,14,17,ink);
    box(12,2,8,3,orange);box(10,7,12,15,'#49b7c5');
    box(11,7,2,14,'#a6f0ee');box(10,10,12,9,'#23557a');
    for(let i=0;i<3;i++){
      box(16-i,11+i,4,1,'#ffd354');box(15-i,15+i,3,1,'#ffd354');
    }
    box(13,14,6,1,'#ffd354');
  }else if(id==='sandwich'){
    box(3,14,26,9,ink);
    box(4,20,24,2,'#da8f50');box(4,17,24,3,cream);
    box(5,15,22,2,'#d84437');box(2,13,28,2,green);
    for(let i=0;i<6;i++){
      box(4+i*2,11-i*2,24-i*4,2,'#bb713c');
      box(5+i*2,11-i*2,22-i*4,2,'#ffce7c');
    }
    box(10,10,3,1,cream);box(17,7,2,1,cream);
  }
  return canvas;
}

// Small pixel signs for the service counters.
function serviceIcon(room,index){
  const icons={
    work:'0111110 0100010 1111111 1000001 1112111 1000001 1111111',
    book:'1110111 1011101 1001001 1001001 1001001 1111111 0001000',
    lift:'0100010 1100011 1100011 1111111 1100011 1100011 0100010',
    home:'0001000 0011100 0111110 1111111 0100010 0101010 0111110',
    bank:'0001000 0111110 1111111 0000000 0101010 0101010 1111111',
    mug:'0101000 0010100 1111110 1000111 1000101 1000111 0111000',
    clinic:'0011100 0011100 1111111 1111111 1111111 0011100 0011100',
    washer:'1111111 1000101 1111111 1011101 1100011 1011101 1111111',
    chat:'1111111 1000001 1010101 1000001 1111111 0011000 0010000',
    plate:'0001000 0011100 0111110 1100111 1111111 0000000 1111111',
    coin:'0011100 0111110 1101011 1101011 1101011 0111110 0011100',
    clock:'0011100 0101010 1001001 1001101 1000001 0100010 0011100'
  };
  const key=index===99?'work':room===0?(index>=6?'plate':index===3?'work':'chat'):
    room===9&&index!==4?'coin':room===11&&index>0?'chat':room===12&&index!==1?'clock':
    ['plate','work','lift','work',null,'home','bank','mug','clinic','bank','book','washer','work',null,'book','chat','bank'][room];
  const art=document.createElement('canvas');
  art.width=art.height=9;
  art.className='service-icon';
  art.setAttribute('aria-hidden','true');
  const ctx=art.getContext('2d');
  ctx.fillStyle='#ffcf89';
  icons[key].split(' ').forEach((row,y)=>[...row].forEach((pixel,x)=>{
    if(pixel==='1')ctx.fillRect(x+1,y+1,1,1);
  }));
  return art;
}


function drawJail(canvas){
  const ctx=canvas.getContext('2d');
  const block=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  block(0,0,240,82,'#333d43');
  for(let y=2;y<51;y+=9){
    for(let x=-12;x<240;x+=24){
      block(x+(y%2)*8,y,22,8,y<28?'#505b60':'#444e53');
    }
  }
  block(0,52,240,30,'#2b3237');
  block(0,52,240,2,'#62686a');
  block(12,43,50,7,'#b59a73');
  block(14,50,46,5,'#735a47');
  block(17,55,3,9,'#363034');
  block(55,55,3,9,'#363034');
  block(107,9,26,19,'#252c32');
  block(110,12,20,13,'#83949b');
  block(119,12,2,13,'#3e4a50');
  block(110,18,20,2,'#3e4a50');
  for(let x=73;x<=166;x+=13){
    block(x+3,4,4,68,'#232b30');
    block(x,4,4,68,'#606b71');
    block(x,4,1,68,'#879197');
  }
  block(71,4,100,4,'#869096');
  block(71,68,100,4,'#515d64');
  block(143,33,15,12,'#252c32');
  block(144,34,13,9,'#8b8069');
  block(150,36,2,4,'#23292d');
}
