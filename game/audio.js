'use strict';
const gameAudio=(()=>{
// Each note specifies start and end Hz, seconds, amplitude, optional delay and noise mix.
const rate=32000;
const sounds={
 horn:[[392,387,.28,.086],[494,489,.28,.067],[784,774,.2,.027],[392,387,.22,.071,.19],[494,489,.22,.055,.19]],
 tap:[[650,420,.065,.09]],
 open:[[440,500,.11,.08],[660,685,.15,.065,.055]],
 close:[[550,430,.095,.075],[380,300,.1,.06,.055]],
 door:[[245,175,.08,.11,0,.3],[880,880,.38,.05,.06],[1320,1320,.32,.027,.08]],
 talk:[[470,610,.11,.085],[650,760,.12,.072,.09]],
 coin:[[988,988,.21,.065],[1480,1480,.27,.046,.075]],
 buy:[[790,740,.14,.07],[590,540,.17,.065,.08]],
 eat:[[340,180,.105,.095,0,.85],[290,130,.095,.09,.105,.88],[210,110,.07,.07,.21,.9]],
 bus:[[587,587,.32,.08],[740,740,.36,.065,.155]],
 emote:[[440,550,.105,.085],[554,660,.115,.08,.085],[660,880,.17,.065,.17]],
 hit:[[175,55,.17,.15,0,.37]],
 sleep:[[587,587,.47,.056],[440,440,.53,.021,.16],[370,370,.62,.055,.34]],
 alert:[[330,310,.12,.085],[330,310,.13,.075,.145]],
 win:[[587,587,.24,.075],[740,740,.28,.07,.105],[880,880,.29,.068,.21],[1175,1175,.44,.055,.36]]
};
function render(notes){
 const out=new Float32Array(Math.ceil(rate*Math.max(...notes.map(n=>n[2]+(n[4]||0)))));
 let seed=987;
 for(const [from,to,dur,vol,start=0,noise=0] of notes){
  let low=0;
  for(let i=0;i<dur*rate;i++){
   const t=i/rate,u=t/dur;
   seed=seed*16807%2147483647;
   low+=.31*(seed/1073741824-1-low);
   const phase=2*Math.PI*t*(from+(to-from)*u/2);
   const env=Math.min(1,t/.006)*(1-u)**2;
   out[Math.round(start*rate)+i]+=vol*env*((1-noise)*(Math.sin(phase)+.12*Math.sin(2*phase))+noise*low*2);
  }
 }
 return out;
}
function pageSwoosh(){
 const out=new Float32Array(rate*.65);
 let seed=734;
 for(const [start,duration,level] of [[0,.46,.032],[.115,.31,.018],[.225,.29,.012]]){
  let low=0,high=0;
  for(let i=0;i<duration*rate;i++){
   const u=i/(duration*rate),env=Math.sin(Math.PI*u)**2;
   seed=seed*16807%2147483647;
   low+=(.1+.22*env)*(seed/1073741824-1-low);
   high+=.075*(low-high);
   out[Math.round(start*rate)+i]+=level*env*(low-high)*(1+.14*Math.sin(34*u));
  }
 }
 return out;
}

function gravelStep(index){
  const out=new Float32Array(rate*.38);
  let seed=1733+index*79;
  const rand=()=> (seed=seed*16807%2147483647)/2147483647;
  const side=index%2?.946:1,level=side*(.91+.15*rand());
  function contact(at,len,attack,frequency,amount,hiss,hz){
    let a=0,b=0,lo=0,phase=0;
    const coef=1-Math.exp(-6.283*hz/rate);
    for(let i=0;i<len*rate;i++){
      const t=i/rate,env=Math.sin(1.571*Math.min(1,t/attack))**2*Math.exp(-Math.max(0,t-attack)*4/len)*(1-(t/len)**4);
      a+=coef*(rand()*2-1-a);b+=coef*(a-b);lo+=coef*.37*(b-lo);
      phase+=6.283*frequency*side*(1+.29*Math.exp(-t/.016))/rate;
      out[Math.round(at*rate)+i]+=level*env*(amount*(Math.sin(phase)+.32*Math.sin(phase*1.74))+hiss*(b-lo));
    }
  }
  // Soft heel, then the shoe brushes across loose gravel.
  contact(0,.144,.032,130,.0135,.0535,1150);
  contact(.10+rand()*.023,.167,.046,0,0,.0784,2438);
  contact(.264,.089,.024,0,0,.0574,2301);
  for(let n=0;n<36;n++){
    contact(rand()*.23,.016+.024*rand(),.009,320+rand()*720,
      (.002+.011*rand())*.22,.009,1350);
  }
  let a=0,b=0;
  for(let i=0;i<out.length;i++){
    a+=.2*(out[i]-a);b+=.2*(a-b);
    out[i]=b;
  }
  return out;
}

let context,lastCue=-Infinity,nextStep=0,stepIndex=0;
const buffers=new Map();
const byId=id=>document.getElementById(id);
function channel(name){
  const slider=byId(name+'-level'),button=byId(name+'-mute');
  const key='networth-'+name;
  let muted=false,gain;
  try{
    muted=localStorage.getItem(key)==='off';
    const saved=localStorage.getItem(key+'-level');
    if(saved!==null&&Number.isFinite(Number(saved)))slider.value=saved;
  }catch{}
  function sync(){
    const value=Number(slider.value);
    byId(name+'-value').textContent=value+'%';
    button.textContent=muted?'Unmute':'Mute';
    button.setAttribute('aria-label',button.textContent+' '+name);
    if(gain)gain.gain.setTargetAtTime(muted?0:value/100,context.currentTime,.015);
  }
  function save(){
    sync();
    try{
      localStorage.setItem(key,muted?'off':'on');
      localStorage.setItem(key+'-level',slider.value);
    }catch{}
  }
  slider.oninput=()=>{muted=false;save();};
  button.onclick=()=>{muted=!muted;save();};
  sync();
  return {connect(){
    gain=context.createGain();
    gain.gain.value=0;
    gain.connect(context.destination);
    sync();
    return gain;
  },audible:()=>!muted&&Number(slider.value)>0};
}
const music=channel('music'),effects=channel('effects');
let effectsBus;
function start(){
  if(context){context.resume().catch(()=>{});return;}
  if(!window.AudioContext)return;
  try{
    context=new AudioContext();
    context.resume().catch(()=>{});
    effectsBus=effects.connect();
    const musicBus=music.connect();
    const worker=new Worker('/game/music.js');
    worker.onmessage=({data:{rate,stereo}})=>{
      const buffer=context.createBuffer(2,stereo[0].length,rate);
      stereo.forEach((samples,i)=>buffer.copyToChannel(samples,i));
      const source=context.createBufferSource();
      source.buffer=buffer;
      source.loop=true;
      source.connect(musicBus);
      source.start();
      worker.terminate();
    };
    worker.onerror=()=>worker.terminate();
  }catch{console.warn('Game audio unavailable.');}
}
function growl(){
  const out=new Float32Array(rate*1.3);
  let phase=0,rumble=0,seed=43;
  for(let i=0;i<out.length;i++){
    const t=i/rate;
    seed=seed*16807%2147483647;
    rumble+=.057*(seed/1073741824-1-rumble);
    const pulse=(center,width)=>Math.exp(-(((t-center)/width)**2));
    const swell=pulse(.29,.16)+.73*pulse(.66,.18)+.48*pulse(.95,.12);
    const pitch=92+38*pulse(.47,.19)-19*t+7*Math.sin(36*t)+52*rumble;
    phase+=2*Math.PI*pitch/rate;
    out[i]=swell*(.12*Math.sin(phase)+.072*Math.sin(phase*2+.7*Math.sin(19*t))+
      .034*Math.sin(3*phase)+.23*rumble)*(.83+.17*Math.sin(55*t))*Math.min(1,t/.06);
  }
  return out;
}

function toot(){
  const out=new Float32Array(rate*.18);
  let phase=0,seed=1138435814,air=.05766518231261873;
  for(let i=0;i<out.length;i++){
    const t=i/rate,u=t/.18;
    seed=seed*16807%2147483647;
    air+=.18*(seed/1073741824-1-air);
    const flutter=Math.sin(2*Math.PI*(19*t-5*t*t)+.42*Math.sin(83*t));
    phase+=2*Math.PI*146*(1.34-.65*u+.14*flutter+.07*Math.sin(t*36)+.25*air)/rate;
    const rasp=Math.tanh(2.7*(Math.sin(phase)+.43*Math.sin(2*phase+.8)+.23*Math.sin(3*phase)));
    const env=Math.min(1,t/.025,(.18-t)/.09)*(.76+.24*flutter)*.56;
    out[i]=Math.round(env*(rasp+.34*air+.18*Math.sin(phase*4))*13500)/32768;
  }
  return out;
}

const walkers=new Map();
function streetSteps(s){
  if(!effectsBus||!effects.audible()||document.hidden)return;
  const now=context.currentTime,near=[];
  const residents=Town.streetResidents(s);
  const actors=[...residents,...(s.visitors||[]),...(s.returning||[])];
  if(s.officer)actors.push(s.officer);
  for(const a of actors){
    const travel=Math.hypot(a.x-a.prevX,a.y-a.prevY);
    if(!(travel>0&&travel<45)||a.seated||a.remote&&s.realMs-a.received>160)continue;
    const distance=Math.hypot(a.x-s.player.x,a.y-s.player.y);
    if(distance>=165)continue;
    const gain=travel>2&&residents.includes(a) ? .96 : .8;
    near.push({key:a.remote?'visitor:'+a.username:a,volume:gain*(1-distance/165)**2,
      interval:a.remote?.46:travel>2?.31:.52});
  }
  const scale=Math.max(1,near.reduce((sum,a)=>sum+a.volume,0)/1.25);
  for(const {key,volume,interval} of near){
    let gait=walkers.get(key);
    if(!gait){
      gait={next:now+Math.random()*.16,index:Math.floor(Math.random()*8)};
      walkers.set(key,gait);
    }
    if(now<gait.next)continue;
    gait.next=now+interval;
    play('step-'+gait.index,volume/scale);
    gait.index=(gait.index+1)%8;
  }
  for(const [key,gait] of walkers)if(now>gait.next+1)walkers.delete(key);
}
function leaves(pluck){
  const data=new Float32Array(Math.floor(rate*(pluck ? .36 : .24)));
  let previous=0;
  for(let i=0;i<data.length;i++){
    const t=i/data.length,noise=Math.random()*2-1,crisp=noise-previous*.75;
    previous=noise;
    const flutter=.55+.45*Math.sin(t*Math.PI*(pluck?9:5))**2;
    data[i]=crisp*Math.sin(Math.PI*t)*flutter*.12;
    if(pluck&&t<.2)data[i]+=Math.sin(2*Math.PI*680*i/rate)*Math.exp(-24*t)*.14;
  }
  return data;
}
function play(name,volume=1){
  if(!effectsBus||!effects.audible()||document.hidden)return;
  const now=context.currentTime;
  const walking=name==='steps';
  if(walking){
    if(now<nextStep||now-lastCue<.2)return;
    const base=now-nextStep<.08?nextStep:now;
    nextStep=base+(stepIndex%2?.443:.477);
    name='step-'+stepIndex;
    stepIndex=(stepIndex+1)%8;
  }else if(!name.startsWith('step-')){
    if(name==='tap'&&now-lastCue<.07)return;
    lastCue=now;
  }
  if(!buffers.has(name)){
    const data=name==='pluck'||name==='leaves'?leaves(name==='pluck'):name==='growl'?growl():name==='toot'?toot():name.startsWith('step-')?gravelStep(Number(name.slice(5))):name==='paper'?pageSwoosh():render(sounds[name]);
    const buffer=context.createBuffer(1,data.length,rate);
    buffer.copyToChannel(data,0);
    buffers.set(name,buffer);
  }
  const source=context.createBufferSource();
  source.buffer=buffers.get(name);
  if(volume===1)source.connect(effectsBus);
  else{
    const gain=context.createGain();
    gain.gain.value=volume;
    source.connect(gain).connect(effectsBus);
  }
  source.start();
}
for(const id of ['play','online'])byId(id).addEventListener('click',start);
document.addEventListener('visibilitychange',()=>{
  if(context)(document.hidden?context.suspend():context.resume()).catch(()=>{});
});
byId('effects-level').onchange=()=>play('talk');
document.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||button.disabled||button.id==='music-mute')return;
  const id=button.id;
  if(['rumor-open','schedule-open','activity-open'].includes(id))play('paper');
  else if(id.includes('close')||button.closest('form[method="dialog"]')?.querySelector('header')?.contains(button))play('close');
  else if(['music','backpack','talk','emote-open','backpack-alarm'].includes(id))play('open');
  else play('tap');
});
return {play,streetSteps};
})();
