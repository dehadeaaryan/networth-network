'use strict';
const {randomBytes,createHash,scrypt,timingSafeEqual}=require('node:crypto');
const derive=require('node:util').promisify(scrypt);
const hash=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});
const digest=value=>createHash('sha256').update(value).digest('hex');
const random=()=>randomBytes(32).toString('hex');

function playerName(value){
  if(typeof value!=='string')return '';
  const name=value.trim().toLowerCase();
  return /^[a-z0-9_]{3,20}$/.test(name)?name:'';
}

async function accounts(db,secure){
  await db.query(`CREATE TABLE IF NOT EXISTS players (
    id serial PRIMARY KEY, username text UNIQUE NOT NULL, salt text NOT NULL,
    password_hash text NOT NULL, created_at timestamptz DEFAULT now(),
    last_login timestamptz DEFAULT now(), progress jsonb)`);
  // Legacy rows require an explicit operator grant.
  await db.query('ALTER TABLE players ADD COLUMN IF NOT EXISTS solo_progress jsonb');
  await db.query('ALTER TABLE players ADD COLUMN IF NOT EXISTS solo_revision integer NOT NULL DEFAULT 0');
  await db.query('ALTER TABLE players ADD COLUMN IF NOT EXISTS online_revision integer NOT NULL DEFAULT 0');
  await db.query('ALTER TABLE players ADD COLUMN IF NOT EXISTS approved boolean NOT NULL DEFAULT false');
  await db.query(`CREATE TABLE IF NOT EXISTS sessions (
    token_hash text PRIMARY KEY, player_id integer REFERENCES players(id) ON DELETE CASCADE,
    expires timestamptz NOT NULL)`);
  await db.query(`CREATE TABLE IF NOT EXISTS town_clock (
    id integer PRIMARY KEY, epoch timestamptz NOT NULL DEFAULT now())`);
  await db.query('INSERT INTO town_clock (id) VALUES (1) ON CONFLICT DO NOTHING');
  await db.query('ALTER TABLE town_clock ADD COLUMN IF NOT EXISTS skipped_ms bigint NOT NULL DEFAULT 0');
  const clock=(await db.query('SELECT epoch, skipped_ms FROM town_clock WHERE id=1')).rows[0];
  const epoch=clock.epoch.getTime();
  async function advanceTownTime(ms){
    const {rows}=await db.query('UPDATE town_clock SET skipped_ms=skipped_ms+$1 WHERE id=1 RETURNING skipped_ms',[ms]);
    return Number(rows[0].skipped_ms);
  }
  const name=secure?'__Host-networth':'networth';
  const cookie=(res,value)=>res.setHeader('Set-Cookie',name+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(value?604800:0)+(secure?'; Secure':''));
  function token(req){
    const match=req.headers.cookie?.split(/; */).find(c=>c.startsWith(name+'='));
    return match?digest(match.slice(name.length+1)):null;
  }
  async function user(req){
    const id=token(req);
    if(!id)return null;
    return (await db.query(`SELECT id,username FROM players JOIN sessions ON players.id=player_id
      WHERE token_hash=$1 AND expires>now() AND approved`,[id])).rows[0];
  }
  const attempts=new Map();
  let busy=0;
  async function submit(req,res,input){
    if(req.url==='/api/logout'){
      await db.query('DELETE FROM sessions WHERE token_hash=$1',[token(req)]);
      cookie(res,'');
      return 200;
    }
    if(req.url!=='/api/login')return 404;
    const username=playerName(input?.username),password=input?.password;
    if(!username||typeof password!=='string'||password.length<12||password.length>128)return 400;
    const now=Date.now();
    for(const [key,value] of attempts)if(value.until<=now)attempts.delete(key);
    if(busy>=4||attempts.size>5000)return 429;
    const limit=attempts.get(username)||{count:0,until:now+60000};
    attempts.set(username,limit);
    if(++limit.count>8)return 429;
    busy++;
    try{
      const row=(await db.query('SELECT id,salt,password_hash FROM players WHERE username=$1 AND approved',[username])).rows[0];
      const result=await hash(password,row?.salt||random());
      if(!row||!timingSafeEqual(result,Buffer.from(row.password_hash,'hex')))return 401;
      await db.query('UPDATE players SET last_login=now() WHERE id=$1',[row.id]);
      const value=random();
      await db.query('DELETE FROM sessions WHERE expires<=now() OR token_hash=$1',[token(req)]);
      await db.query("INSERT INTO sessions VALUES ($1,$2,now()+interval '7 days')",[digest(value),row.id]);
      cookie(res,value);
      attempts.delete(username);
      return 200;
    }finally{busy--;}
  }
  // Called only from the server operator's terminal.
  async function provision(name,password){
    const username=playerName(name);
    if(!username)throw new Error('Use 3–20 letters, numbers or underscores.');
    if(typeof password!=='string'||password.length<12||password.length>128)throw new Error('Use a password of 12–128 characters.');
    const salt=random();
    const encoded=(await hash(password,salt)).toString('hex');
    const result=await db.query(`INSERT INTO players(username,approved,salt,password_hash)
      VALUES ($1,true,$2,$3) ON CONFLICT (username) DO UPDATE SET
      approved=true,salt=excluded.salt,password_hash=excluded.password_hash
      WHERE NOT players.approved RETURNING id`,[username,salt,encoded]);
    if(!result.rows.length)throw new Error('That player already has a login.');
    await db.query('DELETE FROM sessions WHERE player_id=$1',[result.rows[0].id]);
  }
  return {user,submit,epoch,token,provision,advanceTownTime,skippedMs:Number(clock.skipped_ms)||0};
}
module.exports={accounts};
