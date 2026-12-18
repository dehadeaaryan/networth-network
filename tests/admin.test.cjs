'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {accounts}=require('../accounts.cjs');
const routes=require('../admin.cjs');

test('admin credentials, separate cookie, controlled save edits and logout',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await accounts(db,true);
  await db.query(`INSERT INTO players(username,salt,password_hash,progress,solo_progress)
    VALUES ('one','secret','secret','{"state":{"player":{"cash":17}}}','{"player":{"cash":42}}')`);
  const make=()=>routes(db,true,req=>req.allowed,(_,status,data)=>({status,data}));
  delete process.env.AP;
  let admin=make(),cookie='';
  function request(url,input,allowed=true){
    const req={url:'/admin/'+url,method:input?'POST':'GET',allowed,headers:{cookie,'content-type':'application/json'},
      async *[Symbol.asyncIterator](){yield Buffer.from(JSON.stringify(input));}};
    return admin(req,{setHeader(_,value){cookie=value;}});
  }
  assert.equal((await request('players')).status,404);
  process.env.AU='operator';
  process.env.AP='test-password';
  admin=make();
  const valid={username:'operator',password:'test-password'};
  assert.equal((await request('players')).status,401);
  assert.equal((await request('login',valid,false)).status,403);
  assert.equal((await request('login',{...valid,password:'wrong'})).status,401);
  assert.equal((await request('login',valid)).status,200);
  assert.match(cookie,/^__Host-admin=.*HttpOnly.*Strict.*Secure/);
  const original=cookie.split(';')[0];
  cookie=original;
  const list=await request('players');
  assert.equal(list.data[0].username,'one');
  assert.equal(JSON.stringify(list).includes('secret'),false);
  const {data}=await request('players/1');
  assert.equal(data.progress.state.player.cash,17);
  assert.equal(data.solo_progress.player.cash,42);
  assert.equal((await request('players/1',{})).status,400);
  const patch={mode:'Solo',revision:0,changes:{cash:107,arrests:4,policeStatus:1}};
  assert.equal((await request('players/1',patch)).status,200);
  const saved=(await request('players/1')).data;
  assert.equal(saved.solo_progress.player.arrests,4);
  assert.equal(saved.solo_progress.officer.until,60000);
  assert.equal(saved.progress.state.player.cash,17);
  assert.equal((await request('players/1',patch)).status,409);
  assert.equal((await request('players/1',{...patch,mode:'Online',changes:{policeStatus:2}})).status,200);
  assert.equal((await request('players/1')).data.progress.state.player.jailed,true);
  assert.equal((await request('players/1',{...patch,changes:{approved:true}})).status,400);
  await request('logout',{});
  cookie=original;
  assert.equal((await request('players/1')).status,401);
});
