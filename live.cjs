'use strict';
const {WebSocketServer}=require('ws');
const T=require('./game/town.js');
const Interiors=require('./game/interiors.js');
const interiors=new Map(T.entrances.map(({room})=>[room,Interiors.layout(room)]));

function attachLive(server,db,accounts,allowed){
  const wss=new WebSocketServer({noServer:true,maxPayload:65536});
  const players=new Map(),residentHits=new Map();
  interiors.set(Interiors.jail,Interiors.layout(Interiors.jail));
  const sampleTown=T.create();
  const residentIds=new Set([...sampleTown.people,...T.walkers(sampleTown)].map(a=>a.id));
  let skipped=accounts.skippedMs, skipping=false;
  const elapsed=()=>Math.max(0,Date.now()-accounts.epoch)+skipped;
  async function skipWhenEveryoneWaits(){
    if(skipping||!players.size)return;
    const now=elapsed(),wall=Date.now();
    const waiting=[...players.values()].map(ws=>ws.waiting);
    if(waiting.some(task=>!task||task.seen<wall-600||task.end<=now))return;
    const amount=Math.floor(Math.min(...waiting.map(task=>task.end))-now);
    if(amount<=0)return;
    skipping=true;
    try{
      skipped=await accounts.advanceTownTime(amount);
      const frame=JSON.stringify({type:'clock',elapsed:elapsed()});
      for(const peer of players.values())if(peer.readyState===peer.OPEN)peer.send(frame);
    }finally{skipping=false;}
  }
  server.on('upgrade',async(req,socket,head)=>{
    socket.on('error',()=>socket.destroy());
    try{
      if(req.url!=='/live'||!allowed(req))return socket.destroy();
      const player=await accounts.user(req);
      if(!player)return socket.destroy();
      wss.handleUpgrade(req,socket,head,ws=>connect(ws,req,player));
    }catch{socket.destroy();}
  });
  function connect(ws,req,player){
    const {id,username}=player;
    const previous=players.get(id);
    if(previous)previous.close(4001,'Opened on another device');
    players.set(id,ws);
    ws.session=accounts.token(req);
    ws.username=username;
    let ready=false,alive=true,messages=0,saves=0,nextChat=0;
    const reports=new Map();
    ws.offerReport=source=>{
      const now=Date.now();
      for(const [name,item] of reports)if(item.until<=now)reports.delete(name);
      reports.set(source.username,{source,until:now+15000});
      ws.send(JSON.stringify({type:'reportable',from:source.username}));
    };
    ws.on('error',()=>ws.terminate());
    ws.on('pong',()=>{alive=true;});
    const check=setInterval(async()=>{
      try{
        if(!alive||(await accounts.user(req))?.id!==id)return ws.terminate();
        alive=false;
        ws.ping();
      }catch{ws.terminate();}
    },30000);
    ws.on('close',()=>{
      ws.pendingEdit?.finish(false);
      clearInterval(check);
      if(players.get(id)===ws)players.delete(id);
    });
    db.query('SELECT progress,online_revision FROM players WHERE id=$1',[id]).then(({rows})=>{
      ws.revision=rows[0].online_revision;
      ready=true;
      ws.send(JSON.stringify({type:'join',username,elapsed:elapsed(),seed:accounts.epoch>>>0,save:rows[0].progress}));
    }).catch(()=>ws.close(1011));
    ws.on('message',async raw=>{
      if(!ready||players.get(id)!==ws||ws.readyState!==ws.OPEN)return;
      if(++messages>900)return ws.close(1008);
      try{
        const data=JSON.parse(raw);
        if(data.type==='report'){
          const item=reports.get(data.target);
          if(!item)return;
          reports.delete(data.target);
          if(item.until<=Date.now()||item.source.readyState!==ws.OPEN)return;
          item.source.send(JSON.stringify({type:'reported',from:username}));
          ws.send(JSON.stringify({type:'reportSent',target:data.target}));
        }else if(data.type==='contact'){
          const now=Date.now();
          if(!ws.actor||ws.effects?.officer?.escorting||now<ws.nextPunch||now<ws.reaction?.until||
            !['Push','Hug','Smooch'].includes(data.kind))return;
          const target=Array.from(players.values()).find(peer=>peer.username===data.target);
          if(!target?.actor||target===ws||target.effects?.officer?.escorting||now<target.protectedUntil||
            !T.playerReach(ws.actor,target.actor))return;
          ws.nextPunch=now+1500;
          target.protectedUntil=now+1500;
          const action=JSON.stringify({type:'contact',kind:data.kind,from:username,target:data.target,
            x:ws.actor.x,y:ws.actor.y,tx:target.actor.x,ty:target.actor.y});
          for(const peer of players.values())if(peer.actor&&peer.readyState===peer.OPEN)peer.send(action);
          target.offerReport(ws);
        }else if(data.type==='residentHit'){
          const now=Date.now();
          if(!ws.actor?.strike||ws.effects?.officer?.escorting||now<ws.nextPunch||now<ws.reaction?.until||
            !residentIds.has(data.id)||
            !Number.isInteger(data.ticks)||data.ticks<20||data.ticks>60||
            data.x!==ws.actor.strike.x||data.y!==ws.actor.strike.y||!T.playerReach(ws.actor,data))return;
          ws.nextPunch=now+1000;
          residentHits.set(data.id,{id:data.id,from:username,x:data.x,y:data.y,start:now,duration:data.ticks*50});
        }else if(data.type==='punch'){
          const now=Date.now();
          if(!ws.actor||ws.effects?.officer?.escorting||now<ws.nextPunch||now<ws.reaction?.until)return;
          const target=Array.from(players.values()).find(peer=>peer.username===data.target);
          if(!target?.actor||target===ws||target.effects?.officer?.escorting||now<target.protectedUntil||
            !T.playerReach(ws.actor,target.actor))return;
          ws.nextPunch=now+1000;
          target.reaction={kind:'faint',cause:'punch',from:username,start:now,until:now+1500};
          target.protectedUntil=now+3000;
          target.offerReport(ws);
        }else if(data.type==='callout'){
          if(typeof data.text!=='string'||data.text.length>240)return;
          if(Date.now()<nextChat){
            ws.send(JSON.stringify({type:'chatWait'}));
            return;
          }
          const text=data.text.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim();
          if(!text)return;
          nextChat=Date.now()+1000;
          if((await accounts.user(req))?.id!==id||players.get(id)!==ws)return ws.close(4002,'Signed out');
          const message=JSON.stringify({type:'callout',username,text});
          for(const peer of players.values()){
            if(peer.readyState===peer.OPEN&&peer.bufferedAmount<65536)peer.send(message);
          }
        }else if(data.type==='sync'){
          ws.send(JSON.stringify({type:'sync',elapsed:elapsed(),sent:data.sent}));
        }else if(data.type==='save'&&++saves<=30){
          // Private, client-owned saves never determine another player's stats.
          const chaseUntil=elapsed()+Math.max(0,Math.min(60000,Number(data.chaseLeft)||0));
          const save=data.state?{state:data.state,chaseUntil}:null;
          if(data.state!==null&&(!Array.isArray(data.state?.people)||!data.state.player||
            !Number.isFinite(data.state.player.x)||!Number.isFinite(data.state.player.y)))return;
          const result=await db.query(`UPDATE players SET progress=$1 WHERE id=$2 AND approved AND online_revision=$4
            AND EXISTS (SELECT 1 FROM sessions WHERE player_id=$2 AND token_hash=$3 AND expires>now())`,
            [save?JSON.stringify(save):null,id,ws.session,ws.revision]);
          if(!result.rowCount)ws.close(4002,'Signed out');
          else{
            const player=data.state?.player;
            ws.stats=player?T.editStats(data.state):null;
            if(ws.pendingEdit&&data.editId===ws.pendingEdit.id){
              ws.pendingEdit.finish(!!player&&Object.entries(ws.pendingEdit.changes).every(([k,v])=>ws.stats[k]===v));
            }
            if(data.exit===true)ws.send(JSON.stringify({type:'saved'}));
          }
        }else if(data.type==='hide'||data.type==='move'){
          const b=T.bounds;
          const point=value=>value&&Number.isFinite(value.x)&&Number.isFinite(value.y)&&
            value.x>=b.left&&value.x<=b.right&&value.y>=b.top&&value.y<=b.bottom;
          const now=Date.now();
          // Accept one stationary cloud per cooldown, at its owner's street position.
          if(data.type==='move'&&point(data.cloud)&&point(data)&&data.cloud.age>=0&&data.cloud.age<500&&
            !(now<ws.nextCloud)&&!(now<ws.reaction?.until)&&T.playerReach(data,data.cloud)){
            ws.cloud={x:data.cloud.x,y:data.cloud.y,start:now-data.cloud.age,seen:new Set()};
            ws.nextCloud=ws.cloud.start+T.fartCooldown;
          }
          const cloud=ws.cloud;
          const officer=point(data.officer)?{x:data.officer.x,y:data.officer.y,down:data.officer.down===true,escorting:data.officer.escorting===true}:null;
          ws.effects=cloud||officer?{username,cloud,officer}:null;
          ws.indoor=null;
          if(data.type==='hide'){
            const a=data.indoor,boxes=interiors.get(a?.room);
            if(boxes&&Interiors.valid(boxes,a.x,a.y)&&typeof a.outfit==='string'&&typeof a.bottom==='string'&&
              Object.hasOwn(T.outfits,a.outfit)&&!T.outfits[a.outfit].bottom&&Object.hasOwn(T.outfits,a.bottom)&&
              (a.bottom==='none'||T.outfits[a.bottom].bottom)){
              ws.indoor={room:a.room,username,x:a.x,y:a.y,outfit:a.outfit,bottom:a.bottom};
            }
            ws.actor=null;
            const end=data.waitUntil,now=elapsed();
            ws.waiting=Number.isFinite(end)&&end>now&&end<=now+720000?{end,seen:Date.now()}:null;
            return;
          }
          ws.waiting=null;
          const {x,y,outfit,bottom,seated,emote}=data;
          if(!Number.isFinite(x)||!Number.isFinite(y)||x<b.left||x>b.right||y<b.top||y>b.bottom)return;
          if(typeof outfit!=='string'||typeof bottom!=='string'||
            !Object.hasOwn(T.outfits,outfit)||!Object.hasOwn(T.outfits,bottom)||
            T.outfits[outfit].bottom||(bottom!=='none'&&!T.outfits[bottom].bottom))return;
          const strike=point(data.strike)&&Math.hypot(x-data.strike.x,y-data.strike.y)<=30?
            {x:data.strike.x,y:data.strike.y}:null;
          ws.actor={strike,rubbing:data.rubbing===true,username,x,y,outfit,bottom,seated:!!seated,emote:T.emotes.includes(emote)?emote:null};
        }
      }catch{ws.close(1008);}
    });
    const rate=setInterval(()=>{messages=saves=0;},30000);
    ws.once('close',()=>clearInterval(rate));
  }
  const timer=setInterval(()=>{
    if(!players.size)return;
    void skipWhenEveryoneWaits().catch(()=>{});
    const wall=Date.now();
    for(const source of players.values()){
      const cloud=source.cloud;
      if(!cloud||wall-cloud.start>=T.fartDuration)continue;
      for(const [id,peer] of players){
        if(peer===source||!peer.actor||peer.effects?.officer?.escorting||cloud.seen.has(id)||
          !T.inCloud(peer.actor,cloud))continue;
        cloud.seen.add(id);
        if(wall<peer.protectedUntil||wall<peer.reaction?.until)continue;
        const roll=Math.random(),kind=roll<.06?'love':roll<.28?'faint':'flee';
        peer.reaction={kind,cause:'cloud',from:source.username,x:cloud.x,y:cloud.y,until:wall+1800};
        peer.protectedUntil=wall+2800;
      }
    }
    const effects=Array.from(players.values(),ws=>ws.effects).filter(Boolean).map(({username,cloud,officer})=>{
      const age=cloud?wall-cloud.start:Infinity;
      return {username,officer,cloud:age<T.fartDuration?{x:cloud.x,y:cloud.y,age}:null};
    });
    const hits=[];
    for(const [id,hit] of residentHits){
      const age=wall-hit.start;
      if(age>=hit.duration)residentHits.delete(id);
      else hits.push({id,from:hit.from,x:hit.x,y:hit.y,age});
    }
    const frame=JSON.stringify({type:'street',wall,residentHits:hits,actors:Array.from(players.values(),ws=>ws.actor&&{...ws.actor,
      protected:wall<ws.protectedUntil,reaction:wall<ws.reaction?.until?ws.reaction:null}).filter(Boolean),
      effects});
    const groups=new Map(),frames=new Map();
    for(const {indoor} of players.values()){
      if(!indoor)continue;
      if(!groups.has(indoor.room))groups.set(indoor.room,[]);
      groups.get(indoor.room).push(indoor);
    }
    for(const [room,actors] of groups)frames.set(room,JSON.stringify({type:'indoor',room,actors}));
    for(const ws of players.values()){
      if(ws.readyState===ws.OPEN&&ws.bufferedAmount<16384)ws.send(ws.indoor?frames.get(ws.indoor.room):frame);
    }
  },50);
  timer.unref();
  server.on('close',()=>clearInterval(timer));
  function roster(){
    return Array.from(players,([id,ws])=>({id,username:ws.username,stats:ws.stats})).filter(row=>row.stats);
  }
  function edit(id,changes){
    const ws=players.get(id);
    if(!ws?.stats||ws.readyState!==ws.OPEN||ws.pendingEdit)return false;
    return new Promise(resolve=>{
      const editId=require('node:crypto').randomUUID();
      const timer=setTimeout(()=>finish(false),5000);
      function finish(saved){
        clearTimeout(timer);
        ws.pendingEdit=null;
        resolve(saved);
      }
      ws.pendingEdit={id:editId,finish,changes};
      ws.send(JSON.stringify({type:'adminEdit',editId,changes}));
    });
  }
  function closeSession(req){
    const token=accounts.token(req);
    if(token)for(const ws of players.values())if(ws.session===token)ws.close(4002,'Signed out');
  }
  return {closeSession,roster,edit,elapsed,connected:id=>players.has(id)};
}
module.exports={attachLive};
