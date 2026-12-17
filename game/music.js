// Window Seat • 75 bpm. Render stereo PCM off the main thread.
const rate=32000, beat=.8, frames=rate*beat*4*24;
const channels=[new Float32Array(frames),new Float32Array(frames)];
function note(start,key,length,level,pan,voice='keys'){
  const omega=2*Math.PI*440*2**((key-69)/12);
  const bass=voice==='bass', bell=voice==='bell';
  for(let i=0;i<length*rate;i++){
    const t=i/rate,x=t*omega;
    const env=Math.min(1,t/(bass?.05:.022))*Math.exp(-t*(bell?1.55:.94))*Math.min(1,(length-t)/.24);
    const tone=Math.sin(x+.22*Math.sin(x*2)*Math.exp(-4*t))+
      (bass?.24:.12)*Math.sin(2.001*x)+(bell?.15:.04)*Math.sin(x*3.01)*Math.exp(-3*t);
    const sample=level*env*tone;
    const j=(Math.round(start*rate)+i)%frames;
    channels[0][j]+=sample*(1-pan);
    channels[1][j]+=sample*(1+pan);
  }
}
// Bass, close voicing, then a sparse melody on swung eighths.
const bars=[
 [38,[54,57,61,64],[0,0,69,73,76,0,73]],
 [35,[54,57,62,66],[71,0,0,69,66]],
 [31,[54,57,59,62],[0,0,62,66,69,0,71]],
 [33,[55,59,62,64],[69,0,0,0,64]],
 [38,[54,57,61,64],[0,69,73,0,76,0,78]],
 [35,[54,57,62,66],[76,0,73,0,71,69]],
 [28,[52,55,59,62],[66,0,67,0,71,0,69]],
 [33,[55,59,61,64],[64]],
 // A fleeting raised fourth over G, resolving into the next bar.
 [31,[54,57,59,62],[71,0,0,74,0,73]],
 [38,[54,57,61,64],[74,0,0,0,69]],
 [31,[55,59,62,66],[0,67,71,74,0,71]],
 [33,[55,57,61,64],[69,0,0,0,0,64,66,67]]
];
for(let bar=0;bar<24;bar++){
  const [root,chord,phrase]=bars[bar%12],start=bar*4*beat;
  note(start,root,3.1,.116,0,'bass');
  if(bar%4!==3)note(start+2.56*beat,root+12,1,.047,0,'bass');
  chord.forEach((key,i)=>{
    note(start+i*(bar>=12?.14:.034),key,3.8,.055,i*.16-.28);
    if(bar%4!==3)note(start+beat*(2+i*.055),key,1.55,.024,.18-i*.12);
  });
  phrase.forEach((key,i)=>{
    if(key&&!(bar>=12&&bar%3===1))
      note(start+beat*(i*.5+i%2*.065),key,3.6,.077,.12,'bell');
  });
}

const taps=[[.083,.12],[.31,.09],[.6,.15],[1.2,.07]];
const stereo=channels.map((samples,c)=>{
  const output=new Float32Array(frames);
  const delays=taps.map(([delay])=>Math.round(rate*(delay+c*.019)));
  for(let i=0;i<frames;i++){
    let mix=samples[i];
    for(let j=0;j<taps.length;j++)
      mix+=samples[(i+frames-delays[j])%frames]*taps[j][1];
    output[i]=Math.tanh(mix*1.6);
  }
  return output;
});
postMessage({rate,stereo},stereo.map(channel=>channel.buffer));
