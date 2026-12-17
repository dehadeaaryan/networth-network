'use strict';
const {WebSocketServer}=require('ws');
const T=require('./game/town.js');

function attachLive(server,db,accounts,allowed){
  const wss=new WebSocketServer({noServer:true,maxPayload:65536});
  const players=new Map();
  const elapsed=()=>Math.max(0,Date.now()-accounts.epoch);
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
    let ready=false,alive=true,messages=0,saves=0,nextChat=0;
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
      clearInterval(check);
      if(players.get(id)===ws)players.delete(id);
    });
    db.query('SELECT progress FROM players WHERE id=$1',[id]).then(({rows})=>{
      ready=true;
      ws.send(JSON.stringify({type:'join',username,elapsed:elapsed(),seed:accounts.epoch>>>0,save:rows[0].progress}));
    }).catch(()=>ws.close(1011));
    ws.on('message',async raw=>{
      if(!ready||players.get(id)!==ws||ws.readyState!==ws.OPEN)return;
      if(++messages>600)return ws.close(1008);
      try{
        const data=JSON.parse(raw);
        if(data.type==='say'){
          if(typeof data.text!=='string'||data.text.length>240||Date.now()<nextChat)return;
          const text=data.text.replace(/[\p{Cc}\p{Cf}]/gu,' ').trim();
          if(!text)return;
          nextChat=Date.now()+1000;
          if((await accounts.user(req))?.id!==id||players.get(id)!==ws)return ws.close(4002,'Signed out');
          const message=JSON.stringify({type:'say',username,text});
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
          const result=await db.query(`UPDATE players SET progress=$1 WHERE id=$2 AND approved
            AND EXISTS (SELECT 1 FROM sessions WHERE player_id=$2 AND token_hash=$3 AND expires>now())`,
            [save?JSON.stringify(save):null,id,ws.session]);
          if(!result.rowCount)ws.close(4002,'Signed out');
        }else if(data.type==='hide')ws.actor=null;
        else if(data.type==='move'){
          const {x,y,outfit,bottom,seated,emote}=data;
          const b=T.bounds;
          if(!Number.isFinite(x)||!Number.isFinite(y)||x<b.left||x>b.right||y<b.top||y>b.bottom)return;
          if(typeof outfit!=='string'||typeof bottom!=='string'||
            !Object.hasOwn(T.outfits,outfit)||!Object.hasOwn(T.outfits,bottom)||
            T.outfits[outfit].bottom||(bottom!=='none'&&!T.outfits[bottom].bottom))return;
          ws.actor={username,x,y,outfit,bottom,seated:!!seated,emote:T.emotes.includes(emote)?emote:null};
        }
      }catch{ws.close(1008);}
    });
    const rate=setInterval(()=>{messages=saves=0;},30000);
    ws.once('close',()=>clearInterval(rate));
  }
  const timer=setInterval(()=>{
    if(!players.size)return;
    const frame=JSON.stringify({type:'street',actors:Array.from(players.values(),ws=>ws.actor).filter(Boolean)});
    for(const ws of players.values())if(ws.bufferedAmount<65536)ws.send(frame);
  },100);
  timer.unref();
  server.on('close',()=>clearInterval(timer));
  return req=>{
    const token=accounts.token(req);
    if(token)for(const ws of players.values())if(ws.session===token)ws.close(4002,'Signed out');
  };
}
module.exports={attachLive};
