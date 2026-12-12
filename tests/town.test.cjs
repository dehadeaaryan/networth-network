const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../game/town.js');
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
  T.useRoom(s,0,3);assert.equal(p.rank,0);
  T.useRoom(s,3,2);assert.equal(p.cash,4);assert.equal(p.baggy,true);
  T.finishDinerInterview(s,false);
  assert.equal(T.finishDinerInterview(s,true),false);
  T.beg(s,s.people[0]);assert.equal(p.cash,4);
  for(let i=0;i<300;i++)T.step(s);T.beg(s,s.people[0]);assert.equal(p.cash,6);
  for(let i=0;i<300;i++)T.step(s);T.finishDinerInterview(s,true);assert.equal(p.rank,1);
  T.useRoom(s,1,2);assert.equal(p.rank,1);
  assert.match(T.useRoom(s,0,3),/Open a free account/);
  T.useRoom(s,9,4);
  T.useRoom(s,0,3);T.useRoom(s,0,3);
  assert.equal(p.checking,135.20);
  T.useRoom(s,6,1);T.useRoom(s,6,1);assert.equal(p.intelligence,24);
  T.useRoom(s,1,2);assert.equal(p.rank,1);
  waitPeriod(s);T.useRoom(s,6,1);
  T.sleep(s);T.useRoom(s,6,1);assert.equal(p.intelligence,32);
  T.useRoom(s,1,2);assert.equal(p.rank,2);
  T.sleep(s);playUntilNextMorning(s);T.useRoom(s,1,3);
  playUntilNextMorning(s);T.useRoom(s,1,3);T.useRoom(s,1,4);
  assert.equal(p.rank,3);
  T.useRoom(s,1,5);T.useRoom(s,6,0);assert.equal(p.ordinance,false);
  const friend=s.people[2];
  assert.equal(T.gossip(s,friend),'');
  assert.equal(T.befriend(s,friend),true);assert.equal(T.befriend(s,friend),false);
  T.sleep(s);playUntilNextMorning(s);T.useRoom(s,1,3);T.befriend(s,friend);assert.match(T.gossip(s,friend),/ledger/);
  T.useRoom(s,6,0);assert.equal(p.ordinance,true);
  T.useRoom(s,1,6);assert.equal(p.rank,3);
  playUntilNextMorning(s);T.useRoom(s,1,3);T.useRoom(s,1,6);assert.equal(p.rank,4);
  T.useRoom(s,1,7);assert.equal(p.victory,true);assert.equal(p.ending,'ruler');
});
test('part-time work covers gradual strength training and unlocks deliveries',()=>{
  const s=T.create();T.step(s);
  const p=s.player;
  T.useRoom(s,3,1);assert.equal(p.cash,12);
  T.useRoom(s,2,0);T.useRoom(s,2,0);assert.equal(p.strength,25);
  T.useRoom(s,3,0);waitPeriod(s);
  T.useRoom(s,2,0);T.useRoom(s,3,0);waitPeriod(s);
  T.useRoom(s,2,0);waitPeriod(s);T.useRoom(s,2,0);
  assert.equal(p.strength,40);
  T.sleep(s);playUntilNextMorning(s);T.useRoom(s,3,1);assert.equal(p.cash,51.15);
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
  const s=T.create();T.step(s);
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
  const p=s.player;
  assert.equal(p.energy,50);assert.equal(p.health,80);
  p.energy=0;T.sleep(s);assert.equal(p.energy,50);
  assert.equal(T.clock(s).hour,16);
  T.useRoom(s,9,4);p.cash=100;p.checking=1000;
  T.useRoom(s,5,0);assert.equal(p.energy,50);assert.equal(p.checking,105);
  T.useRoom(s,5,T.leaseActions.sleep);assert.equal(p.energy,70);assert.equal(p.checking,105);
  T.useRoom(s,5,2);assert.equal(p.lease.room,0);assert.equal(p.checking,105);
  T.useRoom(s,5,T.leaseActions.cancel);assert.equal(p.lease,null);assert.equal(p.checking,988.94);
  s.time=T.ticksPerMonth-1;T.step(s);assert.equal(p.health,78);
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
  const s=T.create();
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
  T.useRoom(s,6,1);
  assert.equal(s.player.intelligence,104);
  s.player.strength=99;
  T.useRoom(s,2,0);
  assert.equal(s.player.strength,104);
});
test('a narrator event must match the current milestone and can only pay out once',()=>{
  const s=T.create();T.step(s);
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
  const s=T.create();T.step(s);
  T.useRoom(s,6,1);
  assert.deepEqual(T.clock(s),{day:1,hour:9,minute:0});
  const afterStudy=s.time;
  T.useRoom(s,6,1);
  assert.equal(s.time,afterStudy);
  T.useRoom(s,2,0);T.useRoom(s,2,1);T.useRoom(s,3,0);
  assert.deepEqual(T.clock(s),{day:1,hour:11,minute:15});
  s.player.energy=0;
  const beforeFailure=s.time;
  T.useRoom(s,7,0);
  assert.equal(s.time,beforeFailure);
});

test('diner pays California minimum wage and allows an evening shift through 11 PM',()=>{
  const s=T.create();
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
  const s=T.create();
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
  const s=T.create();T.step(s);
  const p=s.player;
  T.useRoom(s,9,2);assert.equal(p.fundShares,0);
  T.finishDinerInterview(s,true);
  T.useRoom(s,9,4);
  T.useRoom(s,0,3);
  T.useRoom(s,9,6);T.useRoom(s,9,0);T.useRoom(s,9,2);
  assert.equal(T.bankStatement(s).netWorth,79.6);
  assert.equal(p.savings,25);
  playUntilNextMorning(s);
  assert.equal(T.bankStatement(s).price,26.5);
  assert.equal(p.savings,25.03);
  T.useRoom(s,9,1);T.useRoom(s,9,3);
  assert.equal(p.cash,12);
  assert.equal(p.checking,69.13);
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
  s.time=p.lease.until-1;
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
  s.time=T.ticksPerDay*15/24;
  s.player.energy=10;
  s.player.alarm=180;
  assert.match(T.sleep(s),/alarm went off/);
  assert.deepEqual(T.clock(s),{day:2,hour:3,minute:0});
  assert.equal(s.player.energy,30);
});

test('Rosa’s offline interview leads through hiring to the bank objective',()=>{
  const s=T.create();T.step(s);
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
  const s=T.create();
  s.player.rank=3;
  assert.match(T.useRoom(s,6,2),/council/);
  s.player.evidence=true;s.player.hasWitness=true;
  T.useRoom(s,6,0);
  T.useRoom(s,6,2);
  assert.equal(s.player.ending,'whistleblower');
  assert.equal(T.objective(s).room,null);
});

test('Rosa records a kept promise or sends Kit when the player misses it',()=>{
  const s=T.create();T.finishDinerInterview(s,true);T.useRoom(s,9,4);
  assert.equal(T.reserveOpening(s),true);
  assert.equal(T.reserveOpening(s),false);
  s.time=s.player.shiftPromise.start;
  T.useRoom(s,0,3);
  assert.equal(s.player.shiftPromise.status,'kept');
  assert.equal(T.reserveOpening(s),true);
  s.time=s.player.shiftPromise.start+T.ticksPerDay/48;
  const kit=s.people.find(person=>person.name==='Kit');
  const shifts=kit.shifts;
  T.step(s);
  assert.equal(s.player.shiftPromise.status,'missed');
  assert.equal(kit.shifts,shifts+1);
  assert.match(T.useRoom(s,0,3),/Kit is covering/);
});
test('a friend’s reference replaces one required diner shift at The Corp',()=>{
  const s=T.create();T.step(s);
  Object.assign(s.player,{rank:1,shifts:1,intelligence:30,baggy:true});
  T.useRoom(s,1,2);assert.equal(s.player.rank,1);
  const resident=s.people[0];
  T.befriend(s,resident);waitPeriod(s);T.befriend(s,resident);
  T.useRoom(s,1,2);assert.equal(s.player.rank,2);
});
