'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {PGlite}=require('@electric-sql/pglite');
const WebSocket=require('ws');
const Town=require('../game/town.js');

async function until(check){
  for(let i=0;i<120;i++){
    if(await check())return;
    await delay(25);
  }
  assert.fail('Timed out waiting for '+check);
}

test('three clients share hits and clouds, admin edits only the selected live save',async t=>{
  delete process.env.PUBLIC_ORIGIN;
  process.env.HOST='127.0.0.1';
  process.env.AU='operator';
  process.env.AP='test-only';
  const db=new PGlite();
  const server=await require('../server.cjs').createServer(db);
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const port=server.address().port,host='127.0.0.1:'+(process.env.PORT||4317),origin='http://'+host;
  const sockets=[];
  t.after(async()=>{
    for(const socket of sockets)socket.terminate();
    await new Promise(resolve=>server.close(resolve));
    await db.close();
  });
  let cookie='';
  function request(path,body){
    return new Promise((resolve,reject)=>{
      const req=require('node:http').request({hostname:'127.0.0.1',port,path,method:body?'POST':'GET',
        headers:{host,origin,cookie,'content-type':'application/json'}},res=>{
        if(res.headers['set-cookie'])cookie=res.headers['set-cookie'][0].split(';')[0];
        let data='';
        res.on('data',chunk=>data+=chunk);
        res.on('end',()=>resolve({status:res.statusCode,data:JSON.parse(data)}));
      });
      req.on('error',reject);
      req.end(body?JSON.stringify(body):undefined);
    });
  }
  async function client(account,x){
    const {rows:[{id}]}=await db.query("INSERT INTO players(username,salt,password_hash,approved) VALUES ($1,'x','x',true) RETURNING id",[account]);
    await db.query("INSERT INTO sessions VALUES ($1,$2,now()+interval '1 hour')",[require('node:crypto').createHash('sha256').update(account).digest('hex'),id]);
    class Socket extends WebSocket{
      constructor(){
        super('ws://127.0.0.1:'+port+'/live',{headers:{host,origin,cookie:'networth='+account}});
        sockets.push(this);
      }
    }
    const s=Town.create(),p=s.player;
    s.online=true;s.realMs=performance.now();p.x=x;p.y=245;
    const noop=()=>{};
    const context={s,p,Town,account,WebSocket:Socket,location:{host},performance,room:null,arrivalStarted:null,
      setInterval,clearInterval,setTimeout,clearTimeout,window:{addEventListener:noop},document:{addEventListener:noop},
      Interiors:require('../game/interiors.js'),cellScene:{body:{x:240,y:272}},gameAudio:{play:noop},refresh:noop,jail:{open:false},showJail:noop};
    require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../game/online.js'),'utf8'),context);
    const messages=[];
    const live=context.connectTown(noop,noop,(from,text)=>messages.push({from,text}));
    return {id,s,p,live,messages,context};
  }
  const a=await client('alice',377),b=await client('bobby',393),c=await client('carol',650);
  await until(()=>a.s.visitors?.length===2);
  a.live.say('h');
  await until(()=>[a,b,c].every(client=>client.messages.length===1));
  assert.deepEqual(a.messages,[{from:'You',text:'h'}]);
  assert.deepEqual(b.messages,[{from:'alice',text:'h'}]);
  assert.deepEqual(c.messages,b.messages);
  await until(()=>b.s.visitors.some(v=>v.username==='alice'&&v.callout?.text==='h'));
  assert.equal((await request('/admin/debug')).status,401);
  assert.equal((await request('/admin/login',{username:'operator',password:'test-only'})).status,200);
  await until(async()=>(await request('/admin/debug')).data.length===3);
  for(const changes of [{cash:999},{username:'bad'},{health:-1}]){
    assert.equal((await request('/admin/debug',{id:b.id,changes})).status,400);
  }
  assert.equal((await request('/admin/debug',{id:b.id,changes:{cash:101,checking:456,strength:80}})).status,200);
  assert.equal(b.p.cash,101);
  assert.equal(b.p.accountOpen,true);
  assert.equal(a.p.cash,69);
  assert.equal((await request('/admin/players/'+b.id)).data.progress.state.player.strength,80);
  a.live.punch('carol');
  const peer=Town.nearbyPlayer(a.s);
  assert.ok(Town.punch(a.s,peer));
  a.live.punch(peer.username);
  await until(()=>b.s.visitorReaction?.cause==='punch'&&c.s.visitors.some(v=>v.reaction?.cause==='punch'));
  const flash=b.s.visitorReaction.flashAt;
  assert.ok(Number.isFinite(flash));
  await delay(100);
  assert.equal(b.s.visitorReaction.flashAt,flash);
  assert.equal(c.s.visitors.find(v=>v.username==='bobby').reaction.flashAt,undefined);
  assert.ok(a.s.officer);
  assert.ok(!c.s.visitorReaction);
  const npc=c.s.people[0];
  Object.assign(npc,{x:666,y:245});
  assert.ok(Town.punch(c.s,npc));
  c.live.residentHit(npc);
  await until(()=>b.s.residentHits?.some(hit=>hit.id===npc.id&&hit.x===666)&&b.s.visitors.some(v=>v.username==='carol'&&v.strike));
  c.p.x=300;c.p.hasEaten=true;
  c.s.realMs=performance.now();
  assert.ok(Town.fart(c.s));
  c.live.publish();
  await until(()=>a.s.visitorReaction?.cause==='cloud');
  const effect=a.s.visitorReaction;
  await until(()=>b.s.visitors.some(v=>v.username==='alice'&&v.reaction?.kind===effect.kind));
  assert.ok(!c.s.visitorReaction);
  await until(()=>!a.s.visitorReaction&&!b.s.visitorReaction);
  await delay(200);
  assert.ok(!a.s.visitorReaction);
  for(const client of [a,b,c]){
    client.context.room=client===c?1:0;
    client.context.interiorScene={body:{x:240,y:272}};
    client.live.publish();
  }
  await until(()=>a.live.guests(0).length===1&&b.live.guests(0).length===1);
  assert.equal(a.live.guests(0)[0].username,'bobby');
  assert.equal(c.live.guests(1).length,0);
  b.context.interiorScene.body.x=262;
  await until(()=>a.live.guests(0)[0]?.x===262);
  assert.equal(b.p.x,393);
  b.context.room=null;
  await until(()=>!a.live.guests(0).length);
  c.context.room=null;
  c.p.x=409;
  await until(()=>b.s.visitors.some(v=>v.username==='carol'));
  b.live.contact('carol','Push');
  await until(()=>c.p.x>409&&c.live.reportable().includes('bobby'));
  assert.ok(!b.s.officer);
  c.live.report('bobby');
  await until(()=>b.s.officer);
  assert.ok(!c.live.reportable().includes('bobby'));
  const patch=changes=>request('/admin/players/'+b.id,{mode:'Online',revision:0,changes});
  assert.equal((await patch({arrests:5,policeStatus:0})).status,200);
  assert.equal(b.p.arrests,5);
  assert.equal(b.s.officer,null);
  assert.equal((await patch({policeStatus:2})).status,200);
  assert.equal(b.p.jailed,true);
  a.context.room=Town.station;
  const holding=b.context.Interiors.jail;
  assert.equal((await request('/admin/players/'+c.id,{mode:'Online',revision:0,changes:{policeStatus:2}})).status,200);
  await until(()=>b.live.guests(holding).some(peer=>peer.username==='carol'));
  assert.equal(a.live.guests(Town.station).length,0);
  c.context.cellScene.body.x=265;
  await until(()=>b.live.guests(holding)[0]?.x===265);
  assert.equal((await patch({policeStatus:0,arrests:0})).status,200);
  assert.equal(b.p.jailed,false);
  assert.equal(b.p.arrests,0);
  await until(()=>c.live.guests(holding).length===0);
});
