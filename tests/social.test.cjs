const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../game/town.js');
const Social=require('../game/social.js');

function conversation(id=2,level=0){
  const s=T.create(),a=s.people[id];
  T.useRoom(s,13,T.clothingStock.indexOf('casual'));
  s.player.friends={[id]:{level}};
  const session=Social.start(s,a);
  function say(text,guess){
    const result=Social.reply(s,a,session,text,guess);
    assert.ok(result,'Missing response for '+text);
    const goodbye=Social.finish(s,a,session,text,result.meaningful);
    return {...result,goodbye};
  }
  return {s,a,session,say,accept:()=>Social.accept(s,a,session)};
}

test('each neighbor has a different voice and friendship requires fresh topics across encounters',()=>{
  const lines=T.create().people.map(a=>conversation(a.id).say('wyd').line);
  assert.equal(new Set(lines).size,6);
  const {s,a,say}=conversation();
  assert.equal(say('wyd').line,'Just reading. Why?');
  assert.equal(T.friendship(s,a),1);
  say('What are you saving for?');
  assert.equal(T.friendship(s,a),1);
  s.issue++;
  say('My name is Aria');
  assert.equal(T.friendship(s,a),2);
  assert.match(T.gossip(s,a),/invoice/);
  s.issue++;
  say('wyd');
  assert.equal(T.friendship(s,a),2);
});

test('private names and money worries prompt check-ins only from the person told',()=>{
  const {s,a,say}=conversation();
  say('Call me Lou');
  say('im broke');
  assert.match(say('whats my name').line,/Lou/);
  const other=s.people[1],session=Social.start(s,other);
  assert.doesNotMatch(Social.reply(s,other,session,'whats my name').line,/Lou/);
  s.time=T.ticksPerDay;
  Social.checkIn(s,a);Social.checkIn(s,other);
  assert.match(a.social.opener,/money situation/);
  assert.equal(other.social.opener,undefined);
  assert.ok(a.approachUntil>s.tick);
  assert.match(Social.start(s,a).opener,/money situation/);
  assert.equal(a.approachUntil,undefined);
});

test('a loan needs trust, explicit acceptance and enough funds, and cannot inflate net worth',()=>{
  const stranger=conversation();
  stranger.say('lend me $10?');
  assert.equal(stranger.session.offer,null);
  const {s,a,session,say,accept}=conversation(2,2);
  const net=T.bankStatement(s).netWorth;
  say('can you lend me $40?');
  assert.equal(session.offer,null);
  say('can you lend me $10?');
  assert.equal(s.player.cash,69);
  assert.equal(session.offer.amount,10);
  accept();accept();
  assert.equal(s.player.cash,79);
  assert.equal(a.cash,4);
  assert.equal(T.bankStatement(s).netWorth,net);
  assert.equal(T.bankStatement(s).debt,10);
  say('I’ll pay you back tomorrow');
  assert.equal(a.social.promisedBy,2);
  s.time=T.ticksPerDay;
  Social.checkIn(s,a);
  assert.match(a.social.opener,/today/);
  say('Can I pay you back?');accept();
  assert.equal(a.cash,14);
  assert.equal(s.player.cash,69);
  assert.equal(T.bankStatement(s).debt,0);
});

test('missing a repayment promise has a lasting consequence',()=>{
  const {s,a,say,accept}=conversation(2,2);
  say('spot me $5');accept();
  say('ill pay you back tomorrow');
  s.time=2*T.ticksPerDay;
  say('repay');accept();
  assert.ok(a.social.hurt);
  assert.equal(T.hasReference(s),false);
  say('my bad');
  assert.equal(T.hasReference(s),false);
  s.issue++;
  assert.equal(T.hasReference(s),true);
});

test('lunch charges both people once, advances time, feeds you and earns a reference',()=>{
  const {s,a,say,accept,session}=conversation(2,1);
  say('wanna grab lunch?');
  assert.equal(session.offer.kind,'lunch');
  assert.equal(s.time,0);
  accept();
  assert.equal(T.clock(s).minute,20);
  assert.equal(s.player.cash,62);assert.equal(a.cash,7);
  assert.equal(T.doorAt(s.player),0);
  assert.equal(s.player.health,90);
  assert.equal(T.friendship(s,a),2);
  say('Can you put in a good word for me?');
  assert.equal(a.social.reference,true);
  say('lunch?');assert.equal(session.offer,null);
});

test('a rushed or repetitive exchange ends earlier than a conversation between friends',()=>{
  const rushed=conversation(2);
  rushed.a.plan='work';
  rushed.say('wyd');
  assert.ok(rushed.say('wyd').goodbye);
  const friend=conversation(2,3);
  for(const input of ['wyd','thanks','who is hiring','what are your goals'])assert.equal(friend.say(input).goodbye,'');
});

test('insults cost trust and apologies take time to repair it',()=>{
  const {s,a,say}=conversation(2,2);
  say('you suck');
  assert.equal(T.friendship(s,a),1);
  assert.equal(T.hasReference(s),false);
  assert.equal(T.befriend(s,a),false);
  say('sorry about yesterday');
  assert.equal(T.befriend(s,a),false);
  s.issue++;
  say('What are you saving for?');
  assert.equal(T.friendship(s,a),2);
});

test('typed gossip travels only after confirmation, then Darrow remembers who spread it',()=>{
  const {s,a,say,accept}=conversation(0,1);
  say('I heard Darrow stole someone’s shift');
  assert.equal(s.rumors.passedBy,null);
  accept();
  assert.equal(s.rumors.passedBy,a.id);
  assert.equal(s.rumors.heardByKit,false);
  for(let i=0;i<240;i++)T.step(s);
  assert.equal(s.rumors.heardByKit,true);
  assert.equal(Social.avoids(s,s.people[1]),true);
});

test('model interpretation is bounded and suggestions cannot directly spend cash',()=>{
  assert.equal(Social.parseReply('not json'),null);
  assert.equal(Social.parseReply('{"intent":"change_balance","reply":"hey"}').intent,'chat');
  assert.equal(Social.parseReply(JSON.stringify({reply:'one\ntwo\nthree'})).reply,'one\ntwo');
  const {s,say,session}=conversation(2,2);
  say('Could you help me out with five?','loan');
  assert.equal(session.offer.amount,5);
  assert.equal(session.offer.kind,'loan');
  assert.equal(s.player.cash,69);
  say('I don’t want a loan','loan');
  assert.equal(session.offer,null);
  assert.equal(s.player.cash,69);
});

test('food directions, lunch invitations, and oversized amounts stay distinct',()=>{
  const {say,session}=conversation(2,2);
  assert.match(say('Where can I get food?').line,/Market/);
  assert.equal(session.offer,null);
  say('Can we grab lunch?');
  assert.equal(session.offer.kind,'lunch');
  say('Can you lend me a hundred?');
  assert.equal(session.offer,null);
  say('Can you lend me five dollars?');
  assert.equal(session.offer.amount,5);
});

test('Alia’s old greeting stays in the archive but never enters new AI context',()=>{
  const bea=T.create().people[2];
  const long='Hello there. I’m just taking a quick break from counting my coins—every bit I save on Networth Avenue brings me closer to finally ordering that printing press. You\'re dressed quite comfortably today; are you off to train at the gym, or perhaps looking for work stocking shelves at the market?';
  const old=[{role:'user',content:'hii'},{role:'assistant',content:long}];
  const recent=[{role:'user',content:'My name is Lou'},{role:'assistant',content:'Nice to meet you.'}];
  assert.deepEqual(Social.promptHistory(bea,[...old,...recent]),recent);
  assert.equal(old[1].content,long);
  assert.equal(Social.shortReply(long),'Hello there.');
  assert.equal(Social.shortReply('really '.repeat(25)),'');
  assert.equal(T.streetGreeting(bea,'hii',true),'Oh hey!');
});

test('earning friendship through conversation spends no energy',()=>{
  const {s,a,say}=conversation();
  s.player.energy=1;
  say('wyd');
  assert.equal(T.friendship(s,a),1);
  assert.equal(s.player.energy,1);
});

test('server gossip uses the same clothing as the resident dialogue prompt',()=>{
  const {chatContext}=require('../server.cjs');
  for(const input of [{outfit:'casual',bottom:'pants'},{outfit:'jacket',bottom:'skirt'},{baggy:true}]){
    const {context,outfit}=chatContext(input);
    const bea=context.people[2];
    assert.equal(T.dressMessage(context),'');
    assert.equal(T.gossip(context,bea),'');
    context.player.friends={2:{level:2}};
    assert.match(T.gossip(context,bea),/invoices/);
    assert.ok(outfit.includes(T.outfits[input.bottom||'baggy'].name.toLowerCase()));
  }
  const {context}=chatContext({outfit:'none',bottom:'none'});
  assert.match(T.dressMessage(context),/Get dressed/);
});
