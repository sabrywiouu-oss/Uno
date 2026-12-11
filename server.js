const http=require('http'),fs=require('fs'),{WebSocketServer}=require('ws');
const srv=http.createServer((q,r)=>{r.writeHead(200,{'content-type':'text/html;charset=utf-8'});r.end(fs.readFileSync(__dirname+'/index.html'))});
const wss=new WebSocketServer({server:srv});
const rooms={},BN=['سامي','ليلى','ياسين','مريم','أمين','نور'],SYM={s:'⊘',r:'⇄',d:'+2',w:'★',f:'+4'};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const mk=()=>{const d=[];for(const c of 'rygb'){d.push({c,v:'0'});for(let n=1;n<=9;n++)d.push({c,v:''+n},{c,v:''+n});for(const v of 'srd')d.push({c,v},{c,v})}for(let i=0;i<4;i++)d.push({c:'w',v:'w'},{c:'w',v:'f'});return shuffle(d)};
const top=R=>R.discard[R.discard.length-1];
const can=(R,c)=>c.c==='w'||c.c===R.color||c.v===top(R).v;
const step=(R,k)=>{const n=R.P.length;R.cur=((R.cur+R.dir*k)%n+n)%n};
function draw(R,p,n){for(let i=0;i<n;i++){if(!R.deck.length){const t=R.discard.pop();R.deck=shuffle(R.discard);R.discard=[t]}if(!R.deck.length)break;R.P[p].hand.push(R.deck.pop())}}
function send(R){R.P.forEach((p,i)=>{if(p.ws&&p.ws.readyState===1)p.ws.send(JSON.stringify({code:R.code,started:R.started,over:R.over,winner:R.winner,me:i,players:R.P.map(x=>({name:x.name,n:x.hand.length,bot:x.bot})),cur:R.cur,dir:R.dir,color:R.color,top:R.started?top(R):null,hand:p.hand,uno:p.uno,drawn:R.cur===i&&R.drawn?p.hand.indexOf(R.drawn):-1,msg:R.msg}))})}
function begin(R){clearTimeout(R.t);R.deck=mk();R.discard=[];R.P.forEach(p=>{p.hand=R.deck.splice(-7);p.uno=false});let t;do{t=R.deck.pop();if(!/^\d$/.test(t.v)){R.deck.unshift(t);t=null}}while(!t);R.discard.push(t);R.color=t.c;R.started=true;R.over=false;R.winner='';R.cur=0;R.dir=1;R.drawn=null;R.msg='بدات اللعبة!';send(R);nxt(R)}
function nxt(R){clearTimeout(R.t);if(R.started&&!R.over&&R.P[R.cur].bot)R.t=setTimeout(()=>bot(R),1200)}
function play(R,p,i,col){
const P=R.P[p],c=P.hand.splice(i,1)[0];R.discard.push(c);R.color=c.c==='w'?col:c.c;R.drawn=null;R.msg=P.name+' لعب '+(SYM[c.v]||c.v);
if(!P.bot&&P.hand.length===1&&!P.uno){draw(R,p,2);R.msg=P.name+' نسي UNO! عقوبة +2'}
P.uno=false;
if(!P.hand.length){R.over=true;R.winner=P.name;return send(R)}
if(P.bot&&P.hand.length===1)R.msg=P.name+': UNO!';
const n=R.P.length,nx=((R.cur+R.dir)%n+n)%n;
if(c.v==='s')step(R,2);
else if(c.v==='r'){R.dir*=-1;step(R,n===2?2:1)}
else if(c.v==='d'){draw(R,nx,2);step(R,2);R.msg+=' | '+R.P[nx].name+' يسحب 2'}
else if(c.v==='f'){draw(R,nx,4);step(R,2);R.msg+=' | '+R.P[nx].name+' يسحب 4'}
else step(R,1);
send(R);nxt(R)}
function bot(R){
if(R.over)return;const p=R.cur,h=R.P[p].hand;let ids=h.map((c,i)=>i).filter(i=>can(R,h[i]));
if(!ids.length){draw(R,p,1);const c=h[h.length-1];if(c&&can(R,c))ids=[h.length-1];else{R.msg=R.P[p].name+' سحب ورقة وعدّى';step(R,1);send(R);return nxt(R)}}
let pick=ids.filter(i=>h[i].c!=='w');if(!pick.length)pick=ids;
const act=pick.filter(i=>/[srdf]/.test(h[i].v));
if(act.length&&R.P.some((x,j)=>j!==p&&x.hand.length<=2))pick=act;
const cnt={r:0,y:0,g:0,b:0};h.forEach(c=>c.c!=='w'&&cnt[c.c]++);
play(R,p,pick[Math.random()*pick.length|0],Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0])}
wss.on('connection',ws=>{let R,me;
ws.on('message',d=>{let m;try{m=JSON.parse(d)}catch{return}
if(m.t==='join'&&!R){const code=String(m.room||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6);if(!code)return;
const r=rooms[code]||(rooms[code]={code,P:[],started:false,over:false,msg:'',winner:''});
if((r.started&&!r.over)||r.P.length>=6){if(!r.P.length)delete rooms[code];return ws.send(JSON.stringify({err:'الغرفة معمرة ولا اللعبة بدات'}))}
R=r;me={name:String(m.name||'لاعب').slice(0,12),ws,bot:false,hand:[],uno:false};R.P.push(me);R.msg='';return send(R)}
if(!R||!me)return;const i=R.P.indexOf(me);
if(m.t==='bot'&&!R.started&&i===0&&R.P.length<6){R.P.push({name:BN[R.P.length-1]||'بوت',ws:null,bot:true,hand:[],uno:false});return send(R)}
if(m.t==='start'&&i===0&&R.P.length>1&&(!R.started||R.over))return begin(R);
if(m.t==='uno'){me.uno=!me.uno;return send(R)}
if(!R.started||R.over||R.cur!==i)return;
if(m.t==='play'){const c=me.hand[m.i];if(!c||!can(R,c)||(R.drawn&&R.drawn!==c))return;if(c.c==='w'&&!'rygb'.includes(m.col||'x'))return;play(R,i,m.i,m.col)}
else if(m.t==='draw'&&!R.drawn){draw(R,i,1);const c=me.hand[me.hand.length-1];if(c&&can(R,c)){R.drawn=c;R.msg=me.name+' سحب ورقة'}else{R.msg=me.name+' سحب ورقة وعدّى';step(R,1)}send(R);nxt(R)}
else if(m.t==='pass'&&R.drawn){R.drawn=null;R.msg=me.name+' عدّى';step(R,1);send(R);nxt(R)}});
ws.on('close',()=>{if(!R||!me)return;const i=R.P.indexOf(me);
if(!R.started||R.over){R.P.splice(i,1);R.P.sort((a,b)=>a.bot-b.bot)}else{me.bot=true;me.ws=null}
if(!R.P.some(p=>!p.bot)){clearTimeout(R.t);delete rooms[R.code];return}
send(R);nxt(R)})});
srv.listen(process.env.PORT||3000);
