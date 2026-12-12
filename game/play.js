'use strict';
const el=id=>document.getElementById(id);
const canvas=el('street'), draw=renderer(canvas,el('minimap')), s=Town.create();
const landing=Town.create();
landing.player.hidden=true;
let drawLanding=renderer(el('landing-street'));
let started=false;
let dark=true;

function setIcon(id,symbol,label,pressed){
  const button=el(id);
  button.textContent=symbol;
  button.title=label;
  button.setAttribute('aria-label',label);
  if(pressed!==undefined)button.setAttribute('aria-pressed',String(pressed));
}
function applyTheme(){
  document.documentElement.dataset.theme=dark?'dark':'light';
  setIcon('theme',dark?'☾':'☀',dark?'Switch to light mode':'Switch to dark mode',dark);
}
try{dark=localStorage.getItem('networth-theme')!=='light';}catch{}
applyTheme();
el('theme').onclick=()=>{
  dark=!dark;
  applyTheme();
  try{localStorage.setItem('networth-theme',dark?'dark':'light');}catch{}
};
el('play').onclick=()=>{
  started=true;
  drawLanding=null;
  el('landing').hidden=true;
  document.querySelector('main').hidden=false;
  acc=0;
  update();
  refresh();
  el('arrival').showModal();
};
const keys=new Set(), p=s.player;
let paused=false,last=0,acc=0;
function updatePauseIcon(){setIcon('pause',paused?'▶':'⏸',paused?'Resume':'Pause',paused);}
function toggle(){paused=!paused;keys.clear();updatePauseIcon();}
updatePauseIcon();
el('pause').onclick=toggle;
const {weights,cardio,stock,delivery,snack,study,socialize,shifts,checkup,scuffle}=Town.balance;
const jobLabel=(name,{pay,energy,minutes,hours})=>name+' · $'+Town.money(pay)+' / '+energy+' energy / '+(hours?hours+' hr':minutes+' min');
const trainingLabel=(name,stat,{gain,energy,price,minutes})=>name+' · +'+gain+' '+stat+' / '+energy+' energy / '+minutes+' min'+(price?' / $'+price:'');
const rooms = {
  0: ['A cook quit after a fight outside. Shifts run from 8 AM to 11 PM. Pay goes straight to your checking account.',
    ['Talk to the owner', '', '', jobLabel('Work shift',shifts[1]), 'Talk about tomorrow’s opening shift']],
  1: ['Welcome to The Corp. We interview for clerk positions here, and office shifts run from 8 AM to 5 PM.',
    ['Start interview', 'Sign off and move on', 'Check the records', 'Work office shift',
      'Apply for manager', 'Inspect expense ledger', 'Apply for CEO', 'End the ghost contracts']],
  2: ['Lift weights to build strength or run intervals to improve fitness. The Market’s delivery job requires 40 strength points.', [trainingLabel('Lift weights','strength',weights), trainingLabel('Run intervals','fitness',cardio)]],
  3: ['Baggy pants are everywhere right now. Want to try a pair? I need help stocking shelves between 8 AM and 5 PM.',
    [jobLabel('Stock shelves',stock), jobLabel('Unload delivery',delivery), 'Buy baggy pants · $8', 'Buy snack · $'+snack.price]],
  5: ['Rent a place for 30 in-game days. Early cancellation refunds unused rent minus the cancellation fee.',
    [...Town.roomsForRent.map(({name,price,recovery})=>name+' · $'+price.toLocaleString('en-US')+' per month / Restore energy to '+recovery+'%'),
      'Sleep in your room','Cancel lease','Set alarm']],
  6: ['Study public records to qualify for The Corp. Management records can also be brought before council.',
    ['Bring the ledger before council', trainingLabel('Study the town records','intelligence',study),'Go public with the ledger · End this run']],
  7: ['The regulars are talking. If you join a scuffle, you could leave injured.',
    [trainingLabel('Trade stories with regulars','charisma',socialize), 'Join the scuffle · 12 energy / '+scuffle.minutes+' min']],
  8: ['A checkup restores up to 30% health. Come back every 30 days to avoid overdue health loss.', ['Get a checkup · $12 / '+checkup.minutes+' min']],
  9: ['Savings earn 0.1% per in-game day. The Juniper Fund can gain or lose value.',
    ['Save $25 from wallet', 'Move savings to checking', 'Buy one fund share', 'Sell all shares',
      'Open a free account', 'Deposit all wallet cash', 'Withdraw up to $25']]
};
let interviewing=false, dinerInterview=false, interviewHistory=[];
let shiftOffer=false;
let streetReplies=0, conversationEnded=false;
function availableActions(){
  if(room===0)return p.rank===0?[0]:p.rank===1?(p.shiftPromise?.status==='pending'?[3]:[3,4]):[];
  if(room===5)return p.lease?[Town.leaseActions.sleep,Town.leaseActions.cancel,Town.leaseActions.alarm]:Town.roomsForRent.map((_,index)=>index);
  if(room===6)return p.evidence&&p.ordinance?[0,1,2]:[0,1];
  if(room===9)return p.accountOpen?[6,5,0,1,2,3]:[4];
  if(room!==1)return rooms[room][1].map((_,index)=>index);
  if(p.rank<2)return interviewing?[1,2]:[0];
  if(p.rank===2)return [3,4];
  if(p.rank===3)return [3,5,6];
  return p.victory?[3]:[3,7];
}
function renderActions(){
  const event=Town.storyEvents[s.storyEvent];
  const actions=availableActions();
  if(event?.room===room)actions.push(99);
  function actionButton(index){
    const button=document.createElement('button');
    const label=index===99?event.label+' · '+(event.pay?'+$'+Town.money(event.pay)+' / ':'')+
      event.benefit+' / '+event.energy+' energy / '+event.minutes+' min':
      room===1&&index===3?jobLabel('Work office shift',shifts[p.rank]):rooms[room][1][index];
    const [title,details]=label.split(' · ');
    button.textContent=title;
    if(details){
      const meta=document.createElement('span');
      meta.className='action-details';
      meta.textContent=details.split(' / ').join('  •  ');
      button.append(meta);
    }
    button.onclick=()=>roomAction(index);
    return button;
  }
  if(room===3){
    const groups=[['Earn money',actions.filter(index=>index<2||index===99)],['Shop',actions.filter(index=>index===2||index===3)]];
    el('room-actions').replaceChildren(...groups.map(([title,items])=>{
      const group=document.createElement('section');
      group.className='action-group';
      const heading=document.createElement('h3');
      heading.textContent=title;
      const buttons=document.createElement('div');
      buttons.className='action-group-buttons';
      buttons.append(...items.map(actionButton));
      group.append(heading,buttons);
      return group;
    }));
  }else el('room-actions').replaceChildren(...actions.map(actionButton));
}
let chatEnabled=false, chattingWith=null, nearbyResident=null, calloutKey=null, chatPending=false;
const memoryTurns=24;
const conversations=new Map();
function residentMemory(id){
  if(!conversations.has(id)){
    let history=[];
    try{
      const saved=JSON.parse(localStorage.getItem('networth-resident-'+id)||'[]');
      if(Array.isArray(saved)&&saved.length%2===0&&saved.every((turn,index)=>
        turn?.role===(index%2?'assistant':'user')&&typeof turn.content==='string'&&
        turn.content.trim()&&turn.content.length<=500)){
        history=saved.slice(-memoryTurns);
      }
    }catch{}
    conversations.set(id,history);
  }
  return conversations.get(id);
}
function remember(id,turns){
  const memory=turns.slice(-memoryTurns);
  conversations.set(id,memory);
  try{localStorage.setItem('networth-resident-'+id,JSON.stringify(memory));}catch{}
}
const chat=el('chat');
function showChat(){
  if(!nearbyResident||room!==null)return;
  dinerInterview=false;
  shiftOffer=false;
  conversationEnded=false;
  streetReplies=0;
  chattingWith=nearbyResident;
  p.target=null;
  keys.clear();
  el('chat-name').textContent=chattingWith.name;
  el('chat-input').value='';
  el('chat-status').textContent=chatEnabled?'':'Chat is offline. Open the game through the local server with an OpenRouter key.';
  el('chat-input').disabled=!chatEnabled;
  renderChat();
  chat.showModal();
  if(chatEnabled)el('chat-input').focus();
}
function renderChat(){
  const history=dinerInterview?interviewHistory:residentMemory(chattingWith.id);
  el('chat-log').replaceChildren(...history.map(turn=>{
    const line=document.createElement('p');
    line.textContent=(turn.role==='user'?'You':chattingWith.name)+': '+turn.content;
    return line;
  }));
  el('chat-log').scrollTop=el('chat-log').scrollHeight;
  el('chat-send').disabled=!chatEnabled||chatPending||el('chat-input').disabled;
  el('chat-close').disabled=chatPending;
  el('promise-accept').hidden=!shiftOffer||Boolean(p.shiftPromise?.status==='pending');
  el('promise-accept').disabled=chatPending;
  el('chat-fallback').hidden=shiftOffer||!dinerInterview||p.rank!==0||s.issue<(p.retryAt||0);
  el('chat-fallback').disabled=chatPending;
}
el('talk').onclick=showChat;
el('chat-close').onclick=()=>{if(!chatPending)chat.close();};
chat.addEventListener('cancel',event=>{if(chatPending)event.preventDefault();});
el('chat-form').onsubmit=async event=>{
  event.preventDefault();
  const input=el('chat-input');
  const message=input.value.trim();
  if(!message||chatPending||!chatEnabled||input.disabled)return;
  const resident=chattingWith;
  const isInterview=dinerInterview;
  const previous=isInterview?interviewHistory:residentMemory(resident.id);
  const history=[...previous.slice(-(isInterview?5:memoryTurns)),{role:'user',content:message}];
  chatPending=true;
  renderChat();
  el('chat-status').textContent=resident.name+' is replying…';
  try{
    const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({resident:resident.id,interview:isInterview,shiftOffer,reference:s.people.some(a=>Town.friendship(s,a)>=2),friendship:Town.friendship(s,resident),baggy:p.baggy,history})});
    if(!response.ok)throw new Error('Chat unavailable');
    const {reply,verdict}=await response.json();
    if(isInterview)showRoomSpeech(reply);
    const turns=[...history,{role:'assistant',content:reply}];
    if(isInterview){
      interviewHistory=turns;
      if(shiftOffer){
        if(verdict==='hire')acceptOpening();
        if(verdict==='reject')el('chat-input').disabled=true;
      }else if(verdict==='hire'||verdict==='reject'){
        Town.finishDinerInterview(s,verdict==='hire');
        el('chat-input').disabled=true;
        renderActions();
        el('room-description').textContent=verdict==='hire'?'You got the job. Open a free checking account at the Bank before your first shift.':'The owner said no. Ask for spare change outside and come back in two periods.';
        refresh();
      }
    }else{
      remember(resident.id,turns);
      streetReplies++;
      if(streetReplies>=Town.conversationPatience(s,resident)){
        conversationEnded=true;
        el('chat-input').disabled=true;
        Town.leaveConversation(s,resident);
      }
    }
    if(chattingWith===resident&&input.value.trim()===message)input.value='';
    el('chat-status').textContent=conversationEnded?resident.name+': I’ve got to get going. See you around.':'';
  }catch{
    el('chat-status').textContent=isInterview?'Could not get a reply. Retry or use answer choices.':'Could not get a reply. Try sending again.';
  }finally{chatPending=false;renderChat();}
};
function checkProximity(){
  if(room!==null||chat.open){el('callout').hidden=true;calloutKey=null;return;}
  nearbyResident=null;
  let nearest=p.baggy?42:26;
  for(const resident of Town.streetResidents(s)){
    const distance=Math.hypot(p.x-resident.x,p.y-resident.y);
    if(distance<nearest){nearest=distance;nearbyResident=resident;}
  }
  const level=nearbyResident?Town.friendship(s,nearbyResident):0;
  const key=[nearbyResident?.id,level,s.issue,p.baggy,p.energy<2].join('|');
  if(key===calloutKey)return;
  calloutKey=key;
  el('callout').hidden=!nearbyResident;
  el('talk').hidden=!nearbyResident;
  el('friendship').hidden=!nearbyResident;
  el('befriend').hidden=!nearbyResident;
  el('friendship-meter').value=level;
  el('friendship-value').textContent=level+'/3';
  el('befriend').disabled=level===3||p.friends?.[nearbyResident?.id]?.period===s.issue||p.energy<2;
  el('beg').hidden=!nearbyResident||p.rank!==0;
  el('beg').disabled=p.lastAsk===s.issue;
  const greeting=nearbyResident?nearbyResident.name+': '+(Town.gossip(s,nearbyResident)||
    (residentMemory(nearbyResident.id).length?'Hey, good to see you again.':p.baggy?'Nice pants. Good to see you.':'Hey. I’m on my way somewhere.')):'';
  el('callout-text').textContent=greeting;
}
el('befriend').onclick=()=>{
  if(nearbyResident&&Town.befriend(s,nearbyResident)){checkProximity();refresh();}
};

el('beg').onclick=()=>{
  const response=Town.beg(s,nearbyResident);
  if(response){el('callout-text').textContent=response;el('beg').disabled=true;refresh();}
};
const localInterviewDialog=el('local-interview');
let interviewAnswers=[];
function openLocalInterview(){
  if(chat.open)chat.close();
  interviewAnswers=[];
  renderInterviewQuestion();
  localInterviewDialog.showModal();
}
function renderInterviewQuestion(){
  const question=Town.interviewQuestions[interviewAnswers.length];
  el('interview-question').textContent=question.prompt;
  el('interview-answers').replaceChildren(...question.answers.map((answer,index)=>{
    const button=document.createElement('button');
    button.textContent=answer;
    button.onclick=()=>{
      interviewAnswers.push(index);
      if(interviewAnswers.length<Town.interviewQuestions.length){renderInterviewQuestion();return;}
      const hired=Town.localInterview(s,interviewAnswers);
      localInterviewDialog.close();
      showRoomSpeech(hired?'You’re hired. Open a checking account at the Bank before your first shift.':
        'I need someone dependable during the rush. Come back after two periods and we’ll try again.');
      renderActions();
      refresh();
    };
    return button;
  }));
  if(localInterviewDialog.open)el('interview-answers').firstElementChild.focus();
}
el('chat-fallback').onclick=openLocalInterview;
el('interview-close').onclick=()=>localInterviewDialog.close();
function acceptOpening(){
  if(!Town.reserveOpening(s))return;
  el('chat-input').disabled=true;
  showRoomSpeech('Rosa: See you at 8 tomorrow morning. Remember to set your alarm.');
  renderActions();
  renderChat();
  refresh();
}
function openShiftOffer(){
  shiftOffer=true;
  dinerInterview=true;
  conversationEnded=false;
  chattingWith={id:-1,name:'Rosa, diner owner'};
  const last=p.shiftPromise?.status;
  const reminder=last==='kept'?'You showed up last time. ':last==='missed'?'Kit had to cover for you last time. ':'';
  interviewHistory=[{role:'assistant',content:reminder+'Can you cover tomorrow’s opening shift at 8 AM? I’ll give it to Kit if you’re more than 30 minutes late.'}];
  el('chat-name').textContent=chattingWith.name;
  el('chat-input').value='';
  el('chat-input').disabled=!chatEnabled;
  el('chat-status').textContent='';
  renderChat();
  chat.showModal();
}
el('promise-accept').onclick=()=>{
  acceptOpening();
  chat.close();
};
function openInterview(){
  shiftOffer=false;
  if(s.issue<(p.retryAt||0)){
    el('room-description').textContent='The owner needs more time. Try again in '+(p.retryAt-s.issue)+' period(s).';
    return;
  }
  if(!chatEnabled){openLocalInterview();return;}
  dinerInterview=true;
  conversationEnded=false;
  chattingWith={id:-1,name:'Rosa, diner owner'};
  interviewHistory=[{role:'assistant',content:'My cook just walked out. Tell me why I should trust you with a busy shift.'}];
  el('chat-name').textContent=chattingWith.name;
  el('chat-input').value='';
  el('chat-input').disabled=!chatEnabled;
  el('chat-status').textContent=chatEnabled?'':'The interview needs an OpenRouter key on the local server.';
  renderChat();
  chat.showModal();
  if(chatEnabled)el('chat-input').focus();
}
let room = null;
let interiorScene=null;
let speakingUntil=0;
const reduceInteriorMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function showRoomSpeech(message){
  el('room-description').textContent=message;
  speakingUntil=performance.now()+Math.min(3200,1200+message.length*12);
}
function paintInterior(now){
  if(interiorScene)interiorScene(reduceInteriorMotion?0:now,now<speakingUntil);
}
let lastDoor = null;
function nearbyRoom(){
  const door=Town.doorAt(p);
  return door===-1?undefined:String(door);
}
function leave(){
  lastDoor=String(room);
  keys.clear();
  room=null;
  interiorScene=null;
  el('interior').hidden=true;
  el('bank-statement').hidden=true;
  canvas.focus();
  refresh();
}
el('leave').onclick=leave;
const cutscene=el('cutscene');
let activityScene=null;
const activityTitles={
  sleep:'Sleeping',cook:'Working the diner shift',office:'Working at The Corp',
  study:'Studying',stock:'Working at the Market',lift:'Working out',social:'Talking with the regulars',
  scuffle:'Caught in a scuffle',doctor:'Getting a checkup',records:'Reviewing records'
};
function animateActivity(kind,previousTime,done){
  keys.clear();
  p.target=null;
  p.walking=false;
  const duration=matchMedia('(prefers-reduced-motion: reduce)').matches?350:1200;
  activityScene={kind,previousTime,done,duration,start:performance.now()};
  el('cutscene-title').textContent=activityTitles[kind];
  cutscene.showModal();
}
cutscene.addEventListener('cancel',event=>event.preventDefault());
function activityKind(location,index,event){
  if(index===99)return {extra_shift:'cook',market_favor:'stock',quiet_witness:'social',review_ledger:'records'}[event];
  if(location===0&&index===3)return 'cook';
  if(location===1&&index===3)return 'office';
  if(location===5&&index===Town.leaseActions.sleep)return 'sleep';
  if(location===6&&index===1)return 'study';
  if(location===2)return 'lift';
  if(location===3&&index<2)return 'stock';
  if(location===7)return index===0?'social':'scuffle';
  if(location===8)return 'doctor';
  return null;
}
function roomAction(index){
  if(paused)return;
  if(!Town.isOpen(s,room)){showRoomSpeech('It’s closing time. Head back to the street.');return;}
  if(room===5&&index===Town.leaseActions.alarm){openAlarm();return;}
  if(room===0&&index===0){openInterview();return;}
  if(room===0&&index===4){openShiftOffer();return;}
  if(room===1&&index===0)interviewing=true;
  const kind=activityKind(room,index,s.storyEvent);
  const previousTime=s.time;
  const previousEnergy=p.energy;
  const previousCash=p.cash;
  const message=Town.useRoom(s,room,index);
  function showResult(){
    renderActions();
    showRoomSpeech(message);
    if(room!==null)(el('room-actions').querySelector('button')||el('leave')).focus();
    refresh();
  }
  if(kind&&(s.time!==previousTime||p.energy!==previousEnergy||p.cash!==previousCash)){
    animateActivity(kind,previousTime,showResult);
  }else showResult();
}
function enter(id){
  room=Number(id);
  if(s.trackedRoom===room)s.trackedRoom=null;
  interviewing=false;
  keys.clear();
  p.target=null;
  const [description]=rooms[room];
  const daysUntilCheckup=Math.max(0,Math.ceil((p.checkupAt+Town.ticksPerMonth-s.time)/Town.ticksPerDay));
  el('room-title').textContent=Town.places[room].name;
  el('interior').dataset.room=id;
  interiorScene=createInteriorScene(el('room-art'),room);
  el('room-speaker').textContent=interiorHosts[room].name;
  el('bank-statement').hidden=room!==9;
  showRoomSpeech(room===8?description+' '+(daysUntilCheckup?'Next checkup in '+daysUntilCheckup+' days.':'Your checkup is due.'):description);
  paintInterior(performance.now());
  renderActions();
  el('interior').hidden=false;
  (el('room-actions').querySelector('button')||el('leave')).focus();
  refresh();
}
el('fullscreen').onclick=async ()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{
    Town.note(s,'Use your browser’s fullscreen command.');refresh();
  }
};
function updateFullscreenIcon(){
  const fullscreen=Boolean(document.fullscreenElement);
  resizeStreet();
  setIcon('fullscreen',fullscreen?'⊡':'⛶',fullscreen?'Exit fullscreen':'Enter fullscreen',fullscreen);
}
function resizeStreet(){
  let width=760;
  let height=400;
  if(document.fullscreenElement){
    const stage=canvas.parentElement;
    if(!stage.clientWidth||!stage.clientHeight)return;
    const scale=760/Math.max(stage.clientWidth,stage.clientHeight);
    width=Math.max(1,Math.round(stage.clientWidth*scale));
    height=Math.max(1,Math.round(stage.clientHeight*scale));
  }
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
}
if(typeof ResizeObserver==='function')new ResizeObserver(resizeStreet).observe(canvas.parentElement);
window.addEventListener('resize',resizeStreet);
document.addEventListener('fullscreenchange',updateFullscreenIcon);
updateFullscreenIcon();
const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]};
window.addEventListener('keydown',e=>{
  if(!started||ending.open||localInterviewDialog.open||cutscene.open||closedDoor.open||chat.open||el('arrival').open||el('inventory').open||alarm.open||debugDialog.open||el('schedule').open)return;
  if(e.key==='F2'){e.preventDefault();el('debug-open').hidden=false;openDebug();return;}
  if(e.key==='Escape'&&room!==null){leave();return;}
  if(room===null&&Object.hasOwn(directions,e.key)){e.preventDefault();keys.add(e.key);}
});
window.addEventListener('keyup',e=>keys.delete(e.key));
window.addEventListener('blur',()=>keys.clear());
canvas.addEventListener('pointerdown',e=>{
  if(paused||room!==null)return;
  const box=canvas.getBoundingClientRect();
  const camera=streetCamera(s,acc/50,canvas);
  const point=streetPoint(
    camera.x+(e.clientX-box.left)*canvas.width/box.width/camera.zoom,
    camera.y+(e.clientY-box.top)*canvas.height/box.height/camera.zoom
  );
  const [target,...route]=Town.destination(p,point);
  p.target=target;
  p.route=route;
  if(Town.doorAt(route.at(-1)||target)===Number(lastDoor)&&lastDoor!==null)lastDoor=null;
  canvas.focus();
});
const statDisplays=new Map();
for(const name of ['energy','health','charisma','intelligence','strength','fitness']){
  const bounded=name==='energy'||name==='health';
  const label=document.createElement(bounded?'label':'div');
  label.className=bounded?'stat':'stat stat-number';
  label.append(name[0].toUpperCase()+name.slice(1));
  let meter=null;
  if(bounded){
    meter=document.createElement('meter');
    meter.max=100;
    label.append(meter);
  }
  const value=document.createElement('span');
  label.append(value);
  el('stats').append(label);
  statDisplays.set(name,{meter,value});
}
function renderBackpack(){
  const items=['Wallet · $'+Town.money(p.cash),p.baggy?'Baggy pants · equipped':'Casual clothes · equipped'];
  items.push(Number.isInteger(p.alarm)?'Alarm · '+showAlarmTime(p.alarm):'Alarm · off');
  if(p.bag.snacks)items.push('Snacks · '+p.bag.snacks+' · +'+snack.gain+' energy each');
  if(p.evidence)items.push('Copy of The Corp ledger');
  el('inventory-items').replaceChildren(...items.map(item=>{
    const line=document.createElement('li');
    line.textContent=item;
    return line;
  }));
  el('eat').disabled=!p.bag.snacks||p.energy===100;
}
const alarm=el('alarm');
function showAlarmTime(minutes){
  const hour=Math.floor(minutes/60);
  return (hour%12||12)+':'+String(minutes%60).padStart(2,'0')+(hour<12?' AM':' PM');
}
function openAlarm(){
  keys.clear();
  p.target=null;
  const minutes=p.alarm??480;
  el('alarm-time').value=String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
  el('alarm-off').disabled=!Number.isInteger(p.alarm);
  alarm.showModal();
}
function finishAlarm(message){
  alarm.close();
  if(el('inventory').open)renderBackpack();
  if(room===5)showRoomSpeech(message);
  else el('activity').textContent=message;
}
el('backpack-alarm').onclick=openAlarm;
el('alarm-close').onclick=()=>alarm.close();
el('alarm-off').onclick=()=>{p.alarm=null;finishAlarm('Alarm turned off.');};
el('alarm-form').onsubmit=event=>{
  event.preventDefault();
  const [hour,minute]=el('alarm-time').value.split(':').map(Number);
  if(!Number.isInteger(hour)||!Number.isInteger(minute))return;
  p.alarm=hour*60+minute;
  finishAlarm('Alarm set for '+showAlarmTime(p.alarm)+'.');
};
el('backpack').onclick=()=>{
  keys.clear();
  p.target=null;
  renderBackpack();
  el('inventory').showModal();
};
el('close-backpack').onclick=()=>el('inventory').close();
el('eat').onclick=()=>{Town.eat(s);renderBackpack();refresh();};
el('street-sleep').onclick=()=>{
  if(room!==null||paused)return;
  keys.clear();
  const previousTime=s.time;
  const message=Town.sleep(s);
  function showResult(){
    el('activity').textContent=message;
    refresh();
  }
  if(s.time!==previousTime)animateActivity('sleep',previousTime,showResult);
  else showResult();
};
const debugDialog=el('debug');
const debugInputs=new Map();
for(const [name,label,max,step] of [
  ['cash','Wallet cash',Town.cashLimit,.01],['checking','Checking',1000000,.01],['energy','Energy',100,1],['health','Health',100,1],
  ['charisma','Charisma',1000000,1],['intelligence','Intelligence',1000000,1],
  ['strength','Strength',1000000,1],['fitness','Fitness',1000000,1],
  ['shifts','Shifts at this rank',1000,1]
]){
  const input=document.createElement('input');
  input.type='number';input.required=true;input.min=0;input.max=max;input.step=step;
  const field=document.createElement('label');
  field.append(label,input);el('debug-fields').append(field);
  debugInputs.set(name,input);
}
const debugRank=document.createElement('select');
['New in town','Diner cook','Corp clerk','Corp manager','Corp CEO'].forEach((title,rank)=>{
  debugRank.add(new Option(title,rank));
});
const debugTime=document.createElement('input');
debugTime.type='time';debugTime.required=true;
for(const [label,input] of [['Career',debugRank],['Time of day',debugTime]]){
  const field=document.createElement('label');
  field.append(label,input);el('debug-fields').append(field);
}
function openDebug(){
  keys.clear();
  p.target=null;
  const {hour,minute}=Town.clock(s);
  debugTime.value=String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');
  debugRank.value=p.rank;
  for(const [name,input] of debugInputs)input.value=Math.min(p[name],Number(input.max));
  debugInputs.get('checking').disabled=!p.accountOpen;
  el('debug-hire').disabled=p.rank!==0;
  debugDialog.showModal();
}
function closeDebug(){
  debugDialog.close();
  if(room!==null)renderActions();
  refresh();
}
el('debug-open').hidden=new URLSearchParams(location.search).get('debug')!=='1';
el('debug-open').onclick=openDebug;
el('debug-close').onclick=closeDebug;
el('debug-hire').onclick=()=>{
  p.retryAt=0;
  Town.finishDinerInterview(s,true);
  if(room===0)showRoomSpeech('Debug: Rosa hired you as a diner cook.');
  closeDebug();
};
el('debug-form').onsubmit=event=>{
  event.preventDefault();
  for(const [name,input] of debugInputs){
    if(!input.disabled&&Number.isFinite(input.valueAsNumber))p[name]=input.valueAsNumber;
  }
  const nextRank=Number(debugRank.value);
  if(nextRank!==p.rank){
    p.rank=nextRank;
    p.retryAt=0;
    if(nextRank<4)p.victory=false;
  }
  const [hour,minute]=debugTime.value.split(':').map(Number);
  const current=Town.clock(s);
  const desiredMinutes=hour*60+minute;
  if(desiredMinutes!==current.hour*60+current.minute){
    const elapsed=(current.day-1)*1440+desiredMinutes-480;
    s.time=Math.max(0,elapsed>=0?elapsed:elapsed+1440)*Town.ticksPerDay/1440;
  }
  closeDebug();
};
let narratorPending=false;
async function narrate(stage){
  narratorPending=true;
  const p=s.player;
  const options=Object.entries(Town.storyEvents).filter(([,event])=>event.stage===stage);
  const fallback=stage==='first_job'&&p.energy<20?'market_favor':options[0][0];
  let event=fallback;
  if(chatEnabled){
    try{
      const response=await fetch('/api/narrate',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({stage,cash:p.cash,energy:p.energy,charisma:p.charisma})
      });
      if(response.ok)event=(await response.json()).event;
    }catch{}
  }
  narratorPending=false;
  if(Town.storyStage(s)!==stage)return;
  if(!Town.setStoryEvent(s,event))Town.setStoryEvent(s,fallback);
  if(room!==null)renderActions();
  refresh();
}
const ending=el('ending');
function showEnding(){
  if(!p.ending||ending.open)return;
  keys.clear();
  p.target=null;
  const ruler=p.ending==='ruler';
  el('ending-title').textContent=ruler?'Ruler of the World':'Whistleblower';
  el('ending-copy').textContent=ruler?
    'You ended the ghost contracts from the CEO’s office. Networth Ave now takes its cues from you.':
    'You went public with the ledger. The town knows who exposed the contracts, and the CEO seat goes to someone else.';
  ending.showModal();
}
ending.addEventListener('cancel',event=>event.preventDefault());
el('play-again').onclick=()=>location.reload();
el('objective-route').onclick=()=>{
  const objective=Town.objective(s);
  if(objective.room===null||paused)return;
  s.trackedRoom=objective.room;
  if(room!==null)leave();
  const [target,...route]=Town.destination(p,Town.places[objective.room].door);
  p.target=target;
  p.route=route;
  if(lastDoor===String(objective.room))lastDoor=null;
  canvas.focus();
};
el('schedule-open').onclick=()=>{
  keys.clear();
  p.target=null;
  const rows=Town.places.map((place,id)=>{
    const row=document.createElement('li');
    const hours=Town.hours[id];
    const shift=id===0?shifts[1]:id===1?shifts[Math.max(2,p.rank)]:null;
    row.textContent=place.name+' · '+(hours?hours.map(hour=>showAlarmTime(hour*60)).join('–'):'Always open')+
      (shift?' · '+shift.hours+' hr shift, latest start '+showAlarmTime((hours[1]-shift.hours)*60):'');
    return row;
  });
  el('schedule-hours').replaceChildren(...rows);
  const promise=p.shiftPromise;
  el('schedule-promise').textContent=promise?
    'Rosa’s opening shift · Day '+Town.clock({time:promise.start}).day+' at 8 AM · '+promise.status:
    'No shift promises yet.';
  el('schedule').showModal();
};
el('schedule-close').onclick=()=>el('schedule').close();
function refresh(){
  if(s.storyEvent&&((Town.storyEvents[s.storyEvent].stage==='first_job'&&p.rank>1)||p.ordinance))s.storyEvent=null;
  const stage=Town.storyStage(s);
  if(stage&&!narratorPending)void narrate(stage);
  const event=Town.storyEvents[s.storyEvent];
  el('story-beat').textContent=event?event.text+' Visit '+Town.places[event.room].name+'.':'';
  const account=Town.bankStatement(s);
  el('cash').textContent='$'+Town.money(p.cash)+' / $'+Town.cashLimit;
  el('net-worth').textContent='Net worth $'+Town.money(account.netWorth);
  if(room===9){
    el('bank-statement').textContent=(p.accountOpen?'Checking $'+Town.money(account.checking)+' · ':'')+'Savings $'+Town.money(account.savings)+
      ' · Fund $'+Town.money(account.price)+'/share · '+account.fundShares+
      ' owned ($'+Town.money(account.holdings)+')';
  }
  for(const [name,{meter,value}] of statDisplays){
    if(meter)meter.value=p[name];
    value.textContent=p[name]+(meter?'%':'');
  }
  if(room===5){
    const lease=p.lease;
    const details=lease?Town.roomsForRent[lease.room]:null;
    el('lease-statement').hidden=!details;
    if(details)el('lease-statement').textContent=details.name+' · '+Math.ceil((lease.until-s.time)/Town.ticksPerDay)+
      ' days left · $'+details.cancelFee+' cancellation fee';
  }else el('lease-statement').hidden=true;
  el('street-sleep').disabled=room!==null||paused||p.energy>=50;
  const {day,hour,minute}=Town.clock(s);
  el('clock').textContent='Day '+day+' · '+(hour%12||12)+':'+String(minute).padStart(2,'0')+' '+(hour<12?'AM':'PM');
  el('shift').textContent=p.victory?'Networth Ave answers to you':['New in town','Diner cook','Corp clerk','Corp manager','Corp CEO'][p.rank];
  const objective=Town.objective(s);
  s.objectiveRoom=objective.room;
  if(s.trackedRoom!==objective.room)s.trackedRoom=null;
  if(el('hint').textContent!==objective.text)el('hint').textContent=objective.text;
  el('objective-route').hidden=objective.room===null;
  showEnding();
  el('feed').replaceChildren(...s.log.map(msg=>{const li=document.createElement('li');li.textContent=msg;return li;}));
}
if(location.protocol.startsWith('http')){
  fetch('/api/status').then(response=>response.json()).then(status=>{
    chatEnabled=status.chat;
    if(chat.open&&chatEnabled){
      el('chat-input').disabled=false;
      renderChat();
      el('chat-status').textContent='';
    }
  }).catch(()=>{});
}
const actors=[...s.people,p];
for(const a of actors){a.prevX=a.x;a.prevY=a.y;}
function streetPoint(x,y){
  const {left,right,top,bottom}=Town.bounds;
  return {x:Math.max(left,Math.min(right,x)),y:Math.max(top,Math.min(bottom,y))};
}
function update(){
  for(const a of actors){a.prevX=a.x;a.prevY=a.y;}
  let dx=0,dy=0;for(const key of keys){dx+=directions[key][0];dy+=directions[key][1];}
  p.walking=Boolean(dx||dy);
  if(p.walking){p.target=null;const len=Math.hypot(dx,dy);Town.walk(s,streetPoint(p.x+3*dx/len,p.y+3*dy/len),3);}
  Town.step(s,chat.open&&!dinerInterview&&!conversationEnded?chattingWith:null);
  const door=nearbyRoom();
  if(door!==lastDoor)lastDoor=null;
  if(room===null&&door!==undefined&&door!==lastDoor){
    if(Town.isOpen(s,Number(door)))enter(door);
    else showClosedDoor(door);
  }
  checkProximity();
  if(s.tick%10===1)refresh();
}
const closedDoor=el('closed-door');
function showClosedDoor(id){
  if(closedDoor.open)return;
  lastDoor=id;
  keys.clear();
  p.target=null;
  p.walking=false;
  const [opens]=Town.hours[id];
  const hour=(opens%12||12)+(opens<12?' AM':' PM');
  el('closed-door-title').textContent=Town.places[id].name+' is closed';
  el('closed-door-hours').textContent='Opens at '+hour+'.';
  closedDoor.showModal();
}
el('leave-closed-door').onclick=()=>closedDoor.close();
let paintTime=0;
for(const resident of landing.people){
  resident.prevX=resident.x;
  resident.prevY=resident.y;
}
function frame(now){
  const dt=Math.min(100,now-(last||now));
  last=now;
  if(!started){
    acc+=dt;
    while(acc>=50){
      for(const resident of landing.people){
        resident.prevX=resident.x;
        resident.prevY=resident.y;
      }
      Town.step(landing);
      acc-=50;
    }
    drawLanding(landing,now,acc/50);
  }else{
    if(activityScene){
      const scene=activityScene;
      const progress=Math.max(0,Math.min(1,(now-scene.start)/scene.duration));
      const time=scene.previousTime+(s.time-scene.previousTime)*progress;
      if(room===null)draw(s,paintTime,acc/50,time);
      else paintInterior(now);
      drawActivity(el('cutscene-art'),scene.kind,progress);
      if(progress===1){
        activityScene=null;
        cutscene.close();
        scene.done();
      }
      requestAnimationFrame(frame);
      return;
    }
    if(!paused&&!el('arrival').open&&!el('inventory').open&&!alarm.open&&!debugDialog.open&&!el('schedule').open&&!closedDoor.open&&!localInterviewDialog.open&&!ending.open){
      paintTime+=dt;
      acc+=dt;
      while(acc>=50&&!closedDoor.open&&!localInterviewDialog.open&&!ending.open){update();acc-=50;}
    }
    if(room===null)draw(s,paintTime,acc/50);
    else paintInterior(now);
  }
  requestAnimationFrame(frame);
}
el('arrive').onclick=()=>el('arrival').close();
requestAnimationFrame(frame);
