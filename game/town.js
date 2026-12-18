// The simulation takes elapsed game ticks and player intents. No DOM, clock, or I/O.
'use strict';
const Town = (() => {
  const places = [
    {name:'Diner', x:135, y:165, door:{x:207,y:155}},
    {name:'The Corp', x:380, y:165, door:{x:456,y:155}},
    {name:'Gym', x:575, y:165, door:{x:620,y:155}},
    {name:'Market', x:135, y:250, door:{x:135,y:376}},
    {name:'Bus stop', x:380, y:250},
    {name:'Apartments', x:625, y:250, door:{x:625,y:381}},
    {name:'Town Hall', x:485, y:250, door:{x:485,y:367}},
    {name:'Bar', x:270, y:250, door:{x:270,y:367}},
    {name:'Doctor', x:700, y:165, door:{x:723,y:155}},
    {name:'Bank', x:945, y:159, door:{x:945,y:159}},
    {name:'Newspaper', x:473, y:-62, door:{x:473,y:-62}},
    {name:'Laundromat', x:-163, y:259, door:{x:-163,y:380}},
    {name:'Temp Agency', x:965, y:259, door:{x:965,y:380}},
    {name:'Clothes Shop',x:279,y:-82,door:{x:279,y:-82}},
    {name:'Library',x:99,y:-100,door:{x:99,y:-100}},
    {name:'School',x:661,y:-133,door:{x:661,y:-133}},
    {name:'Police Station',x:948,y:-101,door:{x:948,y:-101}}
  ];
  const hours=[[8,23],[8,17],[6,22],[8,22],null,null,[9,17],[16,2],[9,17],[8,17],[9,18],[8,21],[8,17],[8,22],[8,23],[8,18],null];
  const cashLimit=150;
  function isOpen(s,room){
    const schedule=hours[room];
    if(!schedule)return true;
    const {hour}=clock(s);
    const [opens,closes]=schedule;
    return opens<closes?hour>=opens&&hour<closes:hour>=opens||hour<closes;
  }
  function openingWait(s,room){
    if(isOpen(s,room))return null;
    const start=hours[room][0]*60*ticksPerMinute;
    const now=(s.time+ticksPerDay/3)%ticksPerDay;
    return {ticks:(start-now+ticksPerDay)%ticksPerDay,tomorrow:now>start};
  }
  function waitForOpening(s,room){
    const wait=openingWait(s,room);
    if(s.online||!wait||s.player.ending)return false;
    s.player.target=null;
    advanceClock(s,wait.ticks);
    if(!s.player.ending)advancePeriod(s);
    return true;
  }
  // Never despawn a nearby passerby just because a nap changed the hour.
  const passersby=new WeakMap();
  function streetResidents(s){
    const {hour}=clock(s);
    const count=hour>=9&&hour<19?6:hour>=7&&hour<23?4:2;
    const visible=count===4&&clock(s).day===1?[...s.people.slice(0,3),s.people[5]]:s.people.slice(0,count);
    const retained=passersby.get(s);
    if(retained){
      for(const a of retained){
        if(a.shiftEnd>s.time||distance(a,s.player)>400)retained.delete(a);
        else if(!visible.includes(a))visible.push(a);
      }
      if(!retained.size)passersby.delete(s);
    }
    return visible.filter(a=>!(a.shiftEnd>s.time));
  }
  const bounds={left:-560,right:1320,top:-420,bottom:820};
  // Each open storefront pairs its collision footprint with one room.
  const storefronts=[
    [0,[35,43,233,148]],[1,[275,35,482,147]],[2,[540,42,646,147]],[8,[657,42,749,147]],
    [3,[38,272,232,369]],[7,[238,272,308,360]],[6,[445,275,523,360]],[5,[532,270,715,374]],
    [9,[850,47,970,152]],[10,[390,-167,510,-68]],[11,[-255,274,-130,373]],[12,[885,274,1005,373]],[13,[205,-186,352,-89]],[14,[29,-207,168,-107]],[15,[600,-220,722,-140]],[16,[881,-204,1018,-108]]
  ];
  const extraBuildings=[
    [[-527,-235,-410,-144],0], [[-520,4,-404,104],1], [[-513,293,-403,386],2],
    [[-290,-230,-155,-153],1], [[-291,-22,-162,69],2],
    [[1031,-187,1087,-102],2],
    [[1187,32,1293,140],1], [[1188,281,1300,380],0],
    [[-236,570,-111,660],0], [[41,562,183,655],2], [[316,578,446,671],1],
    [[579,561,724,660],0], [[935,569,1055,660],2]
  ];
  const buildings=[
    ...storefronts.map(([,footprint])=>footprint),
    ...extraBuildings.map(([footprint])=>footprint)
  ];
  const entrances=storefronts.map(([room,footprint])=>({room,footprint,door:places[room].door}));
  function decorativeDoor(footprint){
    const [left,top,right]=footprint;
    return {x:Math.round((left+right)/2),y:top-9};
  }
  const ticksPerMinute=1200;
  const clockRate=5;
  const ticksPerDay=ticksPerMinute*1440;
  const fullFoodTicks=2*ticksPerDay;
  const ticksPerMonth=ticksPerDay*30;
  // California statewide minimum wage effective January 1, 2026.
  const minimumHourly=16.90;
  const roundMoney=value=>Math.round(value*100)/100;
  const money=value=>Number.isInteger(value)?String(value):value.toFixed(2);
  const minimumPay=minutes=>roundMoney(minimumHourly*minutes/60);
  const balance={
    shower:{minutes:15,price:3},
    laundry:{minutes:40,price:4},
    temp:{minutes:120,energy:14,pay:minimumPay(120),window:90},
    study:{minutes:60,gain:4,energy:6},
    weights:{minutes:45,gain:5,energy:8,price:5},
    cardio:{minutes:30,gain:4,energy:5},
    socialize:{minutes:30,gain:3,energy:4},
    checkup:{minutes:30},
    scuffle:{minutes:15},
    snack:{gain:12,price:4},
    technique:{minutes:45,gain:3,energy:4},
    workshop:{minutes:60,gain:4,intelligence:5,energy:6,price:10},
    tuition:{minutes:60,gain:6,intelligence:9,energy:6,price:25},
    stock:{minutes:60,pay:minimumPay(60),energy:9},
    delivery:{minutes:90,pay:minimumPay(90),energy:15},
    shifts:[
      null,{pay:minimumPay(240),energy:15,hours:4},{pay:141,energy:20,hours:6},
      {pay:219,energy:22,hours:6},{pay:348,energy:24,hours:6}
    ]
  };
  const roomsForRent=[
    {name:'Room in a shared apartment',price:995,cancelFee:100,recovery:70},
    {name:'Studio',price:1742,cancelFee:175,recovery:78},
    {name:'One-bedroom',price:1793,cancelFee:180,recovery:85},
    {name:'Two-bedroom',price:2201,cancelFee:220,recovery:90},
    {name:'Luxury apartment',price:4000,cancelFee:400,recovery:96},
    {name:'Penthouse',price:6500,cancelFee:650,recovery:100}
  ];
  const leaseActions={sleep:roomsForRent.length,cancel:roomsForRent.length+1,alarm:roomsForRent.length+2,shower:roomsForRent.length+3};
  function clock(s){
    const minutes=8*60+Math.floor(s.time/ticksPerMinute);
    return {day:Math.floor(minutes/1440)+1,hour:Math.floor(minutes/60)%24,minute:minutes%60};
  }
  function doorAt(player){
    return entrances.find(({footprint,door})=>
      distance(player,door)<=12&&!insideBuilding(player.x,player.y,footprint))?.room??-1;
  }
  const cast = [
    ['Virginia','#86bf84',3,0], ['Darrow','#d8745d',4,1], ['Alia','#a289bf',1,2],
    ['Duncan','#d6a254',5,3], ['Luke','#719bb9',2,4], ['Leia','#d786a0',0,5]
  ];
  const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
  function create(marketSeed=Math.floor(Math.random()*4294967296)){
    const goals = ['a market stall', 'a security deposit', 'a printing press', 'a workbench', 'tuition', 'a food cart'];
    const people = cast.map(([name,color,home,id]) => ({
      name,color,home,id,x:places[home].x+id*2,y:places[home].y,target:home,
      goal:goals[id], savingsTarget:48+id*12, cash:6+id*4, knows:-1, rest:12+id*8, version:0, shifts:0, plan:'visiting'
    }));
    return {marketSeed,tick:0,time:0,people,player:{x:377,y:245,target:null,speedMultiplier:1,cash:69,checking:0,accountOpen:false,savings:0,fundShares:0,energy:50,foodEnergy:0,hasEaten:false,lastMeal:0,foodCapacity:fullFoodTicks,foodReserve:fullFoodTicks*65/100,awakeTicks:0,showeredAt:0,washedAt:0,health:80,strength:20,intelligence:20,charisma:20,fitness:20,checkupAt:0,steps:0,bag:{snacks:0},knows:-1,rank:0,shifts:0,baggy:false,evidence:false,ordinance:false,victory:false},issue:0,
      claimed:null,log:[],rumors:{reports:[],passedBy:null,deliveryTick:null,heardByKit:false,confidence:false}};
  }
  function note(s,msg){s.log.unshift(msg);s.log.length=Math.min(5,s.log.length);}
  function advance(a,dest,speed){
    const d=distance(a,dest);
    if(d<=speed){a.x=dest.x;a.y=dest.y;return true;}
    a.x+=(dest.x-a.x)*speed/d;a.y+=(dest.y-a.y)*speed/d;return false;
  }
  function learn(s,a){a.knows=s.issue; a.version=(a.version||0)+1;}
  function claim(s,a){
    if(!isOpen(s,0)||s.claimed || a.knows!==s.issue || distance(a,places[0])>26)return false;
    s.claimed=a.name;a.cash+=balance.shifts[1].pay;
    a.shifts++;
    note(s,a.name+' covered a diner shift.');
    return true;
  }
  function choices(s,a){
    return isOpen(s,0)&&a.knows===s.issue&&!s.claimed ? ['work','visit','seek'] : ['visit','seek'];
  }
  function decide(s,a,action){
    if(!choices(s,a).includes(action))return false;
    a.version++;a.plan=action;
    delete a.bench;a.seated=false;
    a.intentUntil=s.tick+40;
    delete a.path;
    a.target=action==='work'?0:action==='seek'?4:(a.target+1+a.id%3)%places.length;
    return true;
  }
  function energyDepleted(p){
    if(p.energy>0||p.ending)return p.ending==='energy';
    p.energy=0;
    p.health=0;
    p.ending='energy';
    p.walking=false;
    p.target=null;
    p.route=[];
    return true;
  }
  function exert(p,amount){
    if(p.energy<amount)return false;
    p.energy-=amount;
    return !energyDepleted(p);
  }
  const tired='Too tired for this. Sleep outside or rent a room at the Apartments.';
  function insideBuilding(x,y,[left,top,right,bottom]){
    return x>=left&&x<=right&&y>=top&&y<=bottom;
  }
  let props=[],corners=[],edgeCache=[];
  function setScenery(boxes){
    props=boxes;edgeCache=[];
    corners=[...buildings,...props].flatMap(([l,t,r,b])=>[
      {x:l-2,y:t-2},{x:r+2,y:t-2},{x:l-2,y:b+2},{x:r+2,y:b+2}
    ]).filter(p=>!buildings.some(box=>insideBuilding(p.x,p.y,box))&&!solid(p));
  }
  function solid(p){return props.some(box=>insideBuilding(p.x,p.y,box));}
  // A saved position may be inside a newly added prop. Allow walking out.
  function crosses(from,to,boxes){
    const dx=to.x-from.x,dy=to.y-from.y;
    const minX=Math.min(from.x,to.x),maxX=Math.max(from.x,to.x);
    const minY=Math.min(from.y,to.y),maxY=Math.max(from.y,to.y);
    for(const box of boxes){
      if(maxX<box[0]||minX>box[2]||maxY<box[1]||minY>box[3])continue;
      if(boxes===props&&insideBuilding(from.x,from.y,box))continue;
      const x1=dx?(box[0]-from.x)/dx:-Infinity,x2=dx?(box[2]-from.x)/dx:Infinity;
      const y1=dy?(box[1]-from.y)/dy:-Infinity,y2=dy?(box[3]-from.y)/dy:Infinity;
      if(Math.max(0,Math.min(x1,x2),Math.min(y1,y2))<=Math.min(1,Math.max(x1,x2),Math.max(y1,y2)))return true;
    }
    return false;
  }
  function clearPath(from,to){return !crosses(from,to,buildings)&&!crosses(from,to,props);}
  function openPoint(p){
    if(!solid(p))return p;
    for(let r=1;r<=48;r++){
      for(const [dx,dy] of [[0,r],[0,-r],[r,0],[-r,0]]){
        const q={x:p.x+dx,y:p.y+dy};
        if(!solid(q)&&!buildings.some(box=>insideBuilding(q.x,q.y,box)))return q;
      }
    }
    return p;
  }
  setScenery([]);
  // The position is at the feet. Leave room for the walk cycle and emotes.
  function walkPoint(point){
    const x=Math.max(bounds.left+16,Math.min(bounds.right-16,point.x));
    const y=Math.max(bounds.top+44,Math.min(bounds.bottom-9,point.y));
    return x===point.x&&y===point.y?point:{x,y};
  }
  function destination(player,point){
    point=walkPoint(point);
    const building=buildings.findIndex(bounds=>insideBuilding(point.x,point.y,bounds));
    const room=building<0?doorAt(point):storefronts[building]?.[0];
    const target=openPoint(places[room]?.door||(building>=storefronts.length?decorativeDoor(buildings[building]):point));
    if(clearPath(player,target))return [target];
    // A* on obstacle corners. Check sight lines lazily and reuse the static
    // edges across residents, police and tap-to-walk routes.
    const nodes=[player,target,...corners];
    const costs=nodes.map(()=>Infinity),previous=nodes.map(()=>-1);
    const remaining=nodes.map(n=>distance(n,target));
    const pending=new Set([0]);
    costs[0]=0;
    while(pending.size){
      let current=-1;
      for(const i of pending)if(current<0||costs[i]+remaining[i]<costs[current]+remaining[current])current=i;
      if(current===1){
        const route=[];
        for(let index=1;index>0;index=previous[index])route.unshift(nodes[index]);
        return route;
      }
      pending.delete(current);
      const here=nodes[current];
      for(let next=1;next<nodes.length;next++){
        const there=nodes[next],cost=costs[current]+distance(here,there);
        if(cost>=costs[next]||cost+remaining[next]>=costs[1])continue;
        if(current>=2&&next>=2){
          const edges=edgeCache[current-2]??=new Int8Array(corners.length);
          if(!edges[next-2])edges[next-2]=clearPath(here,there)?1:-1;
          if(edges[next-2]<0)continue;
        }else if(!clearPath(here,there))continue;
        costs[next]=cost;previous[next]=current;pending.add(next);
      }
    }
    return [{x:player.x,y:player.y}];
  }
  function energyLevel(energy){
    return energy<10?'exhausted':energy<30?'tired':energy<=60?'steady':'fresh';
  }
  function walkingFactor(s){
    if(s.player.speedMultiplier>1)return 1;
    if(s.player.energy<10)return .25;
    // Ease down from normal speed at 30% food to 60% speed when empty.
    return .6+.4*Math.min(1,foodPercent(s)/30);
  }
  // Transient street physics runs once per live tick. Fast-forwarded work,
  // sleep and saves don't move traffic or replay horns.
  const trafficByTown=new WeakMap();
  const avenue=x=>205+Math.round(9*Math.sin((x-245)/124)+27*Math.sin(Math.min(0,x)/165));
  const sideRoads=[
      [[-353,avenue(-353)],[-332,54],[-354,-122],[-351,-300],[-98,-298],[215,-252],[369,-305],[653,-306],[811,-248],[776,-67],[801,avenue(801)]],
      [[-353,avenue(-353)],[-353,333],[-296,459],[-132,497],[121,457],[298,424],[535,461],[783,444],[846,330],[801,avenue(801)]],
      [[-80,-294],[-39,-168],[-99,-28],[-14,75],[-49,avenue(-49)]],
      [[-86,-55],[89,-26],[246,-26],[446,-17],[575,-30],[778,-76]],
      [[548,-35],[547,-151],[591,-304]],
      [[1136,-460],[1140,-103],[1097,70],[1116,avenue(1116)],[1133,436],[1085,525],[771,507],[752,445]],
      [[-614,566],[-351,509],[-306,433]],
      [[-129,497],[-56,590],[-68,756],[199,719],[457,756],[739,714],[876,759],[1123,707],[1085,525]],
      [[535,461],[497,573],[520,743]]];
  // Sample the same quadratic curves as streets(), indexed by distance.
  function makeRoute(path){
    const points=[];
    let length=0;
    function add(x,y){
      const last=points.at(-1);
      if(last)length+=Math.hypot(x-last.x,y-last.y);
      points.push({x,y,length});
    }
    add(...path[0]);
    for(let i=1;i<path.length-1;i++){
      const start=points.at(-1),[x,y]=path[i],[nx,ny]=path[i+1];
      for(let n=1;n<=48;n++){
        const t=n/48,u=1-t;
        add(u*u*start.x+2*t*u*x+t*t*(x+nx)/2,u*u*start.y+2*t*u*y+t*t*(y+ny)/2);
      }
    }
    add(...path.at(-1));
    return {points,length};
  }
  const roadRoutes=sideRoads.map(makeRoute);
  const sidewalks=[...roadRoutes,makeRoute(Array.from({length:96},(_,i)=>{
    const x=bounds.left+i*20;
    return [x,avenue(x)];
  }))];
  // Connect sections of the painted roads. Trim each approaching lane before
  // the intersection so the quadratic turn finishes on the departing lane.
  function drive(legs,closed=true){
    function sample(road,d){
      const p=position(road,Math.min(d,road.length-.001),.001);
      return [p.x,p.y];
    }
    function nearest(road,[x,y]){
      let best=Infinity,at=0;
      for(let d=0;d<=road.length;d+=3){
        const [px,py]=sample(road,d),dist=Math.hypot(px-x,py-y);
        if(dist<best){best=dist;at=d;}
      }
      return at;
    }
    const path=[];
    for(let i=0;i<legs.length;i++){
      const [index,start,end]=legs[i],road=sidewalks[index];
      const a=nearest(road,start),b=nearest(road,end),sign=Math.sign(b-a);
      const first=a+(closed||i?27*sign:0),last=b-(closed||i<legs.length-1?27*sign:0);
      const n=Math.max(1,Math.round(Math.abs(last-first)/24));
      for(let j=0;j<=n;j++)path.push(sample(road,first+(last-first)*j/n));
      if(closed||i<legs.length-1)path.push(end);
    }
    if(closed){
      const [x,y]=path[0],[u,v]=path.at(-1),mid=[(x+u)/2,(y+v)/2];
      path.unshift(mid);path.push(mid);
    }
    return makeRoute(path);
  }
  const west=[-353,avenue(-353)],east=[801,avenue(801)],center=[-49,avenue(-49)];
  const nw=[-80,-288],ne=[591,-296],cross=[548,-27],junction=[-76,-50],bend=[784,-76];
  const sw=[-129,486],south=[535,454],se=[752,440],bottom=[520,744],fork=[1090,510];
  const drives=[
    drive([[0,west,east],[1,east,west]]),
    drive([[0,nw,ne],[4,ne,cross],[3,cross,junction],[2,junction,nw]]),
    drive([[0,west,nw],[2,nw,center],[9,center,west]]),
    drive([[8,south,bottom],[7,bottom,sw],[1,sw,south]]),
    drive([[1,south,se],[5,se,fork],[7,fork,bottom],[8,bottom,south]]),
    drive([[4,cross,ne],[0,ne,bend],[3,bend,cross]]),
    drive([[6,[-614,566],[-300,435]],[1,[-300,435],se],[5,se,[1136,-460]]],false)
  ];
  function position(route,travel,offset){
    const {length,points}=route;
    const turn=Math.PI*offset,half=length+turn;
    const forward=travel<half,along=travel%half;
    const distance=forward?Math.min(length,along):Math.max(0,length-along);
    let low=0,high=points.length-1;
    while(high-low>1){
      const mid=(low+high)>>1;
      if(points[mid].length<distance)low=mid;else high=mid;
    }
    const a=points[low],b=points[high],fraction=(distance-a.length)/(b.length-a.length);
    const angle=Math.atan2(b.y-a.y,b.x-a.x)-(forward?0:Math.PI)-Math.max(0,along-length)/offset;
    return {x:a.x+(b.x-a.x)*fraction-offset*Math.sin(angle),
      y:a.y+(b.y-a.y)*fraction+offset*Math.cos(angle),angle};
  }
  const palette=['#ce634b','#4d8198','#c09346','#79699a','#549279','#ebe1ba'];
  function spawn(route,index,offset,fraction){
    const travel=route.length*fraction,point=position(route,travel,offset);
    return {...point,prevX:point.x,prevY:point.y,route,travel,offset,direction:1,
      color:palette[index%palette.length],waiting:0,id:100+index};
  }
  const walkersByTown=new WeakMap();
  function walkers(s){
    if(!walkersByTown.has(s)){
      const crowd=sidewalks.flatMap((route,i)=>route.length>900?
        [spawn(route,i,30,.25),spawn(route,i+11,30,1.35)]:[spawn(route,i,30,.52)]);
      walkersByTown.set(s,crowd);
    }
    return walkersByTown.get(s);
  }
  function advanceWalker(actor,speed,cars){
    actor.prevX=actor.x;
    actor.prevY=actor.y;
    const travel=(actor.travel+speed)%(2*(actor.route.length+Math.PI*actor.offset));
    const goal=position(actor.route,travel,actor.offset);
    const next={x:actor.x,y:actor.y};
    const arrived=advance(next,goal,speed+1e-6);
    if(cars.some(car=>carContact(next,car))||!clearPath(actor,next))return;
    Object.assign(actor,next,{angle:goal.angle});
    if(arrived)actor.travel=travel;
  }
  function driveStep(car,speed){
    const travel=(car.travel+speed)%car.route.length;
    return {...position(car.route,travel,car.offset),travel,route:car.route};
  }
  // Project the pedestrian onto the car's forward and right axes.
  function bumper(a,car){
    const dx=a.x-car.x,dy=a.y-car.y,c=Math.cos(car.angle),s=Math.sin(car.angle);
    return {along:dx*c+dy*s,across:dy*c-dx*s,c,s};
  }
  function routeContact(a,car){
    const {along,across}=bumper(a,car);
    return Math.abs(along)<carHalfWidth+6&&Math.abs(across)<11;
  }
  function routePush(a,front){
    const {along,across,c,s}=bumper(a,front);
    const side=along<carHalfWidth+3;
    const lateral=side?Math.sign(across||1)*11.01-across:1.25;
    const forward=side||Math.abs(across+lateral)>=11?0:carHalfWidth+6.01-along;
    return {x:a.x+c*forward-s*lateral,y:a.y+s*forward+c*lateral};
  }
  const carHalfWidth=30;
  const lane=(x,d)=>avenue(x)+10*d;
  function traffic(s){
    if(!trafficByTown.has(s)){
      const cars=[[-211,1,'#c35239'],[872,-1,'#e1b05b'],[1260,1,'#467e85'],[164,-1,'#e9dfbc']]
        .map(([x,direction,color])=>({x,prevX:x,direction,color,waiting:0}));
      [0,0,1,2,3,4,5,6,6].forEach((index,i)=>{
        cars.push(spawn(drives[index],i,10,[.09,.59,.38,.67,.32,.44,.49,.12,.76][i]));
      });
      trafficByTown.set(s,cars);
    }
    return trafficByTown.get(s);
  }
  function carContact(a,car){
    if(car.route)return routeContact(a,car);
    return Math.abs(a.x-car.x)<carHalfWidth+6&&Math.abs(a.y-lane(car.x,car.direction))<11;
  }
  function bodyDistance(a,b){
    return Math.hypot(a.x-b.x,(a.y-b.y)*1.4);
  }
  function pedestrians(s){
    return [...streetResidents(s),...walkers(s),...(s.visitors||[]),...(s.returning||[]),...(s.officer&&!s.officer.escorting?[s.officer]:[])];
  }
  const speech=new WeakMap();
  const events={
    roadNap:'You saw the player sleeping in the road',
    Push:'The player pushed you',Hug:'The player hugged you',Smooch:'The player gave you a kiss',
    bump:'The player bumped into you',hit:'The player punched you',witness:'You saw the player punch someone',
    love:'The player farted and you felt smitten',faint:'You fainted from the player’s fart',
    flee:'You ran from the player’s fart',growl:'You heard the player’s stomach growl',
    horn:'A driver honked at you',lunch:'You shared lunch with the player',beg:'The player asked you for change'
  };
  function recent(s,a){
    return a.encounter?.until>s.tick&&a.encounter.day===clock(s).day?a.encounter.kind:null;
  }
  function speaking(s){
    const line=speech.get(s);
    return line?.until>s.tick?line:null;
  }
  function say(s,a,line,duration=72){
    speech.set(s,{id:a.id,line,until:s.tick+duration,cooldown:s.tick+duration+20});
  }
  const attention=new WeakMap();
  function busy(s,a){
    return a.plan==='work'||a.plan==='cover'||a.social?.cooldown>s.tick||s.tick<a.wakeAt;
  }
  function listener(s){
    const current=attention.get(s);
    const available=a=>inReach(s,a)&&!(s.tick<a.wakeAt)&&!fartCloud(s)?.reactions.has(a);
    if(current?.end>s.tick&&available(current.a)&&!busy(s,current.a))return current.a;
    return streetResidents(s).filter(available)
      .sort((a,b)=>distance(s.player,a)-distance(s.player,b))[0];
  }
  function attend(s,a,spoken=false){
    if(!a||busy(s,a)||!inReach(s,a)){
      attention.delete(s);
      return;
    }
    let wait=attention.get(s);
    if(wait?.a!==a){
      wait={a,ask:s.tick+200,end:s.tick+245};
      attention.set(s,wait);
    }
    if(spoken){
      wait.ask=Infinity;
      wait.end=s.tick+200;
    }else if(wait.ask!==Infinity&&s.tick>=wait.ask&&s.tick<wait.end&&!speaking(s)){
      const lines=['Need a hand?','You stopped me for…?','Was there something?','Well?','Hey, what’s up?','Are we just staring now?'];
      const familiar=['Everything okay?','Out with it, buddy.','Something on your mind?','Yeah, friend?','Need me for something?','Spill it already!'];
      say(s,a,(friendship(s,a)>=2?familiar:lines)[a.id],42);
      wait.ask=Infinity;
      wait.end=s.tick+42;
    }
    return s.tick<wait.end?a:null;
  }
  function encounter(s,a,kind,line){
    const repeat=recent(s,a)===kind;
    a.encounter={kind,day:clock(s).day,until:s.tick+1200};
    if(!line||s.tick<a.wakeAt||speech.get(s)?.cooldown>s.tick)return;
    speech.set(s,{id:a.id,line:repeat&&kind==='bump'?'Again?! Give me space!':line,until:s.tick+42,cooldown:s.tick+75});
  }
  function witnesses(s,origin,radius){
    return streetResidents(s).filter(a=>!(s.tick<a.wakeAt)&&distance(origin,a)<=radius&&clearPath(origin,a))
      .sort((a,b)=>distance(origin,a)-distance(origin,b));
  }
  function stepOutdoorSleep(s,scene,onRoad){
    // Rest has its own clock. Only advance street motion here.
    for(const actor of [s.player,...s.people]){
      actor.prevX=actor.x;actor.prevY=actor.y;
    }
    step(s,null,false);
    if(!scene.warned&&onRoad(s.player)&&!(speech.get(s)?.cooldown>s.tick)){
      const witness=witnesses(s,s.player,85)[0];
      if(witness){
        const lines=['This is a road!','Move! Cars use this!','Seriously? Right here?',
          'You’re blocking traffic!','Try the bench!','Get out of the road!'];
        encounter(s,witness,'roadNap',lines[witness.id]);
        scene.warned=true;
      }
    }
    return stepTraffic(s,true);
  }
  function bump(s,a){
    if(a.contact||s.tick<a.wakeAt||fartCloud(s)?.reactions.has(a))return;
    a.contact=true;
    if(a.bumpReady>s.tick)return;
    a.bumpReady=s.tick+100;
    a.pauseUntil=s.tick+16;
    const lines=['Hey, careful!','Watch where you’re going!','Ow! I’m right here!','Move.','Whoa! Easy!','Excuse YOU!'];
    encounter(s,a,'bump',a.social?.hurt?'Stay away from me!':friendship(s,a)>=2?'Easy, it’s me!':lines[a.id]);
  }
  function walkStreet(s,from,to){
    const cars=trafficByTown.get(s);
    if(!cars)return to;
    const bodies=pedestrians(s).filter(a=>a!==s.player&&!a.hidden);
    const count=Math.max(1,Math.ceil(distance(from,to)/2));
    let current=from;
    for(let i=0;i<count;i++){
      const next={x:from.x+(to.x-from.x)*(i+1)/count,y:from.y+(to.y-from.y)*(i+1)/count};
      if(cars.some(car=>carContact(next,car))||buildings.some(box=>insideBuilding(next.x,next.y,box)))break;
      const contact=bodies.find(a=>bodyDistance(next,a)<14);
      if(!contact){
        current=next;
        // A pedestrian can keep walking through an overlap left by an
        // earlier contact, while remaining outside the other body.
        continue;
      }
      if(!s.player.target&&s.people.includes(contact))bump(s,contact);
      const dx=next.x-current.x,dy=next.y-current.y;
      if(i===0&&!s.player.target&&(s.people.includes(contact)||walkers(s).includes(contact))&&!(s.tick<contact.wakeAt)){
        const length=Math.hypot(dx,dy);
        const push={x:contact.x+.6*dx/length,y:contact.y+.6*dy/length};
        const follow={x:current.x+.59*dx/length,y:current.y+.59*dy/length};
        if(bodyDistance(follow,push)>=14&&clearPath(contact,push)&&clearPath(current,follow)&&
          !cars.some(car=>carContact(push,car)||carContact(follow,car))&&
          !bodies.some(other=>other!==contact&&(bodyDistance(push,other)<14||bodyDistance(follow,other)<14))){
          Object.assign(contact,push);
          if(walkers(s).includes(contact))contact.pauseUntil=s.tick+6;
          return follow;
        }
      }
      const normal=bodyDistance(current,contact)||1;
      const nx=(current.x-contact.x)/normal,ny=(current.y-contact.y)/normal;
      const tangent=dx*nx+dy*ny*1.96;
      const slide={x:current.x+dx-tangent*nx,y:current.y+dy-tangent*ny};
      if(distance(current,slide)>.01&&bodyDistance(slide,contact)+1e-8>=Math.min(14,normal)&&
        !bodies.some(other=>other!==contact&&bodyDistance(slide,other)<14)&&
        !cars.some(car=>carContact(slide,car))&&clearPath(current,slide)){
        current=slide;
        continue;
      }
      // Stop this movement at the contact plane. No shoving or snap-back.
      break;
    }
    return current;
  }
  // Resolve overlap along the contact normal. Share the correction between
  // two residents, preserving network positions and the player's input.
  function separate(a,b,cars,anchor){
    const gap=bodyDistance(a,b);
    if(gap>=14)return;
    const nx=gap?(a.x-b.x)/gap:1,ny=gap?(a.y-b.y)/gap:0;
    function move(body,amount){
      const next=walkPoint({x:body.x+nx*amount,y:body.y+ny*amount});
      if(cars.some(car=>carContact(next,car))||!clearPath(body,next))return false;
      Object.assign(body,next);
      return true;
    }
    const overlap=14.01-gap;
    if(overlap<=0)return;
    const share=b.remote||b===anchor?0:.5;
    const moved=share>0&&move(b,-overlap*share);
    if(!move(a,overlap*(moved?1-share:1))&&moved)move(b,-overlap*share);
  }
  function stepTraffic(s,outside=true){
    const cars=traffic(s),people=pedestrians(s);
    const playerHere=outside&&!s.officer?.escorting&&!s.player.hidden&&!s.player.jailed&&!s.player.ending;
    if(playerHere)people.unshift(s.player);
    // Visitors own their network positions. Move local bodies out of their way.
    const fixed=people.filter(a=>a.remote);
    const locals=people.filter(a=>!a.remote);
    for(const a of locals){
      for(const car of cars){
        if(car.route||!carContact(a,car))continue;
        const y=lane(car.x,car.direction);
        const dx=carHalfWidth+6-Math.abs(a.x-car.x),dy=11-Math.abs(a.y-y);
        if(dx<dy)a.x+=a.x<car.x?-dx:dx;
        else a.y=y+(a.y<y?-11:11);
      }
    }
    for(const walker of walkers(s)){
      if(s.tick<walker.pauseUntil||s.tick<walker.wakeAt||joinDance(s,walker)){
        walker.prevX=walker.x;
        walker.prevY=walker.y;
      }else advanceWalker(walker,.75,cars);
    }
    const placed=[...fixed];
    for(const a of locals){
      for(const b of placed)separate(a,b,cars,s.player);
      placed.push(a);
    }
    let horn=0;
    for(const car of cars){
      const d=car.direction;
      car.prevX=car.x;
      if(car.route)car.prevY=car.y;
      const next=car.x+2.3*d;
      const preview=car.route?driveStep(car,2.1):{x:next,direction:d};
      const ahead=people.find(a=>{
        if(car.route){
          const {along,across}=bumper(a,car);
          return along>=carHalfWidth&&((along<carHalfWidth+16&&Math.abs(across)<12)||routeContact(a,preview));
        }
        const distance=(a.x-car.x)*d;
        return distance>=carHalfWidth&&distance<carHalfWidth+16&&Math.abs(a.y-lane(next,d))<12;
      });
      const queued=!car.route&&cars.some(b=>!b.route&&b.direction===d&&(b.x-car.x)*d>0&&(b.x-car.x)*d<2*carHalfWidth+10);
      // A bend can bring the same person back in front of the bumper.
      // Keep creeping until they have cleared the car instead of honking twice.
      if(car.route&&car.yieldingTo){
        const {along,across}=bumper(car.yieldingTo,car);
        if(!people.includes(car.yieldingTo)||along<0||along>50||Math.abs(across)>30)delete car.yieldingTo;
      }
      car.waiting=ahead?car.yieldingTo===ahead?14:car.waiting+1:0;
      if(car.route&&car.waiting===14)car.yieldingTo=ahead;
      if(car.waiting===9){
        car.beepUntil=s.tick+8;
        if(s.people.includes(ahead))encounter(s,ahead,'horn','I’m moving!');
        if(playerHere)horn=Math.max(horn,1-Math.hypot(s.player.x-car.x,s.player.y-(car.route?car.y:lane(car.x,d)))/230);
      }
      // Brake first. At walking speed, transfer the bumper's travel to
      // the body and slide it toward the shoulder until the lane clears.
      car.blocked=queued||!!ahead&&car.waiting<14;
      if(car.blocked)continue;
      const front=car.route?(ahead?driveStep(car,.65):preview):{x:car.x+(ahead ? .65 : 2.3)*d,direction:d};
      const pushes=[];
      for(const a of people){
        let pushed;
        if(car.route){
          if(!routeContact(a,front))continue;
          pushed=routePush(a,front);
        }else{
          const oldLane=lane(car.x,d),newLane=lane(front.x,d);
          if(Math.abs(a.x-front.x)>=carHalfWidth+6||Math.min(Math.abs(a.y-oldLane),Math.abs(a.y-newLane))>=11)continue;
          const side=(a.x-car.x)*d<carHalfWidth+5;
          pushed={x:a.x,y:side?newLane+Math.sign(a.y-newLane||d)*11.01:a.y+d*1.25};
          if(carContact(pushed,front))pushed.x=front.x+d*(carHalfWidth+6.01);
        }
        if(!clearPath(a,pushed)||cars.some(b=>b!==car&&carContact(pushed,b))){
          car.blocked=true;
          break;
        }
        pushes.push([a,pushed]);
      }
      if(car.blocked)continue;
      for(const [a,point] of pushes){
        // Only displace the local rendering of a network visitor.
        if(a.remote){a.networkX??=a.x;a.networkY??=a.y;}
        Object.assign(a,point);
        if(s.people.includes(a)){
          a.pauseUntil=s.tick+12;
          delete a.path;
        }
      }
      if(car.route){
        if(front.travel<car.travel){car.prevX=front.x;car.prevY=front.y;}
        Object.assign(car,front);
        continue;
      }
      car.x=front.x;
      const margin=carHalfWidth+12;
      if(next>bounds.right+margin)car.x=car.prevX=bounds.left-margin;
      if(next<bounds.left-margin)car.x=car.prevX=bounds.right+margin;
    }
    return horn;
  }
  function walk(s,point,speed){
    if(s.officer?.escorting)return false;
    const p=s.player;
    if(p.jailed||p.ending||energyDepleted(p))return false;
    const x=p.x,y=p.y;
    delete p.emote;
    p.seated=false;
    const proposed={x,y};
    const arrived=advance(proposed,walkPoint(point),speed*walkingFactor(s));
    if(buildings.some(bounds=>insideBuilding(proposed.x,proposed.y,bounds))||
      (p.speedMultiplier>1&&!clearPath({x,y},proposed))){
      p.x=x;p.y=y;
      return true;
    }
    if(crosses(p,proposed,props)){
      const slideX={x:proposed.x,y},slideY={x,y:proposed.y};
      if(slideX.x!==x&&clearPath(p,slideX))proposed.y=y;
      else if(slideY.y!==y&&clearPath(p,slideY))proposed.x=x;
      else return true;
    }
    const resolved=walkStreet(s,{x,y},proposed);
    const obstructed=distance(proposed,resolved)>.001;
    p.x=resolved.x;p.y=resolved.y;
    p.steps+=Math.hypot(p.x-x,p.y-y);
    // At starting fitness, 15 seconds of uninterrupted walking costs one point.
    const distancePerEnergy=5*(160+skill(p,'fitness'));
    // Fractional auto-walk steps can land just below an exact threshold.
    if(p.steps+1e-8>=distancePerEnergy){
      p.steps=Math.max(0,p.steps-distancePerEnergy);
      if(!exert(p,1))return false;
    }
    // An occupied destination can be reached from beside the other person.
    return arrived&&!obstructed||!!(obstructed&&p.target===point&&distance(p,point)<=15);
  }
  function awakeHours(s){
    return Math.floor(s.player.awakeTicks/(60*ticksPerMinute));
  }
  function hoursSinceFood(s,time=s.time){
    return Math.max(0,(time-s.player.lastMeal)*24/ticksPerDay);
  }
  function upgradeFood(s){
    const p=s.player;
    if(p.foodCapacity===fullFoodTicks)return;
    // Convert only the remaining portion. Preserve the last meal and time spent hungry.
    const old=p.foodCapacity||ticksPerDay;
    p.hasEaten??=p.foodReserve!==old*65/100;
    const remaining=Math.max(0,foodTicks(s));
    p.foodReserve+=remaining*(fullFoodTicks/old-1);
    p.foodCapacity=fullFoodTicks;
  }
  function foodTicks(s,time=s.time){
    return s.player.foodReserve-Math.max(0,time-s.player.lastMeal);
  }
  function foodMinutes(s){
    return Math.max(0,Math.ceil(foodTicks(s)/ticksPerMinute));
  }
  function foodPercent(s){
    return Math.max(0,foodTicks(s))*100/fullFoodTicks;
  }
  function survival(s){
    const p=s.player;
    if(p.ending)return;
    if(hoursSinceFood(s)>=72)p.ending='starvation';
    else if(awakeHours(s)>=96)p.ending='exhaustion';
    else if(p.health<=0)p.ending='health';
    if(p.ending)p.health=0;
  }
  // Milliseconds since the shared 8 AM opening. 14 hours to dusk,
  // 8 faster hours overnight, then 2 hours back to 8 AM.
  function worldTime(ms){
    const phase=ms%2400000;
    return Math.floor(ms/2400000)*ticksPerDay+Math.floor(
      Math.min(phase,1680000)*.6+Math.max(0,Math.min(480000,phase-1680000))*1.2+
      Math.max(0,phase-2160000)*.6);
  }
  function joinWorld(s,ms,seed,resuming=false){
    upgradeFood(s);
    const time=worldTime(ms),p=s.player;
    const gap=Math.max(0,time-s.time);
    s.online=true;
    s.marketSeed=seed;
    if(!resuming){
      s.time=time;
      p.lastMeal=p.showeredAt=p.washedAt=p.checkupAt=time;
    }else{
      for(const person of s.people)person.name=cast[person.id][0];
      // Hunger and wakefulness stop offline. Town commitments still expire.
      p.lastMeal+=gap;
      if(p.lease){
        const rest=Math.max(0,Math.min(p.lease.until,time)-s.time);
        const ceiling=roomsForRent[p.lease.room].recovery;
        p.energy=Math.max(p.energy,Math.min(ceiling,p.energy+Math.floor(rest/(5*ticksPerMinute))));
        if(rest>=240*ticksPerMinute){p.awakeTicks=0;p.foodEnergy=0;}
      }
      applyTime(s,gap,true,true);
    }
    s.elapsed=ms;
  }
  function syncWorld(s,ms){
    if(!s.online||ms<s.elapsed||s.player.ending)return;
    const rest=s.rest,p=s.player;
    s.elapsed=ms;
    if(rest){
      applyTime(s,Math.max(0,worldTime(Math.min(ms,rest.end))-s.time),true);
      if(ms<rest.end)return;
      delete s.rest;
      if(p.ending)return;
      p.energy=Math.max(p.energy,rest.energy);
      if(rest.nap)p.napDay=rest.day;
      else{p.awakeTicks=0;p.foodEnergy=0;}
      if(rest.outside)p.health=Math.max(0,p.health-3);
      survival(s);
      note(s,(rest.nap?'Nap complete.':'You woke up.')+' Energy '+p.energy+'%.'+(rest.outside?' Sleeping outside cost 3 health.':''));
    }
    applyTime(s,Math.max(0,worldTime(ms)-s.time));
  }
  function night(s){
    const {hour}=clock(s);
    return hour>=22||hour<6;
  }
  function advanceClock(s,ticks,sleeping=false){
    if(!s.online)applyTime(s,ticks,sleeping);
  }
  function applyTime(s,ticks,sleeping=false,offline=false){
    if(!ticks)return;
    const p=s.player;
    const previous=s.time;
    const previousDay=clock(s).day;
    s.time+=ticks;
    // A long sleep or work action can skip a whole resident shift.
    for(const a of s.people){
      const end=(roster[a.id][1]+4-8)*60*ticksPerMinute;
      const due=Math.max(a.shiftEnd<=s.time?1:0,Math.floor((s.time-end)/ticksPerDay)-Math.floor((previous-end)/ticksPerDay));
      if(!due||(!a.shiftEnd&&ticks<60*ticksPerMinute))continue;
      a.cash=roundMoney(a.cash+due*balance.shifts[1].pay);
      a.shifts+=due;
      delete a.shiftEnd;
    }
    if(s.online&&!offline&&!sleeping&&p.seated&&p.energy<100){
      const day=clock(s).day;
      if(p.restDay!==day){p.restDay=day;p.restGains=0;p.restTicks=0;}
      p.restTicks+=ticks;
      const gain=Math.min(5-p.restGains,Math.floor(p.restTicks/ticksPerMinute),100-p.energy);
      p.restTicks%=ticksPerMinute;
      p.restGains+=gain;
      p.energy+=gain;
    }
    if(!sleeping){
      const before=awakeHours(s);
      p.awakeTicks+=ticks;
      const after=awakeHours(s);
      if(before<42&&after>=42)note(s,'Sleep soon. At 48 hours awake you start losing health.');
      const penalties=h=>Math.max(0,1+Math.floor((h-48)/6));
      const loss=5*(penalties(after)-penalties(before));
      if(loss){
        p.health=Math.max(0,p.health-loss);
        note(s,'Sleep deprivation cost '+loss+' health. Sleep at least 4 hours.');
      }
    }
    const hungerPenalties=time=>Math.max(0,1+Math.floor(-foodTicks(s,time)/(ticksPerDay/4)));
    const hungerLoss=offline?0:10*(hungerPenalties(s.time)-hungerPenalties(previous));
    if(hungerLoss){
      p.health=Math.max(0,p.health-hungerLoss);
      note(s,'Hunger cost '+hungerLoss+' health. Eat something from your backpack or the Diner.');
    }
    survival(s);
    const promise=p.shiftPromise;
    if(promise?.status==='pending'&&s.time>promise.start+30*ticksPerMinute){
      promise.status='missed';
      const kit=s.people.find(person=>person.id===1);
      if(kit){kit.shifts++;kit.cash=roundMoney(kit.cash+balance.shifts[1].pay);}
      note(s,'Darrow covered the opening shift after you missed your promise to Jessica.');
    }
    const temp=p.tempBooking;
    if(temp?.status==='pending'&&s.time>temp.deadline){
      temp.status='missed';
      note(s,'The Temp Agency gave your booking to someone else.');
    }
    const days=clock(s).day-previousDay;
    if(days>0&&p.lease){
      const midnight=s.time-(s.time+ticksPerDay/3)%ticksPerDay;
      if(midnight<p.lease.until)p.showeredAt=midnight;
    }
    if(p.lease&&s.time>=p.lease.until){p.lease=null;note(s,'Your Apartments lease expired.');}
    if(days>0&&p.savings>0)p.savings=roundMoney(p.savings*1.001**days);
    const due=p.checkupAt+ticksPerMonth;
    if(previous<due&&s.time>=due)note(s,'Your monthly checkup is due. Visit the Doctor.');
    const daysOverdue=time=>Math.max(0,1+Math.floor((time-due)/ticksPerDay));
    const newlyOverdue=daysOverdue(s.time)-daysOverdue(previous);
    if(newlyOverdue>0&&p.health>20)p.health=Math.max(20,p.health-2*newlyOverdue);
  }
  // Reactions use real time and never enter a saved town.
  const clouds=new WeakMap(),growls=new WeakMap();
  function bellyRub(s){
    const start=growls.get(s);
    if(start===undefined)return 0;
    const elapsed=(s.realMs??s.tick*50)-start;
    if(elapsed>=1400){growls.delete(s);return 0;}
    return Math.max(1,elapsed);
  }
  const fartDuration=3000,fartCooldown=12000,fartCost=2,fartRadius=110;
  function fartWait(s){
    return Math.max(0,(s.fartReady||0)-(s.realMs??s.tick*50));
  }
  function fed(s){
    return (s.player.hasEaten??(s.player.foodReserve!==fullFoodTicks*65/100))&&foodTicks(s)>0;
  }
  function inCloud(a,cloud){
    return distance(a,cloud)<=fartRadius&&clearPath(cloud,a);
  }
  function officerDown(s,a){
    const cloud=fartCloud(s);
    if(!cloud)return false;
    if(inCloud(a,cloud))cloud.reactions.set(a,'faint');
    return cloud.reactions.has(a);
  }
  function fartCloud(s){
    const cloud=clouds.get(s);
    if(!cloud)return null;
    if((s.realMs??s.tick*50)<cloud.start+fartDuration)return cloud;
    clouds.delete(s);
    return null;
  }
  function fart(s,random=Math.random,overrides={}){
    if(s.officer?.escorting)return false;
    const p=s.player;
    if(p.jailed||p.ending||p.energy<=0||s.rest||fartCloud(s)||bellyRub(s))return false;
    // Older saves lack the meal flag. The starting reserve was always 65%.
    if(fed(s)&&(fartWait(s)||p.energy<=fartCost))return false;
    delete p.emote;
    if(!fed(s)){
      for(const a of witnesses(s,p,58))encounter(s,a,'growl',friendship(s,a)?'Let’s get you lunch.':'Hungry?');
      growls.set(s,s.realMs??s.tick*50);
      return true;
    }
    const cloud={start:s.realMs??s.tick*50,x:p.x,y:p.y,reactions:new Map()};
    p.energy-=fartCost;
    s.fartReady=cloud.start+fartCooldown;
    clouds.set(s,cloud);
    if(s.officer)officerDown(s,s.officer);
    for(const a of streetResidents(s)){
      if(!inCloud(a,cloud)||s.tick<a.wakeAt)continue;
      const odds=a.social?.hurt?0:[.06,.24,.75,.94][friendship(s,a)];
      const roll=random();
      const reaction=roll<odds?'love':roll<odds+(1-odds)*.23?'faint':'flee';
      cloud.reactions.set(a,overrides[a.id]||reaction);
      delete a.emote;
      delete a.path;
    }
    for(const a of witnesses(s,p,fartRadius)){
      const kind=cloud.reactions.get(a);
      encounter(s,a,kind,kind==='love'?'Still love you!':kind==='flee'?['Open a window!','That’s a weapon!','I need air!','Nope.','Run!','EVACUATE!'][a.id]:null);
    }
    const count=cloud.reactions.size-Number(cloud.reactions.has(s.officer));
    if(count){
      note(s,count+(count===1?' resident reacted.':' residents reacted.'));
    }
    return true;
  }
  function flee(s,a,cloud){
    a.seated=false;
    const angle=Math.atan2(a.y-cloud.y,a.x-cloud.x)+.95*Math.sin(s.tick*.29+(a.id||0)*4);
    for(const turn of [0,1.1,-1.1,2,-2,Math.PI]){
      const next=walkPoint({x:a.x+3.25*Math.cos(angle+turn),y:a.y+3.25*Math.sin(angle+turn)});
      if(distance(a,next)>1&&clearPath(a,next)){Object.assign(a,next);return;}
    }
  }
  const emotes=['Wave','Dance','Laugh','Heart','Cheer','Shrug','Clap','Cry'];
  for(const name of emotes)events[name]='You saw the player use the '+name+' emote';
  function emote(s,name){
    if(s.officer?.escorting)return false;
    const p=s.player;
    if(!emotes.includes(name)||p.ending||p.jailed||p.energy<=0||p.strike?.until>s.tick)return false;
    Object.assign(p,{target:null,route:[],walking:false,seated:false});
    p.emote={name,start:s.tick,end:s.tick+(name==='Dance'?100:48),seen:[]};
    return true;
  }
  // Refresh one tick at a time so remote dancers can leave or cancel mid-song.
  function joinDance(s,a,resident=false){
    if(!s.online)return false;
    const visible=dancer=>dancer.emote?.name==='Dance'&&dancer.emote.end>s.tick&&
      !dancer.reaction&&!dancer.officer?.escorting&&distance(a,dancer)<=100&&clearPath(a,dancer);
    const leader=!s.visitorReaction&&!s.officer?.escorting&&visible(s.player)
      ?s.player:s.visitors?.find(visible);
    if(!leader||(resident&&!streetResidents(s).includes(a))){
      if(a.emote?.groupDance)delete a.emote;
      return false;
    }
    a.seated=false;
    a.emote={name:'Dance',start:leader.emote.start,end:s.tick+1,groupDance:true};
    if(leader===s.player&&resident&&!leader.emote.seen.includes(a.id)){
      leader.emote.seen.push(a.id);
      encounter(s,a,'Dance',leader.emote.seen.length===1?'Nice moves!':null);
    }
    return true;
  }
  // Each pair gives a warm response and a more reserved one.
  const responses={
    Wave:  [['Wave','waved back'],['Shrug','looked around to see who you were waving at']],
    Dance: [['Dance','joined your dance'],['Clap','clapped along to your dance']],
    Laugh: [['Laugh','caught the giggles'],['Shrug','missed the joke']],
    Heart: [['Heart','sent a heart back'],['Wave','gave you a shy wave']],
    Cheer: [['Cheer','cheered with you'],['Clap','applauded your enthusiasm']],
    Shrug: [['Laugh','laughed at your confusion'],['Shrug','had no idea either']],
    Clap:  [['Dance','danced to your beat'],['Clap','picked up your rhythm']],
    Cry:   [['Heart','offered you some comfort'],['Cry','teared up too']]
  };
  function respondToEmote(s,a,random=Math.random){
    const action=s.player.emote;
    if(s.tick<action.start+6||s.tick>action.end-22||action.seen.includes(a.id)||
      a.plan==='work'||a.social?.hurt||a.social?.cooldown>s.tick||
      distance(a,s.player)>100||!streetResidents(s).includes(a)||!clearPath(a,s.player))return;
    action.seen.push(a.id);
    const irritated=['bump','flee','witness'].includes(recent(s,a));
    const warm=!irritated&&random()<.35+.15*friendship(s,a);
    const [name]=responses[action.name][warm?0:1];
    const start=s.tick+2+a.id;
    a.emote={name,start,end:name==='Dance'?action.end:Math.min(start+33,action.end)};
    encounter(s,a,action.name,irritated?'Give me a second.':action.seen.length===1?({Cry:'You okay?',Dance:'Nice moves!',Wave:'Hey!',Heart:'Aw!',Laugh:'What’s funny?',Cheer:'Yeah!',Shrug:'Beats me.',Clap:'Encore!'})[action.name]:null);
  }
  const station=16;
  const punchCost=4;
  function inReach(s,a){
    return (streetResidents(s).includes(a)||walkers(s).includes(a))&&distance(s.player,a)<=19&&clearPath(s.player,a);
  }
  function passerby(s){
    return walkers(s).filter(a=>!(s.tick<a.wakeAt)&&inReach(s,a))
      .sort((a,b)=>distance(s.player,a)-distance(s.player,b))[0];
  }
  function playerReach(from,to){
    return distance(from,to)<=19&&clearPath(from,to);
  }
  function nearbyPlayer(s){
    if(!s.online||s.officer?.escorting||s.player.jailed||s.player.ending||s.player.emote)return null;
    return (s.visitors||[]).filter(a=>!a.officer?.escorting&&!a.protected&&playerReach(s.player,a))
      .sort((a,b)=>distance(a,s.player)-distance(b,s.player))[0];
  }
  function punch(s,a,random=Math.random){
    if(s.officer?.escorting)return false;
    const p=s.player;
    if(p.ending||p.jailed||s.tick<p.readyAt||s.tick<a.wakeAt||!(a.remote?nearbyPlayer(s)===a:inReach(s,a)))return false;
    if(!exert(p,punchCost))return false;
    Object.assign(p,{target:null,route:[],walking:false,seated:false,readyAt:s.tick+20});
    a.seated=false;
    delete p.emote;delete a.emote;
    p.strike={x:a.x,y:a.y,until:s.tick+7};
    if(a.remote){
      startPursuit(s,a.username);
      return true;
    }
    const memory=a.social??={};
    Object.assign(memory,{hurt:true,reference:false,cooldown:s.tick+60});
    delete memory.opener;
    delete a.approachUntil;
    if(!walkers(s).includes(a))(p.friends??={})[a.id]={level:0,period:s.issue};
    if(a.id===1)s.rumors.confidence=false;
    encounter(s,a,'hit');
    speech.delete(s);
    for(const other of witnesses(s,a,95))if(other!==a)encounter(s,other,'witness','Hey! Leave '+a.name+' alone!');
    a.hitAt=s.tick;
    a.wakeAt=s.tick+20+Math.floor(random()*41);
    delete a.strike;
    startPursuit(s,a.name||'a passerby');
    return true;
  }
  const gestures=new WeakMap();
  function gesture(a,tick){
    const action=gestures.get(a);
    return action?.end>tick?action:null;
  }
  function showGesture(s,a,kind,other){
    gestures.set(a,{kind,end:s.tick+18,dir:Math.sign(other.x-a.x)||1,dx:other.x-a.x,dy:other.y-a.y});
  }
  function shove(s,a,from){
    const angle=Math.atan2(a.y-from.y,a.x-from.x);
    a.seated=false;a.target=a===s.player?null:a.target;
    if(a===s.player)a.route=[];
    else{delete a.path;a.pauseUntil=s.tick+14;}
    for(let i=0;i<12;i++){
      const next=walkPoint({x:a.x+2*Math.cos(angle),y:a.y+2*Math.sin(angle)});
      if(!clearPath(a,next)||traffic(s).some(car=>carContact(next,car))||
        pedestrians(s).some(b=>b!==a&&b!==from&&bodyDistance(next,b)<13&&bodyDistance(next,b)<bodyDistance(a,b)))break;
      a.x=next.x;a.y=next.y;
    }
  }
  function contact(s,a,kind,random=Math.random){
    const p=s.player;
    if(!['Push','Hug','Smooch'].includes(kind)||!a||p.ending||p.jailed||s.officer?.escorting||
      s.visitorReaction||s.tick<p.readyAt||s.tick<a.wakeAt||
      !(a.remote?nearbyPlayer(s)===a:inReach(s,a)))return false;
    Object.assign(p,{readyAt:s.tick+30,seated:false,target:null,route:[],walking:false});
    delete p.emote;
    if(a.remote)return true;
    showGesture(s,p,kind,a);
    const friend=friendship(s,a)>=2;
    const report=!friend&&random()<(kind==='Push'?.8:kind==='Smooch'?.6:.3);
    delete a.emote;
    if(kind==='Push')shove(s,a,p);
    else if(friend)showGesture(s,a,kind,p);
    else a.pauseUntil=s.tick+18;
    encounter(s,a,kind);
    if(!walkers(s).includes(a))say(s,a,report?'I’m calling the police!':kind==='Push'?'Hey!':friend?'Good to see you!':'Give me some space.');
    if(report)startPursuit(s,a.name,(a.name||'A passerby')+' called the police.');
    return true;
  }
  function startPursuit(s,name,message){
    if(!s.officer){
      const {x,y}=places[station].door;
      s.officer={x,y,prevX:x,prevY:y,color:'#345387',route:[]};
    }
    s.officer.until??=(s.realMs??s.tick*50)+60000;
    note(s,message||'You hit '+name+'. Police are coming.');
  }
  function capture(s){
    const officer=s.officer,p=s.player;
    officer.escorting=true;
    officer.route=destination(officer,places[station].door);
    Object.assign(p,{x:officer.x,y:officer.y,target:null,route:[],walking:false,seated:false});
    delete p.emote;
    delete p.strike;
    note(s,'The officer is carrying you to the station.');
  }
  function arrest(s){
    const p=s.player;
    if(!s.officer||p.ending||p.jailed)return;
    const {x,y}=places[station].door;
    Object.assign(p,{x,y,prevX:x,prevY:y,jailed:true,arrests:(p.arrests||0)+1,
      walking:false,target:null,route:[],seated:false});
    s.trackedRoom=null;
    s.officer=null;
    s.returning=[];
    if(s.online)p.releaseAt=s.time+360*ticksPerMinute;
    note(s,'Arrested for fighting. Six hours in jail.');
  }
  function bribePrice(s){
    return roundMoney(Math.max(0,bankStatement(s).netWorth)*.1);
  }
  function bribe(s){
    const p=s.player,price=bribePrice(s);
    if(!p.jailed||price<=0||p.cash+p.checking+p.savings+1e-8<price)return false;
    let remaining=price;
    for(const account of ['cash','checking','savings']){
      const paid=Math.min(p[account],remaining);
      p[account]=roundMoney(p[account]-paid);
      remaining=roundMoney(remaining-paid);
    }
    p.jailed=false;
    delete p.releaseAt;
    note(s,'You paid $'+money(price)+' and were released.');
    return true;
  }
  function serveSentence(s){
    if(!s.player.jailed||s.online&&s.time<s.player.releaseAt)return false;
    s.player.jailed=false;
    advanceClock(s,360*ticksPerMinute);
    if(!s.player.ending)note(s,'Released from jail after six hours.');
    return true;
  }
  function expireChase(s){
    if(!s.officer||s.officer.escorting||(s.realMs??s.tick*50)<s.officer.until)return false;
    const officer=s.officer;
    s.officer=null;
    officer.route=destination(officer,places[station].door);
    (s.returning??=[]).push(officer);
    note(s,'The police pursuit ended.');
    return true;
  }
  function pursue(s){
    expireChase(s);
    if(s.returning?.length)s.returning=s.returning.filter(a=>{
      a.prevX=a.x;a.prevY=a.y;
      if(officerDown(s,a))return true;
      if(advance(a,a.route[0],2.45))a.route.shift();
      return a.route.length;
    });
    const officer=s.officer,p=s.player;
    if(!officer||p.ending||p.jailed)return;
    officer.prevX=officer.x;officer.prevY=officer.y;
    if(officer.escorting){
      if(officer.route.length&&advance(officer,officer.route[0],3.1))officer.route.shift();
      Object.assign(p,{x:officer.x,y:officer.y});
      if(!officer.route.length)arrest(s);
      return;
    }
    if(officerDown(s,officer))return;
    const direct=clearPath(officer,p);
    if(!direct&&(!officer.route.length||s.tick%20===0)){
      officer.route=destination(officer,{x:p.x,y:p.y});
    }
    if(direct)officer.route=[];
    const goal=direct?p:officer.route[0];
    if(advance(officer,goal,2.45))officer.route.shift();
    if(!officerDown(s,officer)&&distance(officer,p)<13&&clearPath(officer,p)){
      if(distance(officer,places[station].door)<3)arrest(s);
      else capture(s);
    }
  }
  // Workplace, start hour, preferred afternoon activity. Every shift lasts four hours.
  const roster=[[3,9,3],[0,9,2],[10,10,14],[9,11,2],[2,12,14],[1,13,3]];
  const activities=[2,3,14,11,13,0];
  function validPlan(ids){
    return Array.isArray(ids)&&ids.length===roster.length&&ids.every(id=>activities.includes(id));
  }
  // Start hour, duration in hours and preferred bench coordinates.
  const breaks=[
    [[15,1,135,-79],[20,1,-75,298]],
    [[13,1,324,-73],[18,1,420,252]],
    [[9,1,675,-101],[16,2,134,168]],
    [[10,1,1033,297],[17,1,348,549]],
    [[9,2,-75,298],[17,1,675,-101]],
    [[11,1,348,549],[18,1,324,-73]]
  ];
  const routes=[
    [11,13,14,3,12,0], [14,15,11,3,9,7], [13,10,15,0,11,14],
    [12,9,13,11,6,7], [15,14,2,8,12,11], [11,12,0,13,14,3]
  ];
  function breakSeat(s,a,hour){
    const slot=breaks[a.id].find(([start,length])=>hour>=start&&hour<start+length);
    if(!slot)return;
    const available=b=>!s.people.some(other=>other!==a&&other.bench&&distance(other.bench,b)<1)&&
      distance(s.player,b)>14&&!(s.visitors||[]).some(v=>distance(v,b)<14);
    if(a.bench&&a.breakStart===slot[0]&&available(a.bench))return a.bench;
    a.breakStart=slot[0];
    const preferred={x:slot[2],y:slot[3]};
    // Prefer a nearby seat in the same district if the usual one is taken.
    const score=b=>distance(b,preferred)+(Math.sign(b.y)!==Math.sign(preferred.y)?160:0);
    return benches.filter(available).sort((b,c)=>score(b)-score(c))[0];
  }
  function schedule(s,a){
    const {day,hour,minute}=clock(s);
    const [job,start,preferred]=roster[a.id];
    const working=hour>=start&&hour<start+4;
    let target=5,plan='visit';
    if(!working&&a.intentUntil>s.tick)return;
    if(working){target=job;plan='work';}
    else if(hour===8&&minute<1)target=a.home;
    else if(hour===8&&a.id===(day-1)%4)target=11;
    else if(hour>=8&&hour<start)target=a.home;
    else if(hour>=start+4&&hour<start+5)target=0;
    else if(hour>=start+5&&hour<20)target=s.agenda?.day===day&&validPlan(s.agenda.ids)?s.agenda.ids[a.id]:preferred;
    else if(hour>=20&&hour<22)target=a.id%2?7:3;
    // Darrow checks the board before taking a short opening cover.
    if(a.id===1&&hour===8&&a.coverDay!==day&&a.cash<a.savingsTarget){
      // If the listing expired en route, stay for the scheduled shift
      // instead of shuttling back and forth to read the board again.
      if(a.plan==='cover'&&a.knows!==s.issue)a.coverDay=day;
      target=a.knows===s.issue&&!s.claimed?0:4;
      plan=target===0?'cover':'seek';
    }
    if(a.id===1&&hour===8&&a.coverDay===day){target=0;plan='visit';}
    if(working||a.errandHour!==hour)delete a.errandUntil;
    if(plan==='visit'&&a.errandUntil>s.tick){
      target=a.errandTarget;
    }
    const bench=plan==='visit'?breakSeat(s,a,hour):undefined;
    if(bench){plan='break';target=4;delete a.errandUntil;}
    if(a.target!==target||a.plan!==plan||a.bench!==bench){
      a.bench=bench;a.seated=false;
      delete a.dwellUntil;
      a.target=target;a.plan=plan;a.version++;delete a.path;
    }
    if(working)delete a.approachUntil;
  }
  function commute(s,a){
    const place=places[a.target];
    const goal=openPoint(a.bench||(a.plan==='work'?place.door:place));
    if(distance(a,goal)<(a.bench?0.1:trafficByTown.has(s)?17:1))return true;
    if(!a.path?.length||!clearPath(a,a.path[0]))a.path=clearPath(a,goal)?[goal]:destination(a,goal);
    const speed=.95+a.id*.035;
    const next={x:a.x,y:a.y};
    const reached=advance(next,a.path[0],speed);
    if(trafficByTown.has(s)){
      const bodies=[s.player,...streetResidents(s),...(s.visitors||[])];
      const obstructed=q=>bodies.some(b=>a!==b&&!b.hidden&&bodyDistance(q,b)<14&&bodyDistance(q,b)<bodyDistance(a,b));
      if(obstructed(next)){
        // Keep right around oncoming walkers, with a left escape by a wall.
        for(const side of [1,-1]){
          const slip={x:a.x-(next.y-a.y)*side,y:a.y+(next.x-a.x)*side};
          if(!obstructed(slip)&&clearPath(a,slip)&&!traffic(s).some(car=>carContact(slip,car))){
            Object.assign(a,slip);
            break;
          }
        }
        return false;
      }
    }
    Object.assign(a,next);
    if(reached)a.path.shift();
    return !a.path.length;
  }
  function step(s,conversationPartner=null,updateClock=true){
    if(s.player.jailed||s.player.ending||energyDepleted(s.player))return;
    s.tick++;
    if(s.officer?.escorting){
      if(updateClock)advanceClock(s,clockRate);
      pursue(s);
      return;
    }
    if(updateClock)advanceClock(s,clockRate);
    const p=s.player;
    if(p.emote&&(p.emote.end<=s.tick||p.target||p.seated||!updateClock))delete p.emote;
    if(!s.online&&updateClock&&p.seated&&!p.target&&!p.ending&&p.energy<100){
      const day=clock(s).day;
      if(p.restDay!==day){p.restDay=day;p.restGains=0;p.restTicks=0;}
      if(p.restGains<5&&(p.restTicks+=clockRate)>=ticksPerMinute){
        p.restTicks-=ticksPerMinute;
        p.restGains++;
        p.energy=Math.min(100,p.energy+1);
      }
    }
    if(s.tick%300===1){
      s.issue++;s.claimed=null;
      if(s.issue===1)note(s,'The cook and a company rep got into a fight outside the Diner.');
    }
    const cloud=fartCloud(s);
    for(const a of s.people){
      if(a.contact&&bodyDistance(p,a)>20)delete a.contact;
      if(a===conversationPartner||s.tick<a.wakeAt)continue;
      const reaction=cloud?.reactions.get(a);
      if(reaction){
        if(reaction==='flee')flee(s,a,cloud);
        continue;
      }
      if(s.tick-a.wakeAt<=7){
        if(s.tick===a.wakeAt&&inReach(s,a)){
          a.strike={x:p.x,y:p.y,until:s.tick+6};
          p.hitAt=s.tick;
          p.health=Math.max(0,p.health-5);
          survival(s);
          note(s,a.name+' hit back. Health −5.');
        }
        continue;
      }
      if(a.shiftEnd>s.time)continue;
      schedule(s,a);
      const wait=attention.get(s);
      if(joinDance(s,a,true))continue;
      if(a.pauseUntil>s.tick)continue;
      if(a.emote?.end<=s.tick)delete a.emote;
      if(!a.emote&&p.emote)respondToEmote(s,a);
      if(a.emote)continue;
      if(wait?.a===a&&wait.end>s.tick&&!busy(s,a)&&inReach(s,a))continue;
      if(a.approachUntil>s.tick&&clearPath(a,s.player)){
        delete a.path;
        if(distance(a,s.player)>18)advance(a,s.player,1.15);
        continue;
      }
      if(!commute(s,a)){a.seated=false;continue;}
      if(a.bench){a.seated=true;continue;}
      if(a.target===4&&a.knows!==s.issue&&!s.claimed)learn(s,a);
      if(a.plan==='cover'&&claim(s,a))a.coverDay=clock(s).day;
      if(!a.dwellUntil&&a.plan!=='work'&&a.plan!=='cover'){
        const duration=60+((s.tick+a.id*37)%80);
        a.dwellUntil=s.tick+duration;
        a.rest=duration;
      }
      if(a.dwellUntil&&s.tick>=a.dwellUntil){
        delete a.dwellUntil;
        a.rest=0;
        const {hour}=clock(s);
        if(a.plan==='visit'&&hour>=7&&hour<22){
          const choices=routes[a.id].filter(room=>room!==a.target&&isOpen(s,room));
          if(!choices.length)continue;
          a.errandHour=hour;
          a.stopIndex=(a.stopIndex??-1)+1;
          a.errandTarget=choices[a.stopIndex%choices.length];
          a.errandUntil=s.tick+1800;
        }
      }
      if(a.plan==='work'&&a.target===roster[a.id][0]&&!a.shiftEnd){
        const {day}=clock(s);
        a.shiftEnd=((day-1)*24+roster[a.id][1]+4-8)*60*ticksPerMinute;
      }
    }
    updateRumors(s);
    if(s.player.target && walk(s,s.player.target,2.8*s.player.speedMultiplier))s.player.target=s.player.route?.shift()||null;
    if(updateClock)pursue(s);
  }
  function friendship(s,a){return s.player.friends?.[a.id]?.level||0;}
  function conversationPatience(s,resident){
    return 2+friendship(s,resident)+Math.max(outfits[outfitId(s.player)].patience,outfits[bottomId(s.player)].patience||0,cleanClothes(s)?1:0)+Math.floor(skill(s.player,'charisma')/40);
  }
  function leaveConversation(s,resident){
    const destination=places[resident.target];
    if(resident.plan!=='work'&&distance(resident,destination)<2)decide(s,resident,'visit');
  }
  function willing(s,a){
    return !dressMessage(s)&&!a.social?.hurt&&a.social?.repairPeriod!==s.issue&&
      (a.id!==1||!s.rumors.heardByKit||a.social?.madePeace);
  }
  function befriend(s,a){
    if(!willing(s,a)||hygiene(s).level===2)return false;
    const friends=s.player.friends??={};
    const previous=friends[a.id];
    if(previous?.period===s.issue||previous?.level===3)return false;
    friends[a.id]={level:Math.min(3,(previous?.level||0)+1),period:s.issue};
    s.player.charisma+=2;
    return true;
  }
  const dinerReports = {
    nell:{source:'Leia', text:'I heard Darrow took the cook’s shift. The cook walked out after the argument.'},
    kit:{source:'Darrow', text:'Jessica asked me to cover after the cook quit. I packed the last box myself. Forty lunches, all told.'},
    rosa:{source:'Jessica', text:'The cook had already quit when I called Darrow. The Corp wanted a signature for 120 lunches. We only packed 40. Alia printed the invoices. Ask her.'},
    backlash:{source:'Darrow', text:'Word got back to me that you told someone I stole a shift. I’m not putting my name on the line for you.'},
    reference:{source:'Darrow', text:'Thanks for asking me before spreading it. I’ll tell Jessica, or anyone at The Corp, you gave me a fair shot.'}
  };
  function recordRumor(s,id){
    if(!s.rumors.reports.some(report=>report.id===id))s.rumors.reports.push({id,day:clock(s).day});
    return dinerReports[id].text;
  }
  function rumorNotebook(s){
    return s.rumors.reports.map(({id,day})=>({...dinerReports[id],day,
      via:id==='backlash'?s.people.find(person=>person.id===s.rumors.passedBy)?.name:null}));
  }
  function updateRumors(s){
    const rumor=s.rumors;
    if(rumor.deliveryTick===null||s.tick<rumor.deliveryTick)return;
    const relay=s.people.find(person=>person.id===rumor.passedBy);
    const kit=s.people.find(person=>person.id===1);
    if(distance(relay,kit)>40&&s.tick<rumor.deliveryTick+180)return;
    rumor.deliveryTick=null;
    rumor.heardByKit=true;
    if(kit.social){kit.social.madePeace=false;kit.social.reference=false;}
    rumor.confidence=false;
  }
  function rumorGreeting(s,resident){
    if(s.issue<1)return '';
    const rumor=s.rumors;
    if(resident.id===1&&rumor.heardByKit&&!resident.social?.madePeace)return 'Someone told me what you said about my shift.';
    if(!rumor.reports.some(report=>report.id==='nell')){
      if(resident.id===5)return 'Did you hear about that fight?';
      if(resident.id===1)return 'If you heard about the diner, ask Leia what she saw. I’ll give you my side, too.';
    }
    return '';
  }
  function rumorTopics(s,resident){
    if(s.issue<1)return [];
    const rumor=s.rumors;
    const topics=[];
    if(resident.id===5)topics.push({id:'nell',label:'What happened at the diner?'});
    if(resident.id===1){
      topics.push({id:rumor.heardByKit?'backlash':'kit',label:rumor.heardByKit?'What did you hear about me?':'Ask Darrow about the shift'});
      if(rumor.passedBy===null&&!rumor.confidence&&rumor.reports.some(report=>report.id==='kit'))
        topics.push({id:'reference',label:'Keep Darrow’s side private'});
    }
    if(resident.id===-1)topics.push({id:'rosa',label:'Ask Jessica what happened'});
    if([0,2,3,4].includes(resident.id)&&rumor.passedBy===null&&!rumor.confidence&&rumor.reports.some(report=>report.id==='nell'))
      topics.push({id:'spread',label:'Repeat the story about Darrow'});
    return topics;
  }
  function passRumor(s,resident){
    const rumor=s.rumors;
    if(![0,2,3,4].includes(resident.id)||rumor.passedBy!==null||rumor.confidence||dressMessage(s)||hygiene(s).level===2)return '';
    note(s,'You repeated the story about Darrow to '+resident.name+'.');
    rumor.passedBy=resident.id;
    rumor.deliveryTick=s.tick+60;
    return 'Darrow stole a shift? I’ll ask around.';
  }
  function discussRumor(s,resident,id){
    if(dressMessage(s))return dressMessage(s);
    if(hygiene(s).level===2)return hygiene(s).message;
    if(!rumorTopics(s,resident).some(topic=>topic.id===id))return '';
    const rumor=s.rumors;
    if(id==='spread')return passRumor(s,resident);
    if(id==='reference')rumor.confidence=true;
    return recordRumor(s,id);
  }
  function rumorContext(s,resident){
    const topic=resident.id===1?(s.rumors.heardByKit?'backlash':'kit'):resident.id===5?'nell':resident.id===-1?'rosa':null;
    if(topic&&s.rumors.reports.some(report=>report.id===topic))return topic;
    return '';
  }
  function streetGreeting(resident,message,returning=false){
    const words=message.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().split(/\s+/);
    if(words.at(-1)===resident.name.toLowerCase())words.pop();
    if(!/^(?:h+i+|he+y+|he+ll+o+|yo+|hiya|hey there|hi there|good morning|good evening)$/.test(words.join(' ')))return '';
    const greetings=returning?
      ['Hey, good to see you.','Hey again.','Oh hey!','Hey.','Hey, you!','You again!']:
      ['Hi there!','Hey.','Hey!','Hi.','Hey hey!','Oh, hi.'];
    return greetings[resident.id]||'Hey!';
  }
  function gossip(s,a){
    if(dressMessage(s))return dressMessage(s);
    if(hygiene(s).level===2)return hygiene(s).message;
    if(friendship(s,a)<2||!willing(s,a))return '';
    if(s.player.ordinance)return 'The council voted. Now anyone can see what the town pays for lunch.';
    if(a.id===0)return 'Baggy pants are in. The Clothes Shop next to the newspaper sells them for $8.';
    if(a.id===2&&s.player.published)return 'My name is in the paper now. I’ll tell the council exactly what I saw.';
    if(a.id===2)return 'I printed three invoices for the same 40 lunches. The Corp’s ledger will show what they charged. Meet me at the Newspaper and we’ll check my copies.';
    if(a.id===4)return 'The Town Hall can write an ordinance if someone brings proof.';
    if(a.id===1)return s.rumors.heardByKit&&!a.social?.madePeace?'I heard what you said about my shift.':'I boxed forty lunches. Ask Jessica why the paperwork said more.';
    return s.player.rank?'The diner’s cook walked out over a delivery slip. Ask Jessica about it.':'Jessica needs a cook. Ask her what happened before you take the shift.';
  }
  function advancePeriod(s){
    if(s.player.ending)return;
    const next=(Math.floor((s.tick-1)/300)+1)*300+1;
    while(s.tick<next&&!s.player.ending)step(s,null,false);
  }
  function dinerDayDone(s){
    const work=s.player.workday;
    return work?.day===clock(s).day&&work[0]>=480;
  }
  function sleepUntilMorning(s,room){
    return !!room&&night(s)&&s.player.energy>=room.recovery;
  }
  function canSleep(s,recovery=50,room=null){
    if(s.rest||s.player.jailed||s.officer)return false;
    if(sleepUntilMorning(s,room))return true;
    if(s.online){
      if(!night(s))return s.player.napDay!==clock(s).day&&s.player.energy<recovery;
    }
    return s.player.energy<recovery||awakeHours(s)>=16||dinerDayDone(s);
  }
  function sleep(s,room=null){
    const p=s.player;
    if(p.ending||energyDepleted(p))return 'This run is over.';
    const recovery=room?.recovery||50;
    const overnight=sleepUntilMorning(s,room);
    if(!canSleep(s,recovery,room))return 'You’re already more rested than this spot can make you.';
    if(!room)passersby.set(s,new Set(streetResidents(s).filter(a=>distance(a,p)<=400)));
    if(s.online){
      const nap=!night(s);
      Object.assign(p,{target:null,route:[],walking:false,seated:false});
      delete p.emote;
      // The shared clock reaches 6 AM at minute 36 of each 40-minute cycle.
      const duration=overnight?2160000-s.elapsed%2400000:room?(nap?20000:60000):6000;
      s.rest={nap,day:clock(s).day,outside:!room,duration,end:s.elapsed+duration,
        energy:nap?Math.min(recovery,p.energy+40):recovery};
      return nap?'Taking a nap…':'Sleeping…';
    }
    const full=480*ticksPerMinute;
    const elapsedToday=(s.time+480*ticksPerMinute)%ticksPerDay;
    const untilAlarm=Number.isInteger(p.alarm)?
      (p.alarm*ticksPerMinute-elapsedToday+ticksPerDay)%ticksPerDay||ticksPerDay:Infinity;
    const untilMorning=(360*ticksPerMinute-elapsedToday+ticksPerDay)%ticksPerDay;
    const planned=overnight?untilMorning:dinerDayDone(s)?ticksPerDay-s.time%ticksPerDay:full;
    const duration=Math.min(planned,untilAlarm);
    const rested=Math.min(full,duration);
    p.target=null;
    const skipped=Math.ceil(800*rested/full);
    if(room){
      for(let i=0;i<skipped;i++)step(s,null,false);
    }else{
      // Expire cooldowns and practice periods without teleporting walkers.
      const periods=Math.ceil((s.tick+skipped)/300)-Math.ceil(s.tick/300);
      s.tick+=skipped;
      s.issue+=periods;
      if(periods)s.claimed=null;
    }
    advanceClock(s,duration,true);
    if(rested>=full/2){
      p.foodEnergy=0;
      p.awakeTicks=0;
    }
    p.energy+=Math.floor(Math.max(0,recovery-p.energy)*rested/full);
    const exposure=room?0:Math.min(p.health,Math.ceil(3*rested/full));
    p.health-=exposure;
    survival(s);
    const message=(room?'You slept in the '+room.name.toLowerCase():'You slept on the street')+
      (untilAlarm<=planned?'. Your alarm went off.':'.')+' Energy is now '+p.energy+'%.'+
      (exposure?' Sleeping outside cost '+exposure+' health.':'');
    note(s,message);
    return message;
  }
  function showerPrice(s){
    if(s.player.lease)return 0;
    const {price}=balance.shower;
    return s.player.cash<price&&hygiene(s).body===2?0:price;
  }
  // Coordinates are the walkable standing positions in front of each prop.
  const busStops=[
    ['Downtown',376,283],['North',-220,-117],['West',-66,266],
    ['East',1042,265],['South',357,517]
  ].map(([name,x,y])=>({kind:'bus',name:name+' stop',x,y,label:'Ride Route 63',width:41,height:35}));
  const busDestinations=[
    ...entrances.map(({room,door})=>({name:places[room].name,room,...door})),
    ...busStops
  ];
  function atShelter(point,stop){
    return Math.abs(point.x-stop.x)<=stop.width&&point.y>=stop.y-4&&point.y<=stop.y+stop.height;
  }
  function busStopAt(point){
    return busStops.find(stop=>atShelter(point,stop));
  }
  function fare(from,to){
    const length=distance(from,to);
    return length<300?3:length<650?4:5;
  }
  function ride(s,from,to){
    const p=s.player;
    if(p.jailed||p.ending||!busStops.includes(from)||(!atShelter(p,from)&&distance(p,from)>19)||
      !busDestinations.includes(to)||from===to)return false;
    const price=fare(from,to);
    if(p.cash<price)return false;
    Object.assign(p,{cash:roundMoney(p.cash-price),x:to.x,y:to.y,prevX:to.x,prevY:to.y,
      walking:false,seated:false,target:null,route:[]});
    s.trackedRoom=null;
    note(s,'Route 63 · '+to.name+' · $'+price);
    return true;
  }
  const streetItems=[
    ...[[134,168],[420,252],[582,171],[135,-79],[324,-73],[675,-101],...busStops.map(({x,y})=>[x-9,y+32])]
      .map(([x,y])=>({x,y,kind:'bench',label:'Sit on bench',width:17,height:14})),
    ...busStops,
    {x:412,y:-62,kind:'paper',label:'Read the headline',width:12,height:28},
    ...[[255,130],[742,348],[186,-72],[-273,383],[1026,365]]
      .map(([x,y])=>({x,y,id:x+','+y,kind:'apple',label:'Pick an apple',width:21,height:55}))
  ];
  const benches=streetItems.filter(item=>item.kind==='bench');
  function streetItemAt(point){
    return streetItems.find(item=>item.kind==='bus'?atShelter(point,item):
      Math.abs(item.x-point.x)<=item.width&&point.y>=item.y-item.height&&point.y<=item.y+4);
  }
  function nearbyItem(p){
    return streetItems.find(item=>distance(p,item)<=19)||busStopAt(p);
  }
  function useStreetItem(s,item){
    const p=s.player;
    if(p.ending||!streetItems.includes(item)||distance(p,item)>19)return '';
    if(item.kind==='bench'){
      if(p.seated){p.seated=false;return 'You stood up.';}
      if(streetResidents(s).some(a=>a.seated&&distance(a,item)<14))return "Someone is sitting here.";
      Object.assign(p,{x:item.x,y:item.y,target:null,route:[],walking:false,seated:true});
      return 'Resting. Recover 1 energy per minute, up to 5 each day.';
    }
    if(item.kind==='paper')return newspaperHeadline(s)+'.';
    if(item.kind==='apple'){
      const day=clock(s).day;
      if(p.picked?.[item.id]===day)return 'No ripe apples left on this tree today.';
      (p.picked??={})[item.id]=day;
      p.bag.apple=(p.bag.apple||0)+1;
      return 'Picked an apple for your backpack.';
    }
    return '';
  }
  function leaseRoom(s,index){
    const p=s.player;
    if(index===leaseActions.shower){
      const price=showerPrice(s);
      if(p.cash<price)return 'A shower costs $'+price+'.';
      p.cash=roundMoney(p.cash-price);
      advanceClock(s,balance.shower.minutes*ticksPerMinute);
      p.showeredAt=s.time;
      return 'Shower complete. You’re fresh for two days.';
    }
    if(index===leaseActions.sleep)return p.lease?sleep(s,roomsForRent[p.lease.room]):'Rent a room before sleeping here.';
    if(index===leaseActions.cancel){
      if(!p.lease)return 'You don’t have a lease to cancel.';
      const room=roomsForRent[p.lease.room];
      const unused=room.price*(p.lease.until-s.time)/ticksPerMonth;
      const refund=roundMoney(Math.max(0,unused-room.cancelFee));
      if(!p.accountOpen&&p.cash+refund>cashLimit)return 'Make space in your wallet or open an account to receive your refund.';
      if(p.accountOpen)p.checking=roundMoney(p.checking+refund);
      else p.cash=roundMoney(p.cash+refund);
      p.lease=null;
      return 'Lease cancelled. The $'+room.cancelFee+' fee was deducted from your unused rent. Refund: $'+money(refund)+'.';
    }
    if(p.lease)return 'Cancel your current lease before choosing another room.';
    const room=roomsForRent[index];
    if(!room)return 'Choose an apartment to rent.';
    if(p.cash+p.checking<room.price)return 'You need $'+room.price+' for 30 days of rent.';
    const fromCash=Math.min(p.cash,room.price);
    p.cash=roundMoney(p.cash-fromCash);
    p.checking=roundMoney(p.checking-(room.price-fromCash));
    p.showeredAt=s.time;
    p.lease={room:index,until:s.time+ticksPerMonth};
    return 'You rented a '+room.name.toLowerCase()+' for 30 days. You can sleep here now.';
  }
  const outfits={
    none:{name:'No outfit',reach:26,patience:0},
    baggy:{bottom:true,name:'Baggy pants',price:8,reach:42,patience:1,style:'#42718f',bonus:{charisma:5},benefit:'Longer reach'},
    jacket:{name:'Work jacket',price:18,reach:34,patience:1,style:'#aa7747',bonus:{strength:5},benefit:'−3 energy on deliveries and temp gigs'},
    blazer:{name:'Blazer',price:32,reach:38,patience:2,style:'#6c638f',bonus:{charisma:10},benefit:'Longer chats'},
    casual:{name:'Basic tee',price:0,reach:26,patience:0,style:'#eb7739',benefit:'Unlocks conversation'},
    track:{name:'Track jacket',price:14,reach:30,patience:0,style:'#339987',bonus:{fitness:12}},
    vest:{name:'Gym vest',price:22,reach:28,patience:0,style:'#c64a42',bonus:{strength:10}},
    knit:{name:'Study sweater',price:20,reach:30,patience:1,style:'#cb9141',bonus:{intelligence:5}},
    varsity:{name:'Varsity coat',price:36,reach:38,patience:1,style:'#4169af',bonus:{fitness:8,charisma:6}},
    pants:{bottom:true,name:'Basic pants',price:0,style:'#455971',benefit:'Free with your first top'},
    jeans:{bottom:true,name:'Jeans',price:12,style:'#365991',bonus:{strength:4}},
    skirt:{bottom:true,name:'Pleated skirt',price:10,style:'#ad4969',bonus:{charisma:6}},
    shorts:{bottom:true,name:'Running shorts',price:9,style:'#2e7565',bonus:{fitness:7}}
  };
  const foods={
    snacks:{name:'Trail mix',food:25,price:balance.snack.price,energy:balance.snack.gain,health:0},
    fruit:{name:'Fruit cup',food:20,price:5,energy:5,health:10},
    drink:{name:'Sports drink',food:0,drink:true,price:7,energy:20,health:0},
    sandwich:{name:'Sandwich',food:50,price:9,energy:26,health:5},
    apple:{name:'Apple',food:12,price:2,energy:3,health:4},
    bagel:{name:'Bagel',food:35,price:5,energy:8,health:0},
    salad:{name:'Garden salad',food:40,price:8,energy:6,health:16},
    yogurt:{name:'Yogurt',food:30,price:6,energy:9,health:8},
    rice:{name:'Rice bowl',food:75,price:12,energy:18,health:6}
  };
  const dinerMeals=[
    {name:'Soup and toast',food:60,price:7,energy:15,health:10,minutes:20},
    {name:'Breakfast plate',food:100,price:12,energy:35,health:5,minutes:30}
  ];
  function outfitId(p){
    return p.outfit||(p.baggy?'casual':'none');
  }
  function bottomId(p){
    return p.bottom||(p.baggy?'baggy':'none');
  }
  function wearing(p,id){
    return id!=='none'&&(outfitId(p)===id||bottomId(p)===id);
  }
  function outfitKey(p){
    return outfitId(p)+'/'+bottomId(p);
  }
  function skill(p,key){
    return p[key]+(outfits[outfitId(p)].bonus?.[key]||0)+(outfits[bottomId(p)].bonus?.[key]||0);
  }
  function dressMessage(s){
    return outfitId(s.player)==='none'?'Get dressed first. The Clothes Shop has a free tee and pants.':'';
  }
  function equip(s,id){
    const p=s.player;
    if(!Object.hasOwn(outfits,id)||id==='none'||(!p.clothes?.[id]&&!(id==='baggy'&&p.baggy)))return false;
    const clothes=p.clothes??={};
    if(p.baggy)clothes.baggy=true;
    // Complete the first purchase with the complimentary starter pieces.
    clothes.casual=clothes.pants=true;
    p.outfit??='casual';
    p.bottom??=p.baggy?'baggy':'pants';
    p[outfits[id].bottom?'bottom':'outfit']=id;
    p.baggy=p.bottom==='baggy';
    return true;
  }
  function buyOutfit(s,id){
    const p=s.player;
    const item=outfits[id];
    if(equip(s,id))return 'You’re wearing '+item.name.toLowerCase()+'.';
    if(p.cash<item.price)return 'You need $'+item.price+' for '+item.name.toLowerCase()+'.';
    p.cash=roundMoney(p.cash-item.price);
    const clothes=p.clothes??={};
    clothes[id]=true;
    equip(s,id);
    return 'You bought and put on '+item.name.toLowerCase()+'.';
  }
  function foodGain(s,food){
    return Math.min(food.energy,30-s.player.foodEnergy,100-s.player.energy);
  }
  function canEat(s,food){
    return (food.food>0&&foodPercent(s)<=99)||foodGain(s,food)>0||(food.health>0&&s.player.health<100);
  }
  function recover(s,food){
    const p=s.player;
    if(food.food){
      p.foodReserve=Math.min(fullFoodTicks,Math.max(0,foodTicks(s))+fullFoodTicks*food.food/100);
      p.lastMeal=s.time;
      p.hasEaten=true;
    }
    const gain=foodGain(s,food);
    p.foodEnergy+=gain;
    p.energy+=gain;
    p.health=Math.min(100,p.health+food.health);
  }
  function eat(s,id='snacks'){
    const food=Object.hasOwn(foods,id)?foods[id]:null;
    if(s.player.ending||energyDepleted(s.player)||!food||!s.player.bag[id]||!canEat(s,food))return false;
    s.player.bag[id]--;
    recover(s,food);
    return true;
  }
  function buyFood(s,id){
    const p=s.player;
    const food=foods[id];
    if(p.cash<food.price)return 'You need $'+food.price+' for '+food.name.toLowerCase()+'.';
    p.cash=roundMoney(p.cash-food.price);
    p.bag[id]=(p.bag[id]||0)+1;
    return food.name+' added to your backpack.';
  }
  function dinerMeal(s,food){
    const p=s.player;
    if(!isOpen(s,0)||!serviceFits(s,0,food.minutes))return 'There isn’t enough time to eat before closing.';
    if(!canEat(s,food))return 'You just ate. Come back when you’re hungry.';
    if(p.cash<food.price)return 'This meal costs $'+food.price+'.';
    p.cash=roundMoney(p.cash-food.price);
    recover(s,food);
    advanceClock(s,ticksPerMinute*food.minutes);
    return food.name+' finished. Energy '+p.energy+'%, health '+p.health+'%.';
  }
  function shareLunch(s,a){
    const p=s.player,meal=dinerMeals[0];
    if(!willing(s,a)||!friendship(s,a)||hygiene(s).level===2||p.ending)return {ok:false,line:'Maybe another day.'};
    if(!serviceFits(s,0,meal.minutes))return {ok:false,line:'Too late for soup today.'};
    if(p.cash<meal.price||a.cash<meal.price)return {ok:false,line:'We’re short on cash.'};
    p.cash=roundMoney(p.cash-meal.price);
    a.cash=roundMoney(a.cash-meal.price);
    recover(s,meal);
    p.target=null;p.route=[];
    const {x,y}=places[0].door;
    Object.assign(p,{x,y,prevX:x,prevY:y,seated:false});
    Object.assign(a,{x:x-15,y,prevX:x-15,prevY:y,target:0,rest:60,plan:'visit'});
    advanceClock(s,meal.minutes*ticksPerMinute);
    if(!p.ending)befriend(s,a);
    encounter(s,a,'lunch');
    note(s,'You shared lunch with '+a.name+' at the Diner.');
    return {ok:true,line:'Glad we did this. Next time I’m getting the toast.'};
  }
  const marketStock=Object.keys(foods);
  const clothingStock=Object.keys(outfits).filter(id=>id!=='none');
  function workEnergy(s,room,index,energy){
    return outfitId(s.player)==='jacket'&&(room===12||room===3&&index===1)?energy-3:energy;
  }
  function hasReference(s){
    return (s.player.tempCompleted||0)>=2||s.rumors.confidence||s.people.some(person=>willing(s,person)&&!person.social?.debt&&(friendship(s,person)>=2||person.social?.reference));
  }
  function hygiene(s){
    const p=s.player;
    const showerHours=Math.max(0,(s.time-p.showeredAt)*24/ticksPerDay);
    const laundryHours=Math.max(0,(s.time-p.washedAt)*24/ticksPerDay);
    const severity=(hours,limit)=>hours>=limit+24?2:hours>=limit?1:0;
    const body=severity(showerHours,48),clothes=severity(laundryHours,96);
    const level=Math.max(body,clothes);
    const task=body===2&&clothes===2?'shower at Apartments and wash your clothes at the Laundromat':
      body>=clothes?'shower at Apartments':'wash your clothes at the Laundromat';
    return {body,clothes,level,showerHours,laundryHours,room:body>=clothes?5:11,
      message:level===2?'Yuck! Please '+task+' before coming back.':
        level===1?'You’re starting to smell. Time to '+task+'.':''};
  }
  function hygieneBlock(s,room,index){
    const status=hygiene(s);
    if(status.level<2&&!dressMessage(s))return '';
    // Keep essentials, self-service shopping, and independent study available.
    if([5,8,9,13,14,station].includes(room)||room===11&&index===0||
      room===3&&index>=2&&index!==99||room===0&&(index===6||index===7)||
      room===12&&index===2||room===2)return '';
    return dressMessage(s)||status.message;
  }
  function cleanClothes(s){
    return s.player.cleanOutfit===outfitKey(s.player)&&s.time<(s.player.cleanUntil||0);
  }
  function presentable(s){
    return !dressMessage(s)&&(outfitId(s.player)!=='casual'||bottomId(s.player)!=='pants'||cleanClothes(s));
  }
  function dinerExperience(s){
    return s.player.shifts>=2||(s.player.shifts>=1&&hasReference(s))||(s.player.tempCompleted||0)>=2;
  }
  function reserveOpening(s){
    if(dressMessage(s)||hygiene(s).level===2)return false;
    const p=s.player;
    if(p.rank!==1||p.shiftPromise?.status==='pending')return false;
    p.shiftPromise={start:clock(s).day*ticksPerDay,status:'pending'};
    note(s,'You promised Jessica you’d work tomorrow at 8 AM.');
    return true;
  }
  function corporateInterview(s,answer){
    const p=s.player;
    if(p.rank>=2)return 'You already work at The Corp.';
    if(skill(p,'intelligence')<30)return 'Recruiter: Reach 30 intelligence at the Library first.';
    if(!dinerExperience(s))return 'Recruiter: Complete two diner shifts, one with a reference, or two Temp Agency assignments.';
    if(!presentable(s))return 'Recruiter: Wash your clothes at the Laundromat or pick an outfit at the Clothes Shop.';
    if(answer!==1)return 'Recruiter: We need someone who checks the records carefully. You can try again.';
    if(p.shiftPromise?.status==='pending'){
      p.shiftPromise.status='released';
      note(s,'Jessica gave your opening shift to Darrow when you took the office job.');
    }
    if(storyEvents[s.storyEvent]?.stage==='first_job')s.storyEvent=null;
    p.rank=2;p.shifts=0;
    return 'Hired as a clerk. Each office shift pays $'+balance.shifts[2].pay+'.';
  }
  function finishDinerInterview(s,hired){
    if(dressMessage(s)||hygiene(s).level===2)return false;
    const p=s.player;
    if(p.rank!==0||s.issue<(p.retryAt||0))return false;
    if(hired){p.rank=1;p.dinerHired=true;return true;}
    p.retryAt=s.issue+2;
    return false;
  }
  const interviewQuestions=[
    {prompt:'Lunch is starting and three orders come in at once. What do you do?',
      answers:['Wait for the rush to pass','Check the tickets and work through them in order','Make the quickest dish three times'],correct:1},
    {prompt:'You’re running late for your shift. What do you do?',
      answers:['Call ahead and give an honest arrival time','Show up without saying anything','Ask a friend to clock in for you'],correct:0},
    {prompt:'I tell you the counter still needs cleaning. How do you respond?',
      answers:['Leave it for the next shift','Tell you the counter looks fine','Ask what I missed and finish cleaning it'],correct:2}
  ];
  function localInterview(s,answers){
    if(answers.length!==interviewQuestions.length||s.player.rank!==0||s.issue<(s.player.retryAt||0))return false;
    const score=interviewQuestions.filter((question,index)=>answers[index]===question.correct).length;
    const reference=presentable(s)||hasReference(s);
    return finishDinerInterview(s,score>=(reference?2:3));
  }
  function councilWitness(s){
    return s.player.hasWitness||s.rumors.confidence||s.people.some(a=>
      friendship(s,a)>=2&&willing(s,a));
  }
  function caseNotes(s){
    const p=s.player,notes=[];
    if(p.deliverySlip)notes.push('Diner receipt · 40 lunches packed for Route 63.');
    if(p.contractRead)notes.push('Library · The town authorized one delivery of 40 lunches on Route 63.');
    if(p.paperLead)notes.push('Alia’s invoices · The same delivery was billed three times.');
    if(p.ledgerRead)notes.push('The Corp ledger · The town paid for 120 lunches. Eighty were never delivered.');
    if(p.published)notes.push('Newspaper · The invoices are public and a source will testify.');
    if(p.ordinance)notes.push('Town Hall · The council voted for public bids. Decide whether to sign your testimony or lead the company.');
    return notes;
  }
  function investigation(s){
    const p=s.player;
    if(p.rank===4)return {text:'Cancel the false Route 63 contracts at The Corp.',room:1};
    if(p.ordinance)return {text:'Sign your testimony at Town Hall to finish, or switch to your career in the notebook.',room:6};
    if(p.paperLead&&!p.published)return {text:'Ask the Newspaper to publish the verified invoices.',room:10};
    if(p.evidence){
      if(councilWitness(s))return {text:'Present the records and your witness at Town Hall.',room:6};
      if(s.storyEvent==='quiet_witness')return {text:'Meet the contractor at Town Hall before the vote.',room:6};
      return {text:s.rumors.passedBy===null?'Earn a resident’s trust (2/3) or ask Darrow about the shift and keep their story private.':'Earn another resident’s trust (2/3) to get a witness. Darrow heard you repeated the rumor.',room:null};
    }
    if(!p.deliverySlip&&!s.rumors.reports.some(r=>r.id==='rosa'))return {text:'Ask Jessica at the Diner why the cook walked out.',room:0};
    if(skill(p,'intelligence')<30)return {text:'Check the Route 63 contract at the Library. Reach 30 intelligence ('+skill(p,'intelligence')+'/30).',room:14};
    const trust=friendship(s,s.people.find(a=>a.id===2));
    if(trust<2)return {text:'Befriend Alia in the purple shirt ('+trust+'/2). She printed the invoices. Look for her outside during the day.',room:null};
    return {text:'Compare Alia’s invoices with the public records at the Newspaper.',room:10};
  }
  function objective(s){
    const p=s.player;
    const status=hygiene(s);
    if(status.level===2&&!p.ending)return {text:status.message,room:status.room};
    if(p.ending)return {text:'Run complete.',room:null};
    if(dressMessage(s))return {text:dressMessage(s),room:13};
    if(p.followCase)return investigation(s);


    if(p.rank===0){
      if((p.tempCompleted||0)>=2){
        if(skill(p,'intelligence')<30)return {text:'Your temp reference qualifies you for The Corp. Study at the Library to reach 30 intelligence.',room:14};
        if(!presentable(s))return {text:'Wash your outfit before interviewing at The Corp.',room:11};
        return {text:'Take your temp reference to The Corp for a clerk interview.',room:1};
      }
      if(s.issue<(p.retryAt||0))return {text:'While Jessica thinks it over, try the Temp Agency for paid work.',room:12};
      return {text:'Talk to Jessica about the opening at the Diner.',room:0};
    }
    if(p.rank===1){
      if(p.shiftPromise?.status==='missed'&&s.time<p.shiftPromise.start+240*ticksPerMinute&&!dinerExperience(s))
        return {text:'Darrow covered the opening. Come back at noon or study at the Library.',room:14};
      if(!p.accountOpen&&!dinerExperience(s))return {text:'Open a free checking account at the Bank, east of the Doctor.',room:9};
      if(p.shiftPromise?.status==='pending'&&s.time>=p.shiftPromise.start)return {text:'Start your promised shift at the Diner by 8:30 AM.',room:0};
      if(!dinerExperience(s))return p.energy<balance.shifts[1].energy?
        {text:'Rest before your next diner shift. Sleep outside or use your rented room.',room:p.lease?5:null}:
        {text:'Work two diner shifts ('+p.shifts+'/2), work one with a resident’s reference, or complete two temp gigs.',room:0};
      if(skill(p,'intelligence')<30)return {text:'Study at the Library until you reach 30 intelligence ('+skill(p,'intelligence')+'/30).',room:14};
      if(!presentable(s))return {text:'Wash your outfit at the Laundromat or buy baggy pants at the Clothes Shop.',room:11};
      return {text:'Interview for a clerk position at The Corp.',room:1};
    }
    if(p.rank===2&&p.shifts<2&&!p.accountOpen&&p.cash+balance.shifts[2].pay>cashLimit)
      return {text:'Open checking at the Bank so your clerk wages fit beyond the wallet limit.',room:9};
    if(p.rank===2)return {text:p.shifts<2?'Complete two clerk shifts ('+p.shifts+'/2).':'Apply for manager.',room:1};
    if(p.rank===3){
      if(!p.evidence)return {text:'Inspect The Corp’s expense ledger for the Route 63 payments.',room:1};
      if(!p.ordinance)return investigation(s);
      return {text:p.shifts<2?'Complete two manager shifts ('+p.shifts+'/2), or go public at Town Hall.':'Apply for CEO, or go public at Town Hall.',room:1};
    }
    return {text:'End the ghost contracts at The Corp.',room:1};
  }
  function beg(s,resident){
    if(dressMessage(s))return dressMessage(s);
    if(hygiene(s).level===2)return hygiene(s).message;
    const p=s.player;
    if(!resident||p.rank!==0)return '';
    if(!willing(s,resident))return 'Not today.';
    if(p.lastAsk===s.issue)return 'Give people some time before asking again.';
    encounter(s,resident,'beg');
    p.lastAsk=s.issue;
    p.asks=(p.asks||0)+1;
    if(p.asks%2===0||friendship(s,resident)>=2){
      const coins=Math.min(2,resident.cash,cashLimit-p.cash);
      resident.cash-=coins;p.cash+=coins;
      return coins?resident.name+' gave you $'+money(coins)+'.':'No spare change this time.';
    }
    return resident.name+': Sorry, I can’t today.';
  }
  function shiftConflict(s,room,minutes){
    const {day,hour}=clock(s);
    const closes=hours[room][1];
    const elapsedToday=s.time%ticksPerDay;
    if(hour<8||elapsedToday+minutes*ticksPerMinute>(closes-8)*60*ticksPerMinute){
      return 'This shift must fit between 8 AM and '+(closes-12)+' PM'+'.';
    }
    const work=s.player.workday;
    if(work?.day===day&&(work[room]||0)+minutes>480)return 'You’ve worked the maximum eight hours here today.';
    return '';
  }
  function recordShift(s,room,minutes){
    const {day}=clock(s);
    const p=s.player;
    if(p.workday?.day!==day)p.workday={day};
    p.workday[room]=(p.workday[room]||0)+minutes;
  }
  function payoutIssue(p,pay,deposit=false){
    if(!p.accountOpen&&deposit)return 'Open a free account at the Bank, east past the Doctor, before you can get paid.';
    if(!p.accountOpen&&p.cash+pay>cashLimit)return 'Your wallet holds up to $'+cashLimit+'. Open a bank account for the rest.';
    return '';
  }
  function payWages(p,pay,deposit=false){
    const cash=deposit?0:Math.min(pay,cashLimit-p.cash);
    p.cash=roundMoney(p.cash+cash);
    p.checking=roundMoney(p.checking+pay-cash);
  }
  function careerShift(s,corporate){
    const p=s.player;
    if(corporate?p.rank<2:p.rank!==1)return 'Get hired for this job first.';
    const {pay,energy,hours}=balance.shifts[p.rank];
    const room=corporate?1:0;
    const promise=p.shiftPromise;
    if(!corporate&&promise?.status==='missed'&&s.time<promise.start+240*ticksPerMinute){
      return 'Darrow is covering the opening shift. Come back at noon.';
    }
    const conflict=shiftConflict(s,room,hours*60);
    if(conflict)return conflict;
    const payment=payoutIssue(p,pay,!corporate);
    if(payment)return payment;
    if(!exert(p,energy))return tired;
    const kept=!corporate&&promise?.status==='pending'&&s.time>=promise.start;
    if(kept){
      promise.status='kept';
      note(s,'Jessica remembers that you kept your word and showed up for the opening shift.');
    }
    recordShift(s,room,hours*60);
    payWages(p,pay,!corporate);p.shifts++;
    advancePeriod(s);
    advanceClock(s,ticksPerMinute*60*hours);
    note(s,'You finished a shift. +$'+money(pay));
    let clue='';
    if(!corporate&&!p.deliverySlip){
      p.deliverySlip=true;
      clue=' Jessica hands you a receipt for 40 lunches. “They wanted me to sign for 120. Check Route 63 at the Library.” Open the rumor notebook to investigate.';
    }else if(corporate&&p.rank===2&&p.shifts===1){
      clue=' Three Route 63 payments have the same date. Only managers can open the expense ledger.';
    }
    return (kept?'Jessica: Thanks for keeping your word. ':'')+'Shift complete. +$'+money(pay)+(corporate?'.':' deposited to checking.')+' Shifts at this rank: '+p.shifts+'.'+clue;
  }
  function train(s,stat,activity,label){
    const p=s.player;
    const {gain,energy,minutes,price=0}=activity;
    const practiced=p.practiced??={};
    if(practiced[stat]===s.issue)return 'You’ve already practiced this activity. Come back next period.';
    if(p.cash<price)return 'This session costs $'+price+'.';
    if(!exert(p,energy))return tired;
    p.cash=roundMoney(p.cash-price);
    p[stat]+=gain;
    practiced[stat]=s.issue;
    advanceClock(s,ticksPerMinute*minutes);
    return label+' is now '+p[stat]+'.';
  }
  const storyEvents={
    extra_shift:{minutes:120,energy:12,pay:minimumPay(120),benefit:'+1 diner shift',stage:'first_job',room:0,label:'Cover a short shift',text:'Jessica needs help packing the next delivery.'},
    market_favor:{minutes:45,energy:6,pay:minimumPay(45),benefit:'+2 charisma',stage:'first_job',room:3,label:'Help Virginia with a rush order',text:'Virginia has a rush order going out and nobody to pack it.'},
    quiet_witness:{minutes:30,energy:6,benefit:'Gain a witness for Town Hall',stage:'ledger',room:6,label:'Meet the witness',text:'A former contractor is waiting at the Town Hall with a story to tell.'},
    review_ledger:{minutes:45,energy:6,benefit:'+4 intelligence',stage:'ledger',room:1,label:'Cross-check the ledger',text:'An old invoice at The Corp may help explain the ghost contracts.'}
  };
  function storyStage(s){
    if(s.storyEvent)return null;
    const p=s.player;
    if(p.ending||p.ordinance||p.paperLead||p.published)return null;
    if(p.evidence&&!s.storySeen?.ledger)return 'ledger';
    if(p.rank===1&&!p.evidence&&p.shifts>=1&&!s.storySeen?.first_job)return 'first_job';
    return null;
  }
  function storyWait(s){
    const event=storyEvents[s.storyEvent];
    if(!event)return '';
    const {room,minutes,pay}=event;
    const name=places[room].name;
    const opens=hours[room][0]+' AM';
    if(!isOpen(s,room))return name+' is closed. Opens '+(openingWait(s,room).tomorrow?'tomorrow ':'')+'at '+opens+'.';
    if(!serviceFits(s,room,minutes)||(pay&&shiftConflict(s,room,minutes)))
      return event.label+' · Return to '+name+' tomorrow at '+opens+'.';
    return '';
  }
  function setStoryEvent(s,id){
    const event=Object.hasOwn(storyEvents,id)?storyEvents[id]:null;
    if(!event||event.stage!==storyStage(s))return false;
    (s.storySeen??={})[event.stage]=true;
    s.storyEvent=id;
    note(s,storyWait(s)||event.text);
    return true;
  }
  function resolveStoryEvent(s,room){
    const id=s.storyEvent;
    const event=storyEvents[id];
    if(!event||event.room!==room)return 'That opportunity is no longer here.';
    const p=s.player;
    const wait=storyWait(s);
    if(wait)return wait;
    const {pay,energy}=event;
    if(pay){
      const payment=payoutIssue(p,pay,room===0);
      if(payment)return payment;
    }
    if(!exert(p,energy))return tired;
    s.storyEvent=null;
    if(pay)recordShift(s,room,event.minutes);
    advanceClock(s,ticksPerMinute*event.minutes);
    if(id==='extra_shift'){payWages(p,pay,true);p.shifts++;return 'You helped Jessica through the rush. +$'+money(pay)+' and one diner shift of experience.';}
    if(id==='market_favor'){payWages(p,pay);p.charisma+=2;return 'Virginia paid you $'+money(pay)+'. Charisma +2.';}
    if(id==='quiet_witness'){p.hasWitness=true;return 'The contractor agrees to testify at the council hearing.';}
    p.intelligence+=4;
    return 'The extra invoice confirms your evidence. Intelligence +4.';
  }
  const companies=[
    {symbol:'Transit',base:13,volatility:.017},
    {symbol:'Market',base:8,volatility:.025},
    {symbol:'The Corp',base:42,volatility:.044},
    {symbol:'Newspaper',base:19,volatility:.032}
  ];
  // Nine hourly quotes per trading day. Outside bank hours use the last close.
  function marketHour(s){
    const {day,hour}=clock(s);
    return (day-1)*9+Math.max(-1,Math.min(8,hour-8));
  }
  // The seed belongs to the run. Reading quotes or reopening the Bank never
  // rolls a new price. Cache the walk separately so previews stay cheap to clone.
  const pricesByRun=new WeakMap();
  function stockPrice(s,company,t){
    let series=pricesByRun.get(s);
    if(!series){
      series=new Map();
      pricesByRun.set(s,series);
    }
    let prices=series.get(company.symbol);
    if(!prices){
      prices=[];
      series.set(company.symbol,prices);
    }
    // Keep nine pre-opening quotes for the first chart. Changes are measured
    // against the base price so a long run doesn't compound exponentially.
    while(prices.length<=t+9){
      const index=prices.length;
      let bits=s.marketSeed^Math.imul(company.base,0x9e3779b1)^Math.imul(index+1,0x85ebca6b);
      bits=Math.imul(bits^(bits>>>16),0x7feb352d);
      bits=Math.imul(bits^(bits>>>15),0x846ca68b);
      const shock=((bits^(bits>>>16))>>>0)/2147483648-1;
      const previous=prices[index-1]??company.base;
      const change=index===0?shock*.10:.002+shock*company.volatility;
      prices.push(Math.max(company.base*.2,previous+company.base*change));
    }
    return roundMoney(prices[t+9]);
  }
  function indexPrice(s){
    const open=Math.floor(marketHour(s)/9)*9;
    const ratios=companies.map(c=>stockPrice(s,c,open)/stockPrice(s,c,0));
    return roundMoney(25*ratios.reduce((sum,r)=>sum+r,0)/ratios.length);
  }
  function quote(s,company){
    const t=marketHour(s);
    const history=Array.from({length:10},(_,i)=>stockPrice(s,company,t-9+i));
    const price=history.at(-1);
    const position=s.player.stocks?.[company.symbol];
    const shares=position?.shares||0;
    const value=roundMoney(price*shares);
    return {price,history,shares,value,gain:roundMoney(value-(position?.cost||0))};
  }
  function trade(s,symbol,side,quantity,expectedPrice){
    const p=s.player;
    const company=companies.find(c=>c.symbol===symbol);
    if(!company||!['buy','sell'].includes(side)||!Number.isSafeInteger(quantity)||quantity<1)return 'Choose a whole number of shares.';
    if(p.ending||p.jailed||!isOpen(s,9))return 'Trading is closed.';
    if(!p.accountOpen)return 'Open a free account first.';
    const {price,shares}=quote(s,company);
    if(price!==expectedPrice)return 'Price changed. Check the new quote before trading.';
    const total=roundMoney(price*quantity);
    const buying=side==='buy';
    if(buying&&total>p.checking)return 'Not enough in checking.';
    if(!buying&&quantity>shares)return 'You don’t own enough shares.';
    if(!Number.isSafeInteger(Math.round(total*100)))return 'Order too large.';
    const stocks=p.stocks??={};
    const cost=stocks[symbol]?.cost||0;
    stocks[symbol]=buying?{shares:shares+quantity,cost:roundMoney(cost+total)}:
      {shares:shares-quantity,cost:roundMoney(cost*(shares-quantity)/shares)};
    p.checking=roundMoney(p.checking+(buying?-total:total));
    let line=(buying?'Bought ':'Sold ')+quantity+' '+symbol+(quantity===1?' share':' shares')+' for $'+money(total)+'.';
    if(!buying){
      const gain=roundMoney(total-(cost-stocks[symbol].cost));
      p.realized=roundMoney((p.realized||0)+gain);
      line+=' '+saleResult(gain);
    }
    note(s,line);
    return line;
  }
  function saleResult(gain){
    return gain===0?'Broke even.':(gain>0?'Profit $':'Loss $')+Math.abs(gain).toFixed(2)+'.';
  }
  function bankStatement(s){
    const price=indexPrice(s);
    const {cash,checking,savings,fundShares}=s.player;
    const holdings=roundMoney(fundShares*price);
    const stocks=roundMoney(companies.reduce((sum,c)=>sum+stockPrice(s,c,marketHour(s))*(s.player.stocks?.[c.symbol]?.shares||0),0));
    const debt=s.people.reduce((sum,a)=>sum+(a.social?.debt||0),0);
    const invested=Object.values(s.player.stocks||{}).reduce((sum,pos)=>sum+pos.cost,s.player.fundCost||0);
    const unrealized=roundMoney(holdings+stocks-invested);
    return {price,checking,savings,fundShares,holdings,stocks,debt,unrealized,realized:s.player.realized||0,netWorth:roundMoney(cash+checking+savings+holdings+stocks-debt)};
  }
  function bankTransaction(s,index){
    const p=s.player;
    if((index===2||index===3)&&!isOpen(s,9))return 'Trading is closed.';
    const {price,holdings}=bankStatement(s);
    if(index===4){
      if(p.accountOpen)return 'Your checking account is already open.';
      p.accountOpen=true;
      return 'Checking account opened. The Diner can pay you by direct deposit.';
    }
    if(!p.accountOpen)return 'Open a free account first.';
    if(index===5){
      if(!p.cash)return 'Your wallet is empty.';
      p.checking=roundMoney(p.checking+p.cash);p.cash=0;
      return 'Deposited all cash into checking.';
    }
    if(index===6){
      const amount=Math.min(25,p.checking,cashLimit-p.cash);
      if(amount<=0)return 'Your checking account is empty or your wallet is full.';
      p.checking=roundMoney(p.checking-amount);p.cash=roundMoney(p.cash+amount);
      return 'Withdrew $'+money(amount)+' from checking.';
    }
    if(index===0){
      if(p.cash<25)return 'You need $25 in cash to make this deposit.';
      p.cash=roundMoney(p.cash-25);
      p.savings=roundMoney(p.savings+25);
      return 'Deposited $25 into savings.';
    }
    if(index===1){
      if(!p.savings)return 'There’s nothing to withdraw.';
      p.checking=roundMoney(p.checking+p.savings);
      p.savings=0;
      return 'Moved your savings into checking.';
    }
    if(index===2){
      if(p.checking<price)return 'You need $'+money(price)+' in checking to buy a share.';
      p.checking=roundMoney(p.checking-price);
      p.fundShares++;
      p.fundCost=roundMoney((p.fundCost||0)+price);
      return 'Bought one share of the Index Fund for $'+money(price)+'.';
    }
    if(index===3){
      if(!p.fundShares)return 'You don’t own any shares.';
      p.checking=roundMoney(p.checking+holdings);
      p.fundShares=0;
      const gain=roundMoney(holdings-p.fundCost);
      p.fundCost=0;
      p.realized=roundMoney((p.realized||0)+gain);
      return 'Sold your shares for $'+money(holdings)+'. '+saleResult(gain);
    }
    return 'Choose a bank transaction.';
  }
  function tempAgency(s,index){
    const p=s.player;
    const {minutes,energy,pay,window}=balance.temp;
    const day=clock(s).day;
    const booking=p.tempBooking;
    if(index===2){
      if(booking?.status!=='pending')return 'There’s no booking to release.';
      booking.status='released';
      return 'Thanks for letting me know. I’ll offer the work to someone else.';
    }
    const conflict=shiftConflict(s,12,minutes);
    if(conflict)return conflict;
    if(index===0){
      if(booking?.status==='pending')return 'You already have a booking. Start it or release it here.';
      if(booking?.day===day&&['completed','missed'].includes(booking.status))return 'That was today’s opening. Check back tomorrow.';
      const closing=(day-1)*ticksPerDay+9*60*ticksPerMinute;
      p.tempBooking={day,status:'pending',deadline:Math.min(s.time+window*ticksPerMinute,closing-minutes*ticksPerMinute)};
      note(s,'You booked a two-hour assignment at the Temp Agency.');
      return 'I’ve held a sorting job for you. Start it here by '+tempDeadline(s)+', or let me know if you can’t make it.';
    }
    if(index!==1||booking?.status!=='pending')return 'Book the assignment first.';
    const payment=payoutIssue(p,pay);
    if(payment)return payment;
    if(!exert(p,workEnergy(s,12,index,energy)))return tired;
    booking.status='completed';
    p.tempCompleted=(p.tempCompleted||0)+1;
    recordShift(s,12,minutes);
    advanceClock(s,minutes*ticksPerMinute);
    payWages(p,pay);
    return 'Assignment complete. +$'+money(pay)+(p.tempCompleted===2?' · The agency will vouch for your work.':'');
  }
  function tempDeadline(s){
    const {hour,minute}=clock({time:s.player.tempBooking.deadline});
    return (hour%12||12)+':'+String(minute).padStart(2,'0')+(hour>=12?' PM':' AM');
  }
  function publicStory(s){
    return s.player.victory?'reform':s.player.ordinance?'ordinance':s.player.published?'published':'';
  }
  const publicHeadlines={
    reform:'New Corp CEO ends ghost contracts',
    ordinance:'Council requires public bids for town contracts',
    published:'Records reveal ghost contracts at The Corp'
  };
  function newspaperHeadline(s){
    const story=publicStory(s);
    if(story)return publicHeadlines[story];
    if(s.player.dinerHired)return 'Diner fills cook position as questions grow over Route 63 lunches';
    if(s.rumors.heardByKit)return 'Diner seeks permanent cook after shift dispute';
    return 'Help wanted at the Diner after a cook walks out';
  }
  function serviceFits(s,room,minutes){
    const now=(s.time+ticksPerDay/3)%ticksPerDay;
    return isOpen(s,room)&&now+minutes*ticksPerMinute<=hours[room][1]*60*ticksPerMinute;
  }
  function newspaper(s,index){
    const p=s.player;
    const source=s.people.find(person=>person.id===2);
    if(index===0)return newspaperHeadline(s)+'.';
    if(index===1){
      if(p.evidence)return 'You already have records the paper can verify.';
      if(!willing(s,source)||friendship(s,source)<2)return 'Alia has worked with old print records. Get to know her before asking her to share them.';
      if(skill(p,'intelligence')<30)return 'Match Alia’s invoices to the public records. Study at the Library until you reach 30 intelligence.';
      if(!serviceFits(s,10,45))return 'Come back when we have 45 minutes before closing.';
      if(!exert(p,6))return tired;
      advanceClock(s,45*ticksPerMinute);
      p.evidence=true;
      p.paperLead=true;p.followCase=true;s.storyEvent=null;
      note(s,'You matched Alia’s invoices to contracts in the town records.');
      return 'Alia’s invoices show the same 40 lunches billed three times. She’ll go on the record. Ask us to publish when you’re ready.';
    }
    if(index!==2)return 'You can read the paper or bring in a tip.';
    if(p.published)return 'We already ran the story. The next move is at Town Hall.';
    if(!p.evidence)return 'Bring records we can verify before we print an accusation.';
    if(!p.hasWitness&&!s.rumors.confidence&&(!willing(s,source)||friendship(s,source)<2))return 'We need someone who knows how these contracts worked. Talk to Alia or bring a witness.';
    p.published=true;p.followCase=true;s.storyEvent=null;
    p.hasWitness=true;
    note(s,'The Newspaper published your findings. Its source will testify at Town Hall.');
    return 'The story is out. Your source will testify when you bring the evidence to the council.';
  }
  function laundry(s,index){
    const {price,minutes}=balance.laundry;
    if(index===1){
      const regular=laundryRegular(s);
      if(!regular)return 'Nobody else is waiting for a wash right now.';
      if(!serviceFits(s,11,15))return 'They’re closing up. Catch up another day.';
      if(s.player.energy<2)return tired;
      if(!befriend(s,regular))return regular.name+': Let’s catch up another time.';
      if(!exert(s.player,2))return tired;
      advanceClock(s,15*ticksPerMinute);
      return regular.name+': '+(gossip(s,regular)||'I’m usually here around this time. See you around.');
    }
    if(index!==0)return 'Pick an available service.';
    if(cleanClothes(s))return 'Your clothes are already fresh.';
    if(!serviceFits(s,11,minutes))return 'There isn’t enough time for a wash before closing.';
    const free=s.player.cash<price&&hygiene(s).clothes===2;
    if(!free&&s.player.cash<price)return 'A wash costs $'+price+'.';
    if(!free)s.player.cash=roundMoney(s.player.cash-price);
    advanceClock(s,minutes*ticksPerMinute);
    s.player.washedAt=s.time;
    s.player.cleanOutfit=outfitKey(s.player);
    s.player.cleanUntil=s.time+ticksPerDay;
    return (free?'Emergency wash covered. ':'')+'Clean for four days. Interview bonus for 24 hours.';
  }
  function laundryRegular(s){
    return s.people.find(person=>person.target===11&&distance(person,places[11])<24);
  }
  function useRoom(s,room,index){
    const result=roomAction(s,room,index);
    return s.player.ending==='energy'?'You died from exhaustion.':result;
  }
  function roomAction(s,room,index){
    const p=s.player;
    if(p.ending||energyDepleted(p))return 'This run is over.';
    if(p.jailed)return 'Serve your sentence first.';
    if(room===station){
      if(s.officer&&index===1){arrest(s);return 'You turned yourself in.';}
      return 'Arrests: '+(p.arrests||0)+(s.officer?' · Wanted for fighting.':' · No active pursuit.');
    }
    const refusal=hygieneBlock(s,room,index);
    if(refusal)return refusal;
    if(room===9)return bankTransaction(s,index);
    if(index===99)return resolveStoryEvent(s,room);
    if(room>=10&&!isOpen(s,room))return places[room].name+' is closed.';
    if(room===10)return newspaper(s,index);
    if(room===11)return laundry(s,index);
    if(room===12)return tempAgency(s,index);
    if(room===13)return clothingStock[index]?buyOutfit(s,clothingStock[index]):'Choose an outfit.';
    if(room===3&&!isOpen(s,3))return 'Market is closed.';
    if(room===0){
      if(index>=6&&index<6+dinerMeals.length)return dinerMeal(s,dinerMeals[index-6]);
      return index===3?careerShift(s,false):'Talk to the owner to apply.';
    }
    if(room===1){
      if(index===0)return 'Recruiter: Three invoices have the same delivery number. What do you do?';
      if(index===1||index===2)return corporateInterview(s,index-1);
      if(index===3)return careerShift(s,true);
      if(index===4){
        if(p.rank!==2||p.shifts<2)return 'Work two clerk shifts to qualify for management.';
        p.rank=3;p.shifts=0;return 'Promoted to manager. You now have access to the expense ledger.';
      }
      if(index===5){
        if(p.rank<3)return 'Ledger access is restricted to management.';
        p.evidence=true;p.ledgerRead=true;
        return 'Route 63: 120 lunches paid for, 40 delivered. The other 80 are ghost contracts. Take a copy and a witness to Town Hall or give the records to the newspaper.';
      }
      if(index===6){
        if(p.rank!==3||p.shifts<2||!p.ordinance)return 'Work two manager shifts and get the Town Hall to pass the contracting ordinance.';
        p.rank=4;p.shifts=0;p.followCase=false;return 'The board appoints you CEO to keep the company alive under the new rules.';
      }
      if(p.rank!==4||!p.ordinance)return 'Become CEO and secure the contracting ordinance first.';
      p.victory=true;p.ending='ruler';return 'You cancel the ghost contracts and publish the company’s actual bids. Town Hall votes in public. The deals that shape Main Street now run through you.';
    }
    if(room===6&&index===2){
      if(p.rank===4)return 'You accepted the CEO role. Finish the reforms at The Corp.';
      if(!p.evidence||!p.ordinance)return 'Get the council to act on the evidence first.';
      p.ending='whistleblower';
      return 'You sign your testimony about the missing lunches and release it to the town.';
    }
    if(room===14||room===15){
      const library=room===14;
      const activity=library?balance.study:[balance.workshop,balance.tuition][index];
      if(!activity)return 'Choose a class or personal tuition.';
      if(!serviceFits(s,room,activity.minutes))return 'You need an hour before closing.';
      if(!library){
        const before=p.charisma;
        const result=train(s,'charisma',activity,'Charisma');
        if(p.charisma===before)return result;
        p.intelligence+=activity.intelligence;
        return result+' Intelligence is now '+p.intelligence+'.';
      }
      const before=p.intelligence;
      const result=train(s,'intelligence',activity,'Intelligence');
      if(p.intelligence===before||p.contractRead)return result;
      p.contractRead=true;
      return result+' The Route 63 contract authorizes one delivery of 40 lunches. Alia printed the invoices. Check your rumor notebook.';
    }
    if(room===6){
      if(!p.evidence)return 'The ledger is The Corp’s expense book. As a manager, inspect it at The Corp, or verify the invoices at the Newspaper. Bring proof and a witness for a vote.';
      if(p.ordinance)return 'The vote passed. Sign your testimony here or finish reforming The Corp from inside.';
      if(!councilWitness(s))return 'Bring a resident who trusts you to testify publicly.';
      p.ordinance=true;p.followCase=true;s.storyEvent=null;
      return 'The council outlaws ghost contracts and requires public bids. Sign your testimony here to end your run, or pursue the CEO job through your career in the notebook.';
    }
    if(room===5)return leaseRoom(s,index);
    if(room===8){
      if(p.health===100&&s.time-p.checkupAt<ticksPerMonth)return 'Your health is full and your checkup is current.';
      if(p.cash<12)return 'The checkup costs $12.';
      p.cash=roundMoney(p.cash-12);
      advanceClock(s,ticksPerMinute*balance.checkup.minutes);
      if(p.ending)return 'You collapsed during the checkup.';
      p.health=Math.min(100,p.health+30);
      p.checkupAt=s.time;
      return 'Checkup complete. Health '+p.health+'%. Come back in 30 days.';
    }
    if(room===7){
      if(index===0)return train(s,'charisma',balance.socialize,'Charisma');
      if(!exert(p,12))return tired;
      advanceClock(s,ticksPerMinute*balance.scuffle.minutes);
      if(skill(p,'strength')<40){
        p.strength=Math.max(0,p.strength-8);
        p.health=Math.max(0,p.health-10);
        survival(s);
        return 'You got injured in the scuffle. Strength fell by 8 and health by 10.';
      }
      p.fitness+=3;
      return 'You held your own. Fitness increased by 3.';
    }
    if(room===3&&index>=2){
      const item=marketStock[index-2];
      if(!item)return 'Choose an item from the shelf.';
      return buyFood(s,item);
    }
    if(room===2){
      if(index===2){
        if(!isOpen(s,2)||!serviceFits(s,2,balance.technique.minutes))return 'There isn’t enough time for a lesson before closing.';
        return train(s,'strength',balance.technique,'Strength');
      }
      return index===1?train(s,'fitness',balance.cardio,'Fitness'):train(s,'strength',balance.weights,'Strength');
    }
    if(room===3&&index===1&&skill(p,'strength')<40)return 'You need 40 strength to unload the delivery.';
    const task=room+':'+index;
    p.worked??={};
    if(p.worked[task]===s.issue)return 'You finished this work for now. Come back next period.';
    const {energy,pay,minutes}=index===1?balance.delivery:balance.stock;
    const conflict=shiftConflict(s,room,minutes);
    if(conflict)return conflict;
    const payment=payoutIssue(p,pay);
    if(payment)return payment;
    if(!exert(p,workEnergy(s,room,index,energy)))return tired;
    p.worked[task]=s.issue;
    recordShift(s,room,minutes);
    advanceClock(s,ticksPerMinute*minutes);
    payWages(p,pay);
    note(s,'You earned $'+pay+' at '+places[room].name+'.');
    return 'Work complete. +$'+money(pay);
  }
  // Only these numeric fields can be changed across Online sessions.
  const remoteStats={
    health:[1,100],energy:[1,100],cash:[0,cashLimit,.01],checking:[0,1000000,.01],
    savings:[0,1000000,.01],fundShares:[0,1000000],strength:[0,1000000],
    intelligence:[0,1000000],charisma:[0,1000000],fitness:[0,1000000],
    shifts:[0,1000],speedMultiplier:[.5,8,.5],arrests:[0,1000000],policeStatus:[0,2],
    rank:[0,4],tempCompleted:[0,1000]
  };
  function validEdit(changes){
    return changes&&typeof changes==='object'&&!Array.isArray(changes)&&Object.keys(changes).length>0&&
      Object.entries(changes).every(([key,value])=>{
        if(!Object.hasOwn(remoteStats,key)||!Number.isFinite(value))return false;
        const [min,max,step=1]=remoteStats[key];
        return value>=min&&value<=max&&Math.abs(value/step-Math.round(value/step))<1e-6;
      });
  }
  function editStats(s){
    const p=s.player;
    return Object.fromEntries(Object.keys(remoteStats).map(key=>[key,key==='policeStatus'?
      (p.jailed?2:s.officer?1:0):Number.isFinite(p[key])?p[key]:0]));
  }
  function applyEdit(s,changes,now=0){
    if(!validEdit(changes)||!s?.player||s.player.ending)return false;
    const {policeStatus,...stats}=changes,p=s.player;
    Object.assign(p,stats);
    if(['checking','savings','fundShares'].some(key=>key in stats))p.accountOpen=true;
    if('rank' in stats){
      p.retryAt=0;
      if(p.rank===1)p.dinerHired=true;
      if(p.rank<4)p.victory=false;
    }
    if(policeStatus!==undefined){
      s.officer=null;s.returning=[];
      p.jailed=false;delete p.releaseAt;
      const {x,y}=places[station].door;
      if(policeStatus===1)s.officer={x,y,prevX:x,prevY:y,color:'#345387',route:[],until:now+60000};
      if(policeStatus===2){
        Object.assign(p,{x,y,prevX:x,prevY:y,jailed:true,walking:false,target:null,route:[],seated:false});
        p.arrests??=0;
        s.trackedRoom=null;
        delete p.emote;
        delete s.rest;
        if(s.online)p.releaseAt=s.time+360*ticksPerMinute;
      }
    }
    return true;
  }
  return {passerby,sleepUntilMorning,fullFoodTicks,upgradeFood,gesture,showGesture,shove,contact,startPursuit,editStats,applyEdit,nearbyPlayer,playerReach,inCloud,flee,remoteStats,validEdit,sideRoads,walkers,setScenery,stepOutdoorSleep,say,listener,attend,busy,fed,fartCost,fartWait,fartCooldown,fartRadius,roster,activities,validPlan,events,recent,speaking,create,traffic,stepTraffic,avenue,carHalfWidth,fart,bellyRub,fartCloud,fartDuration,expireChase,worldTime,joinWorld,syncWorld,night,emotes,emote,station,punchCost,inReach,punch,bribe,bribePrice,serveSentence,busStops,busStopAt,busDestinations,fare,ride,companies,marketHour,quote,trade,streetItems,streetItemAt,nearbyItem,useStreetItem,showerPrice,places,hours,cashLimit,isOpen,openingWait,waitForOpening,streetResidents,bankStatement,money,minimumHourly,storyEvents,storyStage,storyWait,setStoryEvent,balance,bounds,ticksPerDay,clock,doorAt,roomsForRent,leaseActions,ticksPerMonth,destination,walk,walkingFactor,foodPercent,foodMinutes,energyDepleted,energyLevel,hoursSinceFood,sleep,canSleep,awakeHours,foodGain,eat,step,choices,decide,note,useRoom,friendship,befriend,streetGreeting,gossip,finishDinerInterview,reserveOpening,interviewQuestions,localInterview,caseNotes,investigation,objective,beg,conversationPatience,leaveConversation,hasReference,rumorGreeting,rumorTopics,passRumor,shareLunch,discussRumor,rumorNotebook,rumorContext,dinerReports,hygiene,hygieneBlock,cleanClothes,presentable,laundryRegular,tempDeadline,newspaperHeadline,publicStory,publicHeadlines,entrances,extraBuildings,decorativeDoor,outfits,outfitId,bottomId,wearing,outfitKey,skill,dressMessage,equip,foods,canEat,dinerMeals,marketStock,clothingStock,workEnergy};
})();
if(typeof module!=='undefined')module.exports=Town;
