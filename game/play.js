'use strict';
const el=id=>document.getElementById(id);
const main=document.querySelector('main');
const arrival=el('arrival');
const cameraDuration=1800;
let arrivalStarted=null,deathStarted=null,fightStarted=null;
const arrivalMotion=matchMedia('(prefers-reduced-motion: reduce)');
const canvas=el('street'), draw=renderer(canvas,el('minimap'));
let s=Town.create();
const landing=Town.create();
landing.player.hidden=true;
landing.player.prevX=landing.player.x;
landing.player.prevY=landing.player.y;
let started=false;
let dark=true;

function setIcon(id,symbol,label,pressed){
  const button=el(id);
  const inSettings=button.closest('.settings-actions');
  button.textContent=inSettings?label:symbol;
  if(!inSettings)button.parentElement.dataset.tooltip=label;
  button.setAttribute('aria-label',label);
  if(pressed!==undefined)button.setAttribute('aria-pressed',String(pressed));
}
const soundSettings=el('sound-settings');
el('music').onclick=()=>{
  keys.clear();
  soundSettings.showModal();
};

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
const account=document.documentElement.dataset.account;
let live=null;
const logout=el('logout');
let soloSave=null, soloSaving=null,soloRevision=0,soloConflict=false;
function saveSolo(){
  if(soloConflict)return Promise.resolve(false);
  if(!account||s.online||!started||arrivalStarted!==null)return Promise.resolve(true);
  if(soloSaving)return soloSaving.then(()=>saveSolo());
  const {realMs,...state}=s;
  state.player={...p,target:null,route:[],walking:false};
  state.officer=s.officer&&{...s.officer,until:Math.max(0,s.officer.until-(realMs??performance.now()))};
  state.fartReady=Town.fartWait(s);
  const body=JSON.stringify(state);
  soloSaving=fetch('/api/solo',{method:'POST',headers:{'Content-Type':'application/json','X-Solo-Revision':String(soloRevision)},
    body,keepalive:true}).then(response=>{
      if(response.status===409){
        soloConflict=true;
        paused=true;
        el('disconnect-title').textContent='Solo save changed';
        el('disconnect-message').textContent='Return to the mode picker and continue Solo to load the updated save.';
        el('disconnected').showModal();
      }
      return response.ok;
    },()=>false).finally(()=>{soloSaving=null;});
  return soloSaving;
}
let soloReady=!account;
async function loadSolo(){
  const play=el('play');
  play.disabled=true;
  play.textContent='Checking Solo save…';
  try{
    const response=await fetch('/api/solo',{cache:'no-store',signal:AbortSignal.timeout(10000)});
    if(!response.ok)throw new Error('Save unavailable');
    const data=await response.json();
    if(!Object.hasOwn(data,'save'))throw new Error('Invalid save response');
    soloSave=data.save;soloRevision=data.revision??0;
    soloReady=true;
    el('continue-solo').hidden=!soloSave;
    play.textContent=soloSave?'New Solo Game':'Play Solo';
  }catch{
    play.textContent='Retry loading Solo';
  }finally{
    if(!live&&!started)play.disabled=false;
  }
}
if(account)void loadSolo();
el('continue-solo').onclick=()=>{
  if(!soloSave||started||live)return;
  s=soloSave;
  Town.upgradeFood(s);
  p=s.player;
  actors=[...s.people,p];
  for(const actor of actors){actor.prevX=actor.x;actor.prevY=actor.y;}
  s.realMs=performance.now();
  s.fartReady=s.realMs+(s.fartReady||0);
  if(s.officer)s.officer.until+=s.realMs;
  startGame();
  arrival.hidden=true;
  finishArrival();
};
setInterval(()=>{if(!soloSaving)void saveSolo();},5000);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!soloSaving)void saveSolo();});
window.addEventListener('pagehide',()=>{if(!soloSaving)void saveSolo();});
if(account){
  logout.hidden=false;
  logout.textContent=account+' · Sign out';
  logout.onclick=async()=>{
    live?.save();
    if(!s.online&&!(await saveSolo())){logout.textContent='Retry save and sign out';return;}
    try{
      const result=await fetch('/api/logout',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
      if(result.ok){location.replace('/');return;}
    }catch{}
    logout.textContent='Retry sign out';
  };
  el('online').hidden=false;
  el('mode-status').textContent='Online · Shared clock and saved progress';
  el('online').onclick=()=>{
    el('play').disabled=el('online').disabled=el('continue-solo').disabled=true;
    el('mode-status').textContent='Joining Main Street…';
    live=connectTown(save=>{
      if(save?.state?.player&&!save.state.player.ending){
        s=save.state;
        p=s.player;
        actors=[...s.people,p];
        for(const a of actors){a.prevX=a.x;a.prevY=a.y;}
        s.realMs=performance.now();
        s.fartReady=s.realMs+Math.max(0,(s.fartReady||0)-live.elapsed());
        s.elapsed=live.elapsed();
        if(s.officer)s.officer.until=s.realMs+Math.max(0,save.chaseUntil-live.elapsed());
      }
      Town.joinWorld(s,live.elapsed(),live.seed,!!save);
      el('backpack-alarm').hidden=true;
      startGame();
      if(save){
        arrival.hidden=true;
        finishArrival();
      }
    },replaced=>{
      if(!started){
        el('mode-status').textContent='Could not connect. Reload to sign in again or play Solo.';
        el('play').disabled=el('continue-solo').disabled=false;
        live=null;
        return;
      }
      paused=true;
      el('disconnect-message').textContent=replaced?'This account joined on another device.':'Reconnect to resume from your last online save.';
      el('disconnected').showModal();
    },streetLine);
  };
}
el('disconnected').oncancel=e=>e.preventDefault();
window.addEventListener('pageshow',event=>{if(event.persisted&&account)location.reload();});
el('play').onclick=()=>{
  if(started||live)return;
  if(!soloReady)return void loadSolo();
  if(soloSave&&!confirm('Start a new Solo game? The next autosave will replace your current Solo progress.'))return;
  startGame();
};
function startGame(){
  logout.hidden=true;
  started=true;
  el('landing').hidden=true;
  arrivalStarted=performance.now();
  arrival.hidden=false;
  canvas.tabIndex=-1;
  resizeStreet();
  el('arrival-title').focus({preventScroll:true});
}
const keys=new Set();
let p=s.player;
let paused=false,last=0,acc=0;
function updatePauseIcon(){setIcon('pause',paused?'▶':'⏸',paused?'Resume':'Pause',paused);}
function toggle(){
  paused=!paused;
  logout.hidden=!account||!paused;
  if(paused&&s.online)showActivity('Controls paused. Town time keeps moving.');
  keys.clear();updatePauseIcon();
}
updatePauseIcon();
el('pause').onclick=toggle;
const {laundry,temp,weights,cardio,stock,delivery,technique,workshop,tuition,study,socialize,shifts,checkup,scuffle}=Town.balance;
const jobLabel=(name,{pay,energy,minutes,hours})=>name+' · $'+Town.money(pay)+' / '+energy+' energy / '+(hours?hours+' hr':minutes+' min');
const trainingLabel=(name,stat,{gain,energy,price,minutes})=>name+' · +'+gain+' '+stat+' / '+energy+' energy / '+minutes+' min'+(price?' / $'+price:'');
const recoveryLabel=({food,energy,health})=>[
  food?'+'+food+'% food':'',
  energy?'+'+energy+' energy':'',health?'+'+health+' health':''
].filter(Boolean).join(' / ');
function foodDisplay(){
  const amount=Town.foodPercent(s);
  return amount>0&&amount<.05?'<0.1':String(Math.round(amount*10)/10);
}
function foodTime(){
  const minutes=Town.foodMinutes(s);
  return Math.floor(minutes/60)+'h '+minutes%60+'m';
}
const mealLabel=food=>food.name+' · $'+food.price+' / '+recoveryLabel(food)+' / '+food.minutes+' min';
const rooms = {
  0: ['My cook walked out over a delivery slip. Ask me about it or apply for a four-hour shift. We pay by direct deposit.',
    ['Talk to the owner', '', '', jobLabel('Work shift',shifts[1]), 'Talk about tomorrow’s opening shift', 'Ask Jessica what happened', ...Town.dinerMeals.map(mealLabel)]],
  1: ['Welcome to The Corp. We interview for clerk positions here, and office shifts run from 8 AM to 5 PM.',
    ['Start interview', 'Sign off and move on', 'Check the records', 'Work office shift',
      'Apply for manager', 'Inspect expense ledger', 'Apply for CEO', 'End the ghost contracts']],
  2: ['Lift weights to build strength or run intervals to improve fitness. The Market’s delivery job requires 40 strength points.', [trainingLabel('Lift weights','strength',weights), trainingLabel('Run intervals','fitness',cardio), trainingLabel('Practice lifting form','strength',technique)]],
  3: ['Pick something from the shelf for your backpack, or ask about paid work.',
    [jobLabel('Stock shelves',stock), jobLabel('Unload delivery',delivery), ...Town.marketStock.map(()=>null)]],
  5: ['Walk-in showers cost $3. Rent includes automatic daily showers. Leases last 30 days, with a fee for early cancellation.',
    [...Town.roomsForRent.map(({name,price,recovery})=>name+' · $'+price.toLocaleString('en-US')+' per month / Restore energy to '+recovery+'%'),
      'Sleep in your room','Cancel lease','Set alarm','Take a shower']],
  6: ['The ledger is The Corp’s expense book. It shows the town paid for work that never happened. Bring a copy or published evidence and a witness for a council vote.',
    ['Present evidence to the council',null,'Go public with the evidence · End this run']],
  7: ['The regulars are talking. If you join a scuffle, you could leave injured.',
    [trainingLabel('Trade stories with regulars','charisma',socialize), 'Join the scuffle · 12 energy / '+scuffle.minutes+' min']],
  8: ['A checkup restores up to 30% health. Come back every 30 days to avoid overdue health loss.', ['Get a checkup · $12 / '+checkup.minutes+' min']],
  9: ['Open an account and deposit cash to trade stocks or the Index Fund. Savings earn 0.1% per day.',
    ['Save $25 from wallet', 'Move savings to checking', 'Buy one index fund share', 'Sell all index fund shares',
      'Open a free account', 'Deposit all wallet cash', 'Withdraw up to $25']],
  10:['The paper follows the town’s money. Bring records we can verify and a source willing to speak.',
    ['Read today’s headline','Check Alia’s invoices · 6 energy / 45 min','Publish the story']],
  11:['A wash keeps clothes clean for four days and helps at interviews for 24 hours.',
    ['Wash clothes · $'+laundry.price+' / '+laundry.minutes+' min','Catch up','Talk']],
  12:['We find short paid jobs. Book one two-hour sorting shift per day and start within 90 minutes. Finish two for a reference at The Corp.',
    ['Book a sorting job',jobLabel('Start booked assignment',temp),'Release booking']],
  13:['Mix tops with pants, shorts or a skirt. Your first pick includes a free tee and pants. Change in your backpack.',Town.clothingStock],
  14:['Study the public records here. You need 30 intelligence to interview at The Corp.',
    [trainingLabel('Study public records','intelligence',study)]],
  15:['Study with a class or get personal tuition. Both build intelligence and charisma.',
    [workshop,tuition].map((lesson,i)=>trainingLabel(i?'Personal tuition':'Class','charisma',lesson)+' / +'+lesson.intelligence+' intelligence')],
  16:['Check your record here. Fighting carries a six-hour jail sentence.',
    ['Check record','Turn yourself in · 6 hours in jail']]
};
let interviewing=false, dinerInterview=false, interviewHistory=[];
let shiftOffer=false;
let streetSession=null, conversationEnded=false;
function availableActions(){
  if(room===Town.station)return s.officer?[0,1]:[0];
  if(room===0){
    const dinerActions=p.rank===0?[0]:p.rank===1?(p.shiftPromise?.status==='pending'?[3]:[3,4]):[];
    if(!Town.rumorNotebook(s).some(report=>report.source==='Jessica'))dinerActions.push(5);
    return [...dinerActions,...Town.dinerMeals.map((_,index)=>index+6)];
  }
  if(room===5)return [Town.leaseActions.shower,...(p.lease?[Town.leaseActions.sleep,Town.leaseActions.cancel,...(s.online?[]:[Town.leaseActions.alarm])]:Town.roomsForRent.map((_,index)=>index))];
  if(room===6&&p.ordinance)return p.rank===4?[]:[2];
  if(room===6)return [0];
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
function outfitDetails(item){
  return [...Object.entries(item.bonus||{}).map(([key,n])=>'+'+n+' '+key),item.benefit].filter(Boolean).join(' / ');
}
el('market-jump').onclick=()=>{
  const panel=el('exchange');
  panel.focus({preventScroll:true});
  panel.scrollIntoView({block:'start'});
};
let marketVersion='';
function renderMarket(){
  const board=el('exchange');
  el('market-jump').hidden=board.hidden=room!==9;
  if(board.hidden){marketVersion='';return;}
  const version=[p.accountOpen,Town.marketHour(s),Town.isOpen(s,9),p.checking,p.fundShares,JSON.stringify(p.stocks)].join('|');
  if(version===marketVersion)return;
  marketVersion=version;
  const title=document.createElement('h3');
  title.textContent='Stock market';
  const info=document.createElement('p');
  info.textContent=!p.accountOpen?'Open a free account above and deposit cash to trade.':Town.isOpen(s,9)?'Hourly prices · Last 10 quotes · Trades use checking':'Closed · Trading resumes at 8 AM';
  const totals=document.createElement('p');
  const account=Town.bankStatement(s);
  const signed=n=>(n<0?'−':'+')+'$'+Math.abs(n).toFixed(2);
  totals.textContent='Stocks & fund · Open '+signed(account.unrealized)+' · Realized '+signed(account.realized);
  const result=document.createElement('p');
  result.setAttribute('role','status');
  result.className='trade-result';
  board.replaceChildren(title,info,totals,result);
  for(const company of Town.companies){
    const {symbol}=company;
    const {price,shares,history,value,gain}=Town.quote(s,company);
    const row=document.createElement('div');
    row.className='quote';
    const summary=document.createElement('strong');
    summary.textContent=symbol;
    const chart=document.createElement('canvas');
    chart.width=144;chart.height=38;
    const ctx=chart.getContext('2d');
    const low=Math.min(...history),range=Math.max(...history)-low||1;
    const delta=price-history.at(-2);
    ctx.strokeStyle=delta>=0?'#47b98b':'#ef795c';ctx.lineWidth=3;
    ctx.beginPath();
    history.forEach((v,i)=>ctx.lineTo(3+i*15,34-(v-low)/range*30));
    ctx.stroke();
    chart.setAttribute('aria-label',symbol+' last 10 prices '+history.join(', '));
    const details=document.createElement('p');
    details.textContent='$'+price.toFixed(2)+' ('+(delta>=0?'+':'')+delta.toFixed(2)+') · '+shares+' owned'+
      (shares?' · $'+value.toFixed(2)+' value · '+(gain>=0?'+':'−')+'$'+Math.abs(gain).toFixed(2)+' unrealized':'');
    const quantity=document.createElement('input');
    quantity.type='number';quantity.min='1';quantity.step='1';quantity.value='1';
    quantity.setAttribute('aria-label',symbol+' shares');
    const order=document.createElement('div');
    order.className='trade-order';
    order.append(quantity);
    const buttons=['buy','sell'].map(side=>{
      const button=document.createElement('button');
      button.onclick=()=>{
        const balance=p.checking;
        const line=Town.trade(s,symbol,side,quantity.valueAsNumber,price);
        gameAudio.play(balance===p.checking?'alert':side==='sell'?'coin':'buy');
        refresh();
        el('exchange').querySelector('.trade-result').textContent=line;
        showActivity(line);
      };
      order.append(button);
      return button;
    });
    function updateOrder(){
      const n=quantity.valueAsNumber;
      const valid=Number.isSafeInteger(n)&&n>0;
      buttons.forEach((button,i)=>{
        button.textContent=(i?'Sell':'Buy')+(valid?' $'+(price*n).toFixed(2):'');
        button.disabled=!p.accountOpen||!valid||!Town.isOpen(s,9)||(i?n>shares:Math.round(price*n*100)>Math.round(p.checking*100));
      });
    }
    quantity.oninput=updateOrder;
    updateOrder();
    row.append(chart,summary,details,order);
    board.append(row);
  }
}
function renderActions(){
  const event=Town.storyEvents[s.storyEvent];
  const actions=availableActions().filter(k=>Interiors.offers(room,activeStation,k));
  if(event?.room===room&&!Town.storyWait(s))actions.push(99);
  function actionButton(index){
    const button=document.createElement('button');
    button.onclick=()=>roomAction(index);
    if(room===13||room===3&&index>=2&&index!==99){
      const clothing=room===13;
      const id=clothing?Town.clothingStock[index]:Town.marketStock[index-2];
      const item=clothing?Town.outfits[id]:Town.foods[id];
      const wearing=clothing&&Town.wearing(p,id);
      button.className='shelf-item';
      button.dataset.product=id;
      button.disabled=wearing;
      const price=document.createElement('strong');
      price.textContent=wearing?'Wearing':clothing&&p.clothes?.[id]?'Wear':item.price?'$'+item.price:'Free';
      const stats=document.createElement('span');
      stats.className='action-details';
      stats.textContent=clothing?outfitDetails(item):recoveryLabel(item);
      const name=document.createElement('span');
      name.className='product-name';
      name.textContent=item.name;
      button.append(shelfProduct(id),name,price,stats);
      return button;
    }
    const label=index===99?event.label+' · '+(event.pay?'+$'+Town.money(event.pay)+' / ':'')+
      event.benefit+' / '+event.energy+' energy / '+event.minutes+' min':
      room===0&&index>=6?mealLabel({...Town.dinerMeals[index-6],energy:Town.foodGain(s,Town.dinerMeals[index-6])}):
      room===3&&index===1?jobLabel('Unload delivery',{...delivery,energy:Town.workEnergy(s,3,1,delivery.energy)}):
      room===12&&index===1?jobLabel('Start booked assignment',{...temp,energy:Town.workEnergy(s,12,1,temp.energy)}):
      room===5&&index===Town.leaseActions.sleep&&Town.sleepUntilMorning(s,Town.roomsForRent[p.lease?.room])?
        (!s.online&&Number.isInteger(p.alarm)?'Sleep until 6 AM or earlier alarm':'Sleep until 6 AM'):
      s.online&&room===5&&index===Town.leaseActions.sleep?(Town.night(s)?'Sleep · 60 seconds':'Nap · 20 seconds / up to +40 energy'):
      room===5&&index===Town.leaseActions.shower?'Take a shower · '+(p.lease?'Included':Town.showerPrice(s)?'$'+Town.showerPrice(s):'Emergency shower, free')+' / '+Town.balance.shower.minutes+' min':
      room===11&&index===0&&Town.hygiene(s).clothes===2&&p.cash<laundry.price?'Emergency wash · Free / 40 min':
      room===11&&index===1?'Catch up with '+Town.laundryRegular(s).name+' · 2 energy / 15 min':
      room===11&&index===2?'Talk to '+Town.laundryRegular(s).name:
      room===1&&index===3?jobLabel('Work office shift',shifts[p.rank]):rooms[room][1][index];
    const [title,...details]=label.split(' · ');
    const icon=serviceIcon(room,index);
    const copy=document.createElement('span');
    copy.className='service-copy';
    copy.textContent=title;
    button.append(icon,copy);
    if(details.length){
      const meta=document.createElement('span');
      meta.className='action-details';
      meta.textContent=details.join(' · ').split(' / ').join('  ·  ');
      copy.append(meta);
    }
    return button;
  }
  const groups=room===3?[
    ['Food for your backpack','food-shelf',actions.filter(i=>i>=2&&i!==99)],
    ['Earn money','action-group-buttons',actions.filter(i=>i<2||i===99)]
  ]:room===0?[
    ['Today’s menu','action-group-buttons',actions.filter(i=>i>=6&&i!==99)],
    ['At the counter','action-group-buttons',actions.filter(i=>i<6||i===99)]
  ]:room===13?['Tops','Pants, shorts & skirts'].map((title,slot)=>[
    title,'food-shelf',actions.filter(i=>!!Town.outfits[Town.clothingStock[i]].bottom===!!slot)
  ]):[[null,'action-group-buttons',actions]];
  el('room-actions').replaceChildren(...groups.filter(([,,items])=>items.length).map(([title,layout,items])=>{
    const group=document.createElement('section');
    group.className='action-group';
    const heading=document.createElement('h3');
    if(title){heading.textContent=title;group.append(heading);}
    const buttons=document.createElement('div');
    buttons.className=layout;
    buttons.append(...items.map(actionButton));
    group.append(buttons);
    return group;
  }));
  if(!actions.length&&activeStation!==0){
    const hint=document.createElement('p');
    hint.textContent='No actions available here right now. Visit the front desk for other options.';
    el('room-actions').append(hint);
  }
}
let chatEnabled=false, chattingWith=null, nearbyResident=null, calloutKey=null, chatPending=false;
const memoryTurns=24;
const conversations=new Map();
function residentMemory(id){
  if(!conversations.has(id)){
    let history=[];
    try{
      const saved=JSON.parse(localStorage.getItem('networth-resident-'+account+'-'+(s.online?'online':('solo-'+s.marketSeed))+'-'+id)||'[]');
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
  try{localStorage.setItem('networth-resident-'+account+'-'+(s.online?'online':('solo-'+s.marketSeed))+'-'+id,JSON.stringify(memory.filter(turn=>!turn.social)));}catch{}
}
const chat=el('chat');
function showChat(resident,inline=false){
  if(!resident||chatPending||chat.open||Town.dressMessage(s)||Town.hygiene(s).level===2)return;
  if(resident.social?.cooldown>s.tick){if(room!==null)showRoomSpeech('They need a little space.');return;}
  dinerInterview=false;
  shiftOffer=false;
  conversationEnded=false;
  streetSession=Social.start(s,resident);
  streetSession.previous=new Set(residentMemory(resident.id));
  chattingWith=resident;
  p.target=null;
  p.route=[];
  keys.clear();
  el('chat-name').textContent=chattingWith.name;
  el('chat-input').value='';
  el('chat-status').textContent='';
  el('chat-input').disabled=false;
  renderChat();
  if(!inline){chat.showModal();el('chat-input').focus();}
}
function renderChat(){
  const history=dinerInterview?interviewHistory:residentMemory(chattingWith.id);
  const bubbles=turns=>turns.flatMap(turn=>turn.content.split('\n').filter(Boolean).map(part=>{
    const line=document.createElement('p');
    line.className=turn.role;
    const speaker=document.createElement('strong');
    speaker.textContent=turn.role==='user'?'You':chattingWith.name;
    line.append(speaker,document.createTextNode(part));
    return line;
  }));
  const previous=dinerInterview?[]:history.filter(turn=>streetSession.previous.has(turn));
  const log=el('chat-log');
  log.replaceChildren();
  if(previous.length){
    const archive=document.createElement('details');
    const heading=document.createElement('summary');
    heading.textContent='Earlier messages';
    archive.append(heading,...bubbles(previous));
    log.append(archive);
  }
  log.append(...bubbles(history.slice(previous.length)));
  el('chat-log').scrollTop=el('chat-log').scrollHeight;
  const level=dinerInterview?0:Town.friendship(s,chattingWith);
  el('chat-friendship').hidden=dinerInterview;
  const opener=dinerInterview?'':streetSession.opener;
  el('resident-opener').hidden=!opener;
  el('resident-opener').textContent=opener;
  if(!dinerInterview){
    const debt=chattingWith.social?.debt;
    const due=chattingWith.social?.promisedBy;
    el('relationship').textContent=Social.labels[level]+' · '+Social.mood(s,chattingWith)+(debt?' · Owe $'+debt+(due?' by day '+due:''):'');
  }
  el('chat-friendship-meter').value=level;
  el('chat-friendship-value').textContent=level+'/3';
  const topics=el('chat-topics');
  const options=dinerInterview||conversationEnded?[]:Town.rumorTopics(s,chattingWith);
  if(!dinerInterview&&!conversationEnded&&Town.gossip(s,chattingWith)){
    options.push({id:'local-lead',label:'Ask what’s new around town'});
  }
  if(!dinerInterview&&!conversationEnded){
    if(streetSession.offer){
      options.splice(0,options.length,{id:'accept',label:streetSession.offer.label},{id:'decline',label:'Maybe later'});
    }else if(Social.avoids(s,chattingWith)){
      options.splice(0,options.length,{id:'say',label:'I’m sorry.'});
    }else{
      const m=chattingWith.social;
      if(m.debt)options.unshift({id:'say',label:'Can I pay you back?'});
      if(!level)options.push({id:'say',label:'What are you up to?'});
      else if(!m.lunchDay||m.lunchDay!==Town.clock(s).day)options.push({id:'say',label:'Want to grab lunch?'});
      if(level===1)options.push({id:'say',label:'What are you saving for?'});
    }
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
function addStreetReply(message,reply,social,greeting=false,meaningful=false){
  gameAudio.play('talk');
  const resident=chattingWith;
  remember(resident.id,[...residentMemory(resident.id),
    {role:'user',content:message,social},{role:'assistant',content:reply,social}]);
  const firstHello=greeting&&!streetSession.greeted;
  if(greeting)streetSession.greeted=true;
  const goodbye=firstHello?'':Social.finish(s,resident,streetSession,message,meaningful);
  conversationEnded=Boolean(goodbye);
  el('chat-input').disabled=conversationEnded;
  el('chat-status').textContent=goodbye?resident.name+' · '+goodbye:'';
  if(room===null&&!chat.open){
    const text=goodbye?reply+' '+goodbye:reply;
    Town.say(s,resident,text);
    Town.attend(s,resident,true);
  }
  calloutKey=null;
  refresh();
}
function streetAction(message,guess=''){
  const a=chattingWith;
  const offer=streetSession.offer;
  if(offer&&/^(yes|yeah|yep|sure|ok|okay|accept|lets go|no|nah|maybe later)[.!?]*$/i.test(message)){
    const decline=/^(no|nah|maybe later)/i.test(message);
    const previous=room;
    const reply=decline?'Okay, no worries.':Social.accept(s,a,streetSession);
    streetSession.offer=null;
    el('chat-input').value='';
    addStreetReply(message,reply,true);
    if(!decline&&offer.kind==='lunch'&&a.social.lunchDay===Town.clock(s).day&&!p.ending){
      chat.close();
      if(previous!==null)leave();
      enter('0');
      showRoomSpeech('Lunch with '+a.name+' · You each paid $'+Town.dinerMeals[0].price+'. '+a.name+': “'+reply+'”');
    }else renderChat();
    return true;
  }
  const result=Social.reply(s,a,streetSession,message,guess);
  if(!result)return false;
  el('chat-input').value='';
  addStreetReply(message,result.line,true,false,result.meaningful);
  renderChat();
  return true;
}
function respondToTopic(id,message){
  if(id==='accept'||id==='decline'||id==='say'){
    streetAction(id==='accept'?'Yes':message);
    return;
  }
  const reply=id==='local-lead'?Town.gossip(s,chattingWith):Town.discussRumor(s,chattingWith,id);
  if(!reply)return;
  el('chat-input').value='';
  addStreetReply(message,reply,true,false,['nell','kit','reference','local-lead'].includes(id));
  renderChat();
}
function localStreetReply(resident,message){
  if(/\b(how are you|how are u|how's it going|what’s up|what's up|sup)\b/i.test(message))return 'Pretty good. You?';
  if(/\b(thanks|thank you)\b/i.test(message))return 'Anytime.';
  if(/\b(news|rumors?|gossip|heard|invoices?|ledger|what’s new|what's new)\b/i.test(message)){
    const story=Town.publicStory(s);
    return Town.gossip(s,resident)||(story?Town.publicHeadlines[story]+'.':'Haven’t heard anything lately.');
  }
  return message.includes('?')?'Hmm, I’m not sure.':'Gotcha.';
}
chat.addEventListener('close',()=>{
  if(!dinerInterview&&room===null&&chattingWith&&streetSession?.last)Town.attend(s,chattingWith,true);
});
el('talk').onclick=()=>{
  if(!nearbyResident||!Town.inReach(s,nearbyResident)||chatPending)return;
  showChat(nearbyResident);Town.attend(s,nearbyResident,true);
};
el('chat-close').onclick=()=>{if(!chatPending)chat.close();};
chat.addEventListener('cancel',event=>{if(chatPending)event.preventDefault();});
el('chat-form').onsubmit=event=>{
  event.preventDefault();
  void submitChat();
};
async function submitChat(inline=false){
  const input=el('chat-input');
  const message=input.value.trim();
  if(!message||chatPending||input.disabled)return;
  const resident=chattingWith;
  const isInterview=dinerInterview;
  const session=streetSession;
  const stale=()=>inline&&(session!==streetSession||room!==null||resident!==chattingWith||
    !Town.inReach(s,resident)||s.tick<resident.wakeAt);
  if(!isInterview){
    const greeting=Town.recent(s,resident)==='bump'&&/^(hi|hey|hello)[!. ]*$/i.test(message)?'You just bumped into me.':Social.avoids(s,resident)?'':Town.streetGreeting(resident,message,residentMemory(resident.id).length>0);
    if(greeting){
      input.value='';
      addStreetReply(message,greeting,false,true);
      renderChat();
      return;
    }
    if(streetAction(message))return;
    const inquiry=Town.rumorTopics(s,resident).find(({id})=>['nell','kit','backlash'].includes(id));
    if(inquiry&&/\b(fight|diner|shift|cook|darrow|rumou?r)\b/i.test(message)&&
      /\b(heard|happened|hear|tell|know|did|what|why|about|explain)\b/i.test(message)){
      respondToTopic(inquiry.id,message);
      return;
    }
    if(!chatEnabled){
      input.value='';
      addStreetReply(message,localStreetReply(resident,message),true);
      renderChat();
      return;
    }
  }
  const previous=isInterview?interviewHistory:Social.promptHistory(resident,residentMemory(resident.id));
  const history=[...previous.slice(-(isInterview?5:memoryTurns)),{role:'user',content:message}];
  const dinerRumor=isInterview?'':Town.rumorContext(s,resident);
  chatPending=true;
  renderChat();
  el('chat-status').textContent=resident.name+' is replying…';
  try{
    const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.timeout(12000),body:JSON.stringify({resident:resident.id,event:isInterview?null:Town.recent(s,resident),task:resident.target,working:resident.plan==="work",interview:isInterview,shiftOffer,mood:isInterview?undefined:Social.mood(s,resident),reference:Town.hasReference(s),dinerRumor,publicStory:Town.publicStory(s),friendship:Town.friendship(s,resident),outfit:Town.outfitId(p),bottom:Town.bottomId(p),clean:Town.cleanClothes(s),history})});
    if(!response.ok)throw new Error('Chat unavailable');
    const {reply,verdict,intent}=await response.json();
    if(stale())return;
    if(!isInterview&&intent&&streetAction(message,intent))return;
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
        el('room-description').textContent=verdict==='hire'?(p.accountOpen?'You’re hired. Ready for your first shift?':'You got the job. Open a free checking account at the Bank before your first shift.'):'The owner said no. Ask for spare change outside and come back in two periods.';
        refresh();
      }
    }else{
      addStreetReply(message,Social.shortReply(reply)||localStreetReply(resident,message),Boolean(dinerRumor)||Boolean(Town.publicStory(s)),false,intent==='connect');
    }
    if(chattingWith===resident&&input.value.trim()===message)input.value='';
    if(!conversationEnded)el('chat-status').textContent='';
  }catch{
    if(stale())return;
    if(isInterview)el('chat-status').textContent='Could not get a reply. Retry or use answer choices.';
    else{
      input.value='';
      addStreetReply(message,localStreetReply(resident,message),true);
    }
  }finally{chatPending=false;if(chattingWith)renderChat();}
}
const streetInput=el('street-input');
let logTimer,nextSend=0,inlinePartner=null,lastStreetLine=null;
function streetLine(name,text){
  const log=el('street-log'),row=document.createElement('p'),who=document.createElement('strong');
  who.textContent=name+'  ';
  row.append(who,document.createTextNode(text));
  log.append(row);
  if(log.childElementCount>40)log.firstChild.remove();
  log.classList.remove('quiet');
  log.scrollTop=log.scrollHeight;
  clearTimeout(logTimer);
  logTimer=setTimeout(()=>log.classList.add('quiet'),9000);
}
streetInput.onfocus=()=>{
  keys.clear();
  p.target=null;p.route=[];
  const log=el('street-log');
  log.scrollTop=log.scrollHeight;
};
streetInput.onkeydown=event=>{
  event.stopPropagation();
  if(event.key==='Escape'||event.code==='Space'&&!streetInput.value){event.preventDefault();canvas.focus();}
};
el('street-form').onsubmit=event=>{
  event.preventDefault();
  const message=streetInput.value.trim();
  if(!message||room!==null||paused||p.ending||s.officer?.escorting)return;
  if(performance.now()<nextSend){
    streetInput.setCustomValidity('Wait a moment before sending again.');
    streetInput.reportValidity();
    setTimeout(()=>streetInput.setCustomValidity(''),Math.ceil(nextSend-performance.now()));
    return;
  }
  nextSend=performance.now()+1000;
  streetInput.value='';
  if(s.online){
    live.say(message);
    return;
  }
  streetLine('You',message);
  // Only the sender's town evaluates speech. Incoming network messages
  // are display-only, so a crowd never multiplies model calls.
  const a=Town.listener(s);
  if(!a||chatPending||chat.open)return;
  if(Town.busy(s,a)||Town.dressMessage(s)||Town.hygiene(s).level===2){
    if(!Town.speaking(s))Town.say(s,a,Town.busy(s,a)?'Can’t stop right now.':Town.dressMessage(s)||Town.hygiene(s).message);
    return;
  }
  if(inlinePartner!==a||chattingWith!==a||conversationEnded||dinerInterview){
    showChat(a,true);
    inlinePartner=a;
  }
  Town.attend(s,a,true);
  el('chat-input').value=message;
  void submitChat(true);
};
let reportKey='';
function checkProximity(){
  const reports=s.online?live?.reportable()||[]:[];
  if(reportKey!==reports.join(',')){
    reportKey=reports.join(',');
    el('reports').hidden=!reports.length;
    el('reports').replaceChildren(...reports.map(name=>{
      const button=document.createElement('button');
      button.textContent='Call police on '+name;
      button.onclick=()=>{live.report(name);button.disabled=true;};
      return button;
    }));
  }
  for(const id of ['push','hug','smooch','surprise'])el(id).disabled=paused||!!s.visitorReaction||s.tick<p.readyAt;
  const peer=room===null?Town.nearbyPlayer(s):null;
  const a=!peer&&room===null&&!s.officer?.escorting&&!p.emote&&!p.jailed&&!p.ending?Town.listener(s):null;
  const passer=!peer&&!a&&room===null&&!p.emote&&!p.jailed&&!p.ending&&!s.officer?.escorting&&Town.passerby(s);
  const waiting=Town.attend(s,a,!!(a&&chatPending&&a===inlinePartner));
  const line=Town.speaking(s);
  if(line&&line!==lastStreetLine){
    lastStreetLine=line;
    streetLine(s.people[line.id].name,line.line);
  }
  if(a!==nearbyResident){
    inlinePartner=null;
    calloutKey=null;
  }
  nearbyResident=a;
  el('street-actions').hidden=!a&&!peer&&!passer;
  el('punch').disabled=paused||!!s.visitorReaction||s.tick<p.readyAt||p.energy<Town.punchCost;
  if(peer||passer){
    calloutKey=null;
    el('listener').textContent=peer?.username||'Passerby';
    el('rapport').textContent=peer?'Online':'Sidewalk';
    el('talk').hidden=el('beg').hidden=true;
  }
  const sendLabel=s.online?'Send to all':'Send';
  if(el('street-send').textContent!==sendLabel)el('street-send').textContent=sendLabel;
  const prompt=s.online?'Message all players…':a?'Say something privately…':'Walk up to talk…';
  if(streetInput.placeholder!==prompt)streetInput.placeholder=prompt;
  if(!a)return;
  const busy=Town.busy(s,a);
  const blocked=Town.dressMessage(s)||Town.hygiene(s).level===2;
  const level=Town.friendship(s,a);
  const key=[a.id,busy,blocked,level,!!waiting,chatPending,p.lastAsk,s.issue,p.rank].join('|');
  if(key===calloutKey)return;
  calloutKey=key;
  el('listener').textContent=a.name;
  el('rapport').textContent=busy?'Busy':level+'/3';
  el('talk').hidden=!!blocked||a.social?.cooldown>s.tick;
  el('talk').disabled=chatPending;
  el('beg').hidden=!!blocked||p.rank!==0;
  el('beg').disabled=p.lastAsk===s.issue;
}
const reactionOverrides={};
function fart(){
  if(!started||paused||room!==null||arrivalStarted!==null||deathStarted!==null||document.querySelector('dialog[open]'))return;
  s.realMs=performance.now();
  if(s.visitorReaction||!Town.fart(s,Math.random,reactionOverrides))return;
  if(s.online)live.publish();
  gameAudio.play(Town.bellyRub(s)?'growl':'toot');
  refresh();
  checkProximity();
  canvas.focus();
}
el('fart').onclick=fart;
for(const kind of ['Push','Hug','Smooch','Surprise']){
  el(kind.toLowerCase()).onclick=()=>{
    if(paused||room!==null)return;
    const target=Town.nearbyPlayer(s)||nearbyResident||Town.passerby(s);
    const action=kind==='Surprise'?(Math.random()<.5?'Hug':'Smooch'):kind;
    if(!Town.contact(s,target,action))return;
    keys.clear();
    if(target.remote)live.contact(target.username,action);
    gameAudio.play(action==='Push'?'hit':'emote');
    checkProximity();
    canvas.focus();
  };
}
el('punch').onclick=()=>throwPunch(Town.nearbyPlayer(s)||nearbyResident||Town.passerby(s));
function throwPunch(target){
  if(paused||room!==null||!target||s.visitorReaction)return;
  if(Town.punch(s,target)){
    if(target.remote)live.punch(target.username);
    else if(s.online)live.residentHit(target);
    gameAudio.play('hit');
    keys.clear();
    guidedRoom=s.trackedRoom=null;
    showActivity(s.log[0]);
    checkProximity();
  }
  refresh();
  canvas.focus();
}
const jail=el('jail');
let cellScene=null,cellAcc=0;
function cellAction(box){
  const ready=!el('serve').disabled;
  el('cell-hint').textContent=[
    ready?'Guard · You can serve your sentence or leave if time is up.':'Guard · Wait for release or offer a bribe.',
    'Bunk · Scratched into the frame is a tiny Route 63 sign.',
    'Bench · Someone left a folded newspaper under the seat.',
    ready?'Gate · Use the release controls below.':'Gate locked · Your sentence is still running.'
  ][box.i];
}
function drawCell(now,dt){
  cellAcc+=dt;
  let dx=0,dy=0;
  for(const key of keys){dx+=directions[key][0];dy+=directions[key][1];}
  while(cellAcc>=50){cellScene.move(dx,dy,3);cellAcc-=50;}
  cellScene.draw(reduceInteriorMotion?0:now,p,live?.guests(Interiors.jail)||[],cellAcc/50,Town.night(s));
}
jail.addEventListener('close',()=>{keys.clear();cellScene=null;});
jail.addEventListener('cancel',event=>event.preventDefault());
function showJail(){
  if(jail.open)return;
  gameAudio.play('alert');
  keys.clear();
  guidedRoom=busDoor=null;
  lastDoor=String(Town.station);
  room=null;
  interiorScene=null;
  el('interior').hidden=true;
  el('street-actions').hidden=true;
  calloutKey=null;
  el('sentence').textContent='Arrests on record · '+(p.arrests||0);
  el('serve').disabled=s.online&&s.time<p.releaseAt;
  el('serve').textContent=s.online&&s.time<p.releaseAt?'Release in '+Math.ceil((p.releaseAt-s.time)*1440/Town.ticksPerDay)+' minutes':'Serve 6 hours';
  el('sentence-time').textContent=s.online&&s.time<p.releaseAt?'You can leave when the remaining sentence is complete.':'Six hours pass in game time. Hunger and deadlines continue.';
  refresh();
  updateBribe();
  cellAcc=0;
  cellScene=Interiors.create(el('jail-art'),Interiors.jail,cellAction);
  el('cell-hint').textContent='Walk with WASD, arrows or tap the floor.';
  jail.showModal();
  el('jail-art').focus({preventScroll:true});
  drawCell(performance.now(),0);
}
function updateBribe(){
  const price=Town.bribePrice(s),button=el('bribe');
  button.disabled=price<=0||p.cash+p.checking+p.savings+1e-8<price;
  button.textContent=price>0?'Offer $'+Town.money(price)+' · 10% of net worth':'Bribe unavailable';
}
el('bribe').onclick=()=>{
  if(!Town.bribe(s))return;
  finishRelease(s.log[0]);
};
el('serve').onclick=()=>{
  if(!Town.serveSentence(s))return;
  finishRelease(s.log[0]);
};
function finishRelease(message){
  jail.close();
  acc=0;
  nearbyResident=null;
  lastDoor=String(Town.station);
  s.officer=null;
  s.returning=[];
  if(s.online)live.save();
  showActivity(message);
  refresh();
  canvas.focus();
}
el('beg').onclick=()=>{
  const response=Town.beg(s,nearbyResident);
  if(response){Town.say(s,nearbyResident,response);el('beg').disabled=true;refresh();}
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
      showRoomSpeech(hired?(p.accountOpen?'You’re hired. Ready for your first shift?':'You’re hired. Open a checking account at the Bank before your first shift.'):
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
  showRoomSpeech(s.online?'Jessica: See you tomorrow at 8 AM town time.':'Jessica: See you at 8 tomorrow morning. Remember to set your alarm.');
  renderActions();
  renderChat();
  refresh();
}
function openShiftOffer(){
  shiftOffer=true;
  dinerInterview=true;
  conversationEnded=false;
  chattingWith={id:-1,name:'Jessica, diner owner'};
  const last=p.shiftPromise?.status;
  const reminder=last==='kept'?'You showed up last time. ':last==='missed'?'Darrow had to cover for you last time. ':'';
  interviewHistory=[{role:'assistant',content:reminder+'Can you cover tomorrow’s opening shift at 8 AM? I’ll give it to Darrow if you’re more than 30 minutes late.'}];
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
  chattingWith={id:-1,name:'Jessica, diner owner'};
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
let interiorScene=null,activeStation=0;
const roomCard=document.querySelector('.room-card'),roomArt=el('room-art');
function closeStation(){
  roomCard.hidden=true;
  keys.clear();
  roomArt.focus({preventScroll:true});
}
function openStation(box){
  if(!box||room===null)return;
  if(box.kind==='exit'){leave();return;}
  keys.clear();
  interiorScene.stop();
  activeStation=box.i;
  el('station-name').textContent=box.label;
  roomCard.hidden=false;
  roomCard.scrollTop=0;
  renderActions();
  refresh();
  el('room-close').focus({preventScroll:true});
}
el('room-close').onclick=closeStation;
el('room-use').onclick=()=>{
  const nearby=interiorScene.near();
  if(nearby)openStation(nearby);
  else interiorScene.go(interiorScene.boxes[0]);
};
roomArt.addEventListener('pointerdown',e=>{
  if(!roomCard.hidden){e.stopImmediatePropagation();closeStation();}
});
let lastLaundryRegular=null;
let speakingUntil=0;
const reduceInteriorMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
function showRoomSpeech(message){
  el('room-description').textContent=message;
  speakingUntil=performance.now()+Math.min(3200,1200+message.length*12);
}
function paintInterior(now){
  if(!interiorScene)return;
  const label=interiorScene.near()?.label;
  const text=label?label+' · E':'Walk to '+interiorScene.boxes[0].label.toLowerCase();
  if(el('room-use').textContent!==text)el('room-use').textContent=text;
  interiorScene.draw(reduceInteriorMotion?0:now,p,live?.guests?.(room)||[],Math.min(1,acc/50),Town.night(s));
}
let lastDoor = null;
let guidedRoom=null;
function nearbyRoom(){
  const door=Town.doorAt(p);
  return door===-1?undefined:String(door);
}
function leave(){
  gameAudio.play('close');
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
let activityScene=null, streetSleep=null;
const activityTitles={
  sleep:'Sleeping',cook:'Working the diner shift',office:'Working at The Corp',
  study:'Studying',stock:'Working at the Market',lift:'Working out',social:'Talking with the regulars',
  meal:'Eating at the Diner',laundry:'Doing laundry',temp:'Sorting stock for a temp assignment',
  scuffle:'Caught in a scuffle',doctor:'Getting a checkup',records:'Reviewing records'
};
function animateActivity(kind,previousTime,done){
  const cue={sleep:'sleep',meal:'eat',study:'paper',records:'paper',scuffle:'hit',social:'talk'}[kind];
  if(cue)gameAudio.play(cue);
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
  if(location===14)return 'study';
  if(location===15)return 'study';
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
  const refusal=Town.hygieneBlock(s,room,index);
  if(refusal){showRoomSpeech(refusal);return;}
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
  if(p.cash>previousCash)gameAudio.play('coin');
  else if(p.cash<previousCash&&kind!=='meal')gameAudio.play('buy');
  if(p.jailed){showJail();return;}
  if(p.ending){refresh();return;}
  function showResult(){
    renderActions();
    showRoomSpeech(message);
    if(room!==null){
      const food=room===13?Town.clothingStock[index]:room===3&&Town.marketStock[index-2];
      const selector=food?'[data-product="'+food+'"]':'button:not(:disabled)';
      (el('room-actions').querySelector(selector)||el('leave')).focus();
    }
    refresh();
  }
  if(s.rest){animateActivity('sleep',previousTime,showResult);return;}
  if(kind&&(s.time!==previousTime||p.energy!==previousEnergy||p.cash!==previousCash)){
    animateActivity(kind,previousTime,showResult);
  }else showResult();
}
function enter(id){
  gameAudio.play('door');
  delete p.emote;
  propButton.hidden=true;
  room=Number(id);
  if(s.trackedRoom===room)s.trackedRoom=null;
  interviewing=false;
  keys.clear();
  p.target=null;
  let [description]=rooms[room];
  if(room===0&&p.dinerHired)description=p.rank===1?'Good to see you. Check the tickets, and keep a copy of every delivery slip.':'Back for a meal? I still have the original Route 63 receipt.';
  if(room===1&&p.rank>=2)description=['Clerks process the invoices. Two shifts qualify you for management.','You have access to the Route 63 ledger. The board needs a council vote and two manager shifts before choosing a CEO.','The board approved the reforms. Cancel the false contracts to finish your run.'][p.rank-2];
  if(room===9&&p.accountOpen)description='Trade stocks and index fund shares with checking. Savings earn 0.1% per day.';
  if(room===11&&Town.hygiene(s).clothes===2&&p.cash<laundry.price)description='Your emergency wash is free today. Use the washer to get back to work.';
  if(room===6&&p.ordinance)description=p.rank===4?'The vote passed. Finish the reforms at The Corp.':'The vote passed. Sign your testimony to end the run here, or leave to pursue the CEO role.';
  if(room===10&&p.published)description=Town.newspaperHeadline(s)+'.';
  lastLaundryRegular=room===11?Town.laundryRegular(s):null;
  const daysUntilCheckup=Math.max(0,Math.ceil((p.checkupAt+Town.ticksPerMonth-s.time)/Town.ticksPerDay));
  el('room-title').textContent=Town.places[room].name;
  el('interior').dataset.room=id;
  activeStation=0;
  roomCard.hidden=true;
  interiorScene=Interiors.create(roomArt,room,openStation);
  el('room-speaker').textContent=interiorHosts[room].name;
  el('bank-statement').hidden=room!==9;
  const refusal=Town.hygieneBlock(s,room,0);
  showRoomSpeech(refusal|| (room===8?description+' '+(daysUntilCheckup?'Next checkup in '+daysUntilCheckup+' days.':'Your checkup is due.'):description));
  paintInterior(performance.now());
  renderActions();
  el('interior').hidden=false;
  roomArt.focus({preventScroll:true});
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
const touchViewport=matchMedia("(pointer: coarse)");
function resizeCanvasToDisplay(surface){
  const width=surface.clientWidth;
  const height=surface.clientHeight;
  if(!width||!height)return;
  const density=touchViewport.matches
    ?Math.min(window.devicePixelRatio||1,1.5,Math.sqrt(1200000/(width*height)))
    :Math.min(window.devicePixelRatio||1,3840/Math.max(width,height));
  const pixelWidth=Math.max(1,Math.round(width*density));
  const pixelHeight=Math.max(1,Math.round(height*density));
  if(surface.width!==pixelWidth)surface.width=pixelWidth;
  if(surface.height!==pixelHeight)surface.height=pixelHeight;
}
function resizeStreet(){
  resizeCanvasToDisplay(canvas);
}
resizeStreet();
if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(resizeStreet);
  observer.observe(canvas.parentElement);
  observer.observe(el('landing'));
}
window.addEventListener('resize',resizeStreet);
// The on-screen keyboard can resize the visual viewport without changing dvh.
const visibleViewport=window.visualViewport;
function fitMobileViewport(){
  const root=document.documentElement;
  if(!touchViewport.matches||!visibleViewport||Math.abs(visibleViewport.scale-1)>.01)return;
  const height=Math.round(visibleViewport.height);
  const top=Math.round(visibleViewport.offsetTop);
  root.style.setProperty('--visible-height',height+'px');
  root.style.setProperty('--visible-top',top+'px');
  root.style.setProperty('--visible-bottom',Math.max(0,root.clientHeight-height-top)+'px');
  const editing=document.activeElement?.matches('input:not([type=range]),textarea,[contenteditable=true]');
  root.classList.toggle('mobile-keyboard',!!editing&&height<root.clientHeight-100);
}
let viewportFrame=0;
function queueViewportFit(){
  if(viewportFrame)return;
  viewportFrame=requestAnimationFrame(()=>{viewportFrame=0;fitMobileViewport();});
}
visibleViewport?.addEventListener('resize',queueViewportFit);
visibleViewport?.addEventListener('scroll',queueViewportFit);
window.addEventListener('resize',queueViewportFit);
document.addEventListener('focusin',queueViewportFit);
document.addEventListener('focusout',queueViewportFit);
fitMobileViewport();
document.addEventListener('fullscreenchange',updateFullscreenIcon);
updateFullscreenIcon();
let activityExpires=0;
function showActivity(message,duration=4000){
  const panel=el('activity');
  panel.textContent=message;
  panel.hidden=!message;
  activityExpires=message?performance.now()+duration:0;
}
const townActivity=el('town-activity');
el('activity-open').onclick=()=>{
  keys.clear();
  p.target=null;
  townActivity.showModal();
};
const wheel=el('emote-wheel');
const emoteButtons=[];
let wheelHeld=false,highlight=-1;
function highlightEmote(i){
  highlight=i;
  wheel.style.setProperty('--sector',i<0?'transparent':'#ba542b');
  wheel.style.setProperty('--start',(i*45-22.5)+'deg');
  el('emote-name').textContent=Town.emotes[i]||'Emotes';
  emoteButtons.forEach((button,n)=>button.classList.toggle('selected',i===n));
}
function openWheel(held){
  if(paused||room!==null||p.ending||p.jailed||wheel.open)return;
  keys.clear();
  wheelHeld=held;
  highlightEmote(-1);
  wheel.showModal();
  el('emote-cancel').focus({preventScroll:true});
}
function finishWheel(index=-1){
  if(!wheel.open)return;
  wheelHeld=false;
  wheel.close();
  if(Town.emote(s,Town.emotes[index])){
    gameAudio.play('emote');
    guidedRoom=s.trackedRoom=null;
    el('street-actions').hidden=true;
    calloutKey=null;
  }
  canvas.focus();
}
Town.emotes.forEach((name,i)=>{
  const button=document.createElement('button');
  const radians=i*Math.PI/4;
  button.style.left=(50+35*Math.sin(radians))+'%';
  button.style.top=(50-35*Math.cos(radians))+'%';
  button.setAttribute('aria-label',name);
  button.setAttribute('aria-keyshortcuts',String(i+1));
  const icon=document.createElement('canvas');
  icon.width=icon.height=11;
  icon.setAttribute('aria-hidden','true');
  drawEmoteIcon(icon.getContext('2d'),name,1,1);
  button.append(icon,(i+1)+' '+name);
  button.onfocus=()=>highlightEmote(i);
  emoteButtons.push(button);
  wheel.append(button);
});
el('emote-open').onclick=()=>openWheel(false);
el('emote-cancel').onfocus=()=>highlightEmote(-1);
function wheelIndex(event){
  const box=wheel.getBoundingClientRect();
  const dx=event.clientX-box.left-box.width/2,dy=event.clientY-box.top-box.height/2;
  const radius=Math.hypot(dx,dy)/box.width;
  if(radius<.18||(!wheelHeld&&radius>.5))return -1;
  return (Math.round(Math.atan2(dx,-dy)*4/Math.PI)+8)%8;
}
window.addEventListener('pointermove',event=>{
  if(wheel.open)highlightEmote(wheelIndex(event));
});
// A touch drag may suppress click entirely or send it to the starting button.
wheel.onpointerup=event=>{
  if(event.pointerType==='touch'&&event.isPrimary)finishWheel(wheelIndex(event));
};
wheel.onclick=event=>{
  if(!wheel.open)return;
  const index=event.detail?wheelIndex(event):emoteButtons.indexOf(event.target.closest('button'));
  finishWheel(index);
};
wheel.oncancel=event=>{event.preventDefault();finishWheel();};
window.addEventListener('keyup',event=>{
  if(wheelHeld&&event.key.toLowerCase()==='v'){
    wheelHeld=false;
    if(highlight>=0)finishWheel(highlight);
  }
});
window.addEventListener('blur',()=>finishWheel());
const directions={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]};
window.addEventListener('keydown',e=>{
  if(soundSettings.open||streetSleep)return;
  if(e.key==='F12'&&started&&arrivalStarted===null&&deathStarted===null&&!p.ending){
    e.preventDefault();
    if(e.repeat)return;
    if(debugDialog.open)closeDebug();
    else if(jail.open&&s.online){jail.close();openDebug();}
    else if(!document.querySelector('dialog[open]'))openDebug();
    return;
  }
  if(jail.open&&cellScene){
    const key=e.key.length===1?e.key.toLowerCase():e.key;
    if(Object.hasOwn(directions,key)){e.preventDefault();keys.add(key);}
    if(key==='e'&&cellScene.near())cellAction(cellScene.near());
    return;
  }
  if(wheel.open){
    if(e.key==='Enter'||e.key===' '){
      e.preventDefault();
      finishWheel(highlight);
      return;
    }
    if(/^[1-8]$/.test(e.key)){e.preventDefault();finishWheel(Number(e.key)-1);}
    if(e.key.startsWith('Arrow')){
      e.preventDefault();
      const offset=['ArrowRight','ArrowDown'].includes(e.key)?1:-1;
      emoteButtons[highlight<0?0:(highlight+offset+8)%8].focus();
    }
    return;
  }
  if(fightStarted!==null&&e.key==='Escape'){finishArrival();return;}
  if(el('disconnected').open||jail.open||!started||deathStarted!==null||ending.open||localInterviewDialog.open||cutscene.open||closedDoor.open||chat.open||arrivalStarted!==null||el('inventory').open||alarm.open||debugDialog.open||bus.open||el('schedule').open||rumorBook.open||townActivity.open)return;
  if(s.officer?.escorting)return;
  if(room!==null&&!paused){
    if(e.key==='Escape'){e.preventDefault();if(roomCard.hidden)leave();else closeStation();return;}
    if(!roomCard.hidden||e.target.matches('input,textarea,select'))return;
    const key=e.key.length===1?e.key.toLowerCase():e.key;
    if(Object.hasOwn(directions,key)){e.preventDefault();keys.add(key);}
    if(key==='e'&&!e.repeat){e.preventDefault();el('room-use').click();}
    return;
  }
  if(e.code==='Space'&&room===null&&!paused&&!e.repeat&&!e.target.matches('input,button,textarea')){
    e.preventDefault();
    streetInput.focus();
    return;
  }
  if(e.key.toLowerCase()==='g'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target?.matches?.('input,textarea,select,[contenteditable]')){
    e.preventDefault();
    fart();
    return;
  }
  if(room===null&&!paused&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='f'&&!e.target?.matches?.('input,textarea,select,[contenteditable]')){
    e.preventDefault();
    throwPunch(Town.nearbyPlayer(s)||Town.listener(s)||Town.passerby(s));
    return;
  }
  if(e.key.toLowerCase()==='v'&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey){
    openWheel(true);
    return;
  }
  if(room===null&&!paused&&e.key.toLowerCase()==='e'&&!e.repeat){
    interact(streetChoice());
    return;
  }
  if(e.target?.tagName==='INPUT'&&e.key!=='Escape')return;
  if(e.key==='Escape'&&room!==null){leave();return;}
  if(room===null&&Object.hasOwn(directions,e.key)){e.preventDefault();guidedRoom=null;s.trackedRoom=null;keys.add(e.key);}
});
window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));
window.addEventListener('blur',()=>keys.clear());
canvas.addEventListener('pointerdown',e=>{
  if(!started||paused||room!==null||arrivalStarted!==null||deathStarted!==null)return;
  s.trackedRoom=null;
  const box=canvas.getBoundingClientRect();
  const camera=streetCamera(s,acc/50,canvas);
  const x=(e.clientX-box.left)*canvas.width/box.width;
  const y=(e.clientY-box.top)*canvas.height/box.height;
  const sourceX=fatigueSourceX(x,y,canvas.width,canvas.height,paintTime,fatigueStrength(p.energy));
  const point={x:camera.x+sourceX/camera.zoom,y:camera.y+y/camera.zoom};
  const item=Town.streetItemAt(point);
  if(item&&Town.nearbyItem(p)===item){interact(item);return;}
  const [target,...route]=Town.destination(p,item||point);
  p.target=target;
  p.route=route;
  guidedRoom=Town.doorAt(route.at(-1)||target);
  if(lastDoor!==null&&guidedRoom===Number(lastDoor))lastDoor=null;
  canvas.focus();
});
const bus=el('bus');
let busDoor=null;
el('bus-close').onclick=()=>bus.close();
function openBus(from){
  p.walking=false;
  const routes=el('bus-routes');
  routes.replaceChildren();
  el('bus-origin').textContent=from.name+' · Wallet $'+Town.money(p.cash)+(p.cash<3?' · You need at least $3.':'');
  for(const [title,stops] of [['Places',false],['Other stops',true]]){
    const heading=document.createElement('h3');
    heading.textContent=title;
    routes.append(heading);
    const choices=Town.busDestinations.filter(to=>to!==from&&(to.kind==='bus')===stops);
    choices.sort((a,b)=>Town.fare(from,a)-Town.fare(from,b));
    for(const to of choices){
      const price=Town.fare(from,to);
      const button=document.createElement('button');
      const label=document.createElement('span');
      label.textContent=to.name;
      if(!stops&&!Town.isOpen(s,to.room)){
        const status=document.createElement('small');
        status.textContent='Closed';
        label.append(status);
      }
      const cost=document.createElement('strong');
      cost.textContent='$'+price;
      button.append(label,cost);
      button.disabled=price>p.cash;
      button.onclick=()=>{
        if(!Town.ride(s,from,to))return;
        gameAudio.play('bus');
        bus.close();
        guidedRoom=null;
        busDoor=lastDoor=stops?null:String(to.room);
        showActivity(s.log[0]);
        checkProximity();
        refresh();
        canvas.focus();
      };
      routes.append(button);
    }
  }
  bus.showModal();
  bus.scrollTop=0;
}
function streetChoice(){
  if(busDoor!==null&&nearbyRoom()===busDoor){
    const id=Number(busDoor);
    return {kind:'entrance',label:(Town.isOpen(s,id)?'Enter ':'Check hours · ')+Town.places[id].name,...Town.places[id].door};
  }
  return Town.nearbyItem(p)||Town.busStopAt(p);
}
const propButton=el('street-action');
function interact(item){
  delete p.emote;
  if(!item||paused||room!==null||p.ending||s.officer?.escorting)return;
  keys.clear();
  p.target=null;p.route=[];guidedRoom=null;
  if(item.kind==='bus'){openBus(item);return;}
  if(item.kind==='entrance'){
    if(Town.isOpen(s,Number(busDoor)))enter(busDoor);
    else showClosedDoor(busDoor);
    return;
  }
  const picked=p.picked?.[item.id];
  showActivity(Town.useStreetItem(s,item));
  if(item.kind==='apple'&&p.picked?.[item.id]!==picked)gameAudio.play('pluck');
  refresh();
  canvas.focus();
}
propButton.onclick=()=>interact(streetChoice());
function positionStreetAction(alpha){
  const item=streetChoice();
  propButton.hidden=!item||paused||!!p.target||!!p.ending||!!s.officer?.escorting;
  if(propButton.hidden)return;
  const camera=streetCamera(s,alpha,canvas);
  const picked=item.kind==='apple'&&p.picked?.[item.id]===Town.clock(s).day;
  const text=picked?'Picked · Come back tomorrow':(p.seated?'Stand up':item.label)+' · E';
  if(propButton.textContent!==text)propButton.textContent=text;
  const left=(item.x-camera.x)*camera.zoom*canvas.clientWidth/canvas.width;
  const top=(item.y-43-camera.y)*camera.zoom*canvas.clientHeight/canvas.height;
  propButton.style.left=Math.min(canvas.clientWidth-propButton.offsetWidth-5,Math.max(5,left-propButton.offsetWidth/2))+'px';
  propButton.style.top=Math.max(6,top-propButton.offsetHeight)+'px';
}
const statDisplays=new Map();
for(const name of ['energy','food','health','charisma','intelligence','strength','fitness']){
  const bounded=['energy','food','health'].includes(name);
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
  const items=['Awake · '+Town.awakeHours(s)+' h','Food energy left · '+(30-p.foodEnergy)+'/30','Sleep 4 h to reset both. Lose 5 health at 48 h awake and every 6 h after.','Wallet · $'+Town.money(p.cash),'Alarm · '+(Number.isInteger(p.alarm)?showAlarmTime(p.alarm):'off')];
  if(s.online){items.pop();items[2]='Sleep from 10 PM to 6 AM to reset both. One daytime nap restores up to 40 energy.';}
  const status=Town.hygiene(s);
  items.push('Food · '+foodDisplay()+'% · '+foodTime()+' left · Walking speed '+Math.round(100*Town.walkingFactor(s))+'%',
    (p.lastMeal?'Last ate '+Math.floor(Town.hoursSinceFood(s))+' h ago. ':'')+'At empty, lose 10 health and another 10 every 6 h. Sports drinks only restore energy.',
    'Your run ends at 72 h without food or 96 h awake.',
    p.lease?'Shower · Automatic daily':'Shower · '+Math.floor(status.showerHours)+' / 48 h since last shower',
    'Laundry · '+Math.floor(status.laundryHours)+' / 96 h since last wash',
    'After 24 h overdue, people turn you away.');
  for(const a of s.people){
    if(a.social?.debt)items.push('Owe '+a.name+' $'+a.social.debt+(a.social.promisedBy?' by day '+a.social.promisedBy:'')+' · Talk to repay');
  }
  if(p.ledgerRead)items.push('Copy of The Corp ledger');
  if(p.paperLead)items.push('Alia’s verified invoices');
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
    row(food.name+' ×'+p.bag[id]+' · '+(recoveryLabel({...food,energy:Town.foodGain(s,food)})||(food.drink?'Energy capped':'Refills food')),food.drink?'Drink':'Eat',!Town.canEat(s,food),()=>{if(Town.eat(s,id))gameAudio.play('eat');}));
  el('backpack-food').replaceChildren(...foodRows);
  el('backpack-food-empty').hidden=foodRows.length>0;
  el('backpack-clothes').replaceChildren(...Object.entries(Town.outfits)
    .filter(([id])=>id!=='none'&&(Town.wearing(p,id)||p.clothes?.[id]))
    .map(([id,item])=>row(item.name+' · '+outfitDetails(item)+(Town.wearing(p,id)&&Town.cleanClothes(s)?' · freshly washed':''),
      Town.wearing(p,id)?'Equipped':'Wear',Town.wearing(p,id),()=>Town.equip(s,id))));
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
  else showActivity(message);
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
  if(room!==null||paused||streetSleep)return;
  keys.clear();
  const previousTime=s.time;
  const message=Town.sleep(s);
  function showResult(){
    showActivity(message,3000);
    refresh();
  }
  if(s.rest||s.time!==previousTime){
    p.prevX=p.x;p.prevY=p.y;
    p.target=null;p.route=[];p.walking=false;p.seated=false;
    delete p.emote;
    gameAudio.play('sleep');
    streetSleep={start:performance.now(),previousTime,done:showResult};
    main.classList.add('street-sleeping');
    refresh();
  }
  else showResult();
};
const debugDialog=el('debug');
function closeDebug(){
  debugDialog.close();
  if(p.jailed)showJail();
  else canvas.focus();
}
const debugPlayer=el('debug-player'),debugStatus=el('debug-status');
let debugRoster=[],debugVersion=0;
async function loadDebugPlayers(){
  const version=++debugVersion;
  debugRoster=[];
  debugPlayer.replaceChildren(new Option(account+' (you)',''));
  el('debug-target').hidden=!s.online;
  debugStatus.textContent='';
  if(!s.online)return;
  try{
    const response=await fetch('/admin/debug');
    if(!response.ok)return;
    const rows=await response.json();
    if(version!==debugVersion||!debugDialog.open)return;
    debugRoster=rows.filter(row=>row.username!==account);
    for(const row of debugRoster)debugPlayer.add(new Option(row.username,row.id));
    if(!debugRoster.length)debugStatus.textContent='No other saved players connected.';
  }catch{debugStatus.textContent='Player list unavailable.';}
}
debugPlayer.onchange=()=>buildEditor();
window.addEventListener('focus',()=>{
  if(debugDialog.open&&s.online&&!debugPlayer.value)loadDebugPlayers();
});
function buildRemoteEditor(row,fields){
  el('debug-mode').textContent='Online · '+row.username;
  const panel=document.createElement('section');
  fields.append(panel);
  const inputs=[];
  const labels={cash:'Wallet',fundShares:'Fund shares',speedMultiplier:'Walking speed',policeStatus:'Police status',tempCompleted:'Temp jobs',rank:'Career rank'};
  for(const [key,[min,max,step=1]] of Object.entries(Town.remoteStats)){
    const label=document.createElement('label'),input=document.createElement(key==='policeStatus'?'select':'input');
    label.textContent=labels[key]||key[0].toUpperCase()+key.slice(1);
    if(key==='policeStatus'){
      ['Clear','Pursuit','Jailed'].forEach((name,i)=>input.add(new Option(name,i)));
    }else Object.assign(input,{type:'number',min,max,step,placeholder:'Unchanged'});
    const value=row.stats[key];
    if(Number.isFinite(value))input.value=Math.max(min,Math.min(max,Math.round(value/step)*step)).toFixed(step===1?0:2);
    inputs.push({key,input,original:input.value});
    label.append(input);
    panel.append(label);
  }
  const form=el('debug-form');
  form.onsubmit=async event=>{
    event.preventDefault();
    const changes={};
    for(const {key,input,original} of inputs){
      if(input.value&&input.value!==original)changes[key]=Number(input.value);
    }
    if(!Town.validEdit(changes)){debugStatus.textContent='Change a value first.';return;}
    const submit=form.querySelector('[type=submit]');
    if(submit.disabled)return;
    submit.disabled=true;
    debugStatus.textContent='Saving for '+row.username+'…';
    try{
      const response=await fetch('/admin/debug',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({id:row.id,changes})});
      if(!panel.isConnected)return;
      if(response.ok){
        Object.assign(row.stats,changes);
        buildEditor();
        debugStatus.textContent='Saved for '+row.username+'.';
      }else debugStatus.textContent=response.status===401?'Sign in as admin again.':'Save unconfirmed. Reopen the editor to check.';
    }catch{if(panel.isConnected)debugStatus.textContent='Connection lost. Check the save.';}
    finally{submit.disabled=false;}
  };
}
function openDebug(){
  keys.clear();
  p.target=null;
  loadDebugPlayers();
  buildEditor();
  debugDialog.showModal();
}
el('debug-close').onclick=closeDebug;
el('debug-reset').onclick=()=>buildEditor(el('debug-tabs').querySelector('[aria-pressed=true]')?.textContent);
function buildEditor(active='Player'){
  const tabs=el('debug-tabs'),fields=el('debug-fields');
  tabs.replaceChildren();
  fields.replaceChildren();
  debugStatus.textContent='';
  const target=debugRoster.find(row=>String(row.id)===debugPlayer.value);
  if(target)return buildRemoteEditor(target,fields);
  el('debug-mode').textContent=s.online?'Online · Personal save':'Solo · Current run';
  const inputs={},changes=[];
  let panel,tab;
  function button(parent,text,action){
    const b=document.createElement('button');
    b.type='button';b.textContent=text;b.onclick=action;
    parent.append(b);
    return b;
  }
  function section(title){
    const page=document.createElement('section');
    page.hidden=true;
    fields.append(page);
    const select=button(tabs,title,()=>{
      for(const b of tabs.children)b.setAttribute('aria-pressed',String(b===select));
      for(const child of fields.children)child.hidden=child!==page;
      fields.scrollTop=0;
    });
    panel=page;tab=select;
    if(title===active)select.onclick();
  }
  function heading(text){
    const title=document.createElement('h3');
    title.textContent=text;panel.append(title);
  }
  function preset(text,values){
    button(panel,text,()=>{for(const [key,value] of Object.entries(values))inputs[key].value=value;});
  }
  function field(key,label,value,apply,options){
    const wrap=document.createElement('label'),input=document.createElement(Array.isArray(options)?'select':'input');
    if(Array.isArray(options)){
      for(const [id,text] of options)input.add(new Option(text,id));
    }else Object.assign(input,{type:'number',min:0,max:100,step:1,required:true},options);
    wrap.append(label,input);
    panel.append(wrap);
    input.name=key;
    input.value=value;
    const original=input.value,owner=tab;
    input.oninvalid=()=>owner.onclick();
    inputs[key]=input;
    changes.push(()=>{
      if(!input.disabled&&input.value!==original)apply(input.type==='number'?input.valueAsNumber:input.value);
    });
    return input;
  }
  const stat=(key,label,max=100,step=1)=>field(key,label,p[key],v=>p[key]=v,{max,step});
  const yesNo=[['no','No'],['yes','Yes']];
  section('Player');
  heading('Quick actions');
  preset('Restore needs',{health:100,energy:100,food:100,rested:'yes',clean:'yes'});
  preset('Boost skills',{charisma:100,intelligence:100,strength:100,fitness:100});
  heading('Time & movement');
  const {hour,minute}=Town.clock(s);
  field('clock',s.online?'Shared clock · locked':'Time of day',[hour,minute].map(v=>String(v).padStart(2,'0')).join(':'),value=>{
    if(s.online)return;
    const [h,m]=value.split(':').map(Number);
    const delta=((h-hour)*60+m-minute)*Town.ticksPerDay/1440;
    s.time+=delta+(s.time+delta<0?Town.ticksPerDay:0);
  },{type:'time',min:'00:00',max:'23:59',step:60,disabled:!!s.online});
  field('speed','Walking speed',p.speedMultiplier,v=>p.speedMultiplier=Number(v),[.5,1,1.5,2,3,4,6,8].map(n=>[n,n+'×']));
  heading('Needs');
  stat('health','Health');stat('energy','Energy');
  field('food','Fullness (%)',Math.round(Town.foodPercent(s)),v=>{
    p.lastMeal=s.time;p.hasEaten=v>0;p.foodReserve=v*Town.fullFoodTicks/100;
  });
  field('rested','Clear sleep debt','no',()=>p.awakeTicks=0,yesNo);
  field('clean','Shower & wash clothes','no',()=>{
    p.showeredAt=p.washedAt=s.time;
    p.cleanOutfit=Town.outfitKey(p);p.cleanUntil=s.time+Town.ticksPerDay;
  },yesNo);
  field('checkup','Renew checkup','no',()=>p.checkupAt=s.time,yesNo);
  heading('Base skills');
  for(const name of ['charisma','intelligence','strength','fitness'])stat(name,name[0].toUpperCase()+name.slice(1),1000000);

  if(s.online){
    section('Online');
    button(panel,'Leave jail',()=>{
      if(!p.jailed)return;
      p.jailed=false;delete p.releaseAt;
      closeDebug();finishRelease('Released from jail.');
    });
    button(panel,'Clear arrest record',()=>{p.arrests=0;live.save();refresh();});
    button(panel,'End pursuit',()=>{s.officer=null;s.returning=[];live.save();refresh();});
    button(panel,'Reset fart cooldown',()=>{s.fartReady=0;live.save();});
  }
  section('Career');
  heading('Money · editing a bank balance opens checking');
  preset('Fill wallet',{cash:Town.cashLimit});
  preset('Add $1,000 to checking',{checking:Math.min(1000000,p.checking+1000)});
  stat('cash','Wallet ($'+Town.cashLimit+' limit)',Town.cashLimit,.01);
  for(const key of ['checking','savings'])field(key,key==='checking'?'Checking':'Savings',p[key],v=>{
    p.accountOpen=true;p[key]=v;
  },{max:1000000,step:.01});
  field('fundShares','Fund shares',p.fundShares,v=>{p.accountOpen=true;p.fundShares=v;},{max:1000000});
  heading('Work');
  field('rank','Career',p.rank,v=>{
    p.rank=Number(v);p.retryAt=0;
    if(p.rank<4)p.victory=false;
    if(p.rank===1){
      p.dinerHired=true;
      if(Town.dressMessage(s)){(p.clothes??={}).casual=true;Town.equip(s,'casual');}
    }
  },['New in town','Diner cook','Corp clerk','Corp manager','Corp CEO'].map((label,i)=>[i,label]));
  stat('shifts','Shifts at this rank',1000);
  field('temp','Temp jobs completed',p.tempCompleted||0,v=>p.tempCompleted=v,{max:1000});
  preset('Skip diner interview',{rank:1});

  section('Backpack');
  heading('Wardrobe · selected pieces are added to your bag');
  field('wardrobe','Unlock all clothing','no',()=>{
    for(const id of Object.keys(Town.outfits))if(id!=='none')(p.clothes??={})[id]=true;
  },yesNo);
  for(const bottom of [false,true]){
    const choices=Object.entries(Town.outfits).filter(([id,item])=>id!=='none'&&!!item.bottom===bottom);
    field(bottom?'bottom':'top',bottom?'Bottom':'Top','',id=>{
      (p.clothes??={})[id]=true;Town.equip(s,id);
    },[['','Keep current'],...choices.map(([id,item])=>[id,item.name])]);
  }
  heading('Food & drinks');
  preset('Pack five of each',Object.fromEntries(Object.keys(Town.foods).map(id=>['bag-'+id,5])));
  for(const [id,item] of Object.entries(Town.foods))field('bag-'+id,item.name,p.bag[id]||0,v=>p.bag[id]=v,{max:999});

  section('Residents');
  heading('Friendship & fart reactions · overrides last until reload');
  preset('Best friends with all',Object.fromEntries(s.people.map(a=>['friend-'+a.id,3])));
  preset('Natural reactions',Object.fromEntries(s.people.map(a=>['reaction-'+a.id,''])));
  for(const a of s.people){
    field('friend-'+a.id,a.name,Town.friendship(s,a),v=>{
      const friends=p.friends??={};
      friends[a.id]={...friends[a.id],level:Number(v)};
    },[[0,'0 · Stranger'],[1,'1 · Familiar'],[2,'2 · Friend'],[3,'3 · Close friend']]);
    field('reaction-'+a.id,a.name+' · reaction',reactionOverrides[a.id]||'',v=>reactionOverrides[a.id]=v,
      [['','Natural'],['love','Heart eyes'],['faint','Faint'],['flee','Run away']]);
  }
  el('debug-form').onsubmit=event=>{
    event.preventDefault();
    for(const apply of changes)apply();
    closeDebug();
    if(room!==null)renderActions();
    refresh();
    if(s.online)live.save();
  };
}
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
        body:JSON.stringify({stage,cash:p.cash,energy:p.energy,charisma:Town.skill(p,'charisma')})
      });
      if(response.ok)event=(await response.json()).event;
    }catch{}
  }
  if(p!==s.player)return;
  narratorPending=false;
  if(Town.storyStage(s)!==stage)return;
  if(!Town.setStoryEvent(s,event))Town.setStoryEvent(s,fallback);
  if(room!==null)renderActions();
  refresh();
}
const ending=el('ending');
function startDeath(){
  if(deathStarted!==null)return;
  deathStarted=performance.now();
  keys.clear();
  room=null;
  interiorScene=null;
  el('interior').hidden=true;
  el('death-message').hidden=false;
  main.classList.add('arriving');
  gameStage.dataset.energy='death';
}
function restartRun(){
  s=Town.create();
  if(live)Town.joinWorld(s,live.elapsed(),live.seed);
  p=s.player;
  actors=[...s.people,p];
  for(const actor of actors){actor.prevX=actor.x;actor.prevY=actor.y;}
  deathStarted=null;
  busDoor=lastDoor=guidedRoom=nearbyResident=lastLaundryRegular=calloutKey=null;
  streetSession=chattingWith=inlinePartner=null;
  el('street-log').replaceChildren();
  streetInput.value='';
  interviewing=dinerInterview=shiftOffer=conversationEnded=narratorPending=false;
  conversations.clear();
  paused=false;
  logout.hidden=true;
  updatePauseIcon();
  paintTime=acc=0;
  showActivity('');
  el('death-message').hidden=true;
  main.classList.remove('arriving');
  update();
  refresh();
  canvas.focus();
}
function showEnding(){
  if(!p.ending||ending.open)return;
  keys.clear();
  p.target=null;
  const loss={
    starvation:'You went three days without food. Eat a snack or a diner meal every day.',
    exhaustion:'You stayed awake for four days. Sleep for at least four hours to recover.',
    health:'Your health fell to zero. Eat daily, rest regularly and visit the Doctor.'
  }[p.ending];
  gameAudio.play(loss?'alert':'win');
  if(loss){
    el('ending-title').textContent='You collapsed';
    el('ending-copy').textContent=loss;
    ending.showModal();
    return;
  }
  const ruler=p.ending==='ruler';
  el('ending-title').textContent=ruler?'A new boss on Main Street':'Whistleblower';
  el('ending-copy').textContent=ruler?
    'Your first order as CEO cancels the duplicate contracts. At the Diner, Jessica checks the next payment. Forty lunches delivered. Forty paid for. She pins the receipt above the till.':
    'Your name goes on the public record. The town recovers the money for 80 missing lunches. At the next delivery, Jessica counts the boxes twice and signs for exactly forty.';
  if(p.published)el('ending-copy').textContent+=' From the Newspaper: “'+Town.newspaperHeadline(s)+'.”';
  ending.showModal();
}
ending.addEventListener('cancel',event=>event.preventDefault());
el('play-again').onclick=()=>{live?.save();location.reload();};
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
    row.textContent=place.name+(id===9?' & Stock market':'')+' · '+(hours?hours.map(hour=>showAlarmTime(hour*60)).join('–'):'Always open')+
      (shift?' · '+shift.hours+' hr shift, latest start '+showAlarmTime((hours[1]-shift.hours)*60):'');
    if(place.door){
      const route=document.createElement('button');
      route.textContent='Go';
      route.setAttribute('aria-label','Go to '+place.name);
      route.onclick=()=>{el('schedule').close();routeToRoom(id);};
      row.append(' ',route);
    }
    return row;
  });
  const stopRow=rows[4];
  stopRow.textContent='Route 63 · Cyan stops on map · $3–$5 ';
  const walk=document.createElement('button');
  walk.textContent='Walk to nearest stop';
  walk.onclick=()=>{
    el('schedule').close();
    if(room!==null)leave();
    const distance=stop=>Math.hypot(p.x-stop.x,p.y-stop.y);
    const stop=Town.busStops.reduce((a,b)=>distance(a)<distance(b)?a:b);
    guidedRoom=-1;
    s.trackedRoom=null;
    const [target,...route]=Town.destination(p,stop);
    p.target=target;p.route=route;
    canvas.focus();
  };
  stopRow.append(walk);
  el('schedule-hours').replaceChildren(...rows);
  const promise=p.shiftPromise;
  el('schedule-promise').textContent=promise?
    'Jessica’s opening shift · Day '+Town.clock({time:promise.start}).day+' at 8 AM · '+promise.status:
    'No diner shift promises yet.';
  const booking=p.tempBooking;
  if(booking)el('schedule-promise').textContent+=' · Temp assignment: '+booking.status+
    (booking.status==='pending'?' (start by '+Town.tempDeadline(s)+')':'');
  el('schedule').showModal();
};
el('schedule-close').onclick=()=>el('schedule').close();
const gameStage=document.querySelector('.stage');
function refresh(){
  if(Town.energyDepleted(p)){startDeath();return;}
  gameStage.dataset.energy=Town.energyLevel(p.energy);
  const stage=Town.storyStage(s);
  if(stage&&!narratorPending)void narrate(stage);
  const event=Town.storyEvents[s.storyEvent];
  const hygiene=Town.hygiene(s);
  const food=Town.foodPercent(s);
  const warnings=[];
  if(s.officer?.escorting)warnings.push('Being taken to the police station');
  else if(s.officer)warnings.push('Police in pursuit · '+Math.max(0,Math.ceil((s.officer.until-s.realMs)/1000))+'s');
  if(food<=0)warnings.push('Food empty. Eat now to stop losing health.');
  else if(food<30)warnings.push('Food left · '+foodTime()+' · Walking speed '+Math.round(100*Town.walkingFactor(s))+'%');
  if(p.energy<10)warnings.push('Rest or eat now. At zero energy you die.');
  if(hygiene.level===1)warnings.push(hygiene.message);
  el('story-beat').textContent=warnings.join(' ')||(hygiene.level===2?'':Town.storyWait(s)||(event?event.text+' Visit '+Town.places[event.room].name+'.':''));
  renderMarket();
  const account=Town.bankStatement(s);
  el('cash').textContent='$'+Town.money(p.cash)+' / $'+Town.cashLimit;
  el('net-worth').textContent='Net worth $'+Town.money(account.netWorth);
  if(room===9){
    el('bank-statement').textContent=(p.accountOpen?'Checking $'+Town.money(account.checking)+' · ':'')+'Savings $'+Town.money(account.savings)+
      ' · Index Fund $'+Town.money(account.price)+'/share · '+account.fundShares+
      ' owned ($'+Town.money(account.holdings)+') · Stocks $'+Town.money(account.stocks);
  }
  for(const [name,{meter,value}] of statDisplays){
    const amount=name==='food'?food:p[name];
    const bonus=meter?0:Town.skill(p,name)-amount;
    if(bonus){
      const extra=document.createElement('small');
      extra.textContent=' +'+bonus;
      value.replaceChildren(String(amount),extra);
      value.title='Clothing · '+(amount+bonus)+' total';
      continue;
    }
    value.title='';
    if(meter)meter.value=amount;
    value.textContent=(name==='food'?foodDisplay():amount)+(meter?'%':'');
  }
  if(room===5){
    const lease=p.lease;
    const details=lease?Town.roomsForRent[lease.room]:null;
    el('lease-statement').hidden=!details;
    if(details)el('lease-statement').textContent=details.name+' · '+Math.ceil((lease.until-s.time)/Town.ticksPerDay)+
      ' days left · $'+details.cancelFee+' cancellation fee';
  }else el('lease-statement').hidden=true;
  el('emote-open').disabled=room!==null||paused;
  el('street-sleep').disabled=room!==null||paused||!Town.canSleep(s);
  const {day,hour,minute}=Town.clock(s);
  if(s.online){
    const label=Town.night(s)?'Sleep outside · 6 seconds':'Nap outside · 6 seconds, once daily';
    el('street-sleep').parentElement.dataset.tooltip=label+' · −3 health';
    el('street-sleep').setAttribute('aria-label',label);
  }
  el('clock').textContent=(s.online?'Online · ':'')+(Town.awakeHours(s)>=42?'⚠ '+Town.awakeHours(s)+'h awake · ':'')+'Day '+day+' · '+(hour%12||12)+':'+String(minute).padStart(2,'0')+' '+(hour<12?'AM':'PM');
  el('shift').textContent=p.victory?'You run The Corp':['New in town','Diner cook','Corp clerk','Corp manager','Corp CEO'][p.rank];
  const objective=Town.objective(s);
  s.objectiveRoom=objective.room;
  const wait=objective.room===null?null:Town.openingWait(s,objective.room);
  const hint=objective.text+(wait?' Opens '+(wait.tomorrow?'tomorrow ':'')+'at '+showAlarmTime(Town.hours[objective.room][0]*60)+'.':'');
  if(el('hint').textContent!==hint)el('hint').textContent=hint;
  el('objective-route').hidden=objective.room===null;
  showEnding();
  el('feed').replaceChildren(...s.log.map(msg=>{const li=document.createElement('li');li.textContent=msg;return li;}));
}
if(location.protocol.startsWith('http')){
  fetch('/api/status').then(response=>response.json()).then(status=>{
    chatEnabled=status.chat;
  }).catch(()=>{});
}
async function planDay(state,day){
  state.agenda={day};
  const rows=state.people.map(a=>[Number(a.cash<a.savingsTarget),Town.friendship(state,a),Town.recent(state,a)]);
  try{
    const response=await fetch('/api/agenda',{method:'POST',headers:{'Content-Type':'application/json'},
      signal:AbortSignal.timeout(10000),body:JSON.stringify({day,rows})});
    if(!response.ok)return;
    const {ids}=await response.json();
    if(state.agenda?.day===day&&Town.validPlan(ids))state.agenda.ids=ids;
  }catch{/* Local preferences cover missing or late responses. */}
}
let actors=[...s.people,p];
for(const a of actors){a.prevX=a.x;a.prevY=a.y;}
let nextLeafRustle=0;
function update(){
  Town.traffic(s);
  for(const a of actors){a.prevX=a.x;a.prevY=a.y;}
  let dx=0,dy=0;for(const key of keys){dx+=directions[key][0];dy+=directions[key][1];}
  if(room!==null){
    if(roomCard.hidden)interiorScene.move(dx,dy,Math.min(6,3*p.speedMultiplier*Town.walkingFactor(s)));
    dx=dy=0;
  }
  const reaction=room===null&&!s.officer?.escorting&&s.visitorReaction;
  if(reaction){
    p.target=null;p.route=[];
    dx=dy=0;
    if(reaction.kind==='flee')Town.flee(s,p,reaction);
  }
  p.walking=Boolean(dx||dy);
  if(p.walking){
    p.target=null;
    const len=Math.hypot(dx,dy);
    const speed=3*p.speedMultiplier;
    Town.walk(s,{x:p.x+speed*dx/len,y:p.y+speed*dy/len},speed);
  }
  const lastTarget=p.target;
  const wanted=!!s.officer;
  Town.step(s);
  const today=Town.clock(s).day;
  if(chatEnabled&&s.agenda?.day!==today)void planDay(s,today);
  const horn=Town.stepTraffic(s,room===null);
  if(horn>0)gameAudio.play('horn',horn);
  if(room===null){
    if(p.x!==p.prevX||p.y!==p.prevY){
      gameAudio.play('steps');
      if(s.tick>=nextLeafRustle&&Town.streetItems.some(item=>item.kind==='apple'&&Math.hypot(p.x-item.x,p.y-item.y)<23)){
        nextLeafRustle=s.tick+34;
        gameAudio.play('leaves',.6);
      }
    }
    gameAudio.streetSteps(s);
  }
  if(p.jailed){showJail();return;}
  if(wanted&&!s.officer){
    showActivity(s.log[0]);
    if(room===Town.station)renderActions();
  }
  if(p.ending){refresh();return;}
  if(!p.target&&Town.streetItems.includes(lastTarget)&&Town.nearbyItem(p)===lastTarget){
    interact(lastTarget);

  }
  if(bus.open)return;
  const door=nearbyRoom();
  if(door!==lastDoor)lastDoor=null;
  if(door!==busDoor)busDoor=null;
  if(room===null&&!s.officer?.escorting&&door!==undefined&&door!==lastDoor&&(guidedRoom===null||Number(door)===guidedRoom||!p.target)){
    guidedRoom=null;
    if(Town.isOpen(s,Number(door)))enter(door);
    else showClosedDoor(door);
  }
  if(!p.target)guidedRoom=null;
  if(room===null&&s.tick%40===0&&!p.target&&!p.walking){
    for(const a of Town.streetResidents(s)){
      if(Math.hypot(a.x-p.x,a.y-p.y)<100)Social.checkIn(s,a);
    }
  }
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
  const notes=Town.caseNotes(s);
  el('case-notes').replaceChildren(...notes.map(text=>{
    const item=document.createElement('li');
    item.textContent=text;
    return item;
  }));
  el('case-next').textContent=Town.investigation(s).text;
  el('track-case').textContent=p.followCase?'Track my career':'Track the investigation';
  el('track-case').hidden=p.rank===4;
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
el('track-case').onclick=()=>{
  p.followCase=!p.followCase;
  rumorBook.close();
  refresh();
};
const closedDoor=el('closed-door');
function showClosedDoor(id){
  gameAudio.play('alert');
  if(closedDoor.open)return;
  lastDoor=id;
  keys.clear();
  p.target=null;
  p.walking=false;
  const [opens]=Town.hours[id];
  const hour=(opens%12||12)+(opens<12?' AM':' PM');
  el('closed-door-title').textContent=Town.places[id].name+' is closed';
  const roomId=Number(id);
  const wait=Town.openingWait(s,roomId);
  if(s.online){
    el('closed-door-hours').textContent='Opens '+(wait.tomorrow?'tomorrow ':'')+'at '+hour+' on the shared clock.';
    el('wait-opening').hidden=el('confirm-opening').hidden=true;
    closedDoor.showModal();
    return;
  }
  const preview=structuredClone(s);
  Town.waitForOpening(preview,roomId);
  const cost=p.health-preview.player.health;
  const warning=preview.player.ending?'Waiting would end this run.':cost?'Waiting costs '+cost+' health.':'Waiting counts as time awake.';
  const missed=['tempBooking','shiftPromise'].some(key=>p[key]?.status==='pending'&&preview.player[key]?.status==='missed');
  el('closed-door-hours').textContent='Opens '+(wait.tomorrow?'tomorrow ':'')+'at '+hour+'. '+warning+(missed?' You’ll miss a shift.':'');
  const button=el('wait-opening');
  button.textContent='Wait until opening';
  button.disabled=Boolean(preview.player.ending);
  const confirm=el('confirm-opening');
  button.hidden=false;
  confirm.hidden=true;
  button.onclick=()=>{
    el('closed-door-title').textContent='Skip to '+(wait.tomorrow?'tomorrow at ':'')+hour+'?';
    button.hidden=true;
    confirm.hidden=false;
    el('leave-closed-door').focus();
  };
  confirm.onclick=()=>{
    closedDoor.close();
    Town.waitForOpening(s,roomId);
    enter(id);
  };
  closedDoor.showModal();
}
el('leave-closed-door').onclick=()=>closedDoor.close();
let paintTime=0;
for(const resident of landing.people){
  resident.prevX=resident.x;
  resident.prevY=resident.y;
}
function onlineFrame(){
  const before=Town.clock(s);
  const rest=s.rest;
  Town.syncWorld(s,live.elapsed());
  const now=Town.clock(s);
  if(p.ending){
    for(const d of document.querySelectorAll('dialog[open]'))d.close();
    activityScene=streetSleep=null;
    main.classList.remove('street-sleeping');
    refresh();
    return;
  }
  if(p.jailed){
    updateBribe();
    const remaining=Math.ceil((p.releaseAt-s.time)*1440/Town.ticksPerDay);
    el('serve').disabled=remaining>0;
    el('serve').textContent=remaining>0?'Release in '+remaining+' minutes':'Leave jail';
    el('sentence-time').textContent=remaining>0?'The shared town clock is serving the remaining sentence.':'Your sentence is complete.';
  }
  if(rest&&!s.rest&&activityScene?.kind==='sleep'){
    activityScene=null;
    cutscene.close();
    showActivity(s.log[0]);
    if(room!==null){showRoomSpeech(s.log[0]);renderActions();}
    refresh();
  }
  if(before.minute!==now.minute||before.hour!==now.hour||before.day!==now.day){
    if(before.hour!==now.hour&&room!==null)renderActions();
    if(closedDoor.open&&Town.isOpen(s,Number(lastDoor)))closedDoor.close();
    refresh();
  }
}
function frame(now){
  if(s.online&&!el('disconnected').open&&!p.ending&&deathStarted===null)onlineFrame();
  s.realMs=now;
  const wait=Town.fed(s)?Math.ceil(Town.fartWait(s)/1000):0;
  const tired=Town.fed(s)&&p.energy<=Town.fartCost;
  const button=el('fart');
  button.disabled=paused||room!==null||!!wait||tired||!!Town.fartCloud(s)||!!Town.bellyRub(s);
  const hint=wait?'Fart · '+wait+'s':tired?'Too tired':Town.fed(s)?'Fart (G) · −'+Town.fartCost+' energy':'Stomach growl (G)';
  if(button.parentElement.dataset.tooltip!==hint){
    button.parentElement.dataset.tooltip=hint;
    button.setAttribute('aria-label',hint);
  }
  if(Town.expireChase(s)){
    showActivity(s.log[0]);
    if(room===Town.station)renderActions();
    refresh();
  }
  el('police-lights').hidden=!s.officer||!!p.ending;
  if(activityExpires&&now>=activityExpires)showActivity('');
  const dt=Math.min(100,now-(last||now));
  last=now;
  if(el('disconnected').open)return;
  if(!started){
    acc+=dt;
    while(acc>=50){
      for(const resident of landing.people){
        resident.prevX=resident.x;
        resident.prevY=resident.y;
      }
      Town.step(landing);
      Town.stepTraffic(landing,false);
      acc-=50;
    }
    draw(landing,now,acc/50,0,arrivalMotion.matches?1:0);
  }else if(deathStarted!==null){
    const elapsed=now-deathStarted;
    const progress=arrivalMotion.matches?1:Math.min(1,Math.max(0,1-elapsed/cameraDuration));
    draw(s,now,1,s.time,progress);
    if(elapsed>=cameraDuration+400)restartRun();
  }else if(jail.open&&cellScene){
    drawCell(now,dt);
  }else if(fightStarted!==null){
    const elapsed=(now-fightStarted)/1000;
    if(elapsed>=8||arrivalMotion.matches)finishArrival();
    else draw(s,now,1,s.time,1,elapsed);
  }else if(arrivalStarted!==null){
    const progress=arrivalMotion.matches?1:Math.max(0,Math.min(1,(now-arrivalStarted)/cameraDuration));
    draw(s,now,1,s.time,progress);
  }else{
    if(streetSleep){
      const progress=Math.min(1,(now-streetSleep.start)/6000);
      const time=s.online?s.time:streetSleep.previousTime+(s.time-streetSleep.previousTime)*progress;
      paintTime+=dt;
      acc+=dt;
      while(acc>=50){
        const horn=Town.stepOutdoorSleep(s,streetSleep,draw.onRoad);
        if(horn>0)gameAudio.play('horn',horn);
        gameAudio.streetSteps(s);
        acc-=50;
      }
      draw(s,paintTime,acc/50,time,1,null,progress);
      if(progress===1&&!s.rest){
        const done=streetSleep.done;
        streetSleep=null;
        main.classList.remove('street-sleeping');
        done();
      }
      requestAnimationFrame(frame);
      return;
    }
    if(activityScene){
      const scene=activityScene;
      const progress=s.rest?Math.max(0,1-(s.rest.end-s.elapsed)/s.rest.duration):Math.max(0,Math.min(1,(now-scene.start)/scene.duration));
      if(s.rest)el('cutscene-title').textContent=(s.rest.nap?'Napping':'Sleeping')+' · '+Math.ceil((s.rest.end-s.elapsed)/1000)+'s';
      const time=s.online?s.time:scene.previousTime+(s.time-scene.previousTime)*progress;
      if(room===null)draw(s,paintTime,acc/50,time);
      else paintInterior(now);
      drawActivity(el('cutscene-art'),scene.kind,progress,Town.outfitId(p));
      if(progress===1){
        activityScene=null;
        cutscene.close();
        scene.done();
      }
      requestAnimationFrame(frame);
      return;
    }
    if(!paused&&!soundSettings.open&&!wheel.open&&!jail.open&&!chat.open&&!el('inventory').open&&!alarm.open&&!debugDialog.open&&!bus.open&&!el('schedule').open&&!rumorBook.open&&!townActivity.open&&!closedDoor.open&&!localInterviewDialog.open&&!ending.open){
      paintTime+=dt;
      acc+=dt;
      while(acc>=50&&!jail.open&&!bus.open&&deathStarted===null&&!closedDoor.open&&!localInterviewDialog.open&&!ending.open){update();acc-=50;}
    }
    if(room===null){
      draw(s,paintTime,acc/50);
      positionStreetAction(acc/50);
    }else paintInterior(now);
  }
  requestAnimationFrame(frame);
}
el('arrive').onclick=()=>{
  if(arrivalStarted===null)return;
  arrival.hidden=true;
  if(arrivalMotion.matches){finishArrival();return;}
  fightStarted=performance.now();
  el('skip-fight').hidden=false;
  el('skip-fight').focus({preventScroll:true});
};
el('skip-fight').onclick=finishArrival;
function finishArrival(){
  if(arrivalStarted===null)return;
  fightStarted=arrivalStarted=null;
  el('skip-fight').hidden=true;
  main.classList.remove('arriving');
  canvas.tabIndex=0;
  resizeStreet();
  acc=0;
  update();
  refresh();
  canvas.focus();
}
requestAnimationFrame(frame);

for(const button of document.querySelectorAll('.mode-switch'))button.onclick=async()=>{
  button.disabled=true;
  if(s.online&&arrivalStarted===null&&!el('disconnected').open){live.leave();return;}
  if(await saveSolo()){location.reload();return;}
  button.disabled=false;
  el('settings-status').textContent='Could not save Solo progress. Try changing mode again.';
  if(!soundSettings.open)soundSettings.showModal();
};


// Keep hints outside the scrollable toolbar and inside the viewport.
function positionToolHint(tool){
  const box=tool.getBoundingClientRect();
  const width=Math.min(288,document.documentElement.clientWidth-16);
  const center=Math.max(8+width/2,Math.min(document.documentElement.clientWidth-8-width/2,box.left+box.width/2));
  tool.style.setProperty('--hint-center',center+'px');
  tool.style.setProperty('--hint-top',box.bottom+7+'px');
}
for(const tool of document.querySelectorAll('.hud-tools .tool')){
  for(const event of ['pointerenter','focusin'])tool.addEventListener(event,()=>positionToolHint(tool));
}
function updateToolHint(){
  for(const tool of document.querySelectorAll('.hud-tools .tool:is(:hover,:focus-within)'))positionToolHint(tool);
}
window.addEventListener('resize',updateToolHint);
document.querySelector('.hud-tools').addEventListener('scroll',updateToolHint);
