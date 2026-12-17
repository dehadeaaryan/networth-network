'use strict';
// Only the simulation can grant a favor. Generated dialogue never moves money or time.
const Social = ((T)=>{
  const voices=[
    ['Working the register. You?', 'Gotta get back to the Market.'],
    ['Trying to look busy lol', 'Later. I’ve got a shift.'],
    ['Just reading. Why?', 'I should get back to this.'],
    ['Not much.', 'See ya.'],
    ['Heading out for a walk!', 'Catch you later!'],
    ['Oh, you’ve got a minute?', 'Wait, is that the time? Gotta run.']
  ];
  const labels=['Stranger','Acquaintance','Friend','Close friend'];
  const memory=a=>a.social??={};
  const normalize=text=>text.toLowerCase().replace(/[’']/g,'').replace(/[^\p{L}\p{N}$]+/gu,' ').trim();
  const mood=(s,a)=>avoids(s,a)?'upset':a.plan==='work'?'busy':
    ['relaxed','distracted','cheerful'][(T.clock(s).day+a.id)%3];
  const avoids=(s,a)=>a.social?.hurt||a.id===1&&s.rumors.heardByKit&&!a.social?.madePeace;
  function shortReply(raw){
    if(typeof raw!=='string')return '';
    const text=raw.trim().split(/\n+/).slice(0,2).join('\n');
    const fits=value=>value.length<=110&&value.split(/\s+/).length<=16;
    if(fits(text))return text;
    const first=text.split(/(?<=[.!?])\s+|\n/)[0];
    return fits(first)?first:'';
  }
  function promptHistory(resident,history){
    const turns=[];
    for(let i=0;i+1<history.length;i+=2){
      const question=history[i],answer=history[i+1];
      if(T.streetGreeting(resident,question.content))continue;
      const content=shortReply(answer.content);
      if(content)turns.push(question,{role:'assistant',content});
    }
    return turns;
  }
  function parseReply(raw){
    let turn;
    try{turn=JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi,''));}catch{return null;}
    if(typeof turn?.reply!=='string'||!turn.reply.trim())return null;
    const allowed=['loan','repay','lunch','jobs','reference','spread','apology','insult','money','connect'];
    const intent=allowed.includes(turn.intent)?turn.intent:'chat';
    const reply=shortReply(turn.reply);
    return reply?{reply,intent}:null;
  }
  function start(s,a){
    const m=memory(a);
    const session={last:m.lastText,opener:m.opener||'',offer:null};
    delete m.opener;
    delete a.approachUntil;
    if(m.period!==s.issue||m.cooldown&&m.cooldown<=s.tick){m.period=s.issue;m.fatigue=0;delete m.cooldown;}
    m.met=true;
    m.lastRank=s.player.rank;
    return session;
  }
  function checkIn(s,a){
    const m=a.social;
    if(!m?.met||avoids(s,a)||s.player.hidden||s.player.ending||T.dressMessage(s)||T.hygiene(s).level===2)return;
    if(m.opener&&s.tick>m.expires)delete m.opener;
    if(m.opener||m.lastContact===T.clock(s).day||a.plan==='work'||s.tick<(m.cooldown||0))return;
    const day=T.clock(s).day;
    let line='';
    if(m.debt&&m.promisedBy&&day>=m.promisedBy)line=day===m.promisedBy?'Hey, you said you’d pay me back today.':'You said you’d pay me back. What happened?';
    else if(m.debt&&day>m.borrowedOn)line='Hey, still good for that $'+m.debt+'?';
    else if(m.moneyDay&&day>m.moneyDay){line='Hey, did you figure out that money situation?';delete m.moneyDay;}
    else if(s.player.rank>m.lastRank){
      line=a.id===1&&s.player.rank>=2?'Look at you, corporate now huh':'Hey, how’s the new job?';
      m.lastRank=s.player.rank;
    }else if(a.id===2&&T.friendship(s,a)>=2&&!s.player.evidence&&!m.tipped){
      line='I found all three invoices. Meet me at the paper?';m.tipped=true;
    }else if(m.lunchDay&&day>m.lunchDay&&!m.askedAgain){line='Soup again sometime?';m.askedAgain=true;}
    else if(a.id===0&&s.storyEvent==='market_favor'&&!T.storyWait(s))line='You busy? I need a hand packing an order.';
    if(!line)return;
    m.opener=line;m.expires=s.tick+220;m.lastContact=day;
    a.approachUntil=s.tick+100;
  }
  function finish(s,a,session,message,meaningful=false){
    const m=memory(a),text=normalize(message);
    const repeated=text===session.last;
    session.last=m.lastText=text;
    if(meaningful&&!repeated&&!avoids(s,a)){
      m.shared??=[];
      if(!m.shared.includes(text)&&T.befriend(s,a)){
        m.shared.push(text);
        if(m.shared.length>12)m.shared.shift();
      }
    }
    const cost=(repeated?3:meaningful&&T.friendship(s,a)>=2?-0.5:meaningful?0.5:1)+
      (mood(s,a)==='busy'?1:0)+T.hygiene(s).level;
    m.fatigue=Math.max(0,(m.fatigue||0)+cost);
    const patience=T.conversationPatience(s,a)+2+(mood(s,a)==='cheerful'?1:mood(s,a)==='distracted'?-1:0);
    if(!session.offer&&(m.fatigue>=patience||/^(bye|later|goodbye|see ya|cya)$/.test(text))){
      m.cooldown=s.tick+100;
      T.leaveConversation(s,a);
      return voices[a.id][1];
    }
    return '';
  }
  function loanAmount(message){
    const values='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen'.split(' ');
    const digits=message.match(/-?\d+(?:[.,]\d+)?/);
    if(digits)return Number(digits[0]);
    const words=normalize(message).split(' ');
    if(words.some(word=>/^(sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million)$/.test(word)))return NaN;
    const number=words.find(word=>values.includes(word));
    return number?values.indexOf(number):10;
  }
  function intent(text){
    if(/\b(sorry|my bad|apologize|apologise)\b/.test(text))return 'apology';
    if(/\b(you suck|i hate you|shut up|screw you|fuck you|youre (?:an? )?(?:idiot|stupid|loser|ugly|dumb)|ur stupid)\b/.test(text))return 'insult';
    if(/\b(dont|never|didnt|not|wont)\b/.test(text)&&!/\b(keep it|wont tell|wont say)\b/.test(text))return '';
    if(/\b(pay (?:you |u )?back|repay|heres your money)\b/.test(text))return 'repay';
    if(/\b(lend|loan|borrow|spot me|spare me|float me)\b/.test(text))return 'loan';
    if(/\b(where|how much|price|buy|sell|how do i)\b.*\b(eat|food|lunch|dinner|diner)\b/.test(text))return 'food';
    if(/\b(wanna|lets|join me|want to|up for|can we|would you|come with|we could|fancy)\b.*\b(lunch|food|dinner|bite|eat|diner)\b|^(grab |get |have )?lunch( together)?$/.test(text))return 'lunch';
    if(/\b(good word|reference|vouch for me|recommend me)\b/.test(text))return 'reference';
    if(/\bdarrow\b.*\b(stole|took|snatched)\b.*\bshift\b/.test(text)&&!/^did /.test(text))return 'spread';
    if(/\b(i wont tell|between us|keep it private|i wont say)\b/.test(text))return 'confidence';
    if(/\b(hiring|any jobs|need (a )?job|looking for work|find work|job openings)\b/.test(text))return 'jobs';
    if(/\b(im broke|struggling financially|cant afford|short on cash|out of money|money problems)\b/.test(text))return 'money';
    if(/\b(saving (up )?for|your dream|your goals?|your plans|working toward)\b/.test(text))return 'goal';
    if(/^(wyd|wya|whatcha doing|what (are )?(you|u) (up to|doing)|sup|whats up|wassup|how are (you|u)|hru|hows it going)\b/.test(text))return 'smalltalk';
    if(/^(thanks|ty|thx|thank you|appreciate it)\b/.test(text))return 'thanks';
    return '';
  }
  function reply(s,a,session,message,guess=''){
    const text=normalize(message),m=memory(a),p=s.player;
    const day=T.clock(s).day,level=T.friendship(s,a);
    const result=(line,meaningful=false)=>({line,meaningful});
    const offer=(kind,label,line,amount=0)=>{
      session.offer={kind,label,amount};
      return result(line);
    };
    session.offer=null;
    const local=intent(text);
    const kind=local||guess;
    if(s.player.ending||T.dressMessage(s)||T.hygiene(s).level===2)return result(T.dressMessage(s)||T.hygiene(s).message||'See you.');
    if(!local&&guess&&guess!=='chat'&&/\b(dont|didnt|not|never|wouldnt|hypothetically)\b/.test(text))return result('Okay.');
    if(kind==='apology'){
      if(T.recent(s,a)==='bump'&&!avoids(s,a)){
        delete a.encounter;
        return result('It’s fine. Just watch your step.');
      }
      if(!avoids(s,a))return result('We’re good.');
      m.hurt=false;m.madePeace=true;m.period=s.issue;m.fatigue=0;
      m.repairPeriod=s.issue;
      return result('Thanks for saying that. Give me a little time.');
    }
    if(kind==='insult'){
      if(!m.hurt){
        const friends=p.friends??={};
        friends[a.id]={level:Math.max(0,level-1),period:s.issue};
        if(a.id===1)s.rumors.confidence=false;
        m.hurt=true;m.reference=false;
      }
      return result(a.id===3?'We’re done.':'What was that for?');
    }
    if(m.debt&&/\b(pay|repay|return)\b.*\btomorrow\b/.test(text)){
      if(m.promisedBy)return result('You already gave me a day. I’m counting on it.');
      m.promisedBy=day+1;
      return result('Tomorrow works. Thanks for letting me know.');
    }
    if(kind==='repay')return m.debt?offer('repay','Repay $'+m.debt,'You still owe me $'+m.debt+'.',m.debt):result('You don’t owe me anything.');
    if(avoids(s,a))return result(a.id===1?'I’m still mad about what you said.':'I don’t feel like talking after that.');
    const intro=message.match(/^(?:my name is|call me)\s+([\p{L}][\p{L}'’-]{0,23})[.!]?$/iu);
    if(intro){
      m.name=intro[1];
      return result('Nice to meet you, '+m.name+'.',true);
    }
    if(/^(whats my name|do (?:you|u) remember my name|what is my name)$/.test(text))
      return result(m.name?m.name+', right?':'I don’t think you told me.');
    if(kind==='loan'){
      const amount=loanAmount(message);
      if(m.debt)return result('You still owe me $'+m.debt+'.');
      if(level<2||m.repairPeriod===s.issue)return result('I don’t know you well enough for that.');
      if(!Number.isInteger(amount)||amount<1||amount>level*5||amount>a.cash-2)return result('I can’t spare that much.');
      if(p.cash+amount>T.cashLimit)return result('You haven’t got room in your wallet.');
      return offer('loan','Borrow $'+amount,'I can spot you $'+amount+'. Pay me back when you can?',amount);
    }
    if(kind==='food'){
      if(T.isOpen(s,3))return result('Trail mix is $4 at the Market. You can take it with you.');
      return result(T.isOpen(s,0)?'Jessica’s still serving soup at the Diner.':'Try the Market at 8 tomorrow morning.');
    }
    if(kind==='lunch'){
      if(!level||a.plan==='work'||m.repairPeriod===s.issue)return result('Maybe another time.');
      if(m.lunchDay===day)return result('We already ate together today!');
      const meal=T.dinerMeals[0];
      if(!T.isOpen(s,0))return result('The Diner’s closed.');
      if(p.cash<meal.price)return result('It’s $'+meal.price+' each. Maybe after payday?');
      if(a.cash<meal.price)return result('I’m saving my cash today.');
      return offer('lunch','Go together · $'+meal.price+' each · '+meal.minutes+' min','Soup at Jessica’s? Let’s split the bill.');
    }
    if(kind==='reference'){
      if(!level||m.debt||m.repairPeriod===s.issue||level===1&&!m.lunchDay&&!m.repaid)return result('I’d rather know you better first.');
      m.reference=true;
      return result('Yeah, you can put my name down.');
    }
    if(kind==='spread'){
      if(![0,2,3,4].includes(a.id)||s.rumors.confidence||s.rumors.passedBy!==null)return result('Let’s leave Darrow out of it.');
      return offer('spread','Pass the rumor on','That’s a big claim. Want me to ask around?');
    }
    if(kind==='confidence'&&a.id===1)return result(T.discussRumor(s,a,'reference')||'Thanks for keeping it between us.');
    if(m.moneyDay&&/^(im ok now|im good now|i figured it out|got it sorted|i got paid)$/.test(text)){
      delete m.moneyDay;
      return result('Oh good. Glad you’re okay.',true);
    }
    if(kind==='money'){
      m.moneyDay=day;
      return result(level?'That’s rough. How much are you short?':'Been there. The temp place pays same day.',true);
    }
    if(kind==='jobs'){
      if(a.id===3&&!level)return result('Haven’t looked.');
      if(a.id===0&&T.isOpen(s,3)&&T.clock(s).hour<21)return result('I’ve got shelves to stock at the Market.');
      if(T.isOpen(s,12)&&T.clock(s).hour<15)return result('Try the Temp Agency. Two hours sorting boxes.');
      if(!p.rank)return result('Ask Jessica at the Diner about a cook job.');
      return result('The Temp Agency takes bookings from 8 in the morning.');
    }
    if(kind==='goal')return result(level?'I’m saving for '+a.goal+'.':'I’ve got a few things in mind. Why?',true);
    if(text===session.last)return result('You just asked me that.');
    if(kind==='smalltalk'){
      if(T.recent(s,a)==='bump')return result('Still recovering from that shoulder check.');
      if(a.plan==='work')return result('I’m on shift at '+T.places[a.target].name+'.');
      if(text==='wya')return result('On my way to '+T.places[a.target].name+'.');
      if(text==='wyd'&&a.id===0&&a.target!==3)return result('Out running errands. You?');
      if(/^(hru|how are |hows it)/.test(text))return result(['Doing alright. You?','Still here lol','Pretty good. You?','Fine.','Great! How about you?','It’s been a DAY.'][a.id],true);
      if(level>=3)return result(['Just got a minute to breathe.','You here to steal my break too? lol','Reading again.\nYou know me.','Better now.','Hey! I missed you!','Okay, I have SO much to tell you.'][a.id],true);
      return result(voices[a.id][0],true);
    }
    if(kind==='thanks')return result(a.id===1?'yeah yeah :)':'Anytime.');
    if(/^(bye|later|goodbye|see ya|cya)$/.test(text))return result('See you!');
    return null;
  }
  function accept(s,a,session){
    const action=session.offer;
    session.offer=null;
    if(!action||s.player.ending||T.dressMessage(s)||T.hygiene(s).level===2)return 'Let’s leave it for now.';
    const {kind,amount}=action,m=memory(a),p=s.player;
    if(kind==='spread')return T.passRumor(s,a)||'Let’s drop it.';
    if(kind==='lunch'){
      const response=T.shareLunch(s,a);
      if(response.ok){m.lunchDay=T.clock(s).day;m.askedAgain=false;}
      return response.line;
    }
    const cents=n=>Math.round(n*100)/100;
    if(kind==='loan'&&!avoids(s,a)&&!m.debt&&T.friendship(s,a)>=2&&a.cash>=amount+2&&p.cash+amount<=T.cashLimit){
      a.cash=cents(a.cash-amount);p.cash=cents(p.cash+amount);
      m.debt=amount;m.borrowedOn=T.clock(s).day;
      return 'Here you go. $'+amount+'.';
    }
    if(kind==='repay'&&m.debt===amount&&p.cash>=amount){
      a.cash=cents(a.cash+amount);p.cash=cents(p.cash-amount);
      const late=m.promisedBy&&T.clock(s).day>m.promisedBy;
      m.debt=0;m.repaid=true;delete m.promisedBy;
      if(late){
        m.hurt=true;m.reference=false;
        if(a.id===1)s.rumors.confidence=false;
        return 'Thanks. I really needed that when you promised it, though.';
      }
      if(!m.hurt)T.befriend(s,a);
      return 'Thanks for paying me back.';
    }
    return 'Check your wallet first.';
  }
  return {start,finish,reply,accept,checkIn,mood,labels,avoids,shortReply,promptHistory,parseReply};
})(typeof module!=='undefined'?require('./town.js'):Town);
if(typeof module!=='undefined')module.exports=Social;
