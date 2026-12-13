'use strict';
const el=id=>document.getElementById(id);
const main=document.querySelector('main');
const arrival=el('arrival');
let arrivalStarted=null;
const arrivalMotion=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=el('street'), draw=renderer(canvas,el('minimap')), s=Town.create();
const landing=Town.create();
landing.player.hidden=true;
let drawLanding=renderer(el('landing-street'));
let started=false;
let dark=true;

function setIcon(id,symbol,label,pressed){
  const button=el(id);
  button.textContent=symbol;
  button.parentElement.dataset.tooltip=label;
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
  arrivalStarted=performance.now();
  main.classList.add('arriving');
  main.hidden=false;
  arrival.hidden=false;
  canvas.tabIndex=-1;
  resizeStreet();
  el('arrival-title').focus({preventScroll:true});
};
const keys=new Set(), p=s.player;
let paused=false,last=0,acc=0;
function updatePauseIcon(){setIcon('pause',paused?'▶':'⏸',paused?'Resume':'Pause',paused);}
function toggle(){paused=!paused;keys.clear();updatePauseIcon();}
updatePauseIcon();
el('pause').onclick=toggle;
const {laundry,temp,weights,cardio,stock,delivery,technique,workshop,study,socialize,shifts,checkup,scuffle}=Town.balance;
const jobLabel=(name,{pay,energy,minutes,hours})=>name+' · $'+Town.money(pay)+' / '+energy+' energy / '+(hours?hours+' hr':minutes+' min');
const trainingLabel=(name,stat,{gain,energy,price,minutes})=>name+' · +'+gain+' '+stat+' / '+energy+' energy / '+minutes+' min'+(price?' / $'+price:'');
const recoveryLabel=({energy,health})=>[
  energy?'+'+energy+' energy':'',health?'+'+health+' health':''
].filter(Boolean).join(' / ');
const mealLabel=food=>food.name+' · $'+food.price+' / '+recoveryLabel(food)+' / '+food.minutes+' min';
const rooms = {
  0: ['A cook quit after a fight outside. Shifts run from 8 AM to 11 PM. Pay goes straight to your checking account.',
    ['Talk to the owner', '', '', jobLabel('Work shift',shifts[1]), 'Talk about tomorrow’s opening shift', 'Ask Rosa what happened', ...Town.dinerMeals.map(mealLabel)]],
  1: ['Welcome to The Corp. We interview for clerk positions here, and office shifts run from 8 AM to 5 PM.',
    ['Start interview', 'Sign off and move on', 'Check the records', 'Work office shift',
      'Apply for manager', 'Inspect expense ledger', 'Apply for CEO', 'End the ghost contracts']],
  2: ['Lift weights to build strength or run intervals to improve fitness. The Market’s delivery job requires 40 strength points.', [trainingLabel('Lift weights','strength',weights), trainingLabel('Run intervals','fitness',cardio), trainingLabel('Practice lifting form','strength',technique)]],
  3: ['Baggy pants are still in. Try on a new outfit, pack food for later, or ask about paid work.',
    [jobLabel('Stock shelves',stock), jobLabel('Unload delivery',delivery), ...Town.marketStock.map(()=>null)]],
  5: ['Rent a place for 30 in-game days. Early cancellation refunds unused rent minus the cancellation fee.',
    [...Town.roomsForRent.map(({name,price,recovery})=>name+' · $'+price.toLocaleString('en-US')+' per month / Restore energy to '+recovery+'%'),
      'Sleep in your room','Cancel lease','Set alarm']],
  6: ['Study public records to qualify for The Corp. Management records can also be brought before council.',
    ['Bring the ledger before council', trainingLabel('Study the town records','intelligence',study),'Go public with the ledger · End this run', 'Practice public speaking · +2 charisma / +2 intelligence / '+workshop.energy+' energy / '+workshop.minutes+' min']],
  7: ['The regulars are talking. If you join a scuffle, you could leave injured.',
    [trainingLabel('Trade stories with regulars','charisma',socialize), 'Join the scuffle · 12 energy / '+scuffle.minutes+' min']],
  8: ['A checkup restores up to 30% health. Come back every 30 days to avoid overdue health loss.', ['Get a checkup · $12 / '+checkup.minutes+' min']],
  9: ['Savings earn 0.1% per in-game day. The Juniper Fund can gain or lose value.',
    ['Save $25 from wallet', 'Move savings to checking', 'Buy one fund share', 'Sell all shares',
      'Open a free account', 'Deposit all wallet cash', 'Withdraw up to $25']],
  10:['The paper follows the town’s money. Bring records we can verify and a source willing to speak.',
    ['Read today’s headline','Check Bea’s invoices · 6 energy / 45 min','Publish the story']],
  11:['Wash your outfit for your next interview. Sometimes a neighbor is waiting for their laundry.',
    ['Wash clothes · $'+laundry.price+' / '+laundry.minutes+' min','Catch up','Talk']],
  12:['Book a two-hour assignment. Finish two gigs and the agency can recommend you for other jobs.',
    ['Book a sorting job',jobLabel('Start booked assignment',temp),'Release booking']]
};
let interviewing=false, dinerInterview=false, interviewHistory=[];
let shiftOffer=false;
let streetReplies=0, conversationEnded=false;
function availableActions(){
  if(room===0){
    const dinerActions=p.rank===0?[0]:p.rank===1?(p.shiftPromise?.status==='pending'?[3]:[3,4]):[];
    if(!Town.rumorNotebook(s).some(report=>report.source==='Rosa'))dinerActions.push(5);
    return [...dinerActions,...Town.dinerMeals.map((_,index)=>index+6)];
  }
  if(room===5)return p.lease?[Town.leaseActions.sleep,Town.leaseActions.cancel,Town.leaseActions.alarm]:Town.roomsForRent.map((_,index)=>index);
  if(room===6)return p.evidence&&p.ordinance?[0,1,2,3]:[0,1,3];
  if(room===10)return [0,...(p.evidence?[]:[1]),...(p.published?[]:[2])];
  if(room===11)return Town.laundryRegular(s)?[0,1,2]:[0];
  if(room===12)return p.tempBooking?.status==='pending'?[1,2]:[0];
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
  function marketLabel(index){
    const [category,id]=Town.marketStock[index-2];
    if(category==='food'){
      const food=Town.foods[id];
      return 'Buy '+food.name.toLowerCase()+' · $'+food.price+' / '+recoveryLabel(food);
    }
    const outfit=Town.outfits[id];
    if(Town.outfitId(p)===id)return outfit.name+' · Wearing';
    return p.clothes?.[id]?'Wear '+outfit.name.toLowerCase()+' · '+outfit.benefit:
      'Buy '+outfit.name.toLowerCase()+' · $'+outfit.price+' / '+outfit.benefit;
  }
  function actionButton(index){
    const button=document.createElement('button');
    const label=index===99?event.label+' · '+(event.pay?'+$'+Town.money(event.pay)+' / ':'')+
      event.benefit+' / '+event.energy+' energy / '+event.minutes+' min':
      room===3&&index>=2?marketLabel(index):
      room===3&&index===1?jobLabel('Unload delivery',{...delivery,energy:Town.workEnergy(s,3,1,delivery.energy)}):
      room===12&&index===1?jobLabel('Start booked assignment',{...temp,energy:Town.workEnergy(s,12,1,temp.energy)}):
      room===11&&index===1?'Catch up with '+Town.laundryRegular(s).name+' · 2 energy / 15 min':
      room===11&&index===2?'Talk to '+Town.laundryRegular(s).name:
      room===1&&index===3?jobLabel('Work office shift',shifts[p.rank]):rooms[room][1][index];
    const [title,details]=label.split(' · ');
    button.textContent=title;
    if(details){
      const meta=document.createElement('span');
      meta.className='action-details';
      meta.textContent=details.split(' / ').join('  •  ');
      button.append(meta);
    }
    if(room===3&&index>=2){
      const [category,id]=Town.marketStock[index-2];
      button.disabled=category==='clothing'&&Town.outfitId(p)===id;
    }
    button.onclick=()=>roomAction(index);
    return button;
  }
  if(room===3){
    const groups=[
      ['Earn money',actions.filter(index=>index<2||index===99)],
      ['Clothing',actions.filter(index=>Town.marketStock[index-2]?.[0]==='clothing')],
      ['Food for your backpack',actions.filter(index=>Town.marketStock[index-2]?.[0]==='food')]
    ];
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
  try{localStorage.setItem('networth-resident-'+id,JSON.stringify(memory.filter(turn=>!turn.social)));}catch{}
}
const chat=el('chat');
function showChat(resident){
  if(!resident||chat.open)return;
  dinerInterview=false;
  shiftOffer=false;
  conversationEnded=false;
  streetReplies=0;
  chattingWith=resident;
  p.target=null;
  p.route=[];
  keys.clear();
  el('chat-name').textContent=chattingWith.name;
  el('chat-input').value='';
  el('chat-status').textContent='';
  el('chat-input').disabled=false;
  renderChat();
  chat.showModal();
  el('chat-input').focus();
}
function renderChat(){
  const history=dinerInterview?interviewHistory:residentMemory(chattingWith.id);
  el('chat-log').replaceChildren(...history.map(turn=>{
    const line=document.createElement('p');
    line.className=turn.role;
    const speaker=document.createElement('strong');
    speaker.textContent=turn.role==='user'?'You':chattingWith.name;
    line.append(speaker,document.createTextNode(turn.content));
    return line;
  }));
  el('chat-log').scrollTop=el('chat-log').scrollHeight;
  const level=dinerInterview?0:Town.friendship(s,chattingWith);
  el('chat-friendship').hidden=dinerInterview;
  el('chat-friendship-meter').value=level;
  el('chat-friendship-value').textContent=level+'/3';
  const topics=el('chat-topics');
  const options=dinerInterview||conversationEnded?[]:Town.rumorTopics(s,chattingWith);
  if(!dinerInterview&&!conversationEnded&&Town.gossip(s,chattingWith)){
    options.push({id:'local-lead',label:'Ask what’s new around town'});
  }
  topics.hidden=options.length===0;
  topics.replaceChildren(...options.map(({id,label})=>{
    const button=document.createElement('button');
    button.textContent=label;
    button.disabled=chatPending;
    button.onclick=()=>respondToTopic(id,label);
    return button;
  }));
  el('chat-send').disabled=chatPending||el('chat-input').disabled;
  el('chat-close').disabled=chatPending;
  el('promise-accept').hidden=!shiftOffer||Boolean(p.shiftPromise?.status==='pending');
  el('promise-accept').disabled=chatPending;
  el('chat-fallback').hidden=shiftOffer||!dinerInterview||p.rank!==0||s.issue<(p.retryAt||0);
  el('chat-fallback').disabled=chatPending;
}
function addStreetReply(message,reply,social){
  const resident=chattingWith;
  remember(resident.id,[...residentMemory(resident.id),
    {role:'user',content:message,social},{role:'assistant',content:reply,social}]);
  streetReplies++;
  if(streetReplies>=Town.conversationPatience(s,resident)){
    conversationEnded=true;
    el('chat-input').disabled=true;
    Town.leaveConversation(s,resident);
  }
  el('chat-status').textContent=conversationEnded?resident.name+': I’ve got to get going. See you around.':'';
}
function respondToTopic(id,message){
  const reply=id==='local-lead'?Town.gossip(s,chattingWith):Town.discussRumor(s,chattingWith,id);
  if(!reply)return;
  el('chat-input').value='';
  addStreetReply(message,reply,true);
  renderChat();
  refresh();
}
function localStreetReply(resident){
  const story=Town.publicStory(s);
  return Town.gossip(s,resident)||(story?'Have you read the paper? '+Town.publicHeadlines[story]+'.':'')||'I’m better at talking about what’s happening around here. Ask me about something nearby.';
}
el('talk').onclick=()=>showChat(nearbyResident);
el('chat-close').onclick=()=>{if(!chatPending)chat.close();};
chat.addEventListener('cancel',event=>{if(chatPending)event.preventDefault();});
el('chat-form').onsubmit=async event=>{
  event.preventDefault();
  const input=el('chat-input');
  const message=input.value.trim();
  if(!message||chatPending||input.disabled)return;
  const resident=chattingWith;
  const isInterview=dinerInterview;
  if(!isInterview){
    const inquiry=Town.rumorTopics(s,resident).find(({id})=>['nell','kit','backlash'].includes(id));
    if(inquiry&&/\b(fight|diner|shift|cook|kit|rumou?r)\b/i.test(message)&&
      /\b(heard|happened|hear|tell|know|did|what|why|about|explain)\b/i.test(message)){
      respondToTopic(inquiry.id,message);
      return;
    }
    if(!chatEnabled){
      input.value='';
      addStreetReply(message,localStreetReply(resident),true);
      renderChat();
      return;
    }
  }
  const previous=isInterview?interviewHistory:residentMemory(resident.id);
  const history=[...previous.slice(-(isInterview?5:memoryTurns)),{role:'user',content:message}];
  const dinerRumor=isInterview?'':Town.rumorContext(s,resident);
  chatPending=true;
  renderChat();
  el('chat-status').textContent=resident.name+' is replying…';
  try{
    const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.timeout(12000),body:JSON.stringify({resident:resident.id,interview:isInterview,shiftOffer,reference:Town.hasReference(s),dinerRumor,publicStory:Town.publicStory(s),friendship:Town.friendship(s,resident),outfit:Town.outfitId(p),clean:Town.cleanClothes(s),history})});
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
      addStreetReply(message,reply,Boolean(dinerRumor)||Boolean(Town.publicStory(s))||previous.some(turn=>turn.social));
    }
    if(chattingWith===resident&&input.value.trim()===message)input.value='';
    el('chat-status').textContent=conversationEnded?resident.name+': I’ve got to get going. See you around.':'';
  }catch{
    if(isInterview)el('chat-status').textContent='Could not get a reply. Retry or use answer choices.';
    else{
      input.value='';
      addStreetReply(message,localStreetReply(resident),true);
    }
  }finally{chatPending=false;renderChat();}
};
function checkProximity(){
  if(room!==null||chat.open){el('callout').hidden=true;calloutKey=null;return;}
  nearbyResident=null;
  const outfit=Town.outfitId(p);
  let nearest=Math.max(Town.outfits[outfit].reach,Town.cleanClothes(s)?34:26);
  for(const resident of Town.streetResidents(s)){
    const distance=Math.hypot(p.x-resident.x,p.y-resident.y);
    if(distance<nearest){nearest=distance;nearbyResident=resident;}
  }
  const level=nearbyResident?Town.friendship(s,nearbyResident):0;
  const rumorLine=nearbyResident?Town.rumorGreeting(s,nearbyResident):'';
  const key=[nearbyResident?.id,level,s.issue,outfit,p.energy<2,rumorLine,p.lastAsk].join('|');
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
  el('callout-name').textContent=nearbyResident?.name||'';
  const greeting=nearbyResident?(rumorLine||Town.gossip(s,nearbyResident)||
    (residentMemory(nearbyResident.id).length?'Hey, good to see you again.':outfit==='baggy'?'Nice pants. Good to see you.':'Hey. I’m on my way somewhere.')):'';
  el('callout-text').textContent=greeting;
}
function positionCallout(alpha){
  const bubble=el('callout');
  if(bubble.hidden||!nearbyResident)return;
  const camera=streetCamera(s,alpha,canvas);
  const x=nearbyResident.prevX+(nearbyResident.x-nearbyResident.prevX)*alpha;
  const y=nearbyResident.prevY+(nearbyResident.y-nearbyResident.prevY)*alpha;
  const stage=canvas.parentElement;
  const width=bubble.offsetWidth;
  const height=bubble.offsetHeight;
  const left=canvas.offsetLeft+(x-camera.x)*camera.zoom*canvas.clientWidth/canvas.width-width/2;
  const top=canvas.offsetTop+(y-29-camera.y)*camera.zoom*canvas.clientHeight/canvas.height-height;
  bubble.style.transform='translate('+Math.round(Math.max(4,Math.min(stage.clientWidth-width-4,left)))+
    'px,'+Math.round(Math.max(4,Math.min(stage.clientHeight-height-4,top)))+'px)';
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
let lastLaundryRegular=null;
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
let guidedRoom=null;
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
  meal:'Eating at the Diner',laundry:'Doing laundry',temp:'Sorting stock for a temp assignment',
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
  if(location===0&&index>=6)return 'meal';
  if(location===1&&index===3)return 'office';
  if(location===5&&index===Town.leaseActions.sleep)return 'sleep';
  if(location===6&&index===1)return 'study';
  if(location===6&&index===3)return 'social';
  if(location===2)return 'lift';
  if(location===3&&index<2)return 'stock';
  if(location===7)return index===0?'social':'scuffle';
  if(location===8)return 'doctor';
  if(location===10&&index===1)return 'records';
  if(location===11&&index===0)return 'laundry';
  if(location===11&&index===1)return 'social';
  if(location===12&&index===1)return 'temp';
  return null;
}
function roomAction(index){
  if(paused)return;
  if(!Town.isOpen(s,room)){showRoomSpeech('It’s closing time. Head back to the street.');return;}
  if(room===5&&index===Town.leaseActions.alarm){openAlarm();return;}
  if(room===0&&index===0){openInterview();return;}
  if(room===0&&index===4){openShiftOffer();return;}
  if(room===0&&index===5){
    showRoomSpeech(Town.discussRumor(s,{id:-1},'rosa'));
    renderActions();
    refresh();
    return;
  }
  if(room===11&&index===2){showChat(Town.laundryRegular(s));return;}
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
  lastLaundryRegular=room===11?Town.laundryRegular(s):null;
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
function resizeCanvasToDisplay(surface){
  const width=surface.clientWidth;
  const height=surface.clientHeight;
  if(!width||!height)return;
  const density=Math.min(window.devicePixelRatio||1,3840/Math.max(width,height));
  const pixelWidth=Math.max(1,Math.round(width*density));
  const pixelHeight=Math.max(1,Math.round(height*density));
  if(surface.width!==pixelWidth)surface.width=pixelWidth;
  if(surface.height!==pixelHeight)surface.height=pixelHeight;
}
function resizeStreet(){
  resizeCanvasToDisplay(canvas);
  if(!started)resizeCanvasToDisplay(el('landing-street'));
}
resizeStreet();
if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(resizeStreet);
  observer.observe(canvas.parentElement);
  observer.observe(el('landing'));
}
window.addEventListener('resize',resizeStreet);
document.addEventListener('fullscreenchange',updateFullscreenIcon);
updateFullscreenIcon();
const townActivity=el('town-activity');
el('activity-open').onclick=()=>{
  keys.clear();
  p.target=null;
  townActivity.showModal();
};
const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]};
window.addEventListener('keydown',e=>{
  if(!started||ending.open||localInterviewDialog.open||cutscene.open||closedDoor.open||chat.open||arrivalStarted!==null||el('inventory').open||alarm.open||debugDialog.open||el('schedule').open||rumorBook.open||townActivity.open)return;
  if(e.key==='F2'){e.preventDefault();el('debug-open').hidden=false;openDebug();return;}
  if(e.key==='Escape'&&room!==null){leave();return;}
  if(room===null&&Object.hasOwn(directions,e.key)){e.preventDefault();guidedRoom=null;s.trackedRoom=null;keys.add(e.key);}
});
window.addEventListener('keyup',e=>keys.delete(e.key));
window.addEventListener('blur',()=>keys.clear());
canvas.addEventListener('pointerdown',e=>{
  if(paused||room!==null||arrivalStarted!==null)return;
  s.trackedRoom=null;
  const box=canvas.getBoundingClientRect();
  const camera=streetCamera(s,acc/50,canvas);
  const point=streetPoint(
    camera.x+(e.clientX-box.left)*canvas.width/box.width/camera.zoom,
    camera.y+(e.clientY-box.top)*canvas.height/box.height/camera.zoom
  );
  const [target,...route]=Town.destination(p,point);
  p.target=target;
  p.route=route;
  guidedRoom=Town.doorAt(route.at(-1)||target);
  if(lastDoor!==null&&guidedRoom===Number(lastDoor))lastDoor=null;
  canvas.focus();
});
const statDisplays=new Map();
for(const name of ['energy','health','charisma','intelligence','strength','fitness']){
  const bounded=name==='energy'||name==='health';
  const stat=document.createElement('div');
  stat.className='stat '+(bounded?'stat-vital':'stat-skill');
  stat.dataset.stat=name;
  const label=document.createElement('span');
  label.className='stat-label';
  label.textContent=name[0].toUpperCase()+name.slice(1);
  const value=document.createElement('strong');
  stat.append(label,value);
  let meter=null;
  if(bounded){
    meter=document.createElement('meter');
    meter.max=100;
    meter.setAttribute('aria-label',label.textContent);
    stat.append(meter);
  }
  el(bounded?'vitals':'skills').append(stat);
  statDisplays.set(name,{meter,value});
}
function renderBackpack(){
  const items=['Wallet · $'+Town.money(p.cash),'Alarm · '+(Number.isInteger(p.alarm)?showAlarmTime(p.alarm):'off')];
  if(p.evidence)items.push('Copy of The Corp ledger');
  el('inventory-items').replaceChildren(...items.map(item=>{
    const line=document.createElement('li');
    line.textContent=item;
    return line;
  }));
  function row(copy,label,disabled,action){
    const line=document.createElement('li');
    const item=document.createElement('span');
    item.textContent=copy;
    const button=document.createElement('button');
    button.textContent=label;
    button.disabled=disabled;
    button.onclick=()=>{
      const list=line.parentElement;
      action();
      renderBackpack();
      if(room!==null)renderActions();
      refresh();
      (list?.querySelector('button:not(:disabled)')||el('close-backpack')).focus();
    };
    line.append(item,button);
    return line;
  }
  const foodRows=Object.entries(Town.foods).filter(([id])=>p.bag[id]).map(([id,food])=>
    row(food.name+' ×'+p.bag[id]+' · '+recoveryLabel(food),'Use',!Town.canEat(s,food),()=>Town.eat(s,id)));
  el('backpack-food').replaceChildren(...foodRows);
  el('backpack-food-empty').hidden=foodRows.length>0;
  const outfit=Town.outfitId(p);
  el('backpack-clothes').replaceChildren(...Object.entries(Town.outfits)
    .filter(([id])=>id==='casual'||id===outfit||p.clothes?.[id])
    .map(([id,item])=>row(item.name+(id===outfit&&Town.cleanClothes(s)?' · freshly washed':''),
      id===outfit?'Equipped':'Wear',id===outfit,()=>Town.equip(s,id))));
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
const debugSpeed=document.createElement('select');
for(const multiplier of [1,1.5,2,3,4]){
  debugSpeed.add(new Option(multiplier===1?'1× (normal)':multiplier+'×',multiplier));
}
const debugTime=document.createElement('input');
debugTime.type='time';debugTime.required=true;
for(const [label,input] of [['Career',debugRank],['Time of day',debugTime],['Walking speed',debugSpeed]]){
  const field=document.createElement('label');
  field.append(label,input);el('debug-fields').append(field);
}
function openDebug(){
  keys.clear();
  p.target=null;
  const {hour,minute}=Town.clock(s);
  debugTime.value=String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0');
  debugRank.value=p.rank;
  debugSpeed.value=p.speedMultiplier;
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
  p.speedMultiplier=Number(debugSpeed.value);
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
    'You went public with the records. The town knows who exposed the contracts, and the CEO seat goes to someone else.';
  if(p.published)el('ending-copy').textContent+=' From the Local Newspaper: “'+Town.newspaperHeadline(s)+'.”';
  ending.showModal();
}
ending.addEventListener('cancel',event=>event.preventDefault());
el('play-again').onclick=()=>location.reload();
function routeToRoom(destination){
  if(destination===null||paused)return;
  s.trackedRoom=destination;
  if(room!==null)leave();
  guidedRoom=destination;
  const [target,...route]=Town.destination(p,Town.places[destination].door);
  p.target=target;
  p.route=route;
  if(lastDoor===String(destination))lastDoor=null;
  canvas.focus();
}
el('objective-route').onclick=()=>routeToRoom(Town.objective(s).room);
el('schedule-open').onclick=()=>{
  keys.clear();
  p.target=null;
  const rows=Town.places.map((place,id)=>{
    const row=document.createElement('li');
    const hours=Town.hours[id];
    const shift=id===0?shifts[1]:id===1?shifts[Math.max(2,p.rank)]:null;
    row.textContent=place.name+' · '+(hours?hours.map(hour=>showAlarmTime(hour*60)).join('–'):'Always open')+
      (shift?' · '+shift.hours+' hr shift, latest start '+showAlarmTime((hours[1]-shift.hours)*60):'');
    if(id>=10){
      const route=document.createElement('button');
      route.textContent='Go';
      route.setAttribute('aria-label','Go to '+place.name);
      route.onclick=()=>{el('schedule').close();routeToRoom(id);};
      row.append(' ',route);
    }
    return row;
  });
  el('schedule-hours').replaceChildren(...rows);
  const promise=p.shiftPromise;
  el('schedule-promise').textContent=promise?
    'Rosa’s opening shift · Day '+Town.clock({time:promise.start}).day+' at 8 AM · '+promise.status:
    'No diner shift promises yet.';
  const booking=p.tempBooking;
  if(booking)el('schedule-promise').textContent+=' · Temp assignment: '+booking.status+
    (booking.status==='pending'?' (start by '+Town.tempDeadline(s)+')':'');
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
  if(el('hint').textContent!==objective.text)el('hint').textContent=objective.text;
  el('objective-route').hidden=objective.room===null;
  showEnding();
  el('feed').replaceChildren(...s.log.map(msg=>{const li=document.createElement('li');li.textContent=msg;return li;}));
}
if(location.protocol.startsWith('http')){
  fetch('/api/status').then(response=>response.json()).then(status=>{
    chatEnabled=status.chat;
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
  if(p.walking){
    p.target=null;
    const len=Math.hypot(dx,dy);
    const speed=3*p.speedMultiplier;
    Town.walk(s,streetPoint(p.x+speed*dx/len,p.y+speed*dy/len),speed);
  }
  Town.step(s,chat.open&&!dinerInterview&&!conversationEnded?chattingWith:null);
  const door=nearbyRoom();
  if(door!==lastDoor)lastDoor=null;
  if(room===null&&door!==undefined&&door!==lastDoor&&(guidedRoom===null||Number(door)===guidedRoom||!p.target)){
    guidedRoom=null;
    if(Town.isOpen(s,Number(door)))enter(door);
    else showClosedDoor(door);
  }
  if(!p.target)guidedRoom=null;
  checkProximity();
  if(room===11){
    const regular=Town.laundryRegular(s);
    if(regular!==lastLaundryRegular){
      lastLaundryRegular=regular;
      renderActions();
    }
  }
  if(s.tick%10===1)refresh();
}
const rumorBook=el('rumor-book');
el('rumor-open').onclick=()=>{
  keys.clear();
  const entries=Town.rumorNotebook(s);
  el('rumor-empty').hidden=entries.length>0;
  el('rumor-entries').replaceChildren(...entries.map(({source,text,day,via})=>{
    const entry=document.createElement('li');
    const heading=document.createElement('strong');
    heading.textContent=source+' · Day '+day+(via?' · Heard through '+via:'');
    const account=document.createElement('p');
    account.textContent=text;
    entry.append(heading,account);
    return entry;
  }));
  rumorBook.showModal();
};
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
  }else if(arrivalStarted!==null){
    const progress=arrivalMotion.matches?1:Math.max(0,Math.min(1,(now-arrivalStarted)/1800));
    draw(s,now,1,s.time,progress);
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
    if(!paused&&!el('inventory').open&&!alarm.open&&!debugDialog.open&&!el('schedule').open&&!rumorBook.open&&!townActivity.open&&!closedDoor.open&&!localInterviewDialog.open&&!ending.open){
      paintTime+=dt;
      acc+=dt;
      while(acc>=50&&!closedDoor.open&&!localInterviewDialog.open&&!ending.open){update();acc-=50;}
    }
    if(room===null){
      draw(s,paintTime,acc/50);
      positionCallout(acc/50);
    }else paintInterior(now);
  }
  requestAnimationFrame(frame);
}
el('arrive').onclick=()=>{
  if(arrivalStarted===null)return;
  arrivalStarted=null;
  arrival.hidden=true;
  main.classList.remove('arriving');
  canvas.tabIndex=0;
  resizeStreet();
  acc=0;
  update();
  refresh();
  canvas.focus();
};
requestAnimationFrame(frame);
