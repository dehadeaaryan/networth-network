'use strict';
function renderer(canvas){
  const bg=document.createElement('canvas');bg.width=760;bg.height=400;
  let c=bg.getContext('2d');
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
    rect(x+8,y+38,w-16,22,'#313e42');label(name,x+w/2,y+54,14,'#ffedc5');
    for(let i=9;i<w-12;i+=13)rect(x+i,y+60,13,5,(i-9)%26?accent:'#f1d9ae');
    rect(x+14,y+66,w-64,h-72,'#566d70');rect(x+21,y+68,4,h-77,'#a3b8ac');
    rect(x+w-40,y+64,27,h-66,'#39474a');rect(x+w-36,y+69,18,15,'#9fb5ab');
  }
  function tree(x,y){rect(x-4,y,8,20,'#635845');rect(x-17,y-17,32,23,'#416759');rect(x-12,y-24,22,29,'#699373');rect(x-15,y-16,16,9,'#85a578');}
  rect(0,0,760,400,'#aac4bc');
  for(let i=0;i<28;i++){const h=12+(i*31)%29;rect(i*31,46-h,25,h,'#8ba6a1');}
  rect(0,46,760,354,'#8f997e');rect(0,143,760,125,'#c6bea8');rect(0,182,760,49,'#5b6468');
  for(let x=0;x<760;x+=50){rect(x,205,23,2,'#d6c5a1');rect(x,148,1,32,'#aaa591');rect(x,233,1,26,'#aaa591');}
  for(const x of [73,514])for(let y=185;y<230;y+=8)rect(x,y,22,4,'#d6d1ba');
  building(35,43,198,105,'#bf7865','#e39d7b','CROWN DINER');
  building(275,35,207,112,'#a6ae94','#cfcca2','UNION PRESS');
  building(540,42,170,105,'#b7a48e','#dbc7a4','CIVIC HALL');
  building(38,272,194,97,'#8da990','#e0c988','JUNE MARKET');
  building(532,270,183,104,'#ae887c','#d4a993','WALK-UPS');
  rect(319,295,115,6,'#405656');rect(324,301,4,44,'#485e5b');rect(425,301,4,44,'#485e5b');
  rect(333,303,81,26,'#9cb5a7');label('BUS STOP',373,321,13,'#324848');rect(337,332,67,5,'#806955');
  for(const [x,y] of [[12,127],[255,130],[505,131],[738,128],[260,316],[477,296],[17,328],[735,348]])tree(x,y);
  c=canvas.getContext('2d',{alpha:false});
  return (s,time,alpha)=>{
    c.drawImage(bg,0,0);
    if(s.player.target){const {x,y}=s.player.target;rect(x-4,y,9,2,'#fff1bf');}
    const actors=[...s.people,s.player].sort((a,b)=>a.y-b.y);
    for(const a of actors){
      const x=Math.round(a.prevX+(a.x-a.prevX)*alpha),y=Math.round(a.prevY+(a.y-a.prevY)*alpha),player=a===s.player;
      const moving=player?a.target||a.walking:Math.hypot(a.x-Town.places[a.target].x,a.y-Town.places[a.target].y)>2;
      const stride=moving?Math.round(Math.sin(time/100+(a.id||0))*2):0;
      rect(x-6,y-1,13,3,'#828478');rect(x-4,y-8,3,8+stride,'#323d43');rect(x+2,y-8,3,8-stride,'#323d43');
      rect(x-5,y-16,11,10,'#354347');rect(x-4,y-15,9,8,a.color||'#f2c556');
      rect(x-4,y-24,8,9,'#3b4141');rect(x-3,y-22,6,6,'#e8b797');
      if(player){label('YOU',x,y-31,10,'#233336');rect(x-2,y-29,4,2,'#e1ac36');}
    }
  };
}
