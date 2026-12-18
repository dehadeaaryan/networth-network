const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../game/town.js');
function dressedTown(){
  const s=T.create();
  T.useRoom(s,13,T.clothingStock.indexOf('casual'));
  return s;
}
function playUntilNextMorning(s){
  const opening=(Math.floor(s.time/T.ticksPerDay)+1)*T.ticksPerDay;
  while(s.time<opening)T.step(s);
}
function waitPeriod(s){
  for(let i=0;i<300;i++)T.step(s);
}
test('residents independently learn, claim jobs, and keep the feed bounded',()=>{
  const s=T.create();for(let i=0;i<9000;i++)T.step(s);
  assert.ok(s.people.some(a=>a.shifts>0));assert.ok(s.log.length<=5);
  assert.ok(s.people.every(a=>Number.isFinite(a.x)&&Number.isFinite(a.y)));
});
test('plans cannot claim unseen jobs',()=>{
  const s=T.create();T.step(s);assert.equal(T.decide(s,s.people[0],'work'),false);
});
test('the career requires interviews, evidence and a trusted witness',()=>{
  const s=T.create();T.step(s);
  const p=s.player;
  function dinner(){
    assert.match(T.useRoom(s,0,7),/Breakfast plate finished/);
  }
  T.useRoom(s,0,3);assert.equal(p.rank,0);
  T.useRoom(s,13,0);assert.equal(p.cash,61);assert.equal(p.baggy,true);
  T.finishDinerInterview(s,false);
  assert.equal(T.finishDinerInterview(s,true),false);
  T.beg(s,s.people[0]);assert.equal(p.cash,61);
  for(let i=0;i<300;i++)T.step(s);T.beg(s,s.people[0]);assert.equal(p.cash,63);
  for(let i=0;i<300;i++)T.step(s);T.finishDinerInterview(s,true);assert.equal(p.rank,1);
  T.useRoom(s,1,2);assert.equal(p.rank,1);
  assert.match(T.useRoom(s,0,3),/Open a free account/);
  T.useRoom(s,9,4);
  T.useRoom(s,0,3);T.useRoom(s,0,3);
  assert.equal(p.checking,135.20);
  T.useRoom(s,14,0);T.useRoom(s,14,0);assert.equal(p.intelligence,24);
  T.useRoom(s,1,2);assert.equal(p.rank,1);
  waitPeriod(s);T.useRoom(s,14,0);
  dinner();T.sleep(s);T.useRoom(s,14,0);assert.equal(p.intelligence,32);
  T.useRoom(s,1,2);assert.equal(p.rank,2);
  dinner();T.sleep(s);playUntilNextMorning(s);T.useRoom(s,1,3);
  dinner();playUntilNextMorning(s);T.useRoom(s,5,T.leaseActions.shower);T.useRoom(s,1,3);T.useRoom(s,1,4);
  assert.equal(p.rank,3);
  T.useRoom(s,1,5);T.useRoom(s,6,0);assert.equal(p.ordinance,false);
  const friend=s.people[2];
  assert.equal(T.gossip(s,friend),'');
  assert.equal(T.befriend(s,friend),true);assert.equal(T.befriend(s,friend),false);
  dinner();T.sleep(s);playUntilNextMorning(s);T.useRoom(s,11,0);T.useRoom(s,1,3);T.befriend(s,friend);assert.match(T.gossip(s,friend),/ledger/);
  T.useRoom(s,6,0);assert.equal(p.ordinance,true);
  T.useRoom(s,1,6);assert.equal(p.rank,3);
  dinner();playUntilNextMorning(s);T.useRoom(s,1,3);T.useRoom(s,1,6);assert.equal(p.rank,4);
  T.useRoom(s,1,7);assert.ok(p.health>0);assert.equal(p.victory,true);assert.equal(p.ending,'ruler');
});
test('part-time work covers gradual strength training and unlocks deliveries',()=>{
  const s=dressedTown();T.step(s);
  const p=s.player;
  T.useRoom(s,3,1);assert.equal(p.cash,69);
  T.useRoom(s,2,0);T.useRoom(s,2,0);assert.equal(p.strength,25);
  T.useRoom(s,3,0);waitPeriod(s);
  T.useRoom(s,2,0);T.useRoom(s,3,0);waitPeriod(s);
  T.useRoom(s,2,0);waitPeriod(s);
  T.useRoom(s,3,2);assert.equal(T.eat(s),true);
  T.useRoom(s,2,0);
  assert.equal(p.strength,40);
  T.sleep(s);playUntilNextMorning(s);T.useRoom(s,3,1);assert.equal(p.cash,104.15);
});
test('a conversation pauses just the resident speaking',()=>{
  const s=T.create();
  const [speaker,other]=s.people;
  T.decide(s,speaker,'visit');T.decide(s,other,'visit');
  const speakerX=speaker.x;
  const otherX=other.x;
  T.step(s,speaker);
  assert.equal(speaker.x,speakerX);
  assert.notEqual(other.x,otherX);
  T.step(s);
  assert.notEqual(speaker.x,speakerX);
});
test('friends have more patience and an idle resident leaves when done',()=>{
  const s=dressedTown();T.step(s);
  const resident=s.people[0];
  assert.equal(T.conversationPatience(s,resident),2);
  T.befriend(s,resident);
  assert.equal(T.conversationPatience(s,resident),3);
  const oldTarget=resident.target;
  T.leaveConversation(s,resident);
  assert.notEqual(resident.target,oldTarget);
});

test('sleep tiers recover to their caps and checkups prevent overdue health loss',()=>{
  const s=T.create();
  s.player.foodReserve=T.ticksPerDay;
  const p=s.player;
  assert.equal(p.energy,50);assert.equal(p.health,80);
  p.energy=1;
  assert.match(T.sleep(s),/cost 3 health/);
  assert.equal(p.energy,50);
  assert.equal(p.health,77);
  assert.equal(T.clock(s).hour,16);
  T.useRoom(s,9,4);p.cash=100;p.checking=1000;
  T.useRoom(s,5,0);assert.equal(p.energy,50);assert.equal(p.checking,105);
  T.useRoom(s,5,T.leaseActions.sleep);assert.equal(p.energy,70);assert.equal(p.health,77);assert.equal(p.checking,105);
  T.useRoom(s,5,2);assert.equal(p.lease.room,0);assert.equal(p.checking,105);
  T.useRoom(s,5,T.leaseActions.cancel);assert.equal(p.lease,null);assert.equal(p.checking,988.94);
  s.time=T.ticksPerMonth-1;p.lastMeal=s.time;T.step(s);assert.equal(p.health,75);
  p.cash=12;T.useRoom(s,8,0);assert.equal(p.health,100);assert.equal(p.cash,0);
});
test('doors have narrow triggers and players can walk beyond the central block',()=>{
  const s=T.create();
  assert.equal(T.doorAt({x:135,y:155}),-1);
  assert.equal(T.doorAt(T.places[0].door),0);
  s.player.x=800;s.player.y=450;T.walk(s,{x:820,y:450},30);
  assert.equal(s.player.x,820);
  assert.equal(T.doorAt(s.player),-1);
});

test('the clock advances five game minutes per real minute between shifts',()=>{
  const s=dressedTown();
  for(let i=0;i<239;i++)T.step(s);
  assert.equal(T.clock(s).minute,0);
  T.step(s);assert.deepEqual(T.clock(s),{day:1,hour:8,minute:1});
  for(let i=0;i<960;i++)T.step(s);
  assert.deepEqual(T.clock(s),{day:1,hour:8,minute:5});
  T.finishDinerInterview(s,true);
  T.useRoom(s,9,4);
  T.useRoom(s,0,3);
  assert.deepEqual(T.clock(s),{day:1,hour:12,minute:5});
});
test('skill training continues above 100 points',()=>{
  const s=T.create();T.step(s);
  s.player.intelligence=100;
  T.useRoom(s,14,0);
  assert.equal(s.player.intelligence,104);
  s.player.strength=99;
  T.useRoom(s,2,0);
  assert.equal(s.player.strength,104);
});
test('a narrator event must match the current milestone and can only pay out once',()=>{
  const s=dressedTown();T.step(s);
  assert.equal(T.setStoryEvent(s,'market_favor'),false);
  T.finishDinerInterview(s,true);
  T.useRoom(s,9,4);
  T.useRoom(s,0,3);
  assert.equal(T.setStoryEvent(s,'quiet_witness'),false);
  assert.equal(T.setStoryEvent(s,'market_favor'),true);
  const cash=s.player.cash;
  T.useRoom(s,0,99);assert.equal(s.player.cash,cash);
  T.useRoom(s,3,99);T.useRoom(s,3,99);
  assert.equal(s.player.cash,Math.round((cash+12.68)*100)/100);
  assert.equal(T.setStoryEvent(s,'extra_shift'),false);
});
test('activities advance by their listed duration only on success',()=>{
  const s=dressedTown();T.step(s);
  T.useRoom(s,14,0);
  assert.deepEqual(T.clock(s),{day:1,hour:9,minute:0});
  const afterStudy=s.time;
  T.useRoom(s,14,0);
  assert.equal(s.time,afterStudy);
  T.useRoom(s,2,0);T.useRoom(s,2,1);T.useRoom(s,3,0);
  assert.deepEqual(T.clock(s),{day:1,hour:11,minute:15});
  s.player.energy=1;
  const beforeFailure=s.time;
  T.useRoom(s,7,0);
  assert.equal(s.time,beforeFailure);
});

test('diner pays California minimum wage and allows an evening shift through 11 PM',()=>{
  const s=dressedTown();
  const p=s.player;
  T.finishDinerInterview(s,true);
  T.useRoom(s,9,4);
  s.time=T.ticksPerDay*11/24;
  T.useRoom(s,0,3);
  assert.equal(p.checking,67.60);
  assert.equal(T.clock(s).hour,23);
  assert.match(T.useRoom(s,0,3),/8 AM and 11 PM/);
  assert.equal(p.checking,67.60);
  playUntilNextMorning(s);
  assert.deepEqual(T.clock(s),{day:2,hour:8,minute:0});
});
test('daytime work rejects starts before 8 AM and shifts ending after 5 PM',()=>{
  const s=dressedTown();
  s.player.rank=2;
  s.time=T.ticksPerDay*4/24;
  const cash=s.player.cash;
  assert.match(T.useRoom(s,1,3),/8 AM and 5 PM/);
  s.time=T.ticksPerDay*22/24;
  assert.equal(T.clock(s).hour,6);
  assert.match(T.useRoom(s,1,3),/8 AM and 5 PM/);
  assert.equal(s.player.cash,cash);
  playUntilNextMorning(s);
  assert.deepEqual(T.clock(s),{day:2,hour:8,minute:0});
  T.useRoom(s,9,4);
  T.useRoom(s,1,3);
  assert.equal(s.player.cash,150);
  assert.equal(s.player.checking,cash+141-150);
});
test('bank transactions preserve net worth and holdings change value by day',()=>{
  const s=dressedTown();T.step(s);
  const p=s.player;
  T.useRoom(s,9,2);assert.equal(p.fundShares,0);
  T.finishDinerInterview(s,true);
  T.useRoom(s,9,4);
  T.useRoom(s,0,3);
  T.useRoom(s,9,6);T.useRoom(s,9,0);T.useRoom(s,9,2);
  assert.equal(T.bankStatement(s).netWorth,136.6);
  assert.equal(p.savings,25);
  playUntilNextMorning(s);
  const sale=T.bankStatement(s).price;
  assert.ok(sale>0);
  assert.equal(p.savings,25.03);
  T.useRoom(s,9,1);T.useRoom(s,9,3);
  assert.equal(p.cash,69);
  assert.equal(p.checking,Number((42.63+sale).toFixed(2)));
  assert.equal(p.fundShares,0);
});

test('doors close on schedule and the streets have fewer residents at night',()=>{
  const s=T.create();
  assert.equal(T.isOpen(s,9),true);
  while(T.clock(s).hour<9)T.step(s);
  assert.equal(T.clock(s).hour,9);
  assert.equal(T.isOpen(s,9),true);
  assert.equal(T.streetResidents(s).length,6);
  s.time=T.ticksPerDay*17/24;
  assert.equal(T.clock(s).hour,1);
  assert.equal(T.isOpen(s,7),true);
  assert.equal(T.isOpen(s,9),false);
  assert.equal(T.streetResidents(s).length,2);
});
test('withdrawals respect the wallet cap and leases expire after 30 days',()=>{
  const s=T.create();
  const p=s.player;
  T.useRoom(s,9,4);
  p.cash=145;p.checking=1673;
  T.useRoom(s,9,6);
  assert.equal(p.cash,150);
  assert.equal(p.checking,1668);
  T.useRoom(s,5,2);
  assert.equal(p.cash,0);
  assert.equal(p.checking,25);
  s.time=p.lease.until-1;p.lastMeal=s.time;
  T.step(s);
  assert.equal(p.lease,null);
});
test('clicking a building routes around its walls to the actual entrance',()=>{
  const s=T.create();
  s.player.x=135;s.player.y=15;
  const path=T.destination(s.player,{x:135,y:95});
  assert.ok(path.length>1);
  [s.player.target,...s.player.route]=path;
  for(let i=0;i<200&&s.player.target;i++)T.step(s);
  assert.equal(T.doorAt(s.player),0);
  assert.equal(s.player.target,null);
});

test('the penthouse requires funds but has no career restriction',()=>{
  const s=T.create();
  const p=s.player;
  const penthouse=T.roomsForRent.length-1;
  assert.match(T.useRoom(s,5,penthouse),/6500/);
  assert.equal(p.lease,undefined);
  T.useRoom(s,9,4);p.checking=6500;
  T.useRoom(s,5,penthouse);
  assert.equal(p.rank,0);
  assert.equal(p.lease.room,penthouse);
  T.useRoom(s,5,T.leaseActions.sleep);
  assert.equal(p.energy,100);
});
test('an overnight alarm shortens sleep and reduces energy recovery',()=>{
  const s=T.create();
  s.player.foodReserve=T.ticksPerDay;
  s.time=T.ticksPerDay*15/24;
  s.player.energy=10;
  s.player.alarm=180;
  assert.match(T.sleep(s),/alarm went off/);
  assert.deepEqual(T.clock(s),{day:2,hour:3,minute:0});
  assert.equal(s.player.energy,30);
  assert.equal(s.player.health,78);
});

test('Jessica’s offline interview leads through hiring to the bank objective',()=>{
  const s=dressedTown();T.step(s);
  assert.equal(T.objective(s).room,0);
  assert.equal(T.localInterview(s,[0,1,0]),false);
  assert.equal(T.localInterview(s,[1,0,2]),false);
  waitPeriod(s);waitPeriod(s);
  assert.equal(T.localInterview(s,[1,0,2]),true);
  assert.equal(T.objective(s).room,9);
  T.useRoom(s,9,4);
  assert.equal(T.objective(s).room,0);
});
test('going public is an alternate ending after a successful council vote',()=>{
  const s=dressedTown();
  s.player.rank=3;
  assert.match(T.useRoom(s,6,2),/council/);
  s.player.evidence=true;s.player.hasWitness=true;
  T.useRoom(s,6,0);
  T.useRoom(s,6,2);
  assert.equal(s.player.ending,'whistleblower');
  assert.equal(T.objective(s).room,null);
});

test('Jessica records a kept promise or sends Darrow when the player misses it',()=>{
  const s=dressedTown();T.finishDinerInterview(s,true);T.useRoom(s,9,4);
  assert.equal(T.reserveOpening(s),true);
  assert.equal(T.reserveOpening(s),false);
  s.time=s.player.shiftPromise.start;
  T.useRoom(s,0,3);
  assert.equal(s.player.shiftPromise.status,'kept');
  assert.equal(T.reserveOpening(s),true);
  s.time=s.player.shiftPromise.start+T.ticksPerDay/48;
  const kit=s.people.find(person=>person.id===1);
  const shifts=kit.shifts;
  T.step(s);
  assert.equal(s.player.shiftPromise.status,'missed');
  assert.equal(kit.shifts,shifts+1);
  assert.match(T.useRoom(s,0,3),/Darrow is covering/);
});
test('a friend’s reference replaces one required diner shift at The Corp',()=>{
  const s=T.create();T.step(s);
  Object.assign(s.player,{rank:1,shifts:1,intelligence:30,baggy:true});
  T.useRoom(s,1,2);assert.equal(s.player.rank,1);
  const resident=s.people[0];
  T.befriend(s,resident);waitPeriod(s);T.befriend(s,resident);
  T.useRoom(s,1,2);assert.equal(s.player.rank,2);
});

test('the notebook keeps conflicting diner accounts and Darrow can vouch for discretion',()=>{
  const s=dressedTown();
  const [june,kit,,,,nell]=s.people;
  T.step(s);
  assert.ok(T.streetResidents(s).includes(nell),'Leia is available on the first morning');
  assert.equal(T.discussRumor(s,june,'spread'),'');
  assert.match(T.discussRumor(s,nell,'nell'),/heard Darrow took/);
  assert.match(T.discussRumor(s,kit,'kit'),/asked me to cover/);
  assert.match(T.discussRumor(s,{id:-1},'rosa'),/already quit/);
  assert.deepEqual(T.rumorNotebook(s).map(report=>report.source),['Leia','Darrow','Jessica']);
  assert.equal(T.rumorContext(s,kit),'kit');
  assert.match(T.discussRumor(s,kit,'reference'),/fair shot/);
  assert.equal(T.hasReference(s),true);
  assert.equal(T.discussRumor(s,june,'spread'),'');
  assert.ok(T.rumorNotebook(s).every(report=>report.day===1));
});

test('gossip gets back to Darrow through the resident you told and costs their reference',()=>{
  const s=dressedTown();
  const [june,kit,,,,nell]=s.people;
  T.step(s);
  s.player.friends={[kit.id]:{level:2}};
  T.discussRumor(s,nell,'nell');
  assert.match(T.discussRumor(s,june,'spread'),/ask around/);
  assert.equal(T.discussRumor(s,s.people[2],'spread'),'');
  assert.equal(T.hasReference(s),true,'Darrow has not heard yet');
  for(let i=0;i<240;i++)T.step(s);
  assert.match(T.rumorGreeting(s,kit),/what you said/);
  assert.equal(T.hasReference(s),false);
  assert.match(T.discussRumor(s,kit,'backlash'),/putting my name on the line/);
  assert.equal(T.rumorNotebook(s).at(-1).via,'Virginia');
  assert.equal(T.rumorContext(s,kit),'backlash');
});

test('temp bookings expire when another activity runs past the deadline',()=>{
  const s=dressedTown();
  assert.match(T.useRoom(s,12,0),/start it here by 9:30 AM/i);
  assert.match(T.useRoom(s,12,0),/already have a booking/);
  T.useRoom(s,14,0);
  T.useRoom(s,11,0);
  assert.equal(s.player.tempBooking.status,'missed');
  assert.match(T.useRoom(s,12,0),/tomorrow/);
  assert.equal(s.player.tempCompleted,undefined);
});

test('two paid temp gigs and a fresh outfit qualify for a Corp interview without diner work',()=>{
  const s=dressedTown();
  assert.match(T.useRoom(s,12,0),/held a sorting job/);
  assert.match(T.useRoom(s,12,2),/offer the work/);
  T.useRoom(s,12,0);
  assert.match(T.useRoom(s,12,1),/\$33.80/);
  assert.equal(s.player.cash,102.8);
  assert.match(T.useRoom(s,12,0),/tomorrow/);
  s.time=T.ticksPerDay;
  T.useRoom(s,12,0);
  assert.match(T.useRoom(s,12,1),/vouch/);
  assert.equal(T.hasReference(s),true);
  s.player.intelligence=30;
  assert.equal(T.objective(s).room,11);
  assert.match(T.useRoom(s,11,0),/24 hours/);
  assert.equal(T.cleanClothes(s),true);
  assert.equal(T.objective(s).room,1);
  assert.match(T.useRoom(s,1,2),/Hired as a clerk/);
  s.time+=T.ticksPerDay;
  assert.equal(T.cleanClothes(s),false);
});

test('the paper verifies a trusted source and opens the council route without a promotion',()=>{
  const s=dressedTown();
  const minute=T.ticksPerDay/1440;
  s.time=60*minute;
  assert.match(T.useRoom(s,10,1),/Get to know/);
  s.player.friends={2:{level:2}};
  assert.match(T.useRoom(s,10,1),/30 intelligence/);
  s.player.intelligence=30;
  assert.match(T.useRoom(s,10,1),/invoices/);
  assert.equal(T.objective(s).room,10);
  assert.match(T.useRoom(s,10,2),/will testify/);
  assert.match(T.newspaperHeadline(s),/ghost contracts/);
  assert.equal(T.objective(s).room,6);
  assert.match(T.useRoom(s,6,0),/outlaws ghost contracts/);
  assert.match(T.newspaperHeadline(s),/public bids/);
  T.useRoom(s,6,2);
  assert.equal(s.player.ending,'whistleblower');
  assert.equal(s.player.rank,0);
});

test('the new storefronts route to their doors and are closed outside posted hours',()=>{
  const s=dressedTown();
  const facades=[[450,-112],[-190,329],[945,330],[279,-134]];
  facades.forEach(([x,y],index)=>{
    const id=index+10;
    const route=T.destination(s.player,{x,y});
    assert.deepEqual(route.at(-1),T.places[id].door);
    assert.equal(T.doorAt(route.at(-1)),id);
  });
  s.time=14*T.ticksPerDay/24;
  for(const id of [10,11,12,13])assert.match(T.useRoom(s,id,0),/closed/);
});

test('debug walking speed boosts routed movement while preserving wall collisions',()=>{
  const normal=T.create(), fast=T.create();
  fast.player.speedMultiplier=4;
  for(const s of [normal,fast]){
    s.player.target={x:420,y:245};
    T.step(s);
  }
  assert.ok(Math.abs((fast.player.x-377)-4*(normal.player.x-377))<1e-9);
  Object.assign(fast.player,{x:478,y:150,target:null});
  T.walk(fast,{x:485,y:143},12);
  assert.equal(fast.player.x,478);
  assert.equal(fast.player.y,150);
});

test('every real facade routes to its own street-level doorway',()=>{
  const s=T.create();
  for(const {room,footprint:[left,top,right,bottom],door} of T.entrances){
    const facade={x:(left+right)/2,y:(top+bottom)/2};
    const route=T.destination(s.player,facade);
    assert.deepEqual(route.at(-1),door);
    const outside=door.y<top?-1:1;
    assert.equal(T.doorAt({x:door.x,y:door.y+8*outside}),room);
    assert.equal(T.doorAt({x:door.x,y:door.y+16*outside}),-1);
    assert.equal(T.doorAt({x:door.x,y:outside<0?top+1:bottom-1}),-1);
  }
});

test('unnamed buildings have solid walls and inert doors, and street routes go around them',()=>{
  for(const [footprint] of T.extraBuildings){
    const s=T.create();
    const [left,top,right,bottom]=footprint;
    const door=T.decorativeDoor(footprint);
    const route=T.destination(s.player,{x:(left+right)/2,y:(top+bottom)/2});
    assert.deepEqual(route.at(-1),door);
    assert.equal(T.doorAt(door),-1);
    Object.assign(s.player,door);
    T.walk(s,{x:door.x,y:top+1},12);
    assert.deepEqual({x:s.player.x,y:s.player.y},door);
    const farSide={x:door.x,y:bottom+10};
    assert.ok(T.destination(s.player,farSide).length>1);
  }
});

test('market food stacks independently and restores only its listed stats',()=>{
  const s=T.create();
  T.useRoom(s,3,3);
  T.useRoom(s,3,3);
  T.useRoom(s,3,5);
  assert.deepEqual(s.player.bag,{snacks:0,fruit:2,sandwich:1});
  assert.equal(s.player.cash,50);
  assert.equal(T.eat(s,'fruit'),true);
  assert.equal(s.player.energy,55);
  assert.equal(s.player.health,90);
  s.player.energy=96;
  assert.equal(T.eat(s,'sandwich'),true);
  assert.equal(s.player.energy,100);
  assert.equal(s.player.health,95);
  s.player.health=100;
  assert.equal(T.eat(s,'fruit'),false);
  assert.equal(s.player.bag.fruit,1);
});

test('outfits can be swapped without repurchasing and only the equipped jacket saves work energy',()=>{
  const s=T.create();
  T.useRoom(s,13,1);
  assert.equal(s.player.cash,51);
  assert.equal(T.workEnergy(s,12,1,T.balance.temp.energy),11);
  T.useRoom(s,12,0);
  T.useRoom(s,12,1);
  assert.equal(s.player.energy,39);
  T.useRoom(s,13,2);
  assert.equal(T.outfitId(s.player),'blazer');
  assert.equal(T.workEnergy(s,12,1,T.balance.temp.energy),14);
  assert.equal(T.conversationPatience(s,s.people[0]),4);
  const cash=s.player.cash;
  assert.equal(T.equip(s,'jacket'),true);
  assert.equal(s.player.cash,cash);
  assert.equal(T.equip(s,'baggy'),false);
});

test('diner meals charge cash, advance time and cannot finish after closing',()=>{
  const s=T.create();
  assert.match(T.useRoom(s,0,6),/Soup and toast finished/);
  assert.equal(s.player.cash,62);
  assert.equal(s.player.energy,65);
  assert.equal(s.player.health,90);
  assert.equal(T.clock(s).minute,20);
  s.time=T.ticksPerDay*14.75/24;
  assert.match(T.useRoom(s,0,7),/before closing/);
  assert.equal(s.player.cash,62);
});

test('Virginia’s order waits for reopening when 45 minutes no longer fit',()=>{
  const s=dressedTown();
  s.storyEvent='market_favor';
  const minute=T.ticksPerDay/1440;
  s.time=(13*60+15)*minute;
  assert.equal(T.storyWait(s),'');
  s.time+=minute;
  assert.match(T.storyWait(s),/tomorrow at 8 AM/);
  s.time=(14*60+19)*minute;
  assert.equal(T.storyWait(s),'Market is closed. Opens tomorrow at 8 AM.');
  assert.equal(T.useRoom(s,3,99),T.storyWait(s));
  assert.equal(s.storyEvent,'market_favor');
  s.time=T.ticksPerDay;
  assert.equal(T.storyWait(s),'');
  T.useRoom(s,3,99);
  assert.equal(s.storyEvent,null);
});

test('Market accepts evening work finishing at 10 PM',()=>{
  const s=dressedTown();
  s.time=13*T.ticksPerDay/24;
  assert.equal(T.isOpen(s,3),true);
  T.useRoom(s,3,0);
  assert.equal(T.clock(s).hour,22);
  assert.equal(T.isOpen(s,3),false);
  const late=dressedTown();
  late.time=13.5*T.ticksPerDay/24;
  assert.match(T.useRoom(late,3,0),/10 PM/);
});

test('one rest after two diner shifts reaches opening with one exposure charge',()=>{
  const s=dressedTown();
  T.finishDinerInterview(s,true);
  T.useRoom(s,9,4);
  T.useRoom(s,0,3);
  T.useRoom(s,0,3);
  assert.equal(T.clock(s).hour,16);
  T.useRoom(s,3,5);assert.equal(T.eat(s,'sandwich'),true);
  T.sleep(s);
  assert.deepEqual(T.clock(s),{day:2,hour:8,minute:0});
  assert.equal(s.player.health,82);
  assert.equal(s.player.energy,50);
  assert.match(T.useRoom(s,0,3),/Shift complete/);
});

test('drinks and meals share 30 energy until a substantial rest',()=>{
  const s=T.create(),p=s.player;
  p.energy=1;
  p.bag.drink=3;
  T.eat(s,'drink');
  T.eat(s,'drink');
  assert.equal(p.energy,31);
  assert.equal(T.eat(s,'drink'),false);
  assert.equal(p.bag.drink,1);
  T.useRoom(s,0,6);
  assert.equal(p.energy,31);
  assert.equal(p.health,90);
  p.alarm=9*60;
  T.sleep(s);
  assert.equal(p.foodEnergy,30);
  p.alarm=null;
  T.sleep(s);
  assert.equal(p.foodEnergy,0);
  assert.equal(T.awakeHours(s),0);
  assert.equal(T.eat(s,'drink'),true);
});

test('sleep loss hits at 48 hours and repeats six hours later',()=>{
  const s=T.create(),p=s.player;
  p.awakeTicks=2*T.ticksPerDay-1;
  T.step(s);
  assert.equal(p.health,75);
  T.step(s);
  assert.equal(p.health,75);
  p.awakeTicks=2.25*T.ticksPerDay-1;
  T.step(s);
  assert.equal(p.health,70);
  p.energy=80;
  T.sleep(s);
  assert.equal(p.energy,80);
  assert.equal(T.awakeHours(s),0);
});

test('Market shelf sells only food and the Clothes Shop only outfits',()=>{
  const s=T.create();
  assert.ok(T.marketStock.length>=8);
  T.marketStock.forEach((id,i)=>{
    T.useRoom(s,3,i+2);
    assert.equal(s.player.bag[id],1);
    assert.equal(T.outfitId(s.player),'none');
  });
  const bag={...s.player.bag};
  s.player.cash=200;
  assert.ok(T.clothingStock.length>=8);
  T.clothingStock.forEach((id,i)=>{
    T.useRoom(s,13,i);
    assert.ok(T.wearing(s.player,id));
    assert.deepEqual(s.player.bag,bag);
  });
  assert.equal(s.player.cash,200-T.clothingStock.reduce((sum,id)=>sum+T.outfits[id].price,0));
});

test('Library is free, School adds charisma and Town Hall handles evidence',()=>{
  const s=dressedTown();
  Object.assign(s.player,{rank:1,shifts:2,accountOpen:true});
  assert.equal(T.objective(s).room,14);
  assert.match(T.useRoom(s,6,0),/expense book/);
  assert.equal(s.player.intelligence,20);
  T.useRoom(s,14,0);
  assert.equal(s.player.intelligence,24);
  assert.equal(s.player.charisma,20);
  T.useRoom(s,15,0);
  assert.equal(s.player.charisma,24);
  assert.equal(s.player.intelligence,29);
  assert.equal(s.player.cash,59);
  s.time=T.ticksPerDay*11/24;
  assert.match(T.useRoom(s,15,0),/closed/);
});

test('body odor escalates after two days and blocks work and socializing after three',()=>{
  const s=dressedTown(),p=s.player;
  T.finishDinerInterview(s,true);
  T.useRoom(s,9,4);
  s.time=2*T.ticksPerDay-1;
  assert.equal(T.hygiene(s).level,0);
  s.time++;
  assert.equal(T.hygiene(s).level,1);
  s.time=3*T.ticksPerDay;
  p.lastMeal=s.time;
  assert.equal(T.objective(s).room,5);
  for(const [room,action] of [[0,3],[1,3],[3,0],[12,0],[11,1],[15,0]]){
    assert.match(T.useRoom(s,room,action),/shower at Apartments/);
  }
  assert.equal(T.befriend(s,s.people[0]),false);
  assert.equal(p.shifts,0);
  p.cash=0;
  T.useRoom(s,5,T.leaseActions.shower);
  assert.equal(T.hygiene(s).level,0);
  assert.equal(T.befriend(s,s.people[0]),true);
  assert.match(T.useRoom(s,0,3),/Shift complete/);
});

test('rent covers daily showers but laundry still becomes mandatory',()=>{
  const s=dressedTown(),p=s.player;
  T.useRoom(s,9,4);
  p.checking=1000;
  T.useRoom(s,5,0);
  for(let day=1;day<=5;day++){
    s.time=day*T.ticksPerDay-T.ticksPerDay/3-1;
    p.lastMeal=s.time;
    T.step(s);
    assert.equal(T.hygiene(s).body,0);
    s.time=day*T.ticksPerDay;
    assert.equal(T.hygiene(s).clothes,day<4?0:day-3);
  }
  assert.equal(T.objective(s).room,11);
  assert.match(T.useRoom(s,1,2),/wash your clothes/);
  T.useRoom(s,5,T.leaseActions.shower);
  assert.equal(T.hygiene(s).level,2);
  p.cash=0;
  assert.match(T.useRoom(s,11,0),/Emergency wash/);
  assert.equal(T.hygiene(s).level,0);
  assert.equal(p.cash,0);
});

test('food is separate from energy and sleep, and sports drinks do not feed you',()=>{
  const s=T.create(),p=s.player;
  s.player.foodReserve=T.ticksPerDay;
  s.time=T.ticksPerDay-1;
  T.step(s);
  assert.equal(p.health,70);
  p.bag.drink=1;
  T.eat(s,'drink');
  assert.ok(T.hoursSinceFood(s)>=24);
  p.energy=100;p.foodEnergy=30;p.health=100;p.bag.snacks=1;
  assert.equal(T.eat(s),true);
  assert.equal(T.hoursSinceFood(s),0);
  assert.equal(p.foodEnergy,30);
  p.energy=1;
  T.sleep(s);
  assert.equal(T.hoursSinceFood(s),8);
});

test('sleeping through hunger charges each missed interval and can end the run',()=>{
  const s=T.create();
  s.player.foodReserve=T.ticksPerDay;
  s.time=T.ticksPerDay*23/24;
  s.player.energy=1;
  T.sleep(s);
  assert.equal(s.player.health,57);
  s.player.health=5;
  s.time=T.ticksPerDay*1.5-1;
  T.step(s);
  assert.equal(s.player.health,0);
  assert.equal(s.player.ending,'health');
});

test('healing cannot bypass the limits on food and sleep',()=>{
  for(const ending of ['starvation','exhaustion']){
    const s=T.create();
    if(ending==='starvation')s.time=3*T.ticksPerDay-1;
    else s.player.awakeTicks=4*T.ticksPerDay-1;
    T.step(s);
    assert.equal(s.player.ending,ending);
    assert.equal(s.player.health,0);
  }
});

test('energy tiers share the same critical threshold for walking and routes',()=>{
  for(const [energy,tier] of [[61,'fresh'],[60,'steady'],[30,'steady'],[29,'tired'],[10,'tired'],[9,'exhausted']]){
    assert.equal(T.energyLevel(energy),tier);
    const s=T.create(),p=s.player;
    p.energy=energy;
    const start=p.x;
    T.walk(s,{x:420,y:p.y},4);
    assert.equal(p.x-start,energy<10?1:4);
    p.target={x:420,y:p.y};
    const before=p.x;
    T.step(s);
    assert.ok(Math.abs(p.x-before-(energy<10?.7:2.8))<1e-6);
  }
  const s=T.create(),p=s.player;
  p.energy=1;p.speedMultiplier=4;
  const start=p.x;
  T.walk(s,{x:420,y:p.y},12);
  assert.equal(p.x-start,12);
});

test('the notebook follows Route 63 from Jessica to the newspaper without a corporate job',()=>{
  const s=dressedTown(),p=s.player;
  T.step(s);
  p.followCase=true;
  assert.equal(T.objective(s).room,0);
  assert.match(T.discussRumor(s,{id:-1},'rosa'),/120 lunches/);
  assert.equal(T.objective(s).room,14);
  for(let i=0;i<3;i++){T.useRoom(s,14,0);waitPeriod(s);}
  assert.match(T.caseNotes(s).join(' '),/40 lunches/);
  assert.match(T.objective(s).text,/Alia/);
  const bea=s.people.find(a=>a.name==='Alia');
  T.befriend(s,bea);waitPeriod(s);T.befriend(s,bea);
  assert.equal(T.objective(s).room,10);
  assert.match(T.useRoom(s,10,1),/three times/);
  assert.equal(T.storyStage(s),null);
  T.useRoom(s,10,2);
  assert.equal(T.objective(s).room,6);
  T.useRoom(s,6,0);
  assert.match(T.objective(s).text,/testimony/);
  p.followCase=false;
  assert.equal(T.objective(s).room,0);
  p.followCase=true;
  T.useRoom(s,6,2);
  assert.equal(p.ending,'whistleblower');
  assert.equal(p.rank,0);
  assert.equal(T.caseNotes(s).length,4);
});

test('hiring closes the job ad, first shift gives a clue and a career change releases the promise',()=>{
  const s=dressedTown(),p=s.player;
  T.step(s);
  assert.match(T.newspaperHeadline(s),/Help wanted/);
  T.finishDinerInterview(s,true);
  assert.doesNotMatch(T.newspaperHeadline(s),/Help wanted/);
  T.useRoom(s,9,4);
  assert.match(T.useRoom(s,0,3),/receipt for 40/);
  assert.match(T.caseNotes(s)[0],/Diner receipt/);
  assert.equal(T.reserveOpening(s),true);
  T.useRoom(s,13,0);
  Object.assign(p,{intelligence:30,shifts:2});
  T.useRoom(s,1,2);
  assert.equal(p.shiftPromise.status,'released');
  assert.equal(p.rank,2);
});

test('Darrow’s discretion matters at the hearing and a broken trust cannot count as a witness',()=>{
  const s=dressedTown(),p=s.player;
  T.step(s);
  p.rank=3;
  T.useRoom(s,1,5);
  assert.match(T.caseNotes(s)[0],/120 lunches/);
  p.friends={1:{level:2}};
  s.rumors.heardByKit=true;
  assert.match(T.useRoom(s,6,0),/trusts you/);
  s.rumors.heardByKit=false;
  p.friends={};
  T.discussRumor(s,s.people[1],'kit');
  T.discussRumor(s,s.people[1],'reference');
  assert.equal(T.objective(s).room,6);
  assert.match(T.useRoom(s,6,0),/outlaws/);
  p.shifts=2;
  T.useRoom(s,1,6);
  assert.equal(p.rank,4);
  assert.equal(T.objective(s).room,1);
  assert.match(T.useRoom(s,6,2),/CEO/);
  T.useRoom(s,1,7);
  assert.equal(p.ending,'ruler');
});

test('closed doors distinguish this morning from tomorrow and waiting is not sleep',()=>{
  const s=T.create();
  const hour=T.ticksPerDay/24;
  assert.equal(T.openingWait(s,3),null);
  assert.equal(T.waitForOpening(s,3),false);
  assert.deepEqual(T.openingWait(s,6),{ticks:hour,tomorrow:false});
  s.time=14*hour;
  assert.deepEqual(T.openingWait(s,3),{ticks:10*hour,tomorrow:true});
  assert.equal(T.waitForOpening(s,3),true);
  assert.deepEqual(T.clock(s),{day:2,hour:8,minute:0});
  assert.equal(T.awakeHours(s),10);
  assert.equal(T.foodPercent(s),15);
  assert.equal(s.player.health,80);
  assert.equal(T.isOpen(s,3),true);
});

test('casual greetings stay short while actual questions reach the conversation',()=>{
  const bea=T.create().people[2];
  for(const greeting of ['hii','Heyyy Alia!!','hi 👋','Hello, Alia','yo']){
    assert.equal(T.streetGreeting(bea,greeting),'Hey!');
  }
  assert.equal(T.streetGreeting(bea,'hii',true),'Oh hey!');
  for(const message of ['hi Alia, what happened?','hey, where’s the market?','hi 123','did you say hi?']){
    assert.equal(T.streetGreeting(bea,message),'');
  }
});

test('idle time costs no energy and walking costs one point per 900 units at starting fitness',()=>{
  const s=T.create(),p=s.player;
  for(let i=0;i<1200;i++)T.step(s);
  assert.equal(p.energy,50);
  const destination={x:1277,y:p.y};
  for(let i=0;i<299;i++)T.walk(s,destination,3);
  assert.equal(p.energy,50);
  T.walk(s,destination,3);
  assert.equal(p.energy,49);
  assert.equal(p.steps,0);
  p.target={x:377,y:p.y};
  for(let i=0;i<330&&p.target;i++)T.step(s);
  assert.equal(p.target,null);
  assert.equal(p.energy,48);
  p.fitness=40;
  for(let i=0;i<300;i++)T.walk(s,destination,3);
  assert.equal(p.energy,48);
});

test('the last walking point is fatal and clears manual and automatic movement',()=>{
  for(const routed of [true,false]){
    const s=T.create(),p=s.player;
    Object.assign(p,{energy:1,steps:899.9,walking:!routed,target:{x:410,y:245},route:[{x:430,y:245}]});
    if(routed)T.step(s);
    else T.walk(s,p.target,3);
    assert.equal(p.energy,0);
    assert.equal(p.health,0);
    assert.equal(p.ending,'energy');
    assert.equal(p.target,null);
    assert.equal(p.walking,false);
    assert.deepEqual(p.route,[]);
    p.bag.snacks=1;
    assert.equal(T.eat(s),false);
    assert.match(T.sleep(s),/over/);
  }
});

test('spending the last point ends work or study without granting rewards',()=>{
  for(const [room,index,cost] of [[0,3,15],[3,0,9],[2,0,8],[14,0,6]]){
    const s=dressedTown(),p=s.player;
    Object.assign(p,{rank:1,accountOpen:true,energy:cost});
    assert.match(T.useRoom(s,room,index),/died/);
    assert.equal(p.ending,'energy');
    assert.equal(p.energy,0);
    assert.equal(p.shifts,0);
    assert.equal(p.checking,0);
    assert.equal(p.cash,69);
    assert.equal(p.intelligence,20);
    assert.equal(p.strength,20);
    assert.equal(s.time,0);
  }
});

test('one point left is survivable, and insufficient energy still refuses an activity',()=>{
  const s=T.create();
  s.player.energy=7;
  T.useRoom(s,14,0);
  assert.equal(s.player.energy,1);
  assert.match(T.useRoom(s,2,0),/Too tired/);
  assert.equal(s.player.ending,undefined);
  T.sleep(s);
  assert.equal(s.player.energy,50);
});

test('Food starts at 65%, falls during work and sleep, then charges hunger at empty',()=>{
  const s=dressedTown(),p=s.player;
  assert.equal(T.foodPercent(s),65);
  assert.equal(T.foodMinutes(s),1872);
  T.finishDinerInterview(s,true);
  T.useRoom(s,9,4);
  T.useRoom(s,0,3);
  assert.equal(T.foodMinutes(s),1632);
  T.sleep(s);
  assert.equal(T.foodMinutes(s),1152);
  const before=p.health;
  s.time=p.foodReserve-1;
  assert.ok(T.foodPercent(s)>0);
  T.step(s);
  assert.equal(T.foodPercent(s),0);
  assert.equal(p.health,before-10);
  T.step(s);
  assert.equal(p.health,before-10);
});

test('food refills stack accurately, cap at full and ignore sports drinks',()=>{
  const s=T.create(),p=s.player;
  p.bag={fruit:1,drink:1,sandwich:2,snacks:1};
  s.time=p.foodReserve;
  for(const [id,expected] of [['fruit',20],['drink',20],['snacks',45],['sandwich',95],['sandwich',100]]){
    assert.ok(T.eat(s,id));
    assert.equal(T.foodPercent(s),expected);
  }
  assert.equal(p.foodEnergy,30);
  assert.equal(T.foodMinutes(s),2880);
});

test('hunger slows both walking modes without stacking with exhaustion or boosted speed',()=>{
  for(const [food,speed] of [[65,1],[30,1],[15,.8],[0,.6]]){
    const s=T.create(),p=s.player;
    p.foodReserve=T.fullFoodTicks*food/100;
    assert.equal(T.walkingFactor(s),speed);
    const start=p.x;
    T.walk(s,{x:415,y:p.y},3);
    assert.ok(Math.abs(p.x-start-3*speed)<1e-6);
    const before=p.x;
    p.target={x:415,y:p.y};
    T.step(s,null,false);
    assert.ok(Math.abs(p.x-before-2.8*speed)<1e-6);
    p.energy=9;
    assert.equal(T.walkingFactor(s),.25);
    p.speedMultiplier=2;
    assert.equal(T.walkingFactor(s),1);
  }
});

test('a new arrival needs clothes for conversation and can dress with an empty wallet',()=>{
  const s=T.create(),p=s.player;
  p.cash=0;
  assert.equal(T.objective(s).room,13);
  assert.equal(T.befriend(s,s.people[0]),false);
  assert.equal(T.finishDinerInterview(s,true),false);
  assert.match(T.useRoom(s,3,0),/Clothes Shop/);
  assert.equal(T.equip(s,'casual'),false);
  T.useRoom(s,13,T.clothingStock.indexOf('casual'));
  assert.equal(p.cash,0);
  assert.equal(T.befriend(s,s.people[0]),true);
  assert.equal(T.finishDinerInterview(s,true),true);
});

test('tops and bottoms combine without changing earned skills or stacking the same slot',()=>{
  const s=T.create(),p=s.player;
  p.charisma=35;
  p.strength=30;
  T.useRoom(s,13,0);
  assert.equal(T.skill(p,'charisma'),40);
  assert.equal(T.conversationPatience(s,s.people[0]),4);
  T.useRoom(s,13,T.clothingStock.indexOf('vest'));
  assert.equal(T.skill(p,'charisma'),40);
  assert.equal(T.skill(p,'strength'),40);
  const cash=p.cash;
  T.useRoom(s,3,1);
  assert.ok(p.cash>cash);
  T.useRoom(s,13,T.clothingStock.indexOf('skirt'));
  assert.equal(T.skill(p,'charisma'),41);
  assert.equal(T.skill(p,'strength'),40);
  T.equip(s,'casual');
  assert.equal(T.bottomId(p),'skirt');
  assert.equal(T.skill(p,'strength'),30);
  assert.equal(p.charisma,35);
});

test('each storefront can be reached on foot from every other entrance',()=>{
  for(const from of T.entrances){
    for(const to of T.entrances){
      const s=T.create();
      Object.assign(s.player,from.door);
      const route=T.destination(s.player,to.door);
      for(const point of route){
        let remaining=1500;
        while(!T.walk(s,point,2.8)&&--remaining){}
        assert.ok(remaining>0);
      }
      assert.equal(T.doorAt(s.player),to.room,from.room+' to '+to.room);
    }
  }
});

test('street props are reachable, seating gives limited rest, and apples regrow daily',()=>{
  for(const item of T.streetItems){
    const s=T.create(),p=s.player;
    assert.equal(T.streetItemAt(item),item);
    for(const target of T.destination(p,item)){
      let steps=1000;
      while(!T.walk(s,target,3)&&--steps){}
      assert.ok(steps);
    }
    assert.equal(T.nearbyItem(p),item);
    const line=T.useStreetItem(s,item);
    if(item.kind==='bench'){
      assert.ok(p.seated);
      const before=p.energy;
      for(let i=0;i<1500;i++)T.step(s);
      assert.equal(p.energy,before+5);
      T.walk(s,{x:p.x+1,y:p.y},1);
      assert.equal(p.seated,false);
    }
    if(item.kind==='apple'){
      T.useStreetItem(s,item);
      assert.equal(p.bag.apple,1);
      s.time+=T.ticksPerDay;
      T.useStreetItem(s,item);
      assert.equal(p.bag.apple,2);
    }
    if(item.kind==='paper')assert.ok(line.includes(T.newspaperHeadline(s)));
  }
});

test('walk-in showers charge cash only when the player can shower',()=>{
  const s=T.create();
  s.player.cash=2;
  assert.match(T.useRoom(s,5,T.leaseActions.shower),/costs/);
  assert.equal(s.time,0);
  s.player.cash=4;
  T.useRoom(s,5,T.leaseActions.shower);
  assert.equal(s.player.cash,1);
  assert.equal(T.clock(s).minute,15);
});

test('stocks use checking, value open positions separately and enforce prices and hours',()=>{
  const s=T.create(63),p=s.player,c=T.companies[1];
  const price=T.quote(s,c).price;
  const trade=(side,n,limit=price)=>T.trade(s,c.symbol,side,n,limit);
  assert.match(trade('buy',2),/account/);
  T.useRoom(s,9,4);T.useRoom(s,9,5);
  for(const n of [-1,0,.5,NaN,100])trade('buy',n);
  assert.equal(p.checking,69);
  trade('buy',3);
  assert.equal(T.bankStatement(s).netWorth,69);
  assert.equal(T.quote(s,c).shares,3);
  trade('sell',4);
  assert.equal(T.quote(s,c).shares,3);
  T.useRoom(s,9,2);T.useRoom(s,9,3);
  assert.equal(T.quote(s,c).shares,3);
  s.time+=T.ticksPerDay/24;
  const next=T.quote(s,c);
  assert.notEqual(next.price,price);
  assert.equal(next.history.at(-2),price);
  assert.match(trade('sell',1),/changed/);
  const worth=T.bankStatement(s).netWorth;
  assert.equal(worth,Number((69+next.gain).toFixed(2)));
  trade('sell',1,next.price);
  assert.equal(T.quote(s,c).shares,2);
  assert.equal(T.bankStatement(s).netWorth,worth);
  s.time=9*T.ticksPerDay/24;
  assert.match(trade('sell',1),/closed/);
});

test('apple trees can be picked independently on the same day',()=>{
  const s=T.create();
  const trees=T.streetItems.filter(item=>item.kind==='apple');
  assert.ok(trees.length>1);
  for(const tree of trees){
    Object.assign(s.player,{x:tree.x,y:tree.y});
    T.useStreetItem(s,tree);
    T.useStreetItem(s,tree);
  }
  assert.equal(s.player.bag.apple,trees.length);
});

test('all bus stops have clear entrances and fares depend on distance',()=>{
  const prices=new Set();
  for(const from of T.busStops){
    for(const {door} of T.entrances){
      assert.ok(Math.abs(from.x-door.x)>55||door.y<from.y-17||door.y>from.y+48);
    }
    for(const to of T.busDestinations){
      if(from===to)continue;
      const s=T.create(),p=s.player;
      const price=T.fare(from,to);
      prices.add(price);
      Object.assign(p,{x:from.x,y:from.y,cash:price-1});
      assert.equal(T.ride(s,from,to),false);
      p.cash=price;
      assert.equal(T.ride(s,from,to),true);
      assert.deepEqual([p.x,p.y,p.cash,s.time],[to.x,to.y,0,0]);
      if(to.room!=null)assert.equal(T.doorAt(p),to.room);
    }
  }
  assert.deepEqual([...prices].sort(),[3,4,5]);
});

test('personal tuition requires payment and gives both study gains once',()=>{
  const s=dressedTown(),p=s.player;
  p.cash=24;
  assert.match(T.useRoom(s,15,1),/costs/);
  assert.equal(s.time,0);
  p.cash=35;
  T.useRoom(s,15,1);
  T.useRoom(s,15,0);
  assert.deepEqual([p.cash,p.energy,p.intelligence,p.charisma,T.clock(s).hour],[10,44,29,26,9]);
});

test('a punch hurts trust and leads to a timed sentence, then release at the station',()=>{
  const s=dressedTown(),p=s.player,a=s.people[0];
  assert.equal(T.punch(s,a),false);
  Object.assign(a,{x:p.x+10,y:p.y});
  T.befriend(s,a);
  assert.ok(T.punch(s,a));
  assert.equal(T.punch(s,a),false);
  assert.equal(T.friendship(s,a),0);
  assert.ok(a.social.hurt);
  assert.ok(s.officer);
  for(let i=0;i<800&&!p.jailed;i++)T.step(s);
  assert.equal(p.health,75);
  assert.equal(p.jailed,true);
  assert.equal(T.doorAt(p),T.station);
  const time=s.time;
  T.step(s);
  assert.equal(s.time,time);
  assert.ok(T.serveSentence(s));
  assert.equal(s.time-time,T.ticksPerDay/4);
  assert.equal(T.serveSentence(s),false);
  assert.match(T.useRoom(s,T.station,0),/Arrests: 1/);
});

test('quotes vary by run, stay fixed between sessions and survive time jumps',()=>{
  const s=T.create(63),other=T.create(42);
  const company=T.companies[0],opening=T.quote(s,company);
  assert.notDeepEqual(T.quote(other,company).history,opening.history);
  assert.deepEqual(T.quote(structuredClone(s),company),opening);
  s.time=9*T.ticksPerDay/24;
  const close=T.quote(s,company);
  const fund=T.bankStatement(s).price;
  s.time=T.ticksPerDay-1;
  assert.deepEqual(T.quote(s,company),close);
  assert.equal(T.bankStatement(s).price,fund);
  s.time=30*T.ticksPerDay;
  const jumped=T.create(63);
  jumped.time=s.time;
  assert.deepEqual(T.quote(s,company),T.quote(jumped,company));
  s.time=0;
  assert.deepEqual(T.quote(s,company),opening);
});

test('sales convert open gains into checking without double counting profits',()=>{
  const s=T.create(77),p=s.player,c=T.companies[1];
  p.accountOpen=true;
  p.checking=200;
  const trade=(side,n)=>T.trade(s,c.symbol,side,n,T.quote(s,c).price);
  trade('buy',3);
  T.useRoom(s,9,2);
  s.time=T.ticksPerDay;
  trade('buy',2);
  s.time=7*T.ticksPerDay;
  const before=T.bankStatement(s);
  trade('sell',2);
  const midway=T.bankStatement(s);
  assert.equal(midway.netWorth,before.netWorth);
  assert.equal(Math.round(100*(midway.realized+midway.unrealized)),Math.round(100*before.unrealized));
  trade('sell',3);
  T.useRoom(s,9,3);
  const end=T.bankStatement(s);
  assert.equal(end.unrealized,0);
  assert.equal(end.realized,before.unrealized);
  assert.equal(end.netWorth,before.netWorth);
  assert.equal(end.checking,Number((200+end.realized).toFixed(2)));
});

test('the simulated market has positive long-run growth and still allows losses',()=>{
  let total=0,losses=0;
  for(let seed=0;seed<128;seed++){
    const s=T.create(seed);
    s.time=7*T.ticksPerDay;
    const gain=T.bankStatement(s).price-25;
    total+=gain;
    if(gain<0)losses++;
  }
  assert.ok(total>0&&losses>0);
});

test('the full shelter accepts boarding, including the edges away from the sign',()=>{
  for(const stop of T.busStops){
    for(const dx of [-stop.width,0,stop.width])for(const dy of [-4,stop.height]){
      const s=T.create();
      Object.assign(s.player,{x:stop.x+dx,y:stop.y+dy});
      assert.equal(T.busStopAt(s.player),stop);
      assert.ok(T.ride(s,stop,T.busDestinations[0]));
    }
    assert.equal(T.busStopAt({x:stop.x,y:stop.y+stop.height+1}),undefined);
  }
});

test('nearby residents roll once per dance and friends join more often',t=>{
  const s=T.create(),a=s.people[0],b=s.people[1];
  Object.assign(a,{x:380,y:250,rest:200});
  Object.assign(b,{x:388,y:250,rest:200});
  s.player.friends={[b.id]:{level:1}};
  let roll=.4;
  t.mock.method(Math,'random',()=>roll);
  assert.ok(T.emote(s,'Dance'));
  for(let i=0;i<6;i++)T.step(s);
  assert.ok(s.player.emote.seen.includes(a.id));
  assert.equal(b.emote?.name,'Dance');
  assert.equal(a.emote?.name,'Clap');
  roll=0;
  while(s.tick<100){
    T.step(s);
    assert.notEqual(a.emote?.name,'Dance');
  }
  assert.equal(a.emote,undefined);
  assert.equal(b.emote,undefined);
  assert.equal(s.player.emote,undefined);
});

test('residents cannot see a dance through the bar',t=>{
  const s=T.create(),a=s.people[0];
  Object.assign(s.player,{x:230,y:310});
  Object.assign(a,{x:315,y:310,rest:200});
  t.mock.method(Math,'random',()=>0);
  T.emote(s,'Dance');
  for(let i=0;i<8;i++)T.step(s);
  assert.ok(Math.hypot(a.x-s.player.x,a.y-s.player.y)<100);
  assert.ok(!s.player.emote.seen.includes(a.id));
  assert.equal(a.emote,undefined);
});

test('fart reactions favor friends, scatter runners and expire after three seconds',()=>{
  const s=T.create();
  s.player.bag.snacks=1;
  assert.ok(T.eat(s));
  s.realMs=1000;
  const [runner,friend,close,faint]=T.streetResidents(s);
  Object.assign(runner,{x:402,y:245});
  Object.assign(close,{x:420,y:250});
  Object.assign(faint,{x:340,y:250});
  s.player.friends={[friend.id]:{level:2},[close.id]:{level:3}};
  const rolls=[.65,.65,.93,.15];
  assert.ok(T.fart(s,()=>rolls.shift()));
  const cloud=T.fartCloud(s);
  assert.equal(cloud.reactions.get(runner),'flee');
  assert.equal(cloud.reactions.get(friend),'love');
  assert.equal(cloud.reactions.get(close),'love');
  assert.equal(cloud.reactions.get(faint),'faint');
  const before=faint.x;
  T.step(s);
  assert.notEqual(runner.x,402);
  assert.equal(faint.x,before);
  assert.equal(T.fartCloud(JSON.parse(JSON.stringify(s))),null);
  s.realMs=3999;
  assert.equal(T.fart(s),false);
  s.realMs=4000;
  assert.equal(T.fartCloud(s),null);
  assert.equal(T.fart(s),false);
  s.realMs=1000+T.fartCooldown;
  assert.ok(T.fart(s,()=>.99,{[runner.id]:'love'}));
  assert.equal(T.fartCloud(s).reactions.get(runner),'love');
});

test('before eating or at empty fullness, the action only triggers a belly rub',()=>{
  const s=T.create();
  s.realMs=0;
  s.player.bag.drink=1;
  assert.ok(T.eat(s,'drink'));
  assert.ok(T.fart(s,()=>assert.fail('no reactions while hungry')));
  assert.equal(T.fartCloud(s),null);
  assert.ok(T.bellyRub(s));
  assert.equal(T.fart(s),false);
  s.realMs=1400;
  assert.equal(T.bellyRub(s),0);
  s.player.bag.snacks=1;
  assert.ok(T.eat(s));
  assert.ok(T.fart(s));
  assert.ok(T.fartCloud(s));
  s.realMs+=3000;
  s.time+=s.player.foodReserve;
  assert.ok(T.fart(s));
  assert.ok(T.bellyRub(s));
  assert.equal(T.fartCloud(s),null);
});

test('traffic yields, honks after a short delay, then drives on once the lane clears',()=>{
  const s=T.create(),car=T.traffic(s)[0],p=s.player;
  const x=car.x;
  Object.assign(p,{x:x+42,y:T.avenue(x)+10});
  for(let i=0;i<8;i++)assert.equal(T.stepTraffic(s),0);
  assert.ok(T.stepTraffic(s)>.7);
  assert.ok(car.blocked);
  assert.equal(car.x,x);
  for(let i=0;i<40;i++)assert.equal(T.stepTraffic(s),0);
  p.y+=22;
  T.stepTraffic(s);
  assert.ok(car.x>x);
  assert.ok(!car.blocked);
});

test('street collisions stop boosted players at cars and pedestrians and separate residents',()=>{
  const s=T.create(),car=T.traffic(s)[0],p=s.player;
  Object.assign(p,{x:car.x+40,y:T.avenue(car.x)+10,speedMultiplier:8});
  T.walk(s,{x:p.x-24,y:p.y},24);
  assert.ok(p.x>=car.x+T.carHalfWidth+6);
  p.y+=40;
  const [a,b]=s.people;
  for(const person of [a,b])Object.assign(person,{x:p.x+16,y:p.y});
  T.walk(s,{x:p.x+24,y:p.y},24);
  assert.ok(a.x-p.x>=14);
  T.stepTraffic(s);
  assert.ok(Math.hypot(a.x-b.x,(a.y-b.y)*1.4)>=14);
  s.visitors=[{remote:true,x:p.x-16,y:p.y}];
  T.walk(s,{x:p.x-24,y:p.y},24);
  assert.ok(p.x-s.visitors[0].x>=14);
});

test('punched residents stay down for a random one to three seconds before reacting',()=>{
  for(const [roll,ticks] of [[0,20],[.5,40],[.999,60]]){
    const s=T.create(),a=s.people[0],p=s.player;
    Object.assign(a,{x:p.x+16,y:p.y});
    assert.ok(T.punch(s,a,()=>roll));
    assert.equal(a.wakeAt,ticks);
    for(let i=1;i<ticks;i++)T.step(s);
    assert.equal(a.x,p.x+16);
    assert.equal(p.health,80);
    assert.equal(T.punch(s,a),false);
    T.step(s);
    assert.equal(p.health,75);
  }
});

test('all eight emotes get a visible, friendship-sensitive response that expires',t=>{
  const responses={
    Wave:['Wave','Shrug'],Dance:['Dance','Clap'],Laugh:['Laugh','Shrug'],Heart:['Heart','Wave'],
    Cheer:['Cheer','Clap'],Shrug:['Laugh','Shrug'],Clap:['Dance','Clap'],Cry:['Heart','Cry']
  };
  t.mock.method(Math,'random',()=>.6);
  for(const name of T.emotes){
    const s=T.create(),[friend,stranger]=s.people;
    Object.assign(friend,{x:344,y:245});
    Object.assign(stranger,{x:409,y:245});
    s.player.friends={[friend.id]:{level:3}};
    T.emote(s,name);
    const end=s.player.emote.end;
    for(let i=0;i<12;i++)T.step(s);
    assert.deepEqual([friend.emote.name,stranger.emote.name],responses[name]);
    assert.ok(friend.emote.start<stranger.emote.start);
    while(s.tick<end)T.step(s);
    assert.ok(!friend.emote&&!stranger.emote);
  }
});

test('cars nudge stationary players and residents out of either lane without passing through them',()=>{
  for(const index of [0,1])for(const player of [false,true]){
    const s=T.create(),car=T.traffic(s)[index],x=car.x,d=car.direction;
    const a=player?s.player:s.people[0];
    Object.assign(a,{x:x+42*d,y:T.avenue(x)+10*d});
    const start=a.y;
    for(let i=0;i<150;i++){
      const before={x:a.x,y:a.y};
      T.stepTraffic(s);
      assert.ok(Math.hypot(a.x-before.x,a.y-before.y)<2);
      assert.ok(Math.abs(car.x-a.x)>=36||Math.abs(a.y-T.avenue(car.x)-10*d)>=11);
    }
    assert.ok((car.x-a.x)*d>36);
    assert.ok((a.y-start)*d>=10&&Math.abs(a.y-start)<20);
  }
});

test('a blocked step interrupts only the person bumped, then their shift resumes',()=>{
  const s=T.create(),a=s.people[1],p=s.player;
  s.time=T.ticksPerDay/24;
  T.traffic(s);
  Object.assign(p,{x:353,y:250});
  Object.assign(a,{x:368,y:250});
  T.walk(s,{x:356,y:250},3);
  assert.equal(T.speaking(s).line,'Watch where you’re going!');
  assert.equal(T.recent(s,a),'bump');
  assert.equal(T.recent(s,s.people[0]),null);
  const x=a.x;
  T.step(s);
  assert.equal(a.x,x);
  p.x=520;
  for(let i=0;i<350;i++)T.step(s);
  assert.equal(T.speaking(s),null);
  assert.equal(a.plan,'work');
  assert.equal(a.target,0);
  assert.ok(a.shiftEnd);
  assert.equal(T.recent(s,a),'bump');
});

test('one crowd speaker, local memories, police fainting, recovery and cooldown',()=>{
  const s=T.create(),p=s.player;
  s.realMs=50;
  s.officer={x:p.x+10,y:p.y,until:60000,route:[]};
  p.hasEaten=true;
  const energy=p.energy;
  Object.assign(s.people[0],{x:p.x+30,y:p.y});
  assert.ok(T.fart(s,()=>.99));
  assert.equal(p.energy,energy-2);
  assert.equal(T.fartCloud(s).reactions.get(s.officer),'faint');
  assert.equal(T.speaking(s).id,1);
  assert.equal(T.recent(s,s.people[0]),'flee');
  assert.equal(T.recent(s,s.people[5]),null);
  T.step(s);
  assert.ok(!p.jailed);
  s.realMs+=3000;
  assert.equal(T.fart(s),false);
  assert.equal(T.fartWait(s),9000);
  T.step(s);
  assert.ok(s.officer.escorting);
  assert.ok(!p.jailed);
  for(let i=0;i<500&&!p.jailed;i++)T.step(s);
  assert.ok(p.jailed);
});

test('an officer entering an existing cloud drops before making an arrest',()=>{
  const s=T.create(),p=s.player;
  p.hasEaten=true;
  s.officer={x:p.x+T.fartRadius+1,y:p.y,until:60000,route:[]};
  T.fart(s);
  T.step(s);
  assert.equal(T.fartCloud(s).reactions.get(s.officer),'faint');
  const x=s.officer.x;
  T.step(s);
  assert.equal(s.officer.x,x);
});

test('a daily agenda can change errands but cannot replace a shift',()=>{
  const s=T.create();
  s.agenda={day:1,ids:[14,3,2,11,13,0]};
  assert.ok(T.validPlan(s.agenda.ids));
  assert.ok(!T.validPlan([16,3,2,11,13,0]));
  s.time=4*T.ticksPerDay/24;
  for(let i=0;i<1100;i++)T.step(s);
  for(const a of s.people.slice(0,5)){
    assert.equal(a.plan,'work');
    assert.ok(a.shiftEnd,a.name);
  }
  s.time=6*T.ticksPerDay/24;
  T.step(s);
  assert.equal(s.people[0].shifts,1);
  assert.equal(s.people[0].target,14);
  assert.equal(s.people[5].plan,'work');
});

test('only a nearby available listener waits, asks once, and moves on',()=>{
  const s=T.create(),a=s.people[0],p=s.player;
  Object.assign(p,{x:350,y:250});
  Object.assign(a,{x:366,y:250});
  const tick=()=>{T.step(s);T.attend(s,T.listener(s));};
  assert.equal(T.listener(s),a);
  assert.equal(T.attend(s,a),a);
  for(let i=0;i<199;i++)tick();
  assert.equal(a.x,366);
  assert.equal(T.speaking(s),null);
  tick();
  assert.equal(T.speaking(s).id,a.id);
  for(let i=0;i<50;i++)tick();
  assert.ok(a.x<366);
  assert.equal(T.speaking(s),null);
  a.plan='work';
  assert.ok(!T.attend(s,a));
  p.x=500;
  assert.equal(T.listener(s),undefined);
});

test('speaking prevents the silent stare prompt and a shift interrupts waiting',()=>{
  const s=T.create(),a=s.people[0];
  Object.assign(s.player,{x:350,y:250});
  Object.assign(a,{x:366,y:250});
  T.attend(s,a,true);
  for(let i=0;i<40;i++){T.step(s);T.attend(s,a);}
  assert.equal(a.x,366);
  assert.equal(T.speaking(s),null);
  s.time=T.ticksPerDay/24;
  T.step(s);
  assert.equal(a.plan,'work');
  assert.ok(a.x<366);
});

test('a passerby cannot take over while the original speaker is still within reach',()=>{
  const s=T.create(),[first,second]=s.people;
  Object.assign(first,{x:s.player.x-18,y:s.player.y});
  T.attend(s,first);
  assert.equal(T.listener(s),first);
  first.x-=2;
  assert.equal(T.listener(s),second);
});

test('walking into another person gives steady contact without crossing or snapping back',()=>{
  const s=T.create(),p=s.player,a=s.people[0];
  Object.assign(p,{x:260,y:240});
  Object.assign(a,{x:274,y:240});
  T.traffic(s);
  for(let i=0;i<15;i++){
    const x=p.x;
    T.walk(s,{x:x+3,y:p.y},3);
    T.stepTraffic(s);
    assert.ok(a.x-p.x>=14);
    assert.ok(p.x>x&&p.x-x<1);
  }
});

test('the jail bribe takes ten percent from wallet then bank balances',()=>{
  const s=T.create(),p=s.player;
  Object.assign(p,{jailed:true,cash:5,checking:45,savings:150,arrests:2});
  assert.equal(T.bribePrice(s),20);
  assert.equal(T.bribe(s),true);
  assert.equal(p.cash,0);
  assert.equal(p.checking,30);
  assert.equal(p.arrests,2);
  assert.equal(p.jailed,false);
  assert.equal(T.bribePrice(s),18);
  assert.equal(T.bribe(s),false);
});

test('morning visitors move on and employees leave the sidewalk during shifts',()=>{
  const s=T.create();
  T.traffic(s);
  const alia=s.people[2];
  for(let i=0;i<400;i++)T.step(s);
  assert.notEqual(alia.target,alia.home);
  s.time=2*T.ticksPerDay/24;
  for(let i=0;i<1200;i++)T.step(s);
  assert.ok(alia.shiftEnd>s.time);
  assert.ok(!T.streetResidents(s).includes(alia));
  s.time=6*T.ticksPerDay/24;
  T.step(s);
  assert.ok(T.streetResidents(s).includes(alia));
});

test('residents choose free benches away from Main Street and leave for work',()=>{
  const s=T.create();
  T.traffic(s);
  s.time=T.ticksPerDay/24;
  Object.assign(s.player,{x:675,y:-101,seated:true});
  const alia=s.people[2],luke=s.people[4];
  for(let i=0;i<1400;i++)T.step(s);
  assert.ok(alia.seated&&luke.seated);
  assert.notEqual(alia.x,675);
  assert.ok(alia.y<0&&luke.x<0);
  assert.notEqual(alia.bench,luke.bench);
  s.time=2*T.ticksPerDay/24;
  T.step(s);
  assert.equal(alia.plan,'work');
  assert.equal(alia.seated,false);
  assert.equal(luke.seated,true);
});

test('street sleep keeps traffic moving without double charging time or spamming witnesses',()=>{
  const s=T.create(),scene={};
  Object.assign(s.player,{x:145,y:T.avenue(145)});
  const car=T.traffic(s)[0],start=car.x;
  T.stepOutdoorSleep(s,scene,()=>false);
  assert.equal(T.speaking(s),null);
  T.stepOutdoorSleep(s,scene,()=>true);
  const speaker=T.speaking(s);
  assert.equal(T.recent(s,s.people[speaker.id]),'roadNap');
  for(let i=0;i<100;i++)T.stepOutdoorSleep(s,scene,()=>true);
  assert.equal(T.speaking(s),null);
  assert.notEqual(car.x,start);
  assert.equal(s.time,0);
  assert.equal(s.tick,102);
});

test('outdoor sleep preserves nearby walkers across a change to the night roster',()=>{
  const s=T.create();
  s.time=10*T.ticksPerDay/24;
  s.player.energy=10;
  const before=T.streetResidents(s).map(a=>[a,a.x,a.y]);
  T.sleep(s);
  assert.equal(T.clock(s).hour,2);
  for(const [a,x,y] of before){
    assert.equal(a.x,x);
    assert.equal(a.y,y);
    assert.ok(T.streetResidents(s).includes(a));
  }
});

test('ground props stop fast movement, allow sliding and route around both ends',()=>{
  const s=T.create(),p=s.player;
  const box=[350,230,365,250];
  T.setScenery([box]);
  try{
    Object.assign(p,{x:340,y:240});
    T.walk(s,{x:380,y:240},50);
    assert.ok(p.x<350);
    T.walk(s,{x:355,y:245},20);
    assert.equal(p.y,245);
    assert.ok(p.x<350);
    const route=T.destination(p,{x:380,y:240});
    assert.ok(route.length>1);
    for(const goal of route)T.walk(s,goal,100);
    assert.deepEqual([p.x,p.y],[380,240]);
    assert.ok(T.destination(p,{x:360,y:240}).at(-1).x>365);
  }finally{T.setScenery([]);}
});

test('side streets have moving cars and walkers outside the saved roster',()=>{
  const s=T.create(),count=s.people.length;
  const cars=T.traffic(s).filter(car=>car.route),walkers=T.walkers(s);
  assert.equal(cars.length,T.sideRoads.length);
  assert.ok(new Set(walkers.map(a=>a.route)).size>=T.sideRoads.length);
  for(const {route} of cars){
    const a=route.points[0],b=route.points.at(-1);
    assert.ok((a.x===b.x&&a.y===b.y)||(a.x<T.bounds.left&&b.y<T.bounds.top));
  }
  for(let i=0;i<80;i++)T.stepTraffic(s);
  for(const a of [...cars,...walkers])assert.ok(Math.hypot(a.x-a.prevX,a.y-a.prevY)>0);
  assert.equal(s.people.length,count);
  assert.ok(!JSON.stringify(s).includes('"travel"'));
});

test('Online residents and sidewalk walkers match local and visiting dancers, then resume',()=>{
  const s=T.create(),resident=s.people[0],walker=T.walkers(s)[0];
  s.online=true;
  Object.assign(resident,{x:390,y:245});
  assert.ok(T.emote(s,'Dance'));
  T.step(s);
  assert.equal(resident.emote.name,'Dance');
  assert.equal(resident.emote.start,s.player.emote.start);
  delete s.player.emote;
  const travel=walker.travel;
  s.visitors=[resident,walker].map(a=>({x:a.x+15,y:a.y,remote:true,emote:{name:'Dance',start:s.tick,end:Infinity}}));
  T.step(s);
  T.stepTraffic(s);
  for(const a of [resident,walker]){
    assert.equal(a.emote.name,'Dance');
    assert.equal(a.emote.start,s.visitors[0].emote.start);
  }
  assert.equal(walker.travel,travel);
  s.visitors=[];
  T.step(s);
  T.stepTraffic(s);
  assert.ok(!resident.emote&&!walker.emote);
  assert.ok(walker.travel>travel);
});

test('street gestures respect friendship, reach, police reports and cooldowns',()=>{
  for(const kind of ['Push','Hug','Smooch']){
    const s=T.create(),a=s.people[0];
    Object.assign(a,{x:s.player.x+16,y:s.player.y});
    const before=a.x;
    assert.ok(T.contact(s,a,kind,()=>0));
    assert.equal(T.gesture(s.player,s.tick).kind,kind);
    assert.ok(s.officer);
    if(kind==='Push')assert.ok(a.x>before);
    assert.equal(T.contact(s,a,kind),false);
    s.tick+=40;s.officer=null;
    s.player.friends={[a.id]:{level:2}};
    a.x=before;
    assert.ok(T.contact(s,a,kind,()=>0));
    assert.ok(!s.officer);
    s.tick+=40;
    a.x+=120;
    assert.equal(T.contact(s,a,kind),false);
  }
});

test('every routed car brakes, honks once and eases a player toward the shoulder',()=>{
  for(const [i,vehicle] of T.traffic(T.create()).entries()){
    if(!vehicle.route)continue;
    const s=T.create(),car=T.traffic(s)[i],p=s.player;
    const c=Math.cos(car.angle),d=Math.sin(car.angle),start=car.travel;
    const x=car.x+42*c,y=car.y+42*d;
    Object.assign(p,{x,y});
    for(let tick=1;tick<=100;tick++){
      const before={x:p.x,y:p.y};
      const volume=T.stepTraffic(s);
      if(tick===9)assert.ok(volume>.7);
      else assert.equal(volume,0);
      if(tick<14)assert.equal(car.travel,start);
      assert.ok(Math.hypot(p.x-before.x,p.y-before.y)<2);
    }
    assert.ok((p.y-y)*c-(p.x-x)*d>9);
    assert.ok(car.travel>start+70);
  }
});

test('legacy saves keep their remaining food and last meal when drain is halved',()=>{
  for(const online of [false,true]){
    const s=T.create(),p=s.player;
    delete p.foodCapacity;
    p.foodReserve=.65*T.ticksPerDay;
    s.time=T.ticksPerDay/2;
    if(online)T.joinWorld(s,1440000,12,true);
    else T.upgradeFood(s);
    T.upgradeFood(s);
    assert.equal(T.foodPercent(s),15);
    assert.equal(T.hoursSinceFood(s),12);
    assert.equal(T.foodMinutes(s),432);
    s.time+=T.ticksPerDay/4;
    assert.equal(T.foodPercent(s),2.5);
  }
});

test('rested renters sleep until dawn or an earlier alarm without losing energy',()=>{
  for(const [hour,alarm,wake] of [[22,null,6],[1,null,6],[23,240,4],[2,480,6]]){
    const s=T.create(),p=s.player;
    s.time=(hour+16)%24*T.ticksPerDay/24;
    Object.assign(p,{energy:99,lease:{room:0,until:T.ticksPerMonth},alarm});
    assert.match(T.useRoom(s,5,T.leaseActions.sleep),/You slept/);
    assert.equal(T.clock(s).hour,wake);
    assert.equal(p.energy,99);
  }
});

test('sidewalk walkers resist walking through, take a shove and return without snapping',()=>{
  const s=T.create(),p=s.player,a=T.walkers(s)[0];
  T.traffic(s);
  Object.assign(p,{x:a.x-14,y:a.y});
  const start=a.x;
  T.walk(s,{x:a.x+25,y:a.y},4);
  assert.ok(a.x>start&&a.x-p.x>=13.99);
  assert.equal(T.passerby(s),a);
  assert.ok(T.contact(s,a,'Push',()=>1));
  const displaced=a.x;
  assert.ok(displaced>start+5);
  T.stepTraffic(s);
  assert.equal(a.x,displaced);
  s.tick+=31;
  T.stepTraffic(s);
  assert.ok(Math.abs(a.x-displaced)<=.751);
  Object.assign(p,{x:a.x-14,y:a.y});
  assert.ok(T.punch(s,a,()=>0));
  const down=a.x;
  T.stepTraffic(s);
  assert.equal(a.x,down);
});
