'use strict';
// The server supplies elapsed wall time. Interpolate between round-trip samples
// with a monotonic clock so changing a device's local time cannot skip the day.
function connectTown(join,disconnected,onMessage){
  const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/live');
  let offset=0,seed,username,joined=false,lastSave=-Infinity;
  let indoorGuests=[],visitors=[],effects=new Map(),leaving=false;
  const callouts=new Map(),reports=new Map(),contacts=new Map();
  const elapsed=()=>performance.now()+offset;
  function send(message){
    if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify(message));
  }
  function sync(){send({type:'sync',sent:performance.now()});}
  function save(exit=false,editId){
    if(!joined||!s.online||arrivalStarted!==null)return;
    const {visitors,visitorEffects,visitorReaction,residentHits,rest,realMs,...state}=s;
    state.fartReady=elapsed()+Town.fartWait(s);
    state.player={...p,target:null,route:[],walking:false};
    const chaseLeft=s.officer?Math.max(0,s.officer.until-(s.realMs??performance.now())):0;
    send({type:'save',exit,editId,chaseLeft,state:p.ending||p.energy<=0?null:state});
    lastSave=performance.now();
  }
  function publish(){
    if(!joined||!s.online)return;
    if(socket.bufferedAmount>4096)return;
    const cloud=Town.fartCloud(s),officer=s.officer||s.returning?.[0];
    const visibleEffects={
      cloud:cloud&&{x:cloud.x,y:cloud.y,age:Math.max(0,s.realMs-cloud.start)},
      officer:officer&&{x:officer.x,y:officer.y,escorting:officer.escorting,down:cloud?.reactions.has(officer)}
    };
    if(room!==null||p.jailed||p.ending||arrivalStarted!==null||s.rest){
      let waitUntil=s.rest?.end;
      if(p.jailed&&p.releaseAt>s.time){
        let lo=elapsed(),hi=lo+720000;
        while(hi-lo>1){
          const mid=Math.floor((lo+hi)/2);
          if(Town.worldTime(mid)>=p.releaseAt)hi=mid;else lo=mid;
        }
        waitUntil=hi;
      }
      const body=!p.ending&&!s.rest&&(p.jailed?cellScene?.body:room!==null&&interiorScene?.body);
      const indoor=body?{room:p.jailed?Interiors.jail:room,x:body.x,y:body.y,outfit:Town.outfitId(p),bottom:Town.bottomId(p)}:null;
      send({type:'hide',waitUntil,indoor,...visibleEffects});
    }
    else {
      send({...visibleEffects,strike:p.strike?.until>s.tick?p.strike:null,rubbing:!!Town.bellyRub(s),type:'move',x:p.x,y:p.y,outfit:Town.outfitId(p),bottom:Town.bottomId(p),seated:p.seated,emote:p.emote?.name});
    }
    if(performance.now()-lastSave>=5000)save();
  }
  const heartbeat=setInterval(sync,15000);
  const broadcast=setInterval(publish,50);
  const timeout=setTimeout(()=>{if(!joined)socket.close();},10000);
  socket.onmessage=event=>{
    const data=JSON.parse(event.data);
    const now=performance.now();
    if(data.type==='join'){
      if(data.username!==account){location.reload();return;}
      username=data.username;
      seed=data.seed;
      offset=data.elapsed-now;
      joined=true;
      sync();
      join(data.save);
    }else if(data.type==='adminEdit'&&joined&&!leaving&&s.online&&!p.ending&&Town.validEdit(data.changes)){
      Town.applyEdit(s,data.changes,s.realMs??performance.now());
      save(false,data.editId);
      if(data.changes.policeStatus!==undefined){
        if(p.jailed)showJail();
        else if(jail.open)jail.close();
      }
      refresh();
    }else if(data.type==='saved'){
      if(leaving)location.reload();
    }else if(data.type==='reportable'){
      reports.set(data.from,now+15000);
    }else if(data.type==='reportSent'){
      onMessage('Police','Report received for '+data.target+'.');
    }else if(data.type==='reported'&&!p.jailed&&!p.ending){
      Town.startPursuit(s,null,'A player called the police.');
      onMessage('Police','You were reported. Police are coming.');
      save();
    }else if(data.type==='contact'&&room===null){
      const other={x:data.tx,y:data.ty};
      if(data.from===username)Town.showGesture(s,p,data.kind,other);
      else contacts.set(data.from,{kind:data.kind,dir:Math.sign(data.tx-data.x)||1,dx:data.tx-data.x,dy:data.ty-data.y,end:s.tick+18});
      if(data.target===username){
        if(data.kind==='Push')Town.shove(s,p,data);
        onMessage(data.from,({Push:'Pushed you.',Hug:'Gave you a hug.',Smooch:'Gave you a smooch.'})[data.kind]);
      }
    }else if(data.type==='callout'&&joined){
      if(data.username!==username)callouts.set(data.username,{text:data.text,until:now+4000});
      // Only show our own line after the server accepts the message.
      onMessage(data.username===username?'You':data.username,data.text);
    }else if(data.type==='chatWait'){
      onMessage('Chat','Message not sent. Wait a moment and try again.');
    }else if(data.type==='clock'){
      offset=data.elapsed-now;
    }else if(data.type==='sync'){
      offset=data.elapsed-(data.sent+now)/2;
    }else if(data.type==='indoor'&&joined&&(p.jailed?Interiors.jail:room)===data.room){
      s.visitors=visitors=[];
      s.visitorEffects=[];s.residentHits=[];s.visitorReaction=null;
      indoorGuests=data.actors.filter(a=>a.username!==username).map(a=>{
        const previous=indoorGuests.find(v=>v.username===a.username&&v.room===data.room);
        return {...a,...interpolation(a,previous,now)};
      });
    }else if(data.type==='street'&&joined){
      indoorGuests=[];
      for(const [name,action] of contacts)if(action.end<=s.tick)contacts.delete(name);
      for(const [name,line] of callouts)if(line.until<=now)callouts.delete(name);
      // Use the server's elapsed duration, never the device's wall clock.
      for(const actor of data.actors){
        const hit=actor.reaction;
        if(hit?.cause==='punch'&&Number.isFinite(hit.start)){
          hit.startedAt=now-(data.wall-hit.start);
          hit.endsAt=now+(hit.until-data.wall);
        }
      }
      const reaction=data.actors.find(a=>a.username===username)?.reaction;
      if(reaction&&reaction.until!==s.visitorReaction?.until){
        if(reaction.cause==='punch')reaction.flashAt=now;
        delete p.emote;
        Object.assign(p,{target:null,route:[],seated:false,walking:false});
        const hit=reaction.cause==='punch';
        gameAudio.play(hit?'hit':'toot');
        onMessage(reaction.from,hit?'Punched you!':'Caught you in a fart cloud!');
      }
      if(reaction?.cause==='punch'&&reaction.until===s.visitorReaction?.until){
        reaction.flashAt=s.visitorReaction.flashAt;
      }
      s.visitorReaction=reaction;
      s.residentHits=(data.residentHits||[]).filter(hit=>hit.from!==username).map(hit=>({
        ...hit,hitAt:s.tick-hit.age/50
      }));
      const nextEffects=new Map();
      for(const effect of data.effects||[]){
        if(effect.username===username)continue;
        const old=effects.get(effect.username);
        if(effect.cloud){
          const start=now-effect.cloud.age;
          effect.cloud.start=old?.cloud&&old.cloud.x===effect.cloud.x&&old.cloud.y===effect.cloud.y&&
            start-old.cloud.start<1000?old.cloud.start:start;
        }
        if(effect.officer)Object.assign(effect.officer,interpolation(effect.officer,old?.officer,now));
        nextEffects.set(effect.username,effect);
      }
      effects=nextEffects;
      s.visitorEffects=[...effects.values()];
      visitors=data.actors.filter(a=>a.username!==username).map(a=>{
        const old=visitors.find(v=>v.username===a.username);
        if(old?.networkX===a.x&&old.networkY===a.y){
          Object.assign(a,{networkX:a.x,networkY:a.y,x:old.x,y:old.y});
        }
        const transition=interpolation(a,old,now);
        const emote=a.emote?(old?.emote?.name===a.emote?old.emote:{name:a.emote,start:s.tick,end:Infinity}):null;
        const strike=a.strike?{...a.strike,until:old?.strike?.until??s.tick+7}:null;
        return {...a,...transition,gesture:contacts.get(a.username),officer:effects.get(a.username)?.officer,strike,callout:callouts.get(a.username),remote:true,emote};
      });
      s.visitors=visitors;
    }
  };
  socket.onclose=event=>{
    clearInterval(heartbeat);
    clearInterval(broadcast);
    clearTimeout(timeout);
    joined=false;
    disconnected(event.code===4001);
  };
  document.addEventListener('visibilitychange',()=>{
    if(!joined)return;
    if(document.hidden)save();else sync();
  });
  window.addEventListener('pagehide',()=>{save();socket.close();});
  return {save,elapsed,publish,guests:id=>indoorGuests.filter(a=>a.room===id),
    residentHit(a){
      publish();
      send({type:'residentHit',id:a.id,x:a.x,y:a.y,ticks:a.wakeAt-s.tick});
    },
    contact(target,kind){publish();send({type:'contact',target,kind});},
    reportable(){
      for(const [name,until] of reports)if(until<=performance.now())reports.delete(name);
      return [...reports.keys()];
    },
    report(target){if(reports.delete(target))send({type:'report',target});},
    punch(target){publish();send({type:'punch',target});},leave(){leaving=true;save(true);},say(text){send({type:'callout',text});},get seed(){return seed;}};
}

function interpolation(next,previous,now){
  if(!previous||Math.hypot(next.x-previous.x,next.y-previous.y)>=50)
    return {prevX:next.x,prevY:next.y,received:now};
  if(previous.x===next.x&&previous.y===next.y)
    return {prevX:previous.prevX,prevY:previous.prevY,received:previous.received};
  const fraction=Math.max(0,Math.min(1,(now-previous.received)/65));
  return {
    prevX:previous.prevX+(previous.x-previous.prevX)*fraction,
    prevY:previous.prevY+(previous.y-previous.prevY)*fraction,
    received:now
  };
}
