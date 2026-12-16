'use strict';
const $ = id => document.getElementById(id);
const api = 'https://fhl-star-board.com/api/who-is-that-star';
const viewer = $('viewer'), stage = $('stage'), portrait = $('portrait');
let token = '', stars = [], current = -1, highRes = '', revision = 0;
const cards = new Map();
async function request(path, data, session = token) {
  const headers = session ? {Authorization: 'Bearer ' + session} : {};
  if (data) headers['Content-Type'] = 'application/json';
  const r = await fetch(api + path, {method:data ? 'POST':'GET',headers,body:JSON.stringify(data),cache:'no-store',credentials:'omit'});
  if (!r.ok) {
    const msg = (await r.json().catch(()=>({}))).detail || 'Could not reach the gallery. Please try again.';
    if (r.status === 401 && session && token === session) clearSession(msg);
    throw new Error(msg);
  }
  if (path.startsWith('/image/')) return r.blob();
  return r.json();
}
function clearSession(msg='') {
  revision++; token=''; stars=[]; closePhoto(); viewer.close();
  for (const {img} of cards.values()) URL.revokeObjectURL(img.src);
  cards.clear(); $('named').replaceChildren(); $('unknown').replaceChildren();
  $('options').replaceChildren(); $('message').textContent=''; $('person').textContent='';
  $('gallery').hidden=$('account').hidden=true; $('welcome').hidden=false;
  $('login').reset(); $('error').textContent=msg; window.scrollTo(0,0);
}
$('leave').onclick=()=>{request('/logout',{}).catch(()=>{}); clearSession();};
$('login').onsubmit=async e=>{
  e.preventDefault();const btn=e.target.querySelector('button');btn.disabled=true;$('error').textContent='';
  try {
    const login=await request('/login',{name:$('username').value,password:$('password').value});
    $('password').value=''; token=login.token; stars=await request('/stars');
    $('person').textContent=login.name; $('welcome').hidden=true; $('account').hidden=$('gallery').hidden=false;
    build(); window.scrollTo(0,0);
  } catch(err){token='';$('error').textContent=err.message;}
  finally{btn.disabled=false;}
};
function element(tag,text){const el=document.createElement(tag);el.textContent=text;return el;}
function build(){
  for(const [i,s] of stars.entries()){
    const card=element('button',''),img=new Image(),name=element('b',s.name||s.code),label=element('span',s.code),note=element('em','');
    card.className='card';img.alt='Sunflower star '+(s.name||s.code);name.append(label);card.append(img,name,note);
    card.onclick=()=>show(i);cards.set(s.code,{img,label,note});$(s.name?'named':'unknown').append(card);
  }
  updateCards();
  const session=token, queue=[...stars];
  async function fill(){
    while(queue.length && token===session){
      const {code}=queue.shift(), {img}=cards.get(code);
      try{const blob=await request('/image/small/'+code);if(token===session) img.src=URL.createObjectURL(blob);}
      catch{img.alt='Open to load portrait';}
    }
  }
  for(let i=0;i<4;i++) fill();
}
function updateCards(){
  const open=stars.filter(s=>!s.name);
  $('progress').textContent=`${open.filter(s=>s.mine).length} of ${open.length} voted`;
  $('namedCount').textContent=`${stars.length-open.length} portraits`;
  for(const s of open){const c=cards.get(s.code);c.label.textContent=s.mine?'Change vote →':'Vote →';c.note.textContent=s.mine?'Your vote: '+s.mine:'';}
}
function closePhoto(){current=-1; portrait.removeAttribute('src');URL.revokeObjectURL(highRes);highRes='';$('choice').value='';}
viewer.onclose=closePhoto;$('close').onclick=()=>viewer.close();
$('prev').onclick=()=>show((current+stars.length-1)%stars.length);$('next').onclick=()=>show((current+1)%stars.length);
async function show(i){
  closePhoto();current=i;const s=stars[i], version=++revision;
  $('title').textContent=s.name||s.code;$('subtitle').textContent=s.name?s.code:'Name this star';
  $('position').textContent=`${i+1} / ${stars.length}`;$('voting').hidden=!!s.name;
  portrait.dataset.request=String(version);
  portrait.alt='Sunflower star '+(s.name||s.code);const thumb=cards.get(s.code).img.src;
  if(thumb)portrait.src=thumb;$('quality').textContent='Loading detail…';
  if(!viewer.open)viewer.showModal();viewer.scrollTop=0;viewer.querySelector('article').scrollTop=0;reset();
  options();
  if(!s.name) request('/stars').then(list=>{if(current===i&&revision===version){stars=list;updateCards();options();}}).catch(()=>{});
  try{
    const blob=await request('/image/large/'+s.code);
    if(current!==i||portrait.dataset.request!==String(version))return;
    highRes=URL.createObjectURL(blob);portrait.src=highRes;$('quality').textContent='';
  }catch{if(current===i)$('quality').textContent='Reopen to retry full resolution';}
}
function options(msg=''){
  const s=stars[current];$('options').replaceChildren();$('message').textContent=msg;
  for(const [name,n] of s.votes){
    const b=element('button',name);b.setAttribute('aria-pressed',s.mine===name);
    b.append(element('span',`${s.mine===name?'✓ You · ':''}${n} vote${n===1?'':'s'}`));
    b.onclick=()=>save(name);$('options').append(b);
  }
}
$('ballot').onsubmit=e=>{e.preventDefault();save($('choice').value);};
async function save(choice){
  const i=current, session=token, code=stars[i].code;
  ++revision;
  $('message').textContent='Saving…';const buttons=Array.from($('voting').querySelectorAll('button'));buttons.forEach(b=>b.disabled=true);
  try{
    const list=await request('/vote',{code,choice});if(token!==session)return;
    stars=list;updateCards();if(current===i){$('choice').value='';options('Vote saved: '+stars[i].mine);}
  }catch(err){if(current===i)$('message').textContent=err.message;}
  finally{buttons.forEach(b=>b.disabled=false);}
}
let z=1,x=0,y=0;const touches=new Map();
function transform(){
  const box=stage.getBoundingClientRect(),ratio=portrait.naturalWidth/portrait.naturalHeight||1;
  const side=Math.min(box.width/ratio,box.height)*z;
  const clamp=(v,d)=>Math.sign(v)*Math.min(Math.abs(v),Math.max(0,d/2));
  x=clamp(x,side*ratio-box.width);y=clamp(y,side-box.height);
  portrait.style.transform=`translate(${x}px,${y}px) scale(${z})`;$('reset').textContent=Math.round(z*100)+'%';
}
function reset(){z=1;x=y=0;touches.clear();transform();}
function zoom(factor,px=0,py=0){const n=Math.max(1,Math.min(10,z*factor));x=px-(px-x)*n/z;y=py-(py-y)*n/z;z=n;transform();}
$('plus').onclick=()=>zoom(1.5);$('minus').onclick=()=>zoom(1/1.5);$('reset').onclick=reset;
function point(e){const r=stage.getBoundingClientRect();return [e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2];}
stage.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0025),...point(e));};
stage.ondblclick=e=>z===1?zoom(2.5,...point(e)):reset();
stage.onpointerdown=e=>{stage.setPointerCapture(e.pointerId);touches.set(e.pointerId,point(e));};
stage.onpointermove=e=>{
  if(!touches.has(e.pointerId))return;
  const [a,b]=touches.get(e.pointerId),[c,d]=point(e);touches.set(e.pointerId,[c,d]);
  if(touches.size===1){x+=c-a;y+=d-b;transform();}
  if(touches.size===2){const [u,v]=[...touches].find(([id])=>id!==e.pointerId)[1];
    x+=(c-a)/2;y+=(d-b)/2;zoom(Math.hypot(c-u,d-v)/Math.max(1,Math.hypot(a-u,b-v)),(u+c)/2,(v+d)/2);}
};
stage.onlostpointercapture=stage.onpointercancel=stage.onpointerup=e=>touches.delete(e.pointerId);
window.addEventListener('resize',transform);
viewer.onkeydown=e=>{
  if(e.target.tagName==='INPUT')return;
  if(e.key==='+'||e.key==='=')zoom(1.5);else if(e.key==='-')zoom(1/1.5);else if(e.key==='0')reset();
  else if(e.key.startsWith('Arrow')&&z>1){x+=e.key==='ArrowLeft'?50:e.key==='ArrowRight'?-50:0;y+=e.key==='ArrowUp'?50:e.key==='ArrowDown'?-50:0;transform();}
  else if(e.key==='ArrowRight')$('next').click();else if(e.key==='ArrowLeft')$('prev').click();else return;
  e.preventDefault();
};
