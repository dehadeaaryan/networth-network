const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../game/town.js');
test('a bus stop lead pays once, and expires next period',()=>{
  const s=T.create();T.step(s);T.interact(s);assert.equal(s.player.knows,s.issue);
  s.player.x=T.places[0].x;s.player.y=T.places[0].y;T.interact(s);T.interact(s);assert.equal(s.player.cash,36);
  while(s.tick<301)T.step(s);
  T.interact(s);assert.equal(s.player.cash,36);
});
test('residents independently learn, claim jobs, and keep the feed bounded',()=>{
  const s=T.create();for(let i=0;i<9000;i++)T.step(s);
  assert.ok(s.people.some(a=>a.shifts>0));assert.ok(s.log.length<=5);
  assert.ok(s.people.every(a=>Number.isFinite(a.x)&&Number.isFinite(a.y)));
});
test('plans cannot claim unseen jobs',()=>{
  const s=T.create();T.step(s);assert.equal(T.decide(s,s.people[0],'work'),false);
});
