'use strict';
const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {OPENROUTER_API_KEY:key,OPENROUTER_MODEL:model}=process.env;
const port=Number(process.env.PORT||4317);
const files=new Map([['/','index.html'],...['style.css','play.js','draw.js','town.js'].map(f=>['/game/'+f,'game/'+f])]);
const allowed=['visit','work','seek'];
let lastCall=-Infinity,inFlight=false;
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
const server=http.createServer(async(req,res)=>{
  try{
    if(req.headers.host!=='127.0.0.1:'+port && req.headers.host!=='localhost:'+port)return json(res,403,{});
    if(req.method==='GET' && req.url==='/api/status')return json(res,200,{enabled:Boolean(key&&model)});
    if(req.method==='GET' && files.has(req.url)){
      const file=files.get(req.url);
      const data=await fs.readFile(path.join(__dirname,file));
      res.writeHead(200,{'Content-Type':({'js':'text/javascript','css':'text/css','html':'text/html'})[file.split('.').pop()]+'; charset=utf-8'});return res.end(data);
    }
    if(req.method!=='POST'||req.url!=='/api/plan')return json(res,404,{});
    if(req.headers.origin!=='http://'+req.headers.host || req.headers['content-type']!=='application/json')return json(res,403,{});
    if(!key||!model)return json(res,503,{});
    let body='';
    for await(const chunk of req){body+=chunk;if(body.length>1024)return json(res,413,{});}
    const input=JSON.parse(body);
    if(!input||!Array.isArray(input.choices)||!input.choices.length||!input.choices.every(a=>allowed.includes(a)))return json(res,400,{});
    if(inFlight||Date.now()-lastCall<10000)return json(res,429,{});
    inFlight=true;lastCall=Date.now();
    try{
      const result=await fetch('https://openrouter.ai/api/v1/chat/completions',{method:'POST',
        headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
        body:JSON.stringify({model,max_tokens:12,provider:{sort:'latency'},messages:[
          {role:'system',content:'You are a town resident building a livelihood. work claims a diner opening, seek finds leads at the bus stop, visit takes you to another local venue. Choose one supplied action. Output only its lowercase name.'},
          {role:'user',content:JSON.stringify(input)}]}),signal:AbortSignal.timeout(4000)});
      if(!result.ok)return json(res,502,{});
      const action=(await result.json()).choices?.[0]?.message?.content?.trim().toLowerCase();
      return input.choices.includes(action)?json(res,200,{action}):json(res,502,{});
    }finally{inFlight=false;}
  }catch(error){json(res,error instanceof SyntaxError?400:502,{});}
});
server.listen(port,'127.0.0.1',()=>console.log('Networth Network at http://127.0.0.1:'+port));
