const $=(s,r=document)=>r.querySelector(s),J=(u,o)=>fetch(u,o).then(r=>r.json()),H={"Content-Type":"application/json"},sleep=ms=>new Promise(r=>setTimeout(r,ms));
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const P=document.body.dataset.p,L=[["home","/","home"],["dash","/dashboard","dashboard"],["faq","/faq","faq"]];
document.body.insertAdjacentHTML("afterbegin",'<canvas id="rain"></canvas>');
const io=new IntersectionObserver(e=>e.forEach(v=>v.isIntersecting&&v.target.classList.add("in")),{threshold:.15});document.querySelectorAll(".rv").forEach(e=>io.observe(e));
const hs=s=>[...s].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);
function blips(d){const e=$("#blips");if(e)e.innerHTML=d.filter(i=>i.status!="delivered").map(i=>{const h=hs(i.id),a=(h%360)*Math.PI/180,r=18+(h>>3)%30;return`<i class="blip" style="left:${50+r*Math.cos(a)}%;top:${50+r*Math.sin(a)}%;background:${i.urgency=="critical"?"var(--r)":i.kind=="need"?"var(--a)":"var(--c)"}"></i>`}).join("")}
function counts(d){const s=(k,v)=>{const e=$("#"+k);if(e)e.textContent=v};s("n1",d.filter(i=>i.kind=="need"&&i.status=="open").length);s("n2",d.filter(i=>i.status=="claimed").length);s("n3",d.filter(i=>i.status=="delivered").reduce((a,i)=>a+i.people,0));
 s("p1",d.length);s("p2",d.filter(i=>i.urgency=="critical").length);s("p3",d.filter(i=>i.status!="open").length);s("p4",d.filter(i=>i.status=="delivered").length)}
async function services(){const h=await J("/api/aws-check"),Lx=[["DynamoDB","requests table",h.dynamodb],["S3","photo vault",h.s3],["SNS","critical alerts",h.sns]];return Lx}

const LG=k=>`<svg viewBox="0 0 64 64"><defs><linearGradient id="a${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5dffb0"/><stop offset="1" stop-color="#6fe3ff"/></linearGradient></defs><rect x="2" y="2" width="60" height="60" rx="19" fill="url(#a${k})"/><path d="M32 11c2.5 9 13 13.5 13 26.5a13 13 0 0 1-26 0c0-6.500 3.500-9.500 6.500-13.500 1 4 3 6 5 7C30.500 24 30 17 32 11z" fill="#05080a"/><path d="M32 35c2 4 5.500 6 5.500 10.500a5.500 5.500 0 0 1-11 0C26.500 41 30 39 32 35z" fill="url(#a${k})"/></svg>`;
const AIL=k=>`<svg viewBox="0 0 64 64"><defs><linearGradient id="g${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6fe3ff"/><stop offset="1" stop-color="#5dffb0"/></linearGradient></defs><path d="M32 10C17 10 8 20 8 32s9 20 24 20h2l10 8v-9c8-4 12-11 12-19C56 20 47 10 32 10z" fill="url(#g${k})"/><rect x="17" y="25" width="30" height="15" rx="7.5" fill="#05080a"/><circle cx="26" cy="32.5" r="3.2" fill="#5dffb0"/><circle cx="38" cy="32.5" r="3.2" fill="#5dffb0"/><path d="M32 10c-1.5-4 .5-7 3-9 0 3.5 3.5 4.5 1.5 9z" fill="#ffb454"/></svg>`;
let ME=null;
const renderNav=()=>{$("#nav").innerHTML=`<div class="nav"><a class="brand" href="/">${LG("n")}<b>Hearthline</b></a><nav class="lk"><a href="/#how">how it works</a><a href="/dashboard">dashboard</a><a href="/faq">faq</a></nav>${ME?`<a class="av" href="/profile">${ME.pic?`<img src="${esc(ME.pic)}" alt="" referrerpolicy="no-referrer">`:`<i>${esc(ME.name[0].toUpperCase())}</i>`}<span>${esc(ME.name.split(" ")[0])}</span></a>`:'<a class="si" href="/signin">Sign in</a>'}</div>`};
renderNav();const meReady=J("/api/me").then(m=>{ME=m;renderNav();return m});
$("#foot").innerHTML=`<footer class="ft"><div class="fc"><div><a class="brand" href="/">${LG("f")}<b>Hearthline</b></a><p>Dispatch the warmth. Winter help, matched in minutes.</p></div><div><h4>Product</h4><a href="/#how">How it works</a><a href="/dashboard">Dashboard</a><a href="/profile">My profile</a></div><div><h4>Help</h4><a href="/faq">FAQ</a><a href="/faq#safety">Safety tips</a><a href="/signin">Sign in</a></div><div><h4>Legal</h4><a href="/faq#privacy">Privacy</a><a href="/faq#terms">Terms</a></div></div><div class="fb"><div><b>WeMakeDevs x AWS Winter Hacks</b><br><span>© 2026 · All rights reserved</span></div><em>made by @MD</em></div></footer>`;
document.head.insertAdjacentHTML("beforeend",'<link rel="icon" href="/logo.svg">');
document.body.insertAdjacentHTML("beforeend",`<button class="ai" id="aib" aria-label="Open Ember assistant">${AIL("b")}</button><div class="aip" id="aip"><div class="ah">${AIL("h")}<div><b>Ember</b><small id="ast">● online · Hearthline AI</small></div><button id="ax">×</button></div><div class="am" id="am"><div class="mg b">Hi, I'm Ember 🔥 Ask me how to get or give winter help.</div></div><div class="ch"><button>How do I ask for help?</button><button>Who needs help now?</button><button>How do I volunteer?</button></div><div class="af" id="af"><input id="aq" placeholder="Ask Ember..." autocomplete="off"><button id="ab" type="button">↑</button></div></div>`);
const am=$("#am"),add=(t,c)=>{const d=document.createElement("div");d.className="mg "+c;d.innerHTML=t;am.append(d);am.scrollTop=am.scrollHeight;return d};
$("#aib").onclick=()=>$("#aip").classList.toggle("on");$("#ax").onclick=()=>$("#aip").classList.remove("on");
async function ask(q){if(!q.trim())return;add(esc(q),"u");const d=add('<span class="dt"><i></i><i></i><i></i></span>',"b");const r=await J("/api/assistant",{method:"POST",headers:H,body:JSON.stringify({message:q})});d.textContent="";$("#ast").textContent=r.mode=="bedrock"?"● online · Amazon Bedrock":"● online · built-in brain";for(const ch of r.reply){d.textContent+=ch;am.scrollTop=am.scrollHeight;await sleep(10)}}
const go=()=>{const v=$("#aq").value;$("#aq").value="";ask(v)};$("#ab").onclick=go;$("#aq").onkeydown=e=>{if(e.key=="Enter")go()};document.querySelectorAll(".ch button").forEach(b=>b.onclick=()=>ask(b.textContent));


const c=$("#rain"),x=c.getContext("2d"),sp=[],GR=26;function rs(){c.width=innerWidth;c.height=innerHeight}rs();onresize=rs;
const dg=()=>"0123456789"[Math.random()*10|0];
(function t(){x.clearRect(0,0,c.width,c.height);if(sp.length<80&&Math.random()<.6)sp.push({x:Math.floor(Math.random()*c.width/GR)*GR+GR/2,y:Math.floor(Math.random()*c.height/GR)*GR+GR/2,ch:dg(),t:0,l:80+Math.random()*140});
x.font="13px 'IBM Plex Mono',monospace";x.textAlign="center";x.textBaseline="middle";x.shadowColor="#5dffb0";x.shadowBlur=12;
for(let i=sp.length-1;i>=0;i--){const s=sp[i];if(++s.t>=s.l){sp.splice(i,1);continue}x.fillStyle="rgba(93,255,176,"+(Math.sin(Math.PI*s.t/s.l)*.6)+")";x.fillText(s.ch,s.x,s.y);if(s.t%30==0)s.ch=dg()}
setTimeout(()=>requestAnimationFrame(t),45)})();
document.body.insertAdjacentHTML("beforeend",'<div class="lb" id="lb"><img alt="photo"></div>');
document.addEventListener("click",e=>{const i=e.target.closest(".it img");if(i){$("#lb img").src=i.src;$("#lb").classList.add("on")}else if(e.target.closest("#lb"))$("#lb").classList.remove("on")});
document.addEventListener("keydown",e=>{if(e.key=="Escape")$("#lb").classList.remove("on")});
