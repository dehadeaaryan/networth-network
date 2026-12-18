'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const T=require('../game/town.js');
const {PGlite}=require('@electric-sql/pglite');
const {accounts}=require('../accounts.cjs');

test('operator-managed username login, credential checks, logout and persistent town epoch',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  const auth=await accounts(db,true);
  const req={headers:{}};
  let cookie;
  const res={setHeader(name,value){assert.equal(name,'Set-Cookie');cookie=value;}};
  const input={username:'Player_1',password:'only for this test'};
  const submit=(url,data=input)=>auth.submit({...req,url:'/api/'+url},res,data);
  assert.equal(await submit('register'),404);
  assert.equal(await submit('login',{email:'example@example.org',password:input.password}),400);
  assert.equal(await submit('login'),401);
  await auth.provision('Player_1',input.password);
  assert.equal(await submit('login'),200);
  assert.match(cookie,/^__Host-networth=.*HttpOnly.*SameSite=Strict.*Secure/);
  req.headers.cookie=cookie.split(';')[0];
  const {rows:[row]}=await db.query('SELECT * FROM players');
  assert.equal(row.username,'player_1');
  assert.ok(!JSON.stringify(row).includes(input.password));
  assert.equal((await auth.user(req)).id,row.id);
  assert.equal(row.approved,true);
  assert.equal((await auth.user(req)).email,undefined);
  await assert.rejects(auth.provision('player_1','changed password'),/already has/);
  assert.equal(await submit('logout'),200);
  assert.ok(!await auth.user(req));
  assert.equal(await submit('login',{...input,password:'incorrect password'}),401);
  assert.equal(await submit('login'),200);
  req.headers.cookie=cookie.split(';')[0];
  const restarted=await accounts(db,true);
  assert.equal(restarted.epoch,auth.epoch);
  assert.equal((await restarted.user(req)).id,row.id);
  await db.query("UPDATE sessions SET expires=now()-interval '1 minute'");
  assert.ok(!await auth.user(req));
});

test('online clock spends 32 minutes in daylight and 8 at night with no jumps',()=>{
  for(const [ms,day,hour,minute] of [[0,1,8,0],[1679999,1,21,59],[1680000,1,22,0],
    [1800000,2,0,0],[2159999,2,5,59],[2160000,2,6,0],[2400000,2,8,0]]){
    assert.deepEqual(T.clock({time:T.worldTime(ms)}),{day,hour,minute});
  }
  const a=T.create(),b=T.create();
  T.joinWorld(a,0,123);
  for(let i=0;i<500;i++)T.step(a);
  assert.equal(a.time,0);
  T.syncWorld(a,1700000);
  T.joinWorld(b,1700000,123);
  assert.equal(a.time,b.time);
  assert.deepEqual(T.quote(a,T.companies[0]),T.quote(b,T.companies[0]));
  assert.equal(T.waitForOpening(a,3),false);
  T.syncWorld(a,0);
  assert.equal(a.time,b.time);
});

test('rest takes real time, a nap is limited to once daily and full sleep resets fatigue',()=>{
  const s=T.create(),p=s.player;
  T.joinWorld(s,0,17);
  p.energy=9;
  T.sleep(s);
  T.syncWorld(s,5999);
  assert.equal(p.energy,9);
  T.syncWorld(s,6000);
  assert.equal(p.energy,49);
  assert.equal(p.health,77);
  assert.equal(T.canSleep(s),false);
  T.syncWorld(s,1680000);
  p.foodEnergy=30;
  T.sleep(s,T.roomsForRent.at(-1));
  T.syncWorld(s,1739999);
  assert.equal(p.energy,49);
  T.syncWorld(s,1740000);
  assert.equal(p.energy,100);
  assert.equal(p.awakeTicks,0);
  assert.equal(p.foodEnergy,0);
  assert.equal(T.clock(s).hour,23);
});

test('an offline renter recovers while hunger freezes and the shared clock moves on',()=>{
  const s=T.create(),p=s.player;
  T.joinWorld(s,0,17);
  p.energy=20;
  p.lease={room:0,until:T.ticksPerMonth};
  const food=T.foodPercent(s);
  T.joinWorld(s,600000,17,true);
  assert.equal(T.foodPercent(s),food);
  assert.equal(p.energy,70);
  assert.equal(T.clock(s).hour,13);
});

test('police leave the station and return without making an arrest after 60 real seconds',()=>{
  const s=T.create(),p=s.player,a=s.people[0];
  Object.assign(a,{x:p.x+9,y:p.y});
  s.realMs=122;
  T.punch(s,a);
  const officer=s.officer;
  const door=T.places[T.station].door;
  assert.deepEqual({x:officer.x,y:officer.y},door);
  for(let i=0;i<80;i++)T.step(s);
  assert.notEqual(officer.x,door.x);
  s.realMs+=59999;
  assert.equal(T.expireChase(s),false);
  s.realMs++;
  assert.ok(T.expireChase(s));
  assert.equal(s.officer,null);
  assert.equal(s.returning[0],officer);
  for(let i=0;i<400&&s.returning.length;i++)T.step(s);
  assert.equal(s.returning.length,0);
  assert.equal(officer.x,door.x);
  assert.equal(officer.y,door.y);
  assert.ok(!p.jailed);
});

test('an online shift pays without changing town time',()=>{
  const s=T.create();
  T.joinWorld(s,0,63);
  Object.assign(s.player,{outfit:'casual',bottom:'baggy',accountOpen:true,rank:1,dinerHired:true});
  T.useRoom(s,0,3);
  assert.ok(s.player.checking>0);
  assert.equal(s.time,0);
  assert.equal(s.player.workday[0],240);
});

test('online arrest waits for six town hours and leaves the shared clock alone',()=>{
  const s=T.create();
  T.joinWorld(s,0,63);
  const door=T.places[T.station].door;
  Object.assign(s.player,door);
  Object.assign(s.people[0],door);
  assert.ok(T.punch(s,s.people[0]));
  T.step(s);
  assert.ok(s.player.jailed);
  T.syncWorld(s,719999);
  assert.equal(T.serveSentence(s),false);
  T.syncWorld(s,720000);
  assert.ok(T.serveSentence(s));
  assert.equal(T.clock(s).hour,14);
});

test('linking a legacy player keeps the existing save and invalidates old sessions',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  const auth=await accounts(db,false);
  await db.query("INSERT INTO players(username,salt,password_hash,progress) VALUES ('legacy','old','old','{}')");
  await db.query("INSERT INTO sessions VALUES ('old',1,now()+interval '1 day')");
  await auth.provision('legacy','test password only');
  assert.deepEqual((await db.query('SELECT id,progress FROM players')).rows,[{id:1,progress:{}}]);
  assert.equal((await db.query('SELECT * FROM sessions')).rows.length,0);
});

test('HTTP access requires an operator grant and a live session',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  const server=await require('../server.cjs').createServer(db);
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const origin=process.env.PUBLIC_ORIGIN||'http://127.0.0.1:'+(process.env.PORT||4317);
  const body=JSON.stringify({username:'friend',password:'test only password'});
  function request(path,method='GET',cookie='',source=origin){
    return new Promise((resolve,reject)=>{
      const req=require('node:http').request({
        hostname:'127.0.0.1',port:server.address().port,path,method,
        headers:{host:new URL(origin).host,origin:source,cookie,'content-type':'application/json'}
      },res=>{res.resume();resolve(res);});
      req.on('error',reject);
      req.end(method==='POST'?body:undefined);
    });
  }
  for(const path of ['/api/signup','/api/register','/api/player']){
    assert.equal((await request(path,'POST')).statusCode,401);
  }
  for(const asset of ['/game/play.js','/game/music.js','/game/audio.js','/accounts.cjs','/.env']){
    assert.equal((await request(asset)).statusCode,401);
  }
  assert.equal((await request('/api/login','POST')).statusCode,401);
  assert.equal((await db.query('SELECT id FROM players')).rows.length,0);
  await (await accounts(db,false)).provision('friend','test only password');
  assert.equal((await request('/api/login','POST','','https://other.example')).statusCode,403);
  const login=await request('/api/login','POST');
  assert.equal(login.statusCode,200);
  const cookie=login.headers['set-cookie'][0].split(';')[0];
  assert.equal((await request('/game/play.js','GET',cookie)).statusCode,200);
  assert.equal((await request('/api/register','POST',cookie)).statusCode,404);
  // Only the session controls which save may be edited, including from the run editor.
  const {once}=require('node:events');
  const WebSocket=require('ws');
  await (await accounts(db,false)).provision('neighbor','another test password');
  const ws=new WebSocket('ws://127.0.0.1:'+server.address().port+'/live',{
    origin,headers:{host:new URL(origin).host,cookie}
  });
  t.after(()=>ws.terminate());
  const [welcome]=await once(ws,'message',{signal:AbortSignal.timeout(3000)});
  assert.equal(JSON.parse(welcome).username,'friend');
  // Chat uses the session name even when the sender tries to claim another one.
  const notice=new Promise((resolve,reject)=>{
    const limit=setTimeout(()=>reject(new Error('Missing chat broadcast')),3000);
    function receive(raw){
      const data=JSON.parse(raw);
      if(data.type!=='callout')return;
      clearTimeout(limit);
      ws.off('message',receive);
      resolve(data);
    }
    ws.on('message',receive);
  });
  ws.send(JSON.stringify({type:'callout',text:'x'.repeat(241)}));
  ws.send(JSON.stringify({type:'callout',username:'neighbor',text:' hello\nthere '}));
  assert.deepEqual(await notice,{type:'callout',username:'friend',text:'hello there'});
  function receiveType(type){
    return new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>{ws.off('message',receive);reject(new Error('Missing '+type));},3000);
      function receive(raw){
        const frame=JSON.parse(raw);
        if(frame.type!==type)return;
        clearTimeout(timeout);
        ws.off('message',receive);
        resolve(frame);
      }
      ws.on('message',receive);
    });
  }
  const synced=receiveType('sync');
  ws.send(JSON.stringify({type:'sync',sent:0}));
  const deadline=(await synced).elapsed+10000;
  const advanced=receiveType('clock');
  ws.send(JSON.stringify({type:'hide',waitUntil:deadline}));
  assert.ok((await advanced).elapsed>=deadline);

  const state=T.create();
  state.player.cash=123;
  const save=()=>ws.send(JSON.stringify({type:'save',username:'neighbor',id:2,state}));
  save();
  const read=async()=> (await db.query('SELECT username,progress FROM players ORDER BY id')).rows;
  for(let i=0;i<50&&!(await read())[0].progress;i++)await new Promise(resolve=>setTimeout(resolve,10));
  const rows=await read();
  assert.equal(rows[0].progress.state.player.cash,123);
  assert.equal(rows[1].progress,null);
  await db.query("UPDATE players SET approved=false WHERE username='friend'");
  const closed=once(ws,'close',{signal:AbortSignal.timeout(3000)});
  state.player.cash=77;
  save();
  assert.equal((await closed)[0],4002);
  assert.equal((await read())[0].progress.state.player.cash,123);
  await db.query("UPDATE players SET approved=true WHERE username='friend'");
  assert.equal((await request('/api/logout','POST',cookie)).statusCode,200);
  assert.equal((await request('/game/play.js','GET',cookie)).statusCode,401);
});

test('a rested Online renter waits until 6 AM on the shared clock',()=>{
  const s=T.create(),p=s.player;
  T.joinWorld(s,2400000+1680000,17);
  p.energy=100;
  p.lease={room:0,until:T.ticksPerMonth};
  assert.equal(T.canSleep(s),false);
  T.useRoom(s,5,T.leaseActions.sleep);
  assert.equal(s.rest.duration,480000);
  T.syncWorld(s,s.rest.end-1);
  assert.ok(s.rest);
  T.syncWorld(s,s.rest.end);
  assert.equal(T.clock(s).hour,6);
  assert.ok(!s.rest);
  assert.equal(p.energy,100);
});
