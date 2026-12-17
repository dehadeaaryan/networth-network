'use strict';
const form=document.getElementById('login');
const submit=form.querySelector('button');
const notice=form.querySelector('p');
form.onsubmit=async event=>{
  event.preventDefault();
  submit.disabled=true;
  notice.textContent='One moment…';
  try{
    const response=await fetch('/api/login',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    if(response.ok){location.replace('/');return;}
    notice.textContent=({400:'Check your username and password.',401:'Check your username and password.',429:'Please wait a minute and try again.'})[response.status]||'Unable to sign in. Try again soon.';
  }catch{notice.textContent='Connection lost. Try again.';}
  finally{submit.disabled=false;}
};
