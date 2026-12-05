'use strict';
const el=id=>document.getElementById(id);
const canvas=document.querySelector('canvas'), draw=renderer(canvas), s=Town.create();
const keys=new Set(), p=s.player;
let paused=false,last=0,acc=0,online=false,busy=false,nextAgent=0;
function toggle(){paused=!paused;keys.clear();el('pause').textContent=paused?'Resume':'Pause';}
el('pause').onclick=toggle;
function act(){if(!paused){Town.interact(s);refresh();}}
el('act').onclick=act;
const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
window.addEventListener('keydown',e=>{
  if(directions[e.key]){e.preventDefault();keys.add(e.key);}
  if(e.key.toLowerCase()==='e'&&!e.repeat)act();
});
window.addEventListener('keyup',e=>keys.delete(e.key));
window.addEventListener('blur',()=>keys.clear());
canvas.addEventListener('pointerdown',e=>{
  if(paused)return;
  const box=canvas.getBoundingClientRect();
  p.target={x:Math.max(8,Math.min(752,(e.clientX-box.left)*760/box.width)),y:Math.max(158,Math.min(257,(e.clientY-box.top)*400/box.height))};
  canvas.focus();
});
function refresh(){
  el('cash').textContent='$'+p.cash;
  el('clock').textContent='DAY '+(1+Math.floor(s.tick/900))+' · '+['MORNING','MIDDAY','EVENING'][Math.floor(s.tick/300)%3];
  el('shift').textContent=s.claimed?'Shift filled · '+s.claimed:'Diner shift · $24';
  el('hint').textContent=s.claimed?'Another shift opens next period.':p.knows===s.issue?'Walk to Crown Diner and interact to work.':'Get a lead from the bus stop or a resident.';
  el('feed').replaceChildren(...s.log.map(msg=>{const li=document.createElement('li');li.textContent=msg;return li;}));
  el('people').replaceChildren(...s.people.map(a=>{
    const row=document.createElement('div');row.className='row';
    const name=document.createElement('span'),dot=document.createElement('i'),place=document.createElement('span');
    dot.style.backgroundColor=a.color;name.append(dot,a.name);place.textContent=Town.places[a.target].name;row.title=a.name+' is saving for '+a.goal+' ($'+a.cash+' / $'+a.savingsTarget+').';
    row.append(name,place);return row;
  }));
}
async function plan(){
  if(!online||busy)return;
  const a=s.people[nextAgent++%s.people.length],version=a.version,issue=s.issue;
  busy=true;
  try{
    const choices=Town.choices(s,a);
    const response=await fetch('/api/plan',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:a.name,cash:a.cash,goal:a.goal,savingsTarget:a.savingsTarget,shifts:a.shifts,hasLead:a.knows===issue,choices,destination:Town.places[a.target].name})});
    if(!response.ok)throw Error();
    const {action}=await response.json();
    if(!paused&&s.issue===issue&&a.version===version&&Town.decide(s,a,action)){
      Town.note(s,a.name+' chose to visit '+Town.places[a.target].name+'.');refresh();
    }
    el('mode').textContent='OpenRouter planner enabled';
  }catch{el('mode').textContent='Planner unavailable · local decisions active';}
  finally{busy=false;}
}
if(location.protocol.startsWith('http')){
  fetch('/api/status').then(r=>r.json()).then(v=>{online=v.enabled;if(online)el('mode').textContent='OpenRouter planner enabled';}).catch(()=>{});
}
const actors=[...s.people,p];
for(const a of actors){a.prevX=a.x;a.prevY=a.y;}
function update(){
  for(const a of actors){a.prevX=a.x;a.prevY=a.y;}
  let dx=0,dy=0;for(const key of keys){dx+=directions[key][0];dy+=directions[key][1];}
  p.walking=Boolean(dx||dy);
  if(p.walking){p.target=null;const len=Math.hypot(dx,dy);p.x=Math.max(8,Math.min(752,p.x+3*dx/len));p.y=Math.max(158,Math.min(257,p.y+3*dy/len));}
  Town.step(s);
  if(s.tick%10===1)refresh();
  if(s.tick%200===100)void plan();
}
let paintTime=0;
function frame(now){
  const dt=Math.min(100,now-(last||now));last=now;
  if(!paused){paintTime+=dt;acc+=dt;while(acc>=50){update();acc-=50;}}
  draw(s,paintTime,acc/50);requestAnimationFrame(frame);
}
update();refresh();requestAnimationFrame(frame);
