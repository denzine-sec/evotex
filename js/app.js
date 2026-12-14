const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const say=(el,t,c)=>{el.textContent=t;el.className="msg "+(c||"")};
let cur={idh:null,choice:null,bio:{r:false,a:false},otp:null},voteTimes=[],blocked=0;

/* ---------- static content ---------- */
function tabs(host,names,fn){host.innerHTML=names.map((n,i)=>`<button role="tab" class="${i?"":"on"}">${n}</button>`).join("");
  host.onclick=e=>{const i=[...host.children].indexOf(e.target);if(i<0)return;[...host.children].forEach((b,j)=>b.classList.toggle("on",i===j));fn(i)};fn(0)}
tabs($("#modTabs"),MODULES.map(m=>m.n),i=>{const m=MODULES[i];
  $("#modPanel").innerHTML=`<h3>${m.n}</h3><p class="sub">${m.p}</p><h4>Features</h4><ul>${m.f.map(x=>`<li>${x}</li>`).join("")}</ul><h4>Flow</h4><div class="flow">${m.flow.map((x,j)=>(j?"<em>→</em>":"")+`<span>${x}</span>`).join("")}</div>`});
$("#features").innerHTML=FEATURES.map(f=>`<article class="card"><span class="ico">${f[0]}</span><h3>${f[1]}</h3><p>${f[2]}</p></article>`).join("");
$("#stepper").innerHTML=STEPS.map((s,i)=>`<button><b>${i+1}</b>${s[0]}</button>`).join("");
$("#stepper").onclick=e=>{const b=e.target.closest("button");if(!b)return;const i=[...$("#stepper").children].indexOf(b);
  [...$("#stepper").children].forEach((x,j)=>{x.classList.toggle("on",j===i);x.classList.toggle("done",j<i)});
  $("#stepInfo").innerHTML=`<b>Step ${i+1}: ${STEPS[i][0]}</b><p>${STEPS[i][1]}</p>`};
$("#stepper").firstChild.click();
tabs($("#dgTabs"),Object.keys(DIAGRAMS),i=>{$("#dgPanel").innerHTML=`<pre>${Object.values(DIAGRAMS)[i].replace(/</g,"&lt;")}</pre>`});
$("#stackGrid").innerHTML=STACK.map(s=>`<article class="card"><h3>${s[0]}</h3><p>${s[1]}</p></article>`).join("");
$("#risks").innerHTML=RISKS.map((r,i)=>`<details ${i?"":"open"}><summary>${r[0]}</summary><p>${r[1]}</p></details>`).join("");
$("#adv").innerHTML=ADV.map(a=>`<li>${a}</li>`).join("");

/* ---------- nav, reveal, counters ---------- */
$("#burger").onclick=()=>$("#menu").classList.toggle("open");
$$("#menu a").forEach(a=>a.onclick=()=>$("#menu").classList.remove("open"));
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){e.target.classList.add("in");io.unobserve(e.target)}}),{threshold:.12});
$$(".reveal").forEach(el=>io.observe(el));
$$("[data-count]").forEach(el=>{const n=+el.dataset.count;let v=0;const t=setInterval(()=>{v+=Math.ceil(n/40);if(v>=n){v=n;clearInterval(t)}el.textContent=v},30)});
const secs=$$("main section[id]");addEventListener("scroll",()=>{let id="";secs.forEach(s=>{if(scrollY>=s.offsetTop-120)id=s.id});$$("#menu a").forEach(a=>a.classList.toggle("on",a.getAttribute("href")==="#"+id))},{passive:true});

/* ---------- demo wizard ---------- */
function go(n){$$(".wpane").forEach(p=>p.hidden=+p.dataset.p!==n);$$("#wsteps li").forEach((li,i)=>{li.className=i<n?"done":i===n?"on":""})}
function scan(el,key){el.onclick=()=>{if(el.classList.contains("ok"))return;el.classList.add("hold");setTimeout(()=>{el.classList.remove("hold");el.classList.add("ok");el.querySelector("span").textContent="Biometric verified ✓";cur.bio[key]=true},1150)}}
scan($("#rBio"),"r");scan($("#aBio"),"a");
const idOk=v=>/^\d{8}$/.test(v);
$("#rBtn").onclick=async()=>{const n=$("#rName").value.trim(),id=$("#rId").value.trim(),m=$("#rMsg");
  if(n.length<3)return say(m,"Enter your full name.","err");if(!idOk(id))return say(m,"National ID must be 8 digits.","err");
  if(!cur.bio.r)return say(m,"Please complete the biometric scan.","err");
  try{await Ledger.register(n,id);say(m,"Registered. Only a hash of your ID was stored. Continue to authentication.","ok");$("#aId").value=id;setTimeout(()=>go(1),900)}catch(e){say(m,e.message,"err")}};
$("#otpBtn").onclick=()=>{cur.otp=String(Math.floor(100000+Math.random()*900000));say($("#aMsg"),"Demo OTP sent: "+cur.otp+" (normally by SMS or email)","ok")};
$("#aBtn").onclick=async()=>{const id=$("#aId").value.trim(),m=$("#aMsg");
  if(!idOk(id))return say(m,"Enter your 8-digit National ID.","err");
  const h=await Ledger.idHash(id),v=Ledger.voters[h];
  if(!v)return say(m,"No such voter. Register first.","err");
  if(!cur.bio.a)return say(m,"Biometric check required.","err");
  if($("#aOtp").value!==cur.otp)return say(m,"Invalid or missing OTP.","err");
  if(v.voted){blocked++;fraud();return say(m,"Access denied: blockchain shows you have already voted.","err")}
  cur.idh=h;say(m,"Authenticated. Welcome, "+v.name+".","ok");setTimeout(()=>go(2),700)};
$("#cands").innerHTML=CANDIDATES.map(c=>`<button class="cand" data-id="${c.id}"><i style="background:${c.color}">${c.id}</i><span>${c.name}<small>${c.party}</small></span></button>`).join("");
$("#cands").onclick=e=>{const b=e.target.closest(".cand");if(!b)return;$$(".cand").forEach(x=>x.classList.toggle("sel",x===b));cur.choice=b.dataset.id;$("#vBtn").disabled=false};
$("#vBtn").onclick=async()=>{try{$("#vBtn").disabled=true;const r=await Ledger.cast(cur.idh,cur.choice);voteTimes.push(Date.now());
  $("#rcpt").textContent=r.trackingId;$("#rBlock").textContent="#"+r.block.index;$("#rCipher").textContent=r.block.tx.cipher.slice(0,44)+"…";
  go(3);await refresh()}catch(e){say($("#vMsg"),e.message,"err")}};
$("#again").onclick=()=>{cur={idh:null,choice:null,bio:{r:false,a:false},otp:null};["#rBio","#aBio"].forEach(s=>{$(s).classList.remove("ok");$(s).querySelector("span").textContent="Click to scan fingerprint"});
  $$("input").forEach(i=>i.value="");$$(".cand").forEach(c=>c.classList.remove("sel"));$$(".msg").forEach(m=>m.textContent="");go(0)};

/* ---------- side tools ---------- */
$("#vfy").onclick=()=>{const b=Ledger.find($("#vId").value);b?say($("#vfMsg"),`Verified: counted in block #${b.index} at ${new Date(b.timestamp).toLocaleTimeString()}. Choice stays secret.`,"ok"):say($("#vfMsg"),"Tracking ID not found on the ledger.","err")};
$("#pst").onclick=async()=>{const id=$("#pId").value.trim(),m=$("#pMsg");if(!idOk(id))return say(m,"Enter an 8-digit ID.","err");
  const v=Ledger.voters[await Ledger.idHash(id)];
  if(!v)return say(m,"Not found in central register.","err");
  if(v.voted){blocked++;fraud();say(m,"DENIED: already voted online.","err")}else say(m,"ALLOWED: registered, has not voted.","ok")};
function fraud(){const now=Date.now();voteTimes=voteTimes.filter(t=>now-t<10000);const f=$("#fraud");
  if(blocked>0||voteTimes.length>=4){f.className="alert bad";f.textContent=`AI monitor: ${blocked} double-vote attempt(s) blocked${voteTimes.length>=4?"; unusual voting spike detected":""}`}
  else{f.className="alert";f.textContent="AI monitor: no anomalies detected"}}

/* ---------- results + explorer ---------- */
async function refresh(){
  const t=await Ledger.tally(),total=Object.values(t).reduce((a,b)=>a+b,0),reg=Object.keys(Ledger.voters).length;
  $("#bars").innerHTML=CANDIDATES.map(c=>{const p=total?Math.round(t[c.id]/total*100):0;return`<div class="bar"><div><span>${c.name}</span><b>${t[c.id]} · ${p}%</b></div><div class="t"><div class="f" style="width:${p}%;background:${c.color}"></div></div></div>`}).join("");
  $("#turnout").textContent=`${total} vote(s) · ${reg} registered`;
  const bad=await Ledger.validate();
  $("#chain").innerHTML=Ledger.chain.map(b=>`<div class="blk ${bad.includes(b.index)?"bad":""}"><b>Block #${b.index} ${b.tx.type==="genesis"?"(genesis)":""}</b><p>${new Date(b.timestamp).toLocaleString()}</p><p>prev</p><code>${b.prevHash.slice(0,24)}…</code><p>hash</p><code>${b.hash.slice(0,24)}…</code><p>${b.tx.type==="vote"?"encrypted vote":"no vote data"}</p>${b.tx.cipher?`<code>${b.tx.cipher.slice(0,24)}…</code>`:""}</div>`).join("");
  fraud();
}
$("#valBtn").onclick=async()=>{const bad=await Ledger.validate();bad.length?say($("#chainMsg"),`Chain INVALID: tampering detected at block(s) ${bad.map(i=>"#"+i).join(", ")}.`,"err"):say($("#chainMsg"),`Chain valid: all ${Ledger.chain.length} blocks verified.`,"ok");refresh()};
$("#tamper").onclick=async()=>{const v=Ledger.chain.filter(b=>b.tx.type==="vote");if(!v.length)return say($("#chainMsg"),"Cast a vote first, then try tampering with it.","err");
  v[0].tx.cipher=b64(crypto.getRandomValues(new Uint8Array(24)));await refresh();$("#valBtn").click()};
$("#reset").onclick=async()=>{if(!confirm("Reset all demo data?"))return;Ledger.reset();await Ledger.init();blocked=0;voteTimes=[];say($("#chainMsg"),"Demo reset.","ok");$("#again").click();refresh()};

/* ---------- boot ---------- */
(async()=>{await Ledger.init();await refresh();
  fetch("api/index.php?action=me").then(r=>r.json()).then(j=>{if(!("csrf" in j))throw 0;$("#srv").textContent="Live backend: online";$("#srv").classList.add("on")}).catch(()=>{$("#srv").textContent="Live backend: offline (simulator only)"})})();
