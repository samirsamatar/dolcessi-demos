/* MIRO · concept by dolcessi_ */
(()=>{
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const touch=matchMedia('(hover: none)').matches;
const phone=()=>innerWidth<=900;
let LANG='en',lastPtr='mouse';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const vh=()=>innerHeight;

/* ── smooth scroll ── */
let lenis=null;
try{if(window.Lenis&&!reduce){lenis=new Lenis({lerp:.08,smoothWheel:true,prevent:n=>!!(n.closest&&n.closest('#ckwrap,#sheet,.reel'))});(function raf(t){lenis.raf(t);requestAnimationFrame(raf)})(0)}}catch(e){}
function go(h,now){const el=$(h);if(!el)return;if(lenis)lenis.scrollTo(el,{offset:0,immediate:!!now,duration:1.6});else el.scrollIntoView({behavior:now?'auto':'smooth'})}
$$('a[href^="#"]').forEach(a=>a.addEventListener('click',e=>{const h=a.getAttribute('href');if(h.length<2||!$(h))return;e.preventDefault();closeSheet();go(h)}));

/* ── mobile sheet ── */
const burger=$('.burger');
function closeSheet(){document.body.classList.remove('sheet-on');burger.setAttribute('aria-expanded','false');$('#sheet').setAttribute('aria-hidden','true');lenis&&lenis.start()}
burger.addEventListener('click',()=>{const on=document.body.classList.toggle('sheet-on');burger.setAttribute('aria-expanded',on);$('#sheet').setAttribute('aria-hidden',!on);on?lenis&&lenis.stop():lenis&&lenis.start()});

/* ── live timecode: the real Amsterdam clock, 24 fps ── */
const tc=$('#tc');
function tick(){const n=new Date(new Date().toLocaleString('en-US',{timeZone:'Europe/Amsterdam'}));const f=Math.floor((Date.now()%1000)/41.667);
  tc.textContent=[n.getHours(),n.getMinutes(),n.getSeconds(),f].map(x=>String(x).padStart(2,'0')).join(':');if(!reduce)requestAnimationFrame(tick)}
tick();

/* ── dictionary: words light up as you read ── */
const def=$('[data-scrub]');
(function split(el){const out=[];el.childNodes.forEach(n=>{if(n.nodeType===3){n.nodeValue.split(/(\s+)/).forEach(w=>{if(!w)return;if(/^\s+$/.test(w))out.push(document.createTextNode(w));else{const s=document.createElement('span');s.className='w';s.textContent=w;out.push(s)}})}else{const s=document.createElement('span');s.className='w';s.appendChild(n.cloneNode(true));out.push(s)}});el.textContent='';out.forEach(n=>el.appendChild(n))})(def);
let defWords=$$('.w',def);

/* ── reveal on scroll ── */
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}}),{rootMargin:'0px 0px -8% 0px'});
$$('.rv').forEach(el=>{if(!el.closest('#top'))io.observe(el)});

/* ── the pour ── */
const pourSec=$('#pour'),cv=$('#pourCv'),match=$('.pour-match'),subs=$$('.subs p'),pourTc=$('#pourTc');
let pour=null;
try{pour=reduce?null:window.MiroPour(cv,{scale:phone()?.5:.62})}catch(e){pour=null}
if(!pour)document.documentElement.classList.add('no-gl');
let pourVis=false;
new IntersectionObserver(es=>es.forEach(e=>{pourVis=e.isIntersecting;if(pour)pourVis?pour.start():pour.stop()}),{rootMargin:'10% 0px'}).observe(pourSec);

/* ── day reel: pinned, horizontal ── */
const day=$('#day'),track=$('#track'),reelProg=$('#reelProg');
function sizeDay(){if(phone()||reduce){day.style.height='';track.style.transform='';return}const over=track.scrollWidth-innerWidth;day.style.height=(vh()+Math.max(0,over))+'px'}
sizeDay();addEventListener('resize',sizeDay);
$('#reel').addEventListener('scroll',e=>{const r=e.target;reelProg.style.setProperty('--p',r.scrollLeft/Math.max(1,r.scrollWidth-r.clientWidth))},{passive:true});

/* ── mirror: the street slides by ── */
const mirImg=$('#mirImg'),mirWrap=$('.mirror-wrap'),mir=$('.mirror');
if(!touch&&!reduce)mirWrap.addEventListener('pointermove',e=>{const r=mirWrap.getBoundingClientRect();const x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;mir.style.setProperty('--ry',(-8+x*10)+'deg');mir.style.setProperty('--rx',(3-y*8)+'deg')});
mirWrap.addEventListener('pointerleave',()=>{mir.style.removeProperty('--ry');mir.style.removeProperty('--rx')});

/* ── hero: three shots, cut like a film ── */
const shotsV=$$('.shotv'),heroImg=$('.hero-img'),heroSlate=$('#heroSlate');let si=0,heroVis=true,cutT=null;
new IntersectionObserver(es=>es.forEach(e=>{heroVis=e.isIntersecting}),{threshold:.05}).observe($('#top'));
function cut(){if(document.hidden||!heroVis||reduce){cutT=setTimeout(cut,1500);return}
  heroImg.classList.add('dip');setTimeout(()=>{shotsV[si].classList.remove('on');si=(si+1)%shotsV.length;const nx=shotsV[si];const im=nx.querySelector('img');im.loading='eager';
    nx.classList.add('on');heroSlate.textContent=nx.dataset.slate;heroImg.classList.remove('dip')},460);cutT=setTimeout(cut,5600)}
if(!reduce)cutT=setTimeout(cut,6200);

/* ── one scroll loop for all of it ── */
const hdr=$('#hdr'),hero=$('#top'),heroBars=$('#top .bars'),pourBars=$('#pour .bars');
let lastY=0;
function frame(){
  const y=scrollY,H=vh();
  // hero: the letterbox opens as you start to scroll
  const hp=clamp(y/(H*.6),0,1);hero.style.setProperty('--lb',(11*(1-hp)).toFixed(2)+'vh');
  // header: hide on the way down, show on the way up; colour follows the section under it
  const under=document.elementFromPoint(innerWidth/2,40);const sec=under&&under.closest('section,footer');
  const onPaper=sec&&sec.classList.contains('paper');
  hdr.classList.toggle('solid',y>H*.8&&!!onPaper);hdr.classList.toggle('dark',y>H*.8&&!onPaper);
  hdr.classList.toggle('hide',y>lastY+2&&y>H&&!document.body.classList.contains('sheet-on'));if(y<lastY-2)hdr.classList.remove('hide');lastY=y;
  // dictionary
  const dr=def.getBoundingClientRect();const dp=clamp((H*.86-dr.top)/(H*.5),0,1);
  const k=Math.round(dp*defWords.length);defWords.forEach((w,i)=>w.classList.toggle('on',i<k));
  $('#dict').style.setProperty('--rule',clamp((H*.9-dr.top)/(H*.3),0,1).toFixed(3));
  // pour
  const pr=pourSec.getBoundingClientRect(),span=pr.height-H,pp=clamp(-pr.top/span,0,1);
  if(pourVis){
    const pourP=clamp(pp/.8,0,1);pour&&pour.set(pourP);
    pourSec.classList.toggle('started',pp>.02);
    const mm=clamp((pp-.82)/.14,0,1);match.style.opacity=mm.toFixed(3);match.style.setProperty('--mz',(1.12-mm*.12).toFixed(3));
    let cur=null;subs.forEach(s=>{if(pp>=+s.dataset.at)cur=s});subs.forEach(s=>s.classList.toggle('on',s===cur&&pp>.01));
    pourBars.style.setProperty('--lb',(phone()?10:12)+'vh');pourSec.style.setProperty('--lb',(phone()?10:12)+'vh');
    const secs=pp*12;pourTc.textContent='00:'+String(Math.floor(secs)).padStart(2,'0')+':'+String(Math.floor((secs%1)*24)).padStart(2,'0');
  }
  // day reel
  if(!phone()&&!reduce){const r=day.getBoundingClientRect(),over=track.scrollWidth-innerWidth,p=clamp(-r.top/Math.max(1,r.height-H),0,1);track.style.transform=`translate3d(${-p*over}px,0,0)`;reelProg.style.setProperty('--p',p.toFixed(4))}
  // mirror: the reflection drifts as you pass
  const vr=mirWrap.getBoundingClientRect();if(vr.bottom>0&&vr.top<H){const m=clamp(1-(vr.top+vr.height/2)/H,0,1);mirImg.setAttribute('x',(-110+m*100).toFixed(1))}
  // nav highlight
  $$('.nav a').forEach(a=>{const t=$(a.getAttribute('href'));if(!t)return;const b=t.getBoundingClientRect();a.classList.toggle('on',b.top<H*.4&&b.bottom>H*.4)});
}
let ticking=false;function onScroll(){if(!ticking){ticking=true;requestAnimationFrame(()=>{ticking=false;frame()})}}
addEventListener('scroll',onScroll,{passive:true});addEventListener('resize',onScroll);if(lenis)lenis.on('scroll',onScroll);
frame();

/* ── menu: the photo follows your finger down the card ── */
const mImgs=$$('.m-photo img'),mCap=$('#mCap');
$$('.m-group li[data-photo]').forEach(li=>li.addEventListener('pointerenter',()=>{const k=li.dataset.photo;mImgs.forEach(i=>i.classList.toggle('on',i.dataset.k===k));mCap.textContent=PHOTO_NAMES[k]||'';LANG==='nl'&&walk(mCap)}));

/* ── hours + open now ── */
const DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
function hours(){
  const now=new Date(new Date().toLocaleString('en-US',{timeZone:'Europe/Amsterdam'}));const d=(now.getDay()+6)%7,m=now.getHours()*60+now.getMinutes();
  $('#hours').innerHTML=HOURS.map((h,i)=>`<tr${i===d?' class="today"':''}><td>${DAYS[i]}</td><td>${h?h[0]+'–'+h[1]:'Closed'}</td></tr>`).join('');
  const toM=s=>+s.slice(0,2)*60+ +s.slice(3);const h=HOURS[d];let txt,open=false;
  if(h&&m>=toM(h[0])&&m<toM(h[1])){txt=`Open now · until ${h[1]}`;open=true}
  else if(h&&m<toM(h[0]))txt=`Closed · opens today ${h[0]}`;
  else{let k=1;while(k<8&&!HOURS[(d+k)%7])k++;const n=HOURS[(d+k)%7];txt=k===1?`Closed · opens tomorrow ${n[0]}`:`Closed · opens ${DAYS[(d+k)%7]} ${n[0]}`}
  $('#openTxt').textContent=txt;$('#openTxt2').textContent=txt;
  $('#openp').classList.toggle('closed',!open);$('#openp2').classList.toggle('closed',!open);
  if(LANG==='nl')walk(document.body);
}
hours();setInterval(hours,60000);
if(touch)$('.map iframe').style.pointerEvents='none';

/* ── click: a drop of espresso ── */
function drop(e){
  const el=document.elementFromPoint(e.clientX,e.clientY);const dark=el&&el.closest('.cine,#sheet,#intro');
  const cols=dark?['#c79a6e','#efe8de','#8a5232']:['#3a2417','#7b2f14','#c79a6e'];
  for(let i=0;i<9;i++){const d=document.createElement('i'),s=2+Math.random()*4,a=-Math.PI/2+(Math.random()-.5)*2.6,r=14+Math.random()*26;
    d.className='drop';d.style.cssText=`width:${s}px;height:${s}px;left:${e.clientX-s/2}px;top:${e.clientY-s/2}px;background:${cols[i%3]}`;document.body.appendChild(d);
    const dx=Math.cos(a)*r,dy=Math.sin(a)*r;
    d.animate([{transform:'translate(0,0) scale(.5)',opacity:0},{transform:`translate(${dx*.6}px,${dy*.6}px) scale(1)`,opacity:1,offset:.3},{transform:`translate(${dx}px,${dy+26}px) scale(.3)`,opacity:0}],{duration:760+Math.random()*240,easing:'cubic-bezier(.22,1,.36,1)'}).onfinish=()=>d.remove()}
}
document.addEventListener('pointerdown',e=>{lastPtr=e.pointerType;if(!reduce&&e.pointerType==='mouse')drop(e)},{passive:true});
document.addEventListener('click',e=>{if(!reduce&&lastPtr!=='mouse'&&e.detail)drop(e)},{passive:true});

/* ── cookies, for real: a ticket you tear ── */
const P='miro_';
const CK={get(n){const m=document.cookie.match('(?:^|; )'+P+n+'=([^;]*)');return m?decodeURIComponent(m[1]):null},
  set(n,v,days=180){document.cookie=`${P+n}=${encodeURIComponent(v)}; max-age=${days*86400}; path=/; SameSite=Lax${location.protocol==='https:'?'; Secure':''}`},
  del(n){document.cookie=`${P+n}=; max-age=0; path=/`}};
const ckw=$('#ckwrap'),swPref=$('#swPref'),ckPrefs=$('#ckprefs');
const prefsOK=()=>CK.get('consent')==='all';
function showCk(force){if(!force&&phone()&&scrollY<innerHeight*.35){const f=()=>{if(scrollY>innerHeight*.35){removeEventListener('scroll',f);showCk(true)}};addEventListener('scroll',f,{passive:true});setTimeout(()=>{removeEventListener('scroll',f);showCk(true)},9000);return}ckw.classList.add('show');ckw.setAttribute('aria-hidden','false')}
function applyConsent(){
  if(prefsOK()){const v=(+CK.get('visits')||0)+1;CK.set('visits',v);if(v>1){$('#heroKick').textContent='Welcome back · the usual?';if(LANG==='nl')walk($('#heroKick'))}}
  else{CK.del('visits');CK.del('lang')}
}
function decide(v){CK.set('consent',v);ckw.classList.add('torn');setTimeout(()=>{ckw.classList.remove('show','torn');ckw.setAttribute('aria-hidden','true')},850);applyConsent();if(prefsOK())CK.set('lang',LANG)}
$('#ckYes').addEventListener('click',()=>decide(ckPrefs.classList.contains('open')&&!swPref.classList.contains('on')?'essential':'all'));
$('#ckNo').addEventListener('click',()=>decide('essential'));
$('#ckMore').addEventListener('click',e=>{const o=ckPrefs.classList.toggle('open');e.currentTarget.textContent=o?'Hide':'Choose';$('#ckYes').textContent=o?'Save my choice':'Accept';if(LANG==='nl')walk(ckw)});
swPref.addEventListener('click',()=>{const on=swPref.classList.toggle('on');swPref.setAttribute('aria-checked',on)});
$$('[data-cookie-settings]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();swPref.classList.toggle('on',CK.get('consent')!=='essential');ckPrefs.classList.add('open');$('#ckMore').textContent='Hide';$('#ckYes').textContent='Save my choice';if(LANG==='nl')walk(ckw);showCk(true)}));

/* ── EN / NL ── */
Object.assign(NL,{"Monday":"Maandag","Tuesday":"Dinsdag","Wednesday":"Woensdag","Thursday":"Donderdag","Friday":"Vrijdag","Saturday":"Zaterdag","Sunday":"Zondag","Closed":"Gesloten","Hide":"Verberg","Save my choice":"Bewaar mijn keuze","Welcome back · the usual?":"Welkom terug · het vaste?"});
const DAYNL={"Monday":"maandag","Tuesday":"dinsdag","Wednesday":"woensdag","Thursday":"donderdag","Friday":"vrijdag","Saturday":"zaterdag","Sunday":"zondag"};
const NL_RX=[[/^Open now · until (\d\d:\d\d)$/,'Nu open · tot $1'],[/^Closed · opens today (\d\d:\d\d)$/,'Gesloten · opent vandaag om $1'],[/^Closed · opens tomorrow (\d\d:\d\d)$/,'Gesloten · opent morgen om $1'],[/^Closed · opens (\w+day) (\d\d:\d\d)$/,(m,d,t)=>`Gesloten · opent ${DAYNL[d]} om ${t}`]];
const ORIG=new WeakMap();let busy=false;
function tr(t){const k=t.trim().replace(/\s+/g,' ');if(NL[k]!==undefined)return t.replace(t.trim(),NL[k]);for(const [rx,r] of NL_RX)if(rx.test(k))return t.replace(t.trim(),k.replace(rx,r));return null}
function walk(root){const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>{const p=n.parentElement;return(!p||/SCRIPT|STYLE/.test(p.tagName)||p.closest('#tc,#pourTc,.d-word,.etch')||!n.nodeValue.trim())?2:1}});let n;busy=true;
  while(n=w.nextNode()){if(!ORIG.has(n))ORIG.set(n,n.nodeValue);const en=ORIG.get(n);if(LANG==='nl'){const t=tr(en);if(t!==null&&n.nodeValue!==t)n.nodeValue=t}else if(n.nodeValue!==en)n.nodeValue=en}busy=false;if(typeof MO!=='undefined')MO.takeRecords()}
window.walk=walk;
const ATTRS=[['#pour .pour-fallback','alt'],['.burger','aria-label']];
const TITLES=['MIRO · Specialty coffee & baked goods on the Ceintuurbaan','MIRO · Specialty coffee & gebak aan de Ceintuurbaan'];
function setLang(l,save){LANG=l;document.documentElement.lang=l;document.title=TITLES[l==='nl'?1:0];
  $$('.lang button').forEach(b=>{const on=b.dataset.lang===l;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  // the definition is split into words: rebuild it from the right language
  def.innerHTML=l==='nl'?DEF_NL:DEF_EN;const tmp=def;tmp.querySelectorAll('.w').length||resplit();defWords=$$('.w',def);
  walk(document.body);frame();
  $$('img[alt]').forEach(i=>{if(!i.dataset.en)i.dataset.en=i.alt;i.alt=l==='nl'&&NL[i.dataset.en]?NL[i.dataset.en]:i.dataset.en});
  if(save){try{sessionStorage.setItem(P+'lang',l)}catch(e){}if(prefsOK())CK.set('lang',l)}}
const DEF_EN=def.innerHTML;
function wordsHTML(s){return s.split(/(\s+)/).map(w=>/^\s+$/.test(w)||!w?w:`<span class="w">${w}</span>`).join('')}
const DEF_NL=wordsHTML('(zn.) afgeleid van het Slavische woord').replace(/$/,' ')+'<span class="w"><em>mir</em>,</span> '+wordsHTML('dat vrede betekent; een staat van rust, kalmte en harmonie.');
function resplit(){}
const MO=new MutationObserver(ms=>{if(busy||LANG==='en')return;ms.forEach(m=>{if(m.type==='characterData'){const n=m.target;ORIG.set(n,n.nodeValue);const t=tr(n.nodeValue);if(t!==null){busy=true;n.nodeValue=t;busy=false}}m.addedNodes.forEach(n=>{if(n.nodeType===3){const t=tr(n.nodeValue);if(t!==null){ORIG.set(n,n.nodeValue);busy=true;n.nodeValue=t;busy=false}}else if(n.nodeType===1)walk(n)})})});
MO.observe(document.body,{childList:true,subtree:true,characterData:true});
$$('.lang button').forEach(b=>b.addEventListener('click',()=>setLang(b.dataset.lang,true)));
let startLang=CK.get('lang');try{startLang=startLang||sessionStorage.getItem(P+'lang')}catch(e){}
if(startLang==='nl')setLang('nl',false);

/* ── intro: the name, defined, once per visit ── */
const intro=$('#intro');
function heroIn(){document.body.classList.add('ready');$$('#top .rv').forEach((el,i)=>setTimeout(()=>el.classList.add('in'),200+i*140))}
function endIntro(){if(!document.body.classList.contains('intro-on'))return;intro.classList.add('out');document.body.classList.remove('intro-on');lenis&&lenis.start();setTimeout(()=>intro.classList.add('gone'),1100);heroIn();setTimeout(()=>{if(!CK.get('consent'))showCk();else applyConsent()},1600)}
let seen=false;try{seen=!!sessionStorage.getItem(P+'hi')}catch(e){}
if(seen||reduce||location.hash){intro.classList.add('gone');document.body.classList.remove('intro-on');requestAnimationFrame(heroIn);if(!CK.get('consent'))setTimeout(showCk,1600);else applyConsent();if(location.hash&&$(location.hash))setTimeout(()=>go(location.hash,true),60)}
else{
  try{sessionStorage.setItem(P+'hi','1')}catch(e){}
  lenis&&lenis.stop();
  setTimeout(()=>intro.classList.add('s1'),250);setTimeout(()=>intro.classList.add('s2'),1050);setTimeout(()=>intro.classList.add('s3'),1900);setTimeout(endIntro,3300);
  $('.i-skip').addEventListener('click',endIntro);intro.addEventListener('click',endIntro);addEventListener('wheel',endIntro,{once:true,passive:true});addEventListener('touchmove',endIntro,{once:true,passive:true});addEventListener('keydown',endIntro,{once:true});
}
})();
