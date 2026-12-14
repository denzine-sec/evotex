const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let U=null,CSRF="",view="home";
async function api(a,d,q=""){
  const o=d?{method:"POST",headers:{"Content-Type":"application/json","X-CSRF":CSRF},body:JSON.stringify(d)}:{};
  const r=await fetch(`api/index.php?action=${a}${q}`,o);let j={};try{j=await r.json()}catch{}
  if(!r.ok)throw new Error(j.error||"Server error ("+r.status+")");return j}
const app=$("#app"),msg=(t,c)=>`<p class="msg ${c||""}">${esc(t)}</p>`;
const when=t=>new Date(t*1000).toLocaleString();
async function boot(){try{const m=await api("me");U=m.user;CSRF=m.csrf;nav();route()}catch(e){app.innerHTML=`<div class="box"><h3>Server not available</h3><p class="note">The portal needs the PHP backend. Run <code>php -S localhost:8000</code> in the project folder or deploy to a PHP host (see README). ${esc(e.message)}</p></div>`}}
function nav(){$("#pnav").innerHTML=`<a href="#home">Elections</a><a href="#audit">Public audit</a>${U?.role==="admin"?'<a href="#admin">Admin</a>':""}${U?`<a href="#" id="lo">Log out (${esc(U.name.split(" ")[0])})</a>`:'<a class="cta" href="#auth">Log in</a>'}`;
  const lo=$("#lo");if(lo)lo.onclick=async e=>{e.preventDefault();await api("logout",{});U=null;location.hash="#home";boot()}}
addEventListener("hashchange",route);
function route(){const [v,id]=location.hash.slice(1).split("/");view=v||"home";({home,auth,ballot,results,audit,admin}[view]||home)(id)}

/* ---- auth ---- */
function auth(){if(U){location.hash="#home";return}
  app.innerHTML=`<div class="box" style="max-width:460px;margin:auto"><div class="tabs" id="at"><button class="on">Log in</button><button>Register</button></div><div id="af"></div></div>`;
  const draw=i=>{$("#af").innerHTML=i?`<label>Full name (as on your ID)<input id="n" autocomplete="name"></label><label>National ID<input id="id" inputmode="numeric" maxlength="8"></label><label>Email (for one-time codes)<input id="em" type="email"></label><label>Password (8+ characters)<input id="pw" type="password" autocomplete="new-password"></label><button class="btn primary" id="go">Create account</button><p class="msg" id="m"></p>`
   :`<label>National ID<input id="id" inputmode="numeric" maxlength="8" autocomplete="username"></label><label>Password<input id="pw" type="password" autocomplete="current-password"></label><button class="btn primary" id="go">Log in</button><p class="msg" id="m"></p>`;
   $("#go").onclick=async()=>{const m=$("#m");try{
     if(i){await api("register",{name:$("#n").value,national_id:$("#id").value,email:$("#em").value,password:$("#pw").value});m.className="msg ok";m.textContent="Account created. You can now log in.";$("#at").children[0].click()}
     else{const r=await api("login",{national_id:$("#id").value,password:$("#pw").value});CSRF=r.csrf||CSRF;
       if(r.otp){$("#af").innerHTML=`<p class="note">A 6-digit code was emailed to you.</p><label>Code<input id="c" inputmode="numeric" maxlength="6"></label><button class="btn primary" id="ok">Verify</button><p class="msg" id="m"></p>`;
         $("#ok").onclick=async()=>{try{await api("otp",{code:$("#c").value});location.hash="#home";boot()}catch(e){$("#m").className="msg err";$("#m").textContent=e.message}}}
       else{location.hash="#home";boot()}}}catch(e){m.className="msg err";m.textContent=e.message}}};
  $("#at").onclick=e=>{const i=[...$("#at").children].indexOf(e.target);if(i<0)return;[...$("#at").children].forEach((b,j)=>b.classList.toggle("on",i===j));draw(i)};draw(0)}

/* ---- elections ---- */
async function home(){const {elections}=await api("elections");
  app.innerHTML=`<h2>Elections</h2><p class="sub">${U?`Signed in as ${esc(U.name)}.`:"Log in to vote. Results and the audit trail are public."}</p><div class="grid g3">${elections.map(e=>`<article class="card"><h3>${esc(e.title)}</h3><p><span class="pill ${e.status==="open"?"on":""}">${e.status}</span> · ${e.turnout} vote(s) cast · ${e.candidates.length} candidates</p><p style="margin-top:.8rem">${
    e.status==="open"?(U?(e.has_voted?'<b>✓ You have voted.</b>':`<a class="btn primary" href="#ballot/${e.id}">Vote now</a>`):'<a class="btn" href="#auth">Log in to vote</a>'):""} <a class="btn sm" href="#results/${e.id}">Results</a> <a class="btn sm" href="#audit/${e.id}">Audit</a></p></article>`).join("")||'<p class="note">No elections yet.</p>'}</div>`}

async function ballot(id){if(!U){location.hash="#auth";return}
  const e=(await api("elections")).elections.find(x=>x.id==id);if(!e||e.status!=="open"||e.has_voted){location.hash="#home";return}
  let pick=null;app.innerHTML=`<div class="box" style="max-width:560px;margin:auto"><h3>${esc(e.title)}</h3><p class="note">Select one candidate, then confirm. Your vote is encrypted on the server before storage and cannot be changed.</p><div class="cands">${e.candidates.map(c=>`<button class="cand" data-id="${c.id}"><i style="background:var(--g)">${esc(c.name[0])}</i><span>${esc(c.name)}<small>${esc(c.party)}</small></span></button>`).join("")}</div><button class="btn primary" id="cf" disabled>Confirm my vote</button><p class="msg" id="m"></p></div>`;
  document.querySelector(".cands").onclick=ev=>{const b=ev.target.closest(".cand");if(!b)return;document.querySelectorAll(".cand").forEach(x=>x.classList.toggle("sel",x===b));pick=b.dataset.id;$("#cf").disabled=false};
  $("#cf").onclick=async()=>{if(!confirm("Cast your vote? This cannot be undone."))return;$("#cf").disabled=true;try{const r=await api("vote",{election_id:+id,candidate_id:+pick});
    app.innerHTML=`<div class="box" style="max-width:560px;margin:auto"><h3>✓ Vote recorded</h3><div class="receipt"><span>Tracking ID</span><code>${esc(r.tracking)}</code><span>Block</span><b>#${r.block}</b><span>Block hash</span><code>${esc(r.hash)}</code></div><p class="note">Save your tracking ID. Anyone can check it on the public audit page; it does not reveal your choice.</p><a class="btn primary" href="#audit/${id}">Verify on the ledger</a></div>`}catch(er){$("#m").className="msg err";$("#m").textContent=er.message}}}

async function results(id){const r=await api("results",null,`&election_id=${id}`);
  const tot=(r.tally||[]).reduce((a,c)=>a+c.votes,0);
  app.innerHTML=`<h2>${esc(r.election)}</h2><p class="sub"><span class="pill">${r.status}</span> · Turnout: ${r.turnout} voter(s)</p><div class="box">${r.tally?r.tally.map(c=>{const p=tot?Math.round(c.votes/tot*100):0;return`<div class="bar"><div><span>${esc(c.name)} <small>${esc(c.party)}</small></span><b>${c.votes} · ${p}%</b></div><div class="t"><div class="f" style="width:${p}%;background:var(--g)"></div></div></div>`}).join(""):`<p class="note">${esc(r.hidden)}</p>`}</div>`}

async function audit(id){
  const {elections}=await api("elections");id=id||(elections[0]&&elections[0].id);
  const ch=id?await api("chain",null,`&election_id=${id}`):{blocks:[],valid:true};
  app.innerHTML=`<h2>Public audit</h2><p class="sub">Anyone can verify the ledger. Ballots are encrypted and carry no voter identity.</p><div class="row" style="max-width:520px"><input id="t" placeholder="Paste your tracking ID"><button class="btn" id="v">Verify</button></div><p class="msg" id="vm"></p><p class="msg ${ch.valid?"ok":"err"}">${ch.valid?`Chain valid: ${ch.blocks.length} block(s) verified.`:"TAMPERING DETECTED in block(s) "+ch.invalid.join(", ")}</p><div class="chain">${ch.blocks.map(b=>`<div class="blk ${ch.invalid.includes(b.idx)?"bad":""}"><b>Block #${b.idx}</b><p>${when(b.ts)}</p><p>hash</p><code>${esc(b.hash.slice(0,28))}…</code><p>prev</p><code>${esc(b.prev.slice(0,28))}…</code></div>`).join("")||'<p class="note">No ballots yet.</p>'}</div>`;
  $("#v").onclick=async()=>{try{const r=await api("verify",null,"&tracking="+encodeURIComponent($("#t").value));$("#vm").className="msg ok";$("#vm").textContent=`Verified: counted in block #${r.idx} on ${when(r.ts)}.`}catch(e){$("#vm").className="msg err";$("#vm").textContent="Tracking ID not found."}}}

/* ---- admin ---- */
async function admin(){if(U?.role!=="admin"){location.hash="#home";return}
  const [{elections},{log}]=await Promise.all([api("elections"),api("admin_audit")]);
  app.innerHTML=`<h2>Election administration</h2><div class="box"><h4>New election</h4><div class="row"><input id="nt" placeholder="Election title"><button class="btn primary" id="ne">Create</button></div></div>
  ${elections.map(e=>`<div class="box"><h4>${esc(e.title)} <small>${e.status} · ${e.turnout} votes</small></h4><p class="note">${e.candidates.map(c=>esc(c.name)+" ("+esc(c.party)+")").join(", ")||"No candidates"}</p>
  ${e.status==="draft"?`<div class="row"><input id="cn${e.id}" placeholder="Candidate name"><input id="cp${e.id}" placeholder="Party"><button class="btn" data-ac="${e.id}">Add</button></div><p><button class="btn primary sm" data-st="${e.id}:open">Open voting</button></p>`:""}
  ${e.status==="open"?`<button class="btn warn sm" data-st="${e.id}:closed">Close election (final)</button>`:""}
  ${e.status!=="draft"?`<label style="margin-top:.6rem"><input type="checkbox" data-lv="${e.id}" ${e.live?"checked":""} style="width:auto"> Publish live results before closing</label>`:""}</div>`).join("")}
  <div class="box"><h4>Audit log <small>last 100 events</small></h4><div class="tblwrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Detail</th></tr></thead><tbody>${log.map(l=>`<tr><td>${when(l.ts)}</td><td>${esc(l.actor)}</td><td>${esc(l.action)}</td><td>${esc(l.detail)}</td></tr>`).join("")}</tbody></table></div></div><p class="msg" id="am"></p>`;
  const run=async f=>{try{await f();admin()}catch(e){$("#am").className="msg err";$("#am").textContent=e.message}};
  $("#ne").onclick=()=>run(()=>api("admin_create",{title:$("#nt").value}));
  app.onclick=e=>{const t=e.target;if(t.dataset.ac)run(()=>api("admin_candidate",{election_id:+t.dataset.ac,name:$("#cn"+t.dataset.ac).value,party:$("#cp"+t.dataset.ac).value}));
    if(t.dataset.st){const [i,s]=t.dataset.st.split(":");if(s==="closed"&&!confirm("Closing is final. Continue?"))return;run(()=>api("admin_status",{election_id:+i,status:s}))}
    if(t.dataset.lv)run(()=>api("admin_live",{election_id:+t.dataset.lv,live:t.checked}))}}
boot();
