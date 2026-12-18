'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const Town=require('../game/town.js');
const ctx={fillRect(){},drawImage(){},measureText:t=>({width:t.length*6}),save(){},restore(){},translate(){},fillText(){}};
const canvas={getContext:()=>ctx,focus(){},getBoundingClientRect:()=>({left:0,top:0,width:480,height:320})};
const view=vm.createContext({Town,document:{createElement:()=>canvas},matchMedia:()=>({matches:false}),performance});
for(const file of ['draw','interiors'])vm.runInContext(fs.readFileSync(require.resolve('../game/'+file+'.js'),'utf8'),view);
const I=vm.runInContext('Interiors',view);

test('all entrances have a walkable floor, solid furniture, reachable services and an exit',()=>{
  for(const {room} of Town.entrances){
    let opened=null;
    const scene=I.create(canvas,room,box=>opened=box);
    const {body,boxes}=scene;
    assert.ok(I.valid(boxes,body.x,body.y));
    for(let i=0;i<100;i++)scene.move(0,-1,3);
    assert.ok(body.y>boxes[0].y);
    assert.equal(scene.near().i,0);
    for(const index of [1,2,0,3]){
      const box=boxes[index];
      assert.ok(!I.valid(boxes,box.x,box.y));
      opened=null;
      canvas.onpointerdown({button:0,clientX:box.x,clientY:box.y});
      for(let tick=0;tick<240&&!opened;tick++){
        scene.move(0,0,3);
        assert.ok(I.valid(boxes,body.x,body.y));
      }
      assert.equal(opened?.i,index,'room '+room+', station '+index);
      scene.draw(100,Town.create().player,[],.5);
    }
  }
});
