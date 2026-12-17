'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');

test('daily planner caps calls per account and rejects invalid context and destinations',async t=>{
  process.env.OPENROUTER_API_KEY='test-only';
  delete process.env.PUBLIC_ORIGIN;
  const {createServer}=require('../server.cjs');
  let id=1,calls=0;
  const db={query:async()=>({rows:[{epoch:new Date(),id}]})};
  const server=await createServer(db);
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  const ids=[2,3,14,11,13,0];
  t.mock.method(global,'fetch',async(url,options)=>{
    assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(JSON.parse(options.body).max_tokens,48);
    calls++;
    return Response.json({choices:[{message:{content:JSON.stringify(id===1?ids:[999])}}]});
  });
  const rows=ids.map(()=>[1,0,null]);
  function request(day,table=rows){
    const host='127.0.0.1:'+(process.env.PORT||4317);
    return new Promise((resolve,reject)=>{
      const req=require('node:http').request({hostname:'127.0.0.1',port:server.address().port,
        path:'/api/agenda',method:'POST',headers:{host,origin:'http://'+host,cookie:'networth=test','content-type':'application/json'}
      },res=>{
        let body='';
        res.on('data',chunk=>body+=chunk);
        res.on('end',()=>resolve([res.statusCode,JSON.parse(body)]));
      });
      req.on('error',reject);
      req.end(JSON.stringify({day,rows:table}));
    });
  }
  assert.deepEqual(await request(1,rows.map(()=>[1,0,'arbitrary text'])),[400,{}]);
  assert.deepEqual(await request(1),[200,{ids}]);
  assert.deepEqual(await request(1),[200,{ids}]);
  assert.deepEqual(await request(2),[429,{}]);
  assert.equal(calls,1);
  id=2;
  assert.deepEqual(await request(1),[502,{}]);
  assert.equal(calls,2);
});
