'use strict';
const {randomBytes, timingSafeEqual, createHash}=require('node:crypto');
const {readFile}=require('node:fs/promises');
const digest=value=>createHash('sha256').update(value).digest();

module.exports=function adminRoutes(db,secure,allowed,json,getLive){
  const {AU,AP}=process.env;
  const sessions=new Map(), failures=[];
  const cookie=secure?'__Host-admin':'admin';
  const assets={'/admin':'admin.html','/admin/app.js':'admin.js'};
  return async function admin(req,res){
    if(!AU||!AP)return json(res,404,{});
    const url=req.url;
    if(req.method==='GET'&&Object.hasOwn(assets,url)){
      const data=await readFile(__dirname+'/'+assets[url]);
      res.writeHead(200,{'Content-Type':(url==='/admin'?'text/html':'text/javascript')+'; charset=utf-8','Cache-Control':'no-store'});
      return res.end(data);
    }
    const token=req.headers.cookie?.split(/; */).find(v=>v.startsWith(cookie+'='))?.slice(cookie.length+1);
    const setCookie=(value,age)=>res.setHeader('Set-Cookie',cookie+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secure?'; Secure':''));
    for(const [key,end] of sessions)if(end<=Date.now())sessions.delete(key);
    if(req.method==='POST'){
      if(!allowed(req)||req.headers['content-type']!=='application/json')return json(res,403,{});
      if(url==='/admin/logout'){
        sessions.delete(token);
        setCookie('',0);
        return json(res,200,{});
      }
      if(url==='/admin/debug'){
        if(!sessions.has(token))return json(res,401,{});
        const chunks=[];
        let size=0;
        for await(const chunk of req){
          if((size+=chunk.length)>2048)return json(res,413,{});
          chunks.push(chunk);
        }
        const input=JSON.parse(Buffer.concat(chunks).toString());
        if(!Number.isSafeInteger(input?.id)||!require('./game/town.js').validEdit(input.changes))
          return json(res,400,{});
        const saved=await getLive().edit(input.id,input.changes);
        return json(res,saved?200:409,{saved});
      }
      if(url!=='/admin/login')return json(res,404,{});
      const chunks=[];
      let size=0;
      for await(const chunk of req){
        if((size+=chunk.length)>4096)return json(res,413,{});
        chunks.push(chunk);
      }
      const input=JSON.parse(Buffer.concat(chunks).toString());
      while(failures.length&&failures[0]<=Date.now()-60000)failures.shift();
      if(failures.length>=10)return json(res,429,{});
      const matches=(value,expected)=>typeof value==='string'&&timingSafeEqual(digest(value),digest(expected));
      const user=matches(input?.username,AU),pass=matches(input?.password,AP);
      if(!user||!pass){
        failures.push(Date.now());
        return json(res,401,{});
      }
      sessions.delete(token);
      const key=randomBytes(32).toString('hex');
      sessions.set(key,Date.now()+3600000);
      setCookie(key,3600);
      return json(res,200,{});
    }
    if(req.method!=='GET'||!sessions.has(token))return json(res,401,{});
    if(url==='/admin/debug')return json(res,200,getLive().roster());
    if(url==='/admin/players'){
      const {rows}=await db.query(`SELECT id,username,approved,created_at,last_login,
        progress IS NOT NULL AS online,solo_progress IS NOT NULL AS solo
        FROM players ORDER BY last_login DESC NULLS LAST,id`);
      return json(res,200,rows);
    }
    const id=url.match(/^\/admin\/players\/(\d{1,10})$/);
    if(!id)return json(res,404,{});
    const {rows}=await db.query('SELECT progress,solo_progress FROM players WHERE id=$1',[id[1]]);
    return json(res,rows.length?200:404,rows[0]||{});
  };
};
