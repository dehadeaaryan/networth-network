'use strict';
const $=selector=>document.querySelector(selector);
const main=$('main'),form=$('form'),article=$('article'),list=$('#list');
let players=[],selected,mode='Online',version=0;
function element(tag,text){
  const node=document.createElement(tag);
  node.textContent=text;
  return node;
}
function button(name,active,action){
  const node=element('button',name);
  node.setAttribute('aria-pressed',active);
  node.onclick=action;
  return node;
}
function signedOut(){
  version++;
  players=[];
  selected=null;
  article.replaceChildren();
  list.replaceChildren();
  $('#counts').textContent=$('#search').value='';
  main.hidden=$('#controls').hidden=true;
  form.hidden=false;
  form.reset();
}
async function request(path,body){
  $('#error').textContent='';
  try{
    const response=await fetch('/admin/'+path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{});
    if(response.status===401){
      signedOut();
      if(path==='login')$('#error').textContent='Incorrect username or password.';
      return;
    }
    if(response.status===429)throw Error('Too many attempts. Try again in a minute.');
    if(!response.ok)throw Error('Unable to load records. Refresh to retry.');
    return await response.json();
  }catch(error){$('#error').textContent=error.message;}
}
function renderList(){
  const matches=players.filter(p=>p.username.includes($('#search').value.trim().toLowerCase()));
  list.replaceChildren(...matches.map(p=>button(p.username,p.id===selected,()=>select(p))));
  if(!matches.length)list.textContent='No matching players';
}
const date=value=>value?new Date(value).toLocaleString():'—';
async function select(row){
  const pending=++version;
  selected=row.id;
  renderList();
  article.textContent='Loading saves…';
  const data=await request('players/'+row.id);
  if(version!==pending)return;
  if(!data){article.textContent='Save unavailable';return;}
  if(!row.online&&row.solo)mode='Solo';
  if(row.online&&!row.solo)mode='Online';
  function render(){
    const tabs=element('nav','');
    for(const name of ['Online','Solo'])tabs.append(button(name,mode===name,()=>{mode=name;render();}));
    article.replaceChildren(element('small','#'+row.id+(row.approved?' · APPROVED':' · PENDING')),element('h2',row.username),
      element('p','Created '+date(row.created_at)+' · Last login '+date(row.last_login)),tabs);
    const raw=mode==='Online'?data.progress:data.solo_progress;
    if(!raw){article.append(element('h3','No '+mode+' save'));return;}
    const state=mode==='Online'?raw.state:raw,p=state?.player||{};
    function group(title,fields){
      const grid=element('section','');
      for(const [label,value] of Object.entries(fields)){
        const cell=element('div',label);
        cell.append(element('strong',typeof value==='boolean'?(value?'Yes':'No'):['number','string'].includes(typeof value)?String(value):'—'));
        grid.append(cell);
      }
      article.append(element('h3',title),grid);
    }
    group('Finances ($)',{Cash:p.cash,Checking:p.checking,Savings:p.savings,'Fund shares':p.fundShares});
    group('Character',{Health:p.health,Energy:p.energy,Strength:p.strength,Intelligence:p.intelligence,Charisma:p.charisma,Fitness:p.fitness});
    group('Progress',{Rank:p.rank,Shifts:p.shifts,Steps:p.steps,Evidence:!!p.evidence,Published:!!p.published,Ordinance:!!p.ordinance,Victory:!!p.victory,Ending:p.ending});
    const details=element('details','');
    details.append(element('summary','Full '+mode+' save'),element('pre',JSON.stringify(raw,null,2)));
    article.append(details);
  }
  render();
}
async function refresh(){
  const pending=++version;
  const rows=await request('players');
  if(!rows||pending!==version)return;
  players=rows;
  form.hidden=true;
  main.hidden=$('#controls').hidden=false;
  $('#counts').textContent=rows.length+' players · '+rows.filter(p=>p.online).length+' Online saves · '+rows.filter(p=>p.solo).length+' Solo saves';
  if(rows.length)select(rows.find(p=>p.id===selected)||rows[0]);
  else{renderList();article.textContent='No players yet.';}
}
form.onsubmit=async event=>{
  event.preventDefault();
  const data=Object.fromEntries(new FormData(form));
  form.reset();
  if(await request('login',data))refresh();
};
$('#search').oninput=renderList;
$('#refresh').onclick=refresh;
$('#logout').onclick=async()=>{signedOut();if(!await request('logout',{}))$('#error').textContent='Sign-out failed. Reload and retry.';};
window.onpageshow=()=>{signedOut();refresh();};
