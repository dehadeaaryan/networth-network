// The simulation takes elapsed game ticks and player intents. No DOM, clock, or I/O.
'use strict';
const Town = (() => {
  const places = [
    {name:'Crown Diner', x:135, y:165, door:{x:207,y:155}},
    {name:'The Corp', x:380, y:165, door:{x:456,y:155}},
    {name:'Gym', x:575, y:165, door:{x:620,y:155}},
    {name:'Market', x:135, y:250, door:{x:135,y:265}},
    {name:'Bus stop', x:380, y:250},
    {name:'Apartments', x:625, y:250, door:{x:625,y:263}},
    {name:'Town Hall', x:485, y:250, door:{x:485,y:268}},
    {name:'Corner Bar', x:270, y:250, door:{x:270,y:265}},
    {name:'Doctor', x:700, y:165, door:{x:723,y:155}},
    {name:'Bank', x:945, y:178, door:{x:945,y:178}}
  ];
  const hours=[[8,23],[8,17],[6,22],[8,17],null,null,[9,17],[16,2],[9,17],[8,17]];
  const cashLimit=150;
  function isOpen(s,room){
    const schedule=hours[room];
    if(!schedule)return true;
    const {hour}=clock(s);
    const [opens,closes]=schedule;
    return opens<closes?hour>=opens&&hour<closes:hour>=opens||hour<closes;
  }
  function streetResidents(s){
    const {hour}=clock(s);
    const count=hour>=9&&hour<19?6:hour>=7&&hour<23?4:2;
    return s.people.slice(0,count);
  }
  const bounds={left:-560,right:1320,top:-420,bottom:820};
  const buildings=[
    [35,43,233,148],[275,35,482,147],[540,42,646,147],[657,42,749,147],
    [38,272,232,369],[238,272,308,360],[445,275,523,360],[532,270,715,374],[850,66,970,171]
  ];
  const ticksPerMinute=1200;
  const clockRate=5;
  const ticksPerDay=ticksPerMinute*1440;
  const ticksPerMonth=ticksPerDay*30;
  // California statewide minimum wage effective January 1, 2026.
  const minimumHourly=16.90;
  const roundMoney=value=>Math.round(value*100)/100;
  const money=value=>Number.isInteger(value)?String(value):value.toFixed(2);
  const minimumPay=minutes=>roundMoney(minimumHourly*minutes/60);
  const balance={
    study:{minutes:60,gain:4,energy:6},
    weights:{minutes:45,gain:5,energy:8,price:5},
    cardio:{minutes:30,gain:4,energy:5},
    socialize:{minutes:30,gain:3,energy:4},
    checkup:{minutes:30},
    scuffle:{minutes:15},
    snack:{gain:12,price:4},
    stock:{minutes:60,pay:minimumPay(60),energy:9},
    delivery:{minutes:90,pay:minimumPay(90),energy:15},
    shifts:[
      null,{pay:minimumPay(240),energy:15,hours:4},{pay:141,energy:20,hours:6},
      {pay:219,energy:22,hours:6},{pay:348,energy:24,hours:6}
    ]
  };
  const roomsForRent=[
    {name:'Room in a shared apartment',price:995,cancelFee:100,recovery:70},
    {name:'Studio',price:1742,cancelFee:175,recovery:78},
    {name:'One-bedroom',price:1793,cancelFee:180,recovery:85},
    {name:'Two-bedroom',price:2201,cancelFee:220,recovery:90},
    {name:'Luxury apartment',price:4000,cancelFee:400,recovery:96},
    {name:'Penthouse',price:6500,cancelFee:650,recovery:100}
  ];
  const leaseActions={sleep:roomsForRent.length,cancel:roomsForRent.length+1,alarm:roomsForRent.length+2};
  function clock(s){
    const minutes=8*60+Math.floor(s.time/ticksPerMinute);
    return {day:Math.floor(minutes/1440)+1,hour:Math.floor(minutes/60)%24,minute:minutes%60};
  }
  function doorAt(player){
    return places.findIndex(place=>place.door&&distance(player,place.door)<=12);
  }
  const cast = [
    ['June','#86bf84',3,0], ['Kit','#d8745d',4,1], ['Bea','#a289bf',1,2],
    ['Otis','#d6a254',5,3], ['Sol','#719bb9',2,4], ['Nell','#d786a0',0,5]
  ];
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  function create(){
    const goals = ['a market stall', 'a security deposit', 'a printing press', 'a workbench', 'tuition', 'a food cart'];
    const people = cast.map(([name,color,home,id]) => ({
      name,color,home,id,x:places[home].x+id*2,y:places[home].y,target:home,
      goal:goals[id], savingsTarget:48+id*12, cash:6+id*4, knows:-1, rest:12+id*8, version:0, shifts:0, plan:'visiting'
    }));
    return {tick:0,time:0,people,player:{x:377,y:245,target:null,cash:12,checking:0,accountOpen:false,savings:0,fundShares:0,energy:50,health:80,strength:20,intelligence:20,charisma:20,fitness:20,checkupAt:0,steps:0,bag:{snacks:0},knows:-1,rank:0,shifts:0,baggy:false,evidence:false,ordinance:false,victory:false},issue:0,
      claimed:null,log:[]};
  }
  function note(s,msg){s.log.unshift(msg);s.log.length=Math.min(5,s.log.length);}
  function advance(a,dest,speed){
    const d=distance(a,dest);
    if(d<=speed){a.x=dest.x;a.y=dest.y;return true;}
    a.x+=(dest.x-a.x)*speed/d;a.y+=(dest.y-a.y)*speed/d;return false;
  }
  function learn(s,a){a.knows=s.issue; a.version=(a.version||0)+1;}
  function claim(s,a){
    if(s.claimed || a.knows!==s.issue || distance(a,places[0])>26)return false;
    s.claimed=a.name;a.cash+=balance.shifts[1].pay;
    a.shifts++;
    note(s,a.name+' covered a diner shift.');
    return true;
  }
  function choices(s,a){
    return a.knows===s.issue&&!s.claimed ? ['work','visit','seek'] : ['visit','seek'];
  }
  function decide(s,a,action){
    if(!choices(s,a).includes(action))return false;
    a.version++;a.plan=action;
    a.target=action==='work'?0:action==='seek'?4:(a.target+1+a.id%3)%places.length;
    return true;
  }
  function exert(p,amount){
    if(p.energy<amount)return false;
    p.energy-=amount;
    return true;
  }
  const tired='Too tired for this. Sleep outside or rent a room at the Apartments.';
  function insideBuilding(x,y,[left,top,right,bottom]){
    return x>=left&&x<=right&&y>=top&&y<=bottom;
  }
  function clearPath(from,to){
    return !buildings.some(([left,top,right,bottom])=>{
      const dx=to.x-from.x;
      const dy=to.y-from.y;
      if((!dx&&(from.x<left||from.x>right))||(!dy&&(from.y<top||from.y>bottom)))return false;
      const x=dx?[(left-from.x)/dx,(right-from.x)/dx]:[-Infinity,Infinity];
      const y=dy?[(top-from.y)/dy,(bottom-from.y)/dy]:[-Infinity,Infinity];
      return Math.max(0,Math.min(...x),Math.min(...y))<=Math.min(1,Math.max(...x),Math.max(...y));
    });
  }
  function destination(player,point){
    const building=buildings.findIndex(bounds=>insideBuilding(point.x,point.y,bounds));
    const room=building<0?doorAt(point):[0,1,2,8,3,7,6,5,9][building];
    const target=places[room]?.door||point;
    if(clearPath(player,target)||room<0)return [target];
    const nodes=[player,target,...buildings.flatMap(([left,top,right,bottom])=>[
      {x:left-4,y:top-4},{x:right+4,y:top-4},
      {x:left-4,y:bottom+4},{x:right+4,y:bottom+4}
    ])];
    const costs=nodes.map(()=>Infinity);
    const previous=nodes.map(()=>-1);
    const pending=new Set(nodes.keys());
    costs[0]=0;
    while(pending.size){
      let current=-1;
      for(const index of pending)if(current<0||costs[index]<costs[current])current=index;
      if(!Number.isFinite(costs[current]))break;
      if(current===1){
        const route=[];
        for(let index=1;index>0;index=previous[index])route.unshift(nodes[index]);
        return route;
      }
      pending.delete(current);
      for(const next of pending){
        const cost=costs[current]+distance(nodes[current],nodes[next]);
        if(cost<costs[next]&&clearPath(nodes[current],nodes[next])){
          costs[next]=cost;
          previous[next]=current;
        }
      }
    }
    return [target];
  }
  function walk(s,point,speed){
    const p=s.player;
    const x=p.x,y=p.y;
    const arrived=advance(p,point,p.energy===0?speed*.65:speed);
    if(buildings.some(bounds=>insideBuilding(p.x,p.y,bounds))){
      p.x=x;p.y=y;
      return true;
    }
    p.steps+=Math.hypot(p.x-x,p.y-y);
    if(p.steps>=160+p.fitness){p.steps-=160+p.fitness;p.energy=Math.max(0,p.energy-1);}
    return arrived;
  }
  function advanceClock(s,ticks){
    const p=s.player;
    const previous=s.time;
    const previousDay=clock(s).day;
    s.time+=ticks;
    const promise=p.shiftPromise;
    if(promise?.status==='pending'&&s.time>promise.start+30*ticksPerMinute){
      promise.status='missed';
      const kit=s.people.find(person=>person.name==='Kit');
      if(kit){kit.shifts++;kit.cash=roundMoney(kit.cash+balance.shifts[1].pay);}
      note(s,'Kit covered the opening shift after you missed your promise to Rosa.');
    }
    const days=clock(s).day-previousDay;
    if(p.lease&&s.time>=p.lease.until){p.lease=null;note(s,'Your Apartments lease expired.');}
    if(days>0&&p.savings>0)p.savings=roundMoney(p.savings*1.001**days);
    const due=p.checkupAt+ticksPerMonth;
    if(previous<due&&s.time>=due)note(s,'Your monthly checkup is due. Visit the Doctor.');
    const daysOverdue=time=>Math.max(0,1+Math.floor((time-due)/ticksPerDay));
    const newlyOverdue=daysOverdue(s.time)-daysOverdue(previous);
    if(newlyOverdue>0&&p.health>20)p.health=Math.max(20,p.health-2*newlyOverdue);
  }
  function step(s,conversationPartner=null,updateClock=true){
    s.tick++;
    if(updateClock)advanceClock(s,clockRate);
    if(s.tick%300===1){
      s.issue++;s.claimed=null;
      if(s.issue===1)note(s,'A shouting match just broke out outside Crown Diner.');
    }
    for(const a of s.people){
      if(a===conversationPartner)continue;
      const reached=advance(a,places[a.target],0.95+a.id*.035);
      if(!reached)continue;
      if(a.target===4 && a.knows!==s.issue && !s.claimed)learn(s,a);
      if(a.target===0 && a.plan==='work' && claim(s,a))a.rest=40;
      if(!s.claimed && a.knows!==s.issue && s.people.some(b=>b.knows===s.issue&&distance(a,b)<32)){
        learn(s,a);note(s,a.name+' heard about the opening.');
      }
      if(--a.rest<=0){
        const actions=choices(s,a);
        decide(s,a,actions.includes('work')&&a.cash<a.savingsTarget?'work':(s.tick+a.id)%3===0?'seek':'visit');
        a.rest=25+a.id*5;
      }
    }
    if(s.player.target && walk(s,s.player.target,2.8))s.player.target=s.player.route?.shift()||null;
  }
  function friendship(s,a){return s.player.friends?.[a.id]?.level||0;}
  function conversationPatience(s,resident){
    return 2+friendship(s,resident)+(s.player.baggy?1:0)+Math.floor(s.player.charisma/40);
  }
  function leaveConversation(s,resident){
    const destination=places[resident.target];
    if(resident.plan!=='work'&&distance(resident,destination)<2)decide(s,resident,'visit');
  }
  function befriend(s,a){
    const friends=s.player.friends??={};
    const previous=friends[a.id];
    if(previous?.period===s.issue||previous?.level===3)return false;
    if(!exert(s.player,2))return false;
    friends[a.id]={level:Math.min(3,(previous?.level||0)+1),period:s.issue};
    s.player.charisma+=2;
    return true;
  }
  function gossip(s,a){
    if(friendship(s,a)<2)return '';
    if(a.id===0)return 'Baggy pants are in. I sell them at the Market for $8.';
    if(a.id===2)return 'The Corp buries complaints as “community expenses.” Get into management and look for the ledger.';
    if(a.id===4)return 'The Town Hall can write an ordinance if someone brings proof.';
    return 'Nell says the diner lost a cook after that fight. The manager is interviewing.';
  }
  function advancePeriod(s){
    const next=(Math.floor((s.tick-1)/300)+1)*300+1;
    while(s.tick<next)step(s,null,false);
  }
  function sleep(s,room=null){
    const p=s.player;
    const recovery=room?.recovery||50;
    if(p.energy>=recovery)return 'You’re already more rested than this spot can make you.';
    const full=480*ticksPerMinute;
    const elapsedToday=(s.time+480*ticksPerMinute)%ticksPerDay;
    const untilAlarm=Number.isInteger(p.alarm)?
      (p.alarm*ticksPerMinute-elapsedToday+ticksPerDay)%ticksPerDay||ticksPerDay:Infinity;
    const duration=Math.min(full,untilAlarm);
    p.target=null;
    for(let i=0;i<Math.ceil(800*duration/full);i++)step(s,null,false);
    advanceClock(s,duration);
    p.energy+=Math.floor((recovery-p.energy)*duration/full);
    const message=(room?'You slept in the '+room.name.toLowerCase():'You slept on the street')+
      (untilAlarm<=full?'. Your alarm went off.':'.')+' Energy is now '+p.energy+'%.';
    note(s,message);
    return message;
  }
  function leaseRoom(s,index){
    const p=s.player;
    if(index===leaseActions.sleep)return p.lease?sleep(s,roomsForRent[p.lease.room]):'Rent a room before sleeping here.';
    if(index===leaseActions.cancel){
      if(!p.lease)return 'You don’t have a lease to cancel.';
      const room=roomsForRent[p.lease.room];
      const unused=room.price*(p.lease.until-s.time)/ticksPerMonth;
      const refund=roundMoney(Math.max(0,unused-room.cancelFee));
      if(!p.accountOpen&&p.cash+refund>cashLimit)return 'Make space in your wallet or open an account to receive your refund.';
      if(p.accountOpen)p.checking=roundMoney(p.checking+refund);
      else p.cash=roundMoney(p.cash+refund);
      p.lease=null;
      return 'Lease cancelled. The $'+room.cancelFee+' fee was deducted from your unused rent. Refund: $'+money(refund)+'.';
    }
    if(p.lease)return 'Cancel your current lease before choosing another room.';
    const room=roomsForRent[index];
    if(!room)return 'Choose an apartment to rent.';
    if(p.cash+p.checking<room.price)return 'You need $'+room.price+' for 30 days of rent.';
    const fromCash=Math.min(p.cash,room.price);
    p.cash=roundMoney(p.cash-fromCash);
    p.checking=roundMoney(p.checking-(room.price-fromCash));
    p.lease={room:index,until:s.time+ticksPerMonth};
    return 'You rented a '+room.name.toLowerCase()+' for 30 days. You can sleep here now.';
  }
  function eat(s){
    const p=s.player;
    if(!p.bag.snacks||p.energy===100)return false;
    p.bag.snacks--;
    p.energy=Math.min(100,p.energy+balance.snack.gain);
    return true;
  }
  function hasReference(s){
    return s.people.some(person=>friendship(s,person)>=2);
  }
  function dinerExperience(s){
    return s.player.shifts>=2||(s.player.shifts>=1&&hasReference(s));
  }
  function reserveOpening(s){
    const p=s.player;
    if(p.rank!==1||p.shiftPromise?.status==='pending')return false;
    p.shiftPromise={start:clock(s).day*ticksPerDay,status:'pending'};
    note(s,'You promised Rosa you’d work tomorrow at 8 AM.');
    return true;
  }
  function corporateInterview(s,answer){
    const p=s.player;
      if(p.rank>=2)return 'You already work at The Corp.';
      if(p.intelligence<30)return 'Recruiter: Reach 30 intelligence at the Town Hall first.';
      if(!dinerExperience(s)||!p.baggy)return 'Recruiter: Dress for work and bring two diner shifts of experience, or one shift and a trusted resident’s reference.';
      if(answer!==1)return 'Recruiter: We need someone who checks the records carefully. You can try again.';
      p.rank=2;p.shifts=0;
      return 'Hired as a clerk. Each office shift pays $'+balance.shifts[2].pay+'.';
  }
  function finishDinerInterview(s,hired){
    const p=s.player;
    if(p.rank!==0||s.issue<(p.retryAt||0))return false;
    if(hired){p.rank=1;return true;}
    p.retryAt=s.issue+2;
    return false;
  }
  const interviewQuestions=[
    {prompt:'Lunch is starting and three orders come in at once. What do you do?',
      answers:['Wait for the rush to pass','Check the tickets and work through them in order','Make the quickest dish three times'],correct:1},
    {prompt:'You’re running late for your shift. What do you do?',
      answers:['Call ahead and give an honest arrival time','Show up without saying anything','Ask a friend to clock in for you'],correct:0},
    {prompt:'I tell you the counter still needs cleaning. How do you respond?',
      answers:['Leave it for the next shift','Tell you the counter looks fine','Ask what I missed and finish cleaning it'],correct:2}
  ];
  function localInterview(s,answers){
    if(answers.length!==interviewQuestions.length||s.player.rank!==0||s.issue<(s.player.retryAt||0))return false;
    const score=interviewQuestions.filter((question,index)=>answers[index]===question.correct).length;
    const reference=s.player.baggy||s.people.some(person=>friendship(s,person)>=2);
    return finishDinerInterview(s,score>=(reference?2:3));
  }
  function objective(s){
    const p=s.player;
    if(p.ending)return {text:'Run complete.',room:null};
    if(p.rank===0){
      if(s.issue<(p.retryAt||0))return {text:'Give Rosa a little time. Ask residents for spare change or browse the Market.',room:3};
      return {text:'Talk to Rosa about the opening at Crown Diner.',room:0};
    }
    if(p.rank===1){
      if(!p.accountOpen)return {text:'Open a free checking account at the Bank, east of the Doctor.',room:9};
      if(p.shiftPromise?.status==='pending'&&s.time>=p.shiftPromise.start)return {text:'Start your promised shift at Crown Diner by 8:30 AM.',room:0};
      if(!dinerExperience(s))return p.energy<balance.shifts[1].energy?
        {text:'Rest before your next diner shift. Sleep outside or use your rented room.',room:p.lease?5:null}:
        {text:'Work two diner shifts ('+p.shifts+'/2), or work one and earn a resident’s reference at 2/3 friendliness.',room:0};
      if(p.intelligence<30)return {text:'Study at Town Hall until you reach 30 intelligence ('+p.intelligence+'/30).',room:6};
      if(!p.baggy)return {text:'Buy baggy pants at the Market before interviewing at The Corp.',room:3};
      return {text:'Interview for a clerk position at The Corp.',room:1};
    }
    if(p.rank===2)return {text:p.shifts<2?'Complete two clerk shifts ('+p.shifts+'/2).':'Apply for manager.',room:1};
    if(p.rank===3){
      if(!p.evidence)return {text:'Inspect The Corp’s expense ledger.',room:1};
      if(!p.ordinance)return p.hasWitness||s.people.some(person=>friendship(s,person)>=2)?
        {text:'Take the ledger and your witness to Town Hall.',room:6}:
        {text:'Build a friendship to 2/3 or follow a witness lead before going to Town Hall.',room:null};
      return {text:p.shifts<2?'Complete two manager shifts ('+p.shifts+'/2), or go public at Town Hall.':'Apply for CEO, or go public at Town Hall.',room:1};
    }
    return {text:'End the ghost contracts at The Corp.',room:1};
  }
  function beg(s,resident){
    const p=s.player;
    if(!resident||p.rank!==0)return '';
    if(p.lastAsk===s.issue)return 'Give people some time before asking again.';
    p.lastAsk=s.issue;
    p.asks=(p.asks||0)+1;
    if(p.asks%2===0||friendship(s,resident)>=2){
      const coins=Math.min(2,resident.cash,cashLimit-p.cash);
      resident.cash-=coins;p.cash+=coins;
      return coins?resident.name+' gave you $'+money(coins)+'.':'No spare change this time.';
    }
    return resident.name+': Sorry, I can’t today.';
  }
  function shiftConflict(s,room,minutes){
    const {day,hour}=clock(s);
    const closes=room===0?23:17;
    const elapsedToday=s.time%ticksPerDay;
    if(hour<8||elapsedToday+minutes*ticksPerMinute>(closes-8)*60*ticksPerMinute){
      return 'This shift must fit between 8 AM and '+(closes===23?'11 PM':'5 PM')+'.';
    }
    const work=s.player.workday;
    if(work?.day===day&&(work[room]||0)+minutes>480)return 'You’ve worked the maximum eight hours here today.';
    return '';
  }
  function recordShift(s,room,minutes){
    const {day}=clock(s);
    const p=s.player;
    if(p.workday?.day!==day)p.workday={day};
    p.workday[room]=(p.workday[room]||0)+minutes;
  }
  function payoutIssue(p,pay,deposit=false){
    if(!p.accountOpen&&deposit)return 'Open a free account at the Bank, east past the Doctor, before you can get paid.';
    if(!p.accountOpen&&p.cash+pay>cashLimit)return 'Your wallet holds up to $'+cashLimit+'. Open a bank account for the rest.';
    return '';
  }
  function payWages(p,pay,deposit=false){
    const cash=deposit?0:Math.min(pay,cashLimit-p.cash);
    p.cash=roundMoney(p.cash+cash);
    p.checking=roundMoney(p.checking+pay-cash);
  }
  function careerShift(s,corporate){
    const p=s.player;
    if(corporate?p.rank<2:p.rank!==1)return 'Get hired for this job first.';
    const {pay,energy,hours}=balance.shifts[p.rank];
    const room=corporate?1:0;
    const promise=p.shiftPromise;
    if(!corporate&&promise?.status==='missed'&&s.time<promise.start+240*ticksPerMinute){
      return 'Kit is covering the opening shift. Come back at noon.';
    }
    const conflict=shiftConflict(s,room,hours*60);
    if(conflict)return conflict;
    const payment=payoutIssue(p,pay,!corporate);
    if(payment)return payment;
    if(!exert(p,energy))return tired;
    if(!corporate&&promise?.status==='pending'&&s.time>=promise.start){
      promise.status='kept';
      note(s,'Rosa remembers that you kept your word and showed up for the opening shift.');
    }
    recordShift(s,room,hours*60);
    payWages(p,pay,!corporate);p.shifts++;
    advancePeriod(s);
    advanceClock(s,ticksPerMinute*60*hours);
    note(s,'You finished a shift. +$'+money(pay));
    return (promise?.status==='kept'&&!corporate?'Rosa: Thanks for keeping your word. ':'')+'Shift complete. +$'+money(pay)+(corporate?'.':' deposited to checking.')+' Shifts at this rank: '+p.shifts+'.';
  }
  function train(s,stat,activity,label){
    const p=s.player;
    const {gain,energy,minutes,price=0}=activity;
    const practiced=p.practiced??={};
    if(practiced[stat]===s.issue)return 'You’ve already practiced this activity. Come back next period.';
    if(p.cash<price)return 'This session costs $'+price+'.';
    if(!exert(p,energy))return tired;
    p.cash=roundMoney(p.cash-price);
    p[stat]+=gain;
    practiced[stat]=s.issue;
    advanceClock(s,ticksPerMinute*minutes);
    return label+' is now '+p[stat]+'.';
  }
  const storyEvents={
    extra_shift:{minutes:120,energy:12,pay:minimumPay(120),benefit:'+1 diner shift',stage:'first_job',room:0,label:'Cover the lunch rush',text:'Rosa needs one more pair of hands before lunch.'},
    market_favor:{minutes:45,energy:6,pay:minimumPay(45),benefit:'+2 charisma',stage:'first_job',room:3,label:'Help June with a rush order',text:'June has a rush order going out and nobody to pack it.'},
    quiet_witness:{minutes:30,energy:6,benefit:'Gain a witness for Town Hall',stage:'ledger',room:6,label:'Meet the witness',text:'A former contractor is waiting at the Town Hall with a story to tell.'},
    review_ledger:{minutes:45,energy:6,benefit:'+4 intelligence',stage:'ledger',room:1,label:'Cross-check the ledger',text:'An old invoice at The Corp may help explain the ghost contracts.'}
  };
  function storyStage(s){
    if(s.storyEvent)return null;
    const p=s.player;
    if(p.evidence&&!p.ordinance&&!s.storySeen?.ledger)return 'ledger';
    if(p.rank===1&&p.shifts>=1&&!s.storySeen?.first_job)return 'first_job';
    return null;
  }
  function setStoryEvent(s,id){
    const event=Object.hasOwn(storyEvents,id)?storyEvents[id]:null;
    if(!event||event.stage!==storyStage(s))return false;
    (s.storySeen??={})[event.stage]=true;
    s.storyEvent=id;
    note(s,event.text);
    return true;
  }
  function resolveStoryEvent(s,room){
    const id=s.storyEvent;
    const event=storyEvents[id];
    if(!event||event.room!==room)return 'That opportunity is no longer here.';
    const p=s.player;
    const {pay,energy}=event;
    if(pay){
      const conflict=shiftConflict(s,room,event.minutes);
      if(conflict)return conflict;
      const payment=payoutIssue(p,pay,room===0);
      if(payment)return payment;
    }
    if(!exert(p,energy))return tired;
    s.storyEvent=null;
    if(pay)recordShift(s,room,event.minutes);
    advanceClock(s,ticksPerMinute*event.minutes);
    if(id==='extra_shift'){payWages(p,pay,true);p.shifts++;return 'You helped Rosa through the rush. +$'+money(pay)+' and one diner shift of experience.';}
    if(id==='market_favor'){payWages(p,pay);p.charisma+=2;return 'June paid you $'+money(pay)+'. Charisma +2.';}
    if(id==='quiet_witness'){p.hasWitness=true;return 'The contractor agrees to testify at the council hearing.';}
    p.intelligence+=4;
    return 'The extra invoice confirms your evidence. Intelligence +4.';
  }
  const fundPrices=[25,26.5,24.75,27,23.5,25.5,28,26];
  function bankStatement(s){
    const day=clock(s).day;
    const price=fundPrices[(day-1)%fundPrices.length];
    const {cash,checking,savings,fundShares}=s.player;
    const holdings=roundMoney(fundShares*price);
    return {price,checking,savings,fundShares,holdings,netWorth:roundMoney(cash+checking+savings+holdings)};
  }
  function bankTransaction(s,index){
    const p=s.player;
    const {price,holdings}=bankStatement(s);
    if(index===4){
      if(p.accountOpen)return 'Your checking account is already open.';
      p.accountOpen=true;
      return 'Checking account opened. Crown Diner can pay you by direct deposit.';
    }
    if(!p.accountOpen)return 'Open a free account first.';
    if(index===5){
      if(!p.cash)return 'Your wallet is empty.';
      p.checking=roundMoney(p.checking+p.cash);p.cash=0;
      return 'Deposited all cash into checking.';
    }
    if(index===6){
      const amount=Math.min(25,p.checking,cashLimit-p.cash);
      if(amount<=0)return 'Your checking account is empty or your wallet is full.';
      p.checking=roundMoney(p.checking-amount);p.cash=roundMoney(p.cash+amount);
      return 'Withdrew $'+money(amount)+' from checking.';
    }
    if(index===0){
      if(p.cash<25)return 'You need $25 in cash to make this deposit.';
      p.cash=roundMoney(p.cash-25);
      p.savings=roundMoney(p.savings+25);
      return 'Deposited $25 into savings.';
    }
    if(index===1){
      if(!p.savings)return 'There’s nothing to withdraw.';
      p.checking=roundMoney(p.checking+p.savings);
      p.savings=0;
      return 'Moved your savings into checking.';
    }
    if(index===2){
      if(p.checking<price)return 'You need $'+money(price)+' in checking to buy a share.';
      p.checking=roundMoney(p.checking-price);
      p.fundShares++;
      return 'Bought one share of the Juniper Fund for $'+money(price)+'.';
    }
    if(index===3){
      if(!p.fundShares)return 'You don’t own any shares.';
      p.checking=roundMoney(p.checking+holdings);
      p.fundShares=0;
      return 'Sold your shares for $'+money(holdings)+'.';
    }
    return 'Choose a bank transaction.';
  }
  function useRoom(s,room,index){
    const p=s.player;
    if(room===9)return bankTransaction(s,index);
    if(index===99)return resolveStoryEvent(s,room);
    if(room===0){
      return index===3?careerShift(s,false):'Talk to the owner to apply.';
    }
    if(room===1){
      if(index===0)return 'Recruiter: You spot an expense that doesn’t add up. What do you do?';
      if(index===1||index===2)return corporateInterview(s,index-1);
      if(index===3)return careerShift(s,true);
      if(index===4){
        if(p.rank!==2||p.shifts<2)return 'Work two clerk shifts to qualify for management.';
        p.rank=3;p.shifts=0;return 'Promoted to manager. You now have access to the expense ledger.';
      }
      if(index===5){
        if(p.rank<3)return 'Ledger access is restricted to management.';
        p.evidence=true;return 'The ledger shows ghost contracts billed to the town. Take a copy to the Town Hall.';
      }
      if(index===6){
        if(p.rank!==3||p.shifts<2||!p.ordinance)return 'Work two manager shifts and get the Town Hall to pass the contracting ordinance.';
        p.rank=4;p.shifts=0;return 'The board appoints you CEO to keep the company alive under the new rules.';
      }
      if(p.rank!==4||!p.ordinance)return 'Become CEO and secure the contracting ordinance first.';
      p.victory=true;p.ending='ruler';return 'You cancel the ghost contracts and publish the company’s actual bids. Town Hall votes in public. The deals that shape Networth Ave now run through you.';
    }
    if(room===6&&index===2){
      if(!p.evidence||!p.ordinance)return 'Get the council to act on the evidence first.';
      p.ending='whistleblower';
      return 'You put your name on the ledger and release it to the town.';
    }
    if(room===6&&index===1)return train(s,'intelligence',balance.study,'Intelligence');
    if(room===6){
      if(!p.evidence)return 'Bring evidence of the ghost contracts before asking for a vote.';
      if(!p.hasWitness&&!s.people.some(a=>friendship(s,a)>=2))return 'Bring a resident who trusts you to testify publicly.';
      p.ordinance=true;return 'The council outlaws ghost contracts and requires public bids. The Corp board needs new leadership.';
    }
    if(room===5)return leaseRoom(s,index);
    if(room===8){
      if(p.health===100&&s.time-p.checkupAt<ticksPerMonth)return 'Your health is full and your checkup is current.';
      if(p.cash<12)return 'The checkup costs $12.';
      p.cash=roundMoney(p.cash-12);
      advanceClock(s,ticksPerMinute*balance.checkup.minutes);
      p.health=Math.min(100,p.health+30);
      p.checkupAt=s.time;
      return 'Checkup complete. Health '+p.health+'%. Come back in 30 days.';
    }
    if(room===7){
      if(index===0)return train(s,'charisma',balance.socialize,'Charisma');
      if(!exert(p,12))return tired;
      advanceClock(s,ticksPerMinute*balance.scuffle.minutes);
      if(p.strength<40){
        p.strength=Math.max(0,p.strength-8);
        p.health=Math.max(0,p.health-10);
        return 'You got injured in the scuffle. Strength fell by 8 and health by 10.';
      }
      p.fitness+=3;
      return 'You held your own. Fitness increased by 3.';
    }
    if(room===3&&index===3){
      if(p.cash<balance.snack.price)return 'A snack costs $'+balance.snack.price+'.';
      p.cash=roundMoney(p.cash-balance.snack.price);p.bag.snacks++;
      return 'Snack added to your backpack. It restores '+balance.snack.gain+' energy.';
    }
    if(room===3&&index===2){
      if(p.baggy)return 'You’re already wearing the baggy pants.';
      if(p.cash<8)return 'Baggy pants cost $8.';
      p.cash=roundMoney(p.cash-8);p.baggy=true;return 'You bought and put on the baggy pants.';
    }
    if(room===2)return index===1?
      train(s,'fitness',balance.cardio,'Fitness'):
      train(s,'strength',balance.weights,'Strength');
    if(room===3&&index===1&&p.strength<40)return 'You need 40 strength to unload the delivery.';
    const task=room+':'+index;
    p.worked??={};
    if(p.worked[task]===s.issue)return 'You finished this work for now. Come back next period.';
    const {energy,pay,minutes}=index===1?balance.delivery:balance.stock;
    const conflict=shiftConflict(s,room,minutes);
    if(conflict)return conflict;
    const payment=payoutIssue(p,pay);
    if(payment)return payment;
    if(!exert(p,energy))return tired;
    p.worked[task]=s.issue;
    recordShift(s,room,minutes);
    advanceClock(s,ticksPerMinute*minutes);
    payWages(p,pay);
    note(s,'You earned $'+pay+' at '+places[room].name+'.');
    return 'Work complete. +$'+money(pay);
  }
  return {create,places,hours,cashLimit,isOpen,streetResidents,bankStatement,money,minimumHourly,storyEvents,storyStage,setStoryEvent,balance,bounds,ticksPerDay,clock,doorAt,roomsForRent,leaseActions,ticksPerMonth,destination,walk,sleep,eat,step,choices,decide,note,useRoom,friendship,befriend,gossip,finishDinerInterview,reserveOpening,interviewQuestions,localInterview,objective,beg,conversationPatience,leaveConversation};
})();
if(typeof module!=='undefined')module.exports=Town;
