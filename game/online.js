'use strict';
// The server supplies elapsed wall time. Interpolate between round-trip samples
// with a monotonic clock so changing a device's local time cannot skip the day.
function connectTown(join,disconnected,onMessage){
  const socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/live');
  let offset=0,seed,username,joined=false,lastSave=-Infinity;
  let visitors=[];
  const elapsed=()=>performance.now()+offset;
  function send(message){
    if(socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify(message));
  }
  function sync(){send({type:'sync',sent:performance.now()});}
  function save(){
    if(!joined||!s.online||arrivalStarted!==null)return;
    const {visitors,rest,realMs,...state}=s;
    state.fartReady=elapsed()+Town.fartWait(s);
    state.player={...p,target:null,route:[],walking:false};
    const chaseLeft=s.officer?Math.max(0,s.officer.until-(s.realMs??performance.now())):0;
    send({type:'save',chaseLeft,state:p.ending||p.energy<=0?null:state});
    lastSave=performance.now();
  }
  function publish(){
    if(!joined||!s.online)return;
    if(room!==null||p.jailed||p.ending||arrivalStarted!==null)send({type:'hide'});
    else send({type:'move',x:p.x,y:p.y,outfit:Town.outfitId(p),bottom:Town.bottomId(p),seated:p.seated,emote:p.emote?.name});
    if(performance.now()-lastSave>=5000)save();
  }
  const heartbeat=setInterval(sync,15000);
  const broadcast=setInterval(publish,100);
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
    }else if(data.type==='say'&&joined){
      if(data.username!==username)onMessage(data.username,data.text);
    }else if(data.type==='sync'){
      offset=data.elapsed-(data.sent+now)/2;
    }else if(data.type==='street'&&joined){
      visitors=data.actors.filter(a=>a.username!==username).map(a=>{
        const old=visitors.find(v=>v.username===a.username);
        if(old?.networkX===a.x&&old.networkY===a.y){
          Object.assign(a,{networkX:a.x,networkY:a.y,x:old.x,y:old.y});
        }
        const previous=old&&Math.hypot(old.x-a.x,old.y-a.y)<50?old:a;
        const emote=a.emote?(old?.emote?.name===a.emote?old.emote:{name:a.emote,start:s.tick,end:Infinity}):null;
        return {...a,remote:true,emote,prevX:previous.x,prevY:previous.y,received:now};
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
  return {save,elapsed,say(text){send({type:'say',text});},get seed(){return seed;}};
}
