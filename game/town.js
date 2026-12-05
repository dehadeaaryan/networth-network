// The simulation takes elapsed game ticks and player intents. No DOM, clock, or I/O.
'use strict';
const Town = (() => {
  const places = [
    {name:'Crown Diner', x:135, y:165}, {name:'Union Press', x:380, y:165},
    {name:'Civic Hall', x:625, y:165}, {name:'June Market', x:135, y:250},
    {name:'Bus stop', x:380, y:250}, {name:'Walk-ups', x:625, y:250}
  ];
  const cast = [
    ['June','#86bf84',3,0], ['Kit','#d8745d',4,1], ['Bea','#a289bf',1,2],
    ['Otis','#d6a254',5,3], ['Sol','#719bb9',2,4], ['Nell','#d786a0',0,5]
  ];
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  function create(){
    const goals = ['a market stall', 'a security deposit', 'a printing press', 'a workbench', 'tuition', 'a food cart'];
    const people = cast.map(([name,color,home,id]) => ({
      name,color,home,id,x:places[home].x+id*2,y:places[home].y,target:home,
      goal:goals[id], savingsTarget:48+id*12, cash:6+id*4, knows:-1, rest:12+id*8, version:0, shifts:0, plan:'visiting'
    }));
    return {tick:0,people,player:{x:377,y:245,target:null,cash:12,knows:-1},issue:0,
      claimed:null,log:[]};
  }
  function note(s,msg){s.log.unshift(msg);s.log.length=Math.min(5,s.log.length);}
  function advance(a,dest,speed){
    const d=distance(a,dest);
    if(d<=speed){a.x=dest.x;a.y=dest.y;return true;}
    a.x+=(dest.x-a.x)*speed/d;a.y+=(dest.y-a.y)*speed/d;return false;
  }
  function learn(s,a){a.knows=s.issue; a.version=(a.version||0)+1;}
  function claim(s,a){
    if(s.claimed || a.knows!==s.issue || distance(a,places[0])>26)return false;
    s.claimed=a.name||'You';a.cash+=24;
    if(a.name)a.shifts++;
    note(s,a.name?a.name+' picked up the diner shift.':'You worked the shift. +$24');
    return true;
  }
  function choices(s,a){
    return a.knows===s.issue&&!s.claimed ? ['work','visit','seek'] : ['visit','seek'];
  }
  function decide(s,a,action){
    if(!choices(s,a).includes(action))return false;
    a.version++;a.plan=action;
    a.target=action==='work'?0:action==='seek'?4:(a.target+1+a.id%3)%places.length;
    return true;
  }
  function step(s){
    s.tick++;
    if(s.tick%300===1){
      s.issue++;s.claimed=null;
      note(s,'Bus stop notice: Crown Diner needs a hand.');
    }
    for(const a of s.people){
      const reached=advance(a,places[a.target],0.95+a.id*.035);
      if(!reached)continue;
      if(a.target===4 && a.knows!==s.issue && !s.claimed)learn(s,a);
      if(a.target===0 && a.plan==='work' && claim(s,a))a.rest=40;
      if(!s.claimed && a.knows!==s.issue && s.people.some(b=>b.knows===s.issue&&distance(a,b)<32)){
        learn(s,a);note(s,a.name+' heard about the opening.');
      }
      if(--a.rest<=0){
        const actions=choices(s,a);
        decide(s,a,actions.includes('work')&&a.cash<a.savingsTarget?'work':(s.tick+a.id)%3===0?'seek':'visit');
        a.rest=25+a.id*5;
      }
    }
    if(s.player.target && advance(s.player,s.player.target,2.8))s.player.target=null;
  }
  function interact(s){
    const p=s.player;
    if(distance(p,places[0])<=30){
      if(claim(s,p))return;
      note(s,s.claimed?'Shift filled by '+s.claimed+'.':'Ask around for a shift lead.');return;
    }
    if(distance(p,places[4])<=33 && !s.claimed){learn(s,p);note(s,'Diner shift available. Get to Crown Diner!');return;}
    const near=s.people.filter(a=>distance(a,p)<35).sort((a,b)=>distance(a,p)-distance(b,p))[0];
    if(near){
      if(!s.claimed && near.knows===s.issue){learn(s,p);note(s,near.name+': “Crown needs someone. Go now!”');}
      else if(!s.claimed && p.knows===s.issue){learn(s,near);note(s,'You tipped off '+near.name+' about the shift.');}
      else note(s,near.name+': “I’m headed to '+places[near.target].name+'.”');
    }else note(s,'Walk closer to a resident, the bus stop, or the diner.');
  }
  return {create,places,step,interact,choices,decide,note};
})();
if(typeof module!=='undefined')module.exports=Town;
