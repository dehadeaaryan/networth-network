'use strict';
function renderer(canvas,minimap){
  const bg=document.createElement('canvas');bg.width=760;bg.height=400;
  let c=bg.getContext('2d');
  const signs=[];
  function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h);}
  function label(str,x,y,size,color){
    c.fillStyle=color;c.font='bold '+size+'px monospace';c.textAlign='center';c.fillText(str,x,y);
  }
  function building(x,y,w,h,wall,accent,name){
    rect(x+6,y+7,w,h,'#676a60');rect(x,y,w,h,'#333e40');rect(x+4,y+5,w-8,h-8,wall);
    rect(x-4,y,w+8,6,'#41464a');rect(x-5,y-3,w+10,4,accent);
    for(let i=12;i<w-25;i+=34){
      rect(x+i,y+12,23,18,'#45484b');rect(x+i+3,y+14,17,13,'#9cafac');
      rect(x+i+11,y+14,2,13,'#495456');rect(x+i-2,y+30,27,3,accent);
    }
    const signWidth=w-16;
    rect(x+8,y+38,signWidth,22,'#313e42');
    c.font='bold 14px monospace';
    const textWidth=c.measureText(name).width;
    const textSize=Math.min(14,Math.floor(14*(signWidth-10)/textWidth));
    signs.push({name,x:x+w/2,y:y+49+Math.round(textSize/3),size:textSize});
    for(let i=9;i<w-12;i+=13)rect(x+i,y+60,13,5,(i-9)%26?accent:'#f1d9ae');
    rect(x+14,y+66,w-64,h-72,'#566d70');rect(x+21,y+68,4,h-77,'#a3b8ac');

  }
  function drawEntrance({footprint:[,top,,bottom],door:{x,y}}){
    const doorY=y<top?top:bottom-17;
    rect(x-10,doorY,20,17,'#39474a');
    rect(x-6,doorY+3,12,9,'#acc0b4');
    rect(x-11,y-1,22,3,'#ff7a30');
  }
  function sideBuilding(footprint,style){
    const [x,y,right,bottom]=footprint;
    const width=right-x,height=bottom-y;
    const palettes=[
      ['#a87d68','#594942','#d2b48b'],
      ['#a7a18d','#505953','#c6c3ab'],
      ['#809294','#435862','#c0bda6']
    ];
    const [wall,roof,trim]=palettes[style];
    rect(x+5,y+7,width,height,'#68705c');
    rect(x,y,width,height,'#3a4747');
    rect(x+3,y+5,width-6,height-9,wall);
    rect(x+5,y+24,width-10,height-51,roof);
    rect(x+5,y+24,width-10,3,trim);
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
  function tree(x,y){rect(x-4,y,8,20,'#635845');rect(x-17,y-17,32,23,'#416759');rect(x-12,y-24,22,29,'#699373');rect(x-15,y-16,16,9,'#85a578');}
  if(canvas.id!=='street'){
    rect(0,0,760,400,'#aac4bc');
    for(let i=0;i<28;i++){
      const h=12+(i*31)%29;
      rect(i*31,46-h,25,h,'#8ba6a1');
    }
    rect(0,46,760,354,'#929d83');
    rect(0,143,760,125,'#c6bea8');
    rect(0,182,760,49,'#5b6468');
    for(let x=0;x<760;x+=50)rect(x,205,23,2,'#d6c5a1');
  }
  for(const x of [73,514])for(let y=185;y<230;y+=8)rect(x,y,22,4,'#d6d1ba');
  building(35,43,198,105,'#bf7865','#ff7a30','DINER');
  building(275,35,207,112,'#a6ae94','#cfcca2','THE CORP');
  building(540,42,106,105,'#b7a48e','#dbc7a4','GYM');
  building(657,42,92,105,'#a7bcc2','#c6e0df','DOCTOR');
  building(238,272,70,88,'#9e7168','#e1a065','BAR');
  building(38,272,194,97,'#8da990','#e0c988','MARKET');
  building(532,270,183,104,'#ae887c','#d4a993','APARTMENTS');
  building(445,275,78,85,'#b5a891','#e5d5a4','TOWN HALL');
  rect(262,165,2,15,'#343e43');rect(215,152,98,15,'#ff7a30');label('NETWORTH AVE',264,163,10,'#171715');
  rect(319,295,115,6,'#405656');rect(324,301,4,44,'#485e5b');rect(425,301,4,44,'#485e5b');
  rect(333,303,81,26,'#9cb5a7');label('BUS STOP',373,321,13,'#324848');rect(337,332,67,5,'#806955');
  for(const [x,y] of [[12,127],[255,130],[505,131],[272,388],[17,328],[735,348]])tree(x,y);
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
    rect(left,top,right-left,bottom-top,'#929d83');
    const northSouth=[-370,-100,792,1120];
    const eastWest=[-265,-55,182,495,715];
    const roadWidth=48;
    function clearOfCrossing(start,length,roads){
      return roads.every(road=>start+length<=road-5||start>=road+roadWidth+5);
    }
    // Lay every sidewalk first, then join both directions with a single asphalt layer.
    for(const x of northSouth)rect(x-8,top,64,bottom-top,'#c6bea8');
    for(const y of eastWest)rect(left,y===182?143:y-8,right-left,y===182?125:64,'#c6bea8');
    for(const x of northSouth)rect(x,top,roadWidth,bottom-top,'#5b6468');
    for(const y of eastWest)rect(left,y,right-left,roadWidth,'#5b6468');
    for(const x of northSouth){
      for(let y=top;y<bottom;y+=55){
        if(clearOfCrossing(y,23,eastWest))rect(x+23,y,2,23,'#d6c5a1');
      }
    }
    for(const y of eastWest){
      for(let x=left;x<right;x+=55){
        if(clearOfCrossing(x,23,northSouth))rect(x,y+23,23,2,'#d6c5a1');
      }
    }
    for(const [x,y] of [[-385,-126],[-222,-138],[-207,108],[924,-85],[1031,335],[-300,355],[875,640],[267,608],[563,-130]]){
      tree(x,y);
    }
    for(const [footprint,style] of Town.extraBuildings)sideBuilding(footprint,style);
    c.drawImage(bg,0,0);
    building(850,66,120,105,'#9baaa6','#ff7a30','BANK');
    building(390,-167,120,99,'#a99d89','#d9c37f','NEWSPAPER');
    building(-255,274,125,99,'#8ba7ac','#c2dfda','LAUNDROMAT');
    building(885,274,120,99,'#c0997d','#ffad66','TEMP AGENCY');
    rect(402,-89,21,21,'#53473d');
    rect(405,-87,15,7,'#efddbc');
    for(const x of [-241,-222,-203]){
      rect(x,345,16,14,'#b9cbd0');
      rect(x+4,348,8,8,'#496777');
    }
    for(const entrance of Town.entrances){
      const [x,y]=entrance.footprint;
      if(x<0||x>=760||y<0||y>=400)drawEntrance(entrance);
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
    }
  }
  c=canvas.getContext('2d',{alpha:false});
  c.imageSmoothingEnabled=false;
  return (s,time,alpha,lightTime=s.time,arrivalProgress=1)=>{
    c.save();
    if(district){
      const camera=streetCamera(s,alpha,canvas,arrivalProgress);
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
          Math.max(3,Math.min(minimap.width-3,mapX+viewWidth/2)),
          Math.max(3,Math.min(minimap.height-3,mapY+viewHeight/2)),3,0,Math.PI*2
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
    for(const sign of signs)label(sign.name,sign.x,sign.y,sign.size,'#ffedc5');
    if(district&&s.objectiveRoom!=null){
      const {x,y}=Town.places[s.objectiveRoom].door;
      const rise=Math.round(Math.sin(time/220)*3);
      rect(x-5,y-37+rise,11,7,'#ff7a30');
      rect(x-3,y-30+rise,7,2,'#ff7a30');
      rect(x-1,y-28+rise,3,2,'#ff7a30');
    }
    if(s.player.target){const {x,y}=s.player.target;rect(x-4,y,9,2,'#fff1bf');}
    if(!s.player.hidden&&s.tick<300&&s.player.rank===0){
      rect(108,155,7,15,'#884b43');rect(124,155,7,15,'#4a585e');
      rect(108,148,7,7,'#e4b190');rect(124,148,7,7,'#deb797');
      rect(73,123,50,17,'#fff0ce');rect(109,140,5,5,'#fff0ce');
      label('I QUIT!',98,135,9,'#382826');
      rect(127,111,112,17,'#fff0ce');rect(130,128,5,15,'#fff0ce');
      label('Fine. We’re hiring.',183,123,9,'#382826');
    }
    const residents=Town.streetResidents(s);
    const actors=(s.player.hidden?residents:[...residents,s.player]).sort((a,b)=>a.y-b.y);
    for(const a of actors){
      const x=Math.round(a.prevX+(a.x-a.prevX)*alpha),y=Math.round(a.prevY+(a.y-a.prevY)*alpha),player=a===s.player;
      const moving=player?a.target||a.walking:a.x!==a.prevX||a.y!==a.prevY;
      const stride=moving?Math.round(Math.sin(time/100+(a.id||0))*2):0;
      rect(x-6,y-1,13,3,'#828478');rect(x-4,y-8,3,8+stride,'#323d43');rect(x+2,y-8,3,8-stride,'#323d43');
      const outfit=player?Town.outfitId(a):null;
      if(outfit==='baggy'){
        const color=Town.outfits[outfit].style;
        rect(x-7,y-8,6,8+stride,color);rect(x+1,y-8,6,8-stride,color);
      }
      rect(x-5,y-16,11,10,'#354347');rect(x-4,y-15,9,8,outfit==='jacket'||outfit==='blazer'?Town.outfits[outfit].style:a.color||'#ff7a30');
      if(outfit==='jacket')rect(x-4,y-10,9,2,'#ecd17c');
      if(outfit==='blazer')rect(x,y-15,2,6,'#f0e1ce');
      rect(x-4,y-24,8,9,'#3b4141');rect(x-3,y-22,6,6,'#e8b797');
      if(player){label('YOU',x,y-31,10,'#233336');rect(x-2,y-29,4,2,'#e1ac36');}
    }
    const {hour,minute}=Town.clock({time:lightTime});
    const daytime=hour+minute/60;
    const night=1-Math.max(0,Math.min(1,(daytime-5)/2,(21-daytime)/3));
    if(night>0){
      c.save();
      c.resetTransform();
      rect(0,0,canvas.width,canvas.height,'rgba(13, 23, 60,'+night*.62+')');
      c.restore();
      c.globalAlpha=night*.9;
      for(const place of Town.places){
        if(!place.door)continue;
        const {x,y}=place.door;
        rect(x-9,y<180?y-15:y+4,4,4,'#ffc477');
        rect(x+6,y<180?y-15:y+4,4,4,'#ffc477');
      }
    }
    c.restore();
  };
}

function streetCamera(state,alpha,canvas,arrivalProgress=1){
  const {player}=state;
  const wide=1-arrivalProgress*arrivalProgress*(3-2*arrivalProgress);
  const zoom=(1.28-.59*wide)*Math.max(canvas.width,canvas.height)/760;
  const centerX=player.prevX+(player.x-player.prevX)*alpha-115*wide;
  const centerY=player.prevY+(player.y-player.prevY)*alpha-30*wide;
  return {
    zoom,
    x:Math.round(centerX*zoom-canvas.width/2)/zoom,
    y:Math.round(centerY*zoom-canvas.height/2)/zoom
  };
}

function drawInterior(canvas,room){
  const ctx=canvas.getContext('2d',{alpha:false});
  function block(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  const palette={
    0:['#e3ad85','#945e57'],1:['#b6ba92','#65776e'],2:['#a4bcc4','#4b6674'],
    3:['#beda9e','#737e59'],5:['#c19f9b','#765960'],6:['#d3bc96','#77644f'],7:['#be8b77','#654a4a'],8:['#d2e0d8','#65827d'],9:['#e3d4b7','#596b68'],
    10:['#d2b591','#866f63'],11:['#b6cfd2','#738a95'],12:['#d2aa8c','#887867']
  };
  const [wall,floor]=palette[room];
  block(0,0,480,153,wall);
  block(0,153,480,97,floor);
  block(0,145,480,8,'#39454a');
  for(let x=0;x<480;x+=48)block(x,153,2,97,'#0002');
  for(let y=167;y<250;y+=19)block(0,y,480,1,'#0003');
  function windowAt(x){
    block(x,24,88,65,'#39454a');block(x+5,29,78,55,'#a9d2ce');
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
  0:{name:'Rosa',color:'#b65748',skin:'#dba17c'},
  1:{name:'The recruiter',color:'#465e6c',skin:'#e8b58d'},
  2:{name:'Sol',color:'#517eac',skin:'#ad7357'},
  3:{name:'June',color:'#557e55',skin:'#e4b592'},
  5:{name:'The landlord',color:'#806080',skin:'#c89272'},
  6:{name:'The town clerk',color:'#6a6b8e',skin:'#d4a581'},
  7:{name:'The bartender',color:'#9c634d',skin:'#c58b6b'},
  8:{name:'The doctor',color:'#e7e8d1',skin:'#af7758'},
  9:{name:'The teller',color:'#587b72',skin:'#dcac89'},
  10:{name:'Marin, the editor',color:'#815748',skin:'#dfab84'},
  11:{name:'Sam, the attendant',color:'#537782',skin:'#b98261'},
  12:{name:'Val, the dispatcher',color:'#626b4d',skin:'#d39c78'}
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
  return (time,talking)=>{
    const frame=Math.floor(time/85);
    if(frame===lastFrame&&talking===lastTalking)return;
    lastFrame=frame;
    lastTalking=talking;
    const x=196+Math.round(Math.sin(time/850)*3);
    const y=147+Math.round(Math.sin(time/410));
    const gesture=talking?Math.round(Math.sin(time/105)*5):0;
    function block(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
    ctx.drawImage(backdrop,0,0);
    block(x-18,y+27,39,6,'#17171555');
    block(x-11,y+8,8,22,'#34353e');block(x+4,y+8,8,22,'#34353e');
    block(x-15,y-17,30,31,host.color);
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
  };
}

function drawActivity(canvas,kind,progress){
  const ctx=canvas.getContext('2d');
  const {width,height}=canvas;
  const step=Math.floor(progress*10);
  function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h);}
  box(0,0,width,height,kind==='sleep'?'#242944':'#5b4a3c');
  box(0,71,width,25,'#252323');
  if(kind==='sleep'){
    box(52,61,135,12,'#748a98');
    box(60,51,28,10,'#e8ac87');
    box(88,48,82,13,'#ff7a30');
    ctx.fillStyle='#f4e5c9';
    ctx.font='bold 12px monospace';
    for(let i=0;i<3;i++)ctx.fillText('z',83+i*12,44-(step+i*5)%20);
    return;
  }
  const bob=step%2*3;
  box(96,51-bob,28,20,'#ff7a30');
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
