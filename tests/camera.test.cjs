const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const motion={matches:false};
const Town=require('../game/town.js');
const view=vm.createContext({Town,matchMedia:()=>motion});
vm.runInContext(fs.readFileSync(require.resolve('../game/draw.js'),'utf8'),view);

test('the exhaustion wave moves left and right, varies with height and respects reduced motion',()=>{
  const {fatigueStrength,fatigueSourceX}=view;
  assert.equal(fatigueStrength(10),0);
  assert.equal(fatigueStrength(0),0);
  assert.ok(fatigueStrength(1)>fatigueStrength(9));
  const sample=(y,t)=>fatigueSourceX(500,y,1000,600,t,fatigueStrength(1));
  assert.ok(sample(0,900)>500);
  assert.ok(sample(0,2700)<500);
  assert.notEqual(sample(0,900),sample(260,900));
  for(const time of [0,900,2700]){
    const left=fatigueSourceX(0,260,1000,600,time,1);
    const right=fatigueSourceX(1000,260,1000,600,time,1);
    assert.ok(left>=0&&right<=1000);
    assert.ok(Math.abs((left+right)/2-sample(260,time))<1e-6);
  }
  motion.matches=true;
  assert.equal(sample(0,900),500);
});

test('death reverses the opening camera from close to wide',()=>{
  const state={player:{prevX:377,x:377,prevY:245,y:245}};
  const zoom=progress=>view.streetCamera(state,1,{width:760,height:400},progress).zoom;
  assert.ok(zoom(1)>zoom(.5)&&zoom(.5)>zoom(0));
});

test('camera holds at all four corners through zoom and interpolation',()=>{
  const {left,right,top,bottom}=Town.bounds;
  for(const canvas of [{width:390,height:844},{width:1440,height:800},{width:800,height:800}]){
    for(const x of [left,right])for(const y of [top,bottom])for(const progress of [0,.5,1]){
      const cam=view.streetCamera({player:{x,y,prevX:x,prevY:y}},.5,canvas,progress);
      assert.ok(Math.abs(cam.x+(x===right?canvas.width/cam.zoom:0)-x)<1e-6);
      assert.ok(Math.abs(cam.y+(y===bottom?canvas.height/cam.zoom:0)-y)<1e-6);
    }
  }
});

test('walking and pointer routes keep feet, arms and the player label inside the map',()=>{
  const {left,right,top,bottom}=Town.bounds;
  for(const x of [left,right])for(const y of [top,bottom]){
    const s=Town.create(),p=s.player;
    Object.assign(p,{x:x===left?left+60:right-60,y:y===top?top+70:bottom-70});
    const target={x,y};
    const route=Town.destination(p,target);
    for(const point of route){
      let limit=500;
      while(!Town.walk(s,point,3)&&--limit){}
      assert.ok(limit>0);
    }
    const pos=[p.x,p.y];
    Town.walk(s,target,3);
    assert.deepEqual([p.x,p.y],pos);
    assert.ok(p.x-15>=left&&p.x+15<=right&&p.y-41>=top&&p.y+7<=bottom);
  }
});

test('every accessible room has a host for its interior and dialogue',()=>{
  const hosts=vm.runInContext('interiorHosts',view);
  for(const {room} of Town.entrances)assert.ok(hosts[room]?.name,Town.places[room].name);
});

test('repeated Online samples stop the stride at the end of interpolation',()=>{
  vm.runInContext(fs.readFileSync(require.resolve('../game/online.js'),'utf8'),view);
  const first={x:10,y:15,prevX:10,prevY:15,received:0};
  const next={x:15,y:15};
  const moving={...next,...view.interpolation(next,first,50)};
  const repeated={...next,...view.interpolation(next,moving,100)};
  assert.equal(view.actorMoving(repeated,.8),true);
  assert.equal(view.actorMoving(repeated,1),false);
  assert.equal(view.actorMoving(first,0),false);
  assert.equal(view.actorMoving({...next,prevX:10,prevY:15},1),true);
});
