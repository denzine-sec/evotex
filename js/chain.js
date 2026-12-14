/* eVoteX in-browser ledger: SHA-256 hash-linked blocks + AES-GCM encrypted votes */
const enc=new TextEncoder(),dec=new TextDecoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b)));
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function sha256(s){return[...new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(s)))].map(x=>x.toString(16).padStart(2,"0")).join("")}
const CANDIDATES=[{id:"A",name:"Candidate Amani",party:"Unity Alliance",color:"#0a9d58"},{id:"B",name:"Candidate Baraka",party:"Progress Front",color:"#d7263d"},{id:"C",name:"Candidate Chege",party:"Citizens Movement",color:"#3b82f6"},{id:"D",name:"Candidate Dalila",party:"Independent",color:"#a855f7"}];
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const Ledger={
  chain:[],voters:{},key:null,
  async init(){
    this.voters=store.get("evx.voters",{});
    let jwk=store.get("evx.key");
    if(jwk)this.key=await crypto.subtle.importKey("jwk",jwk,"AES-GCM",true,["encrypt","decrypt"]);
    else{this.key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},true,["encrypt","decrypt"]);store.set("evx.key",await crypto.subtle.exportKey("jwk",this.key))}
    this.chain=store.get("evx.chain",[]);
    if(!this.chain.length){await this.add({type:"genesis",note:"eVoteX genesis block"});}
  },
  async hashBlock(b){return sha256(b.index+"|"+b.timestamp+"|"+b.prevHash+"|"+JSON.stringify(b.tx))},
  async add(tx){
    const prev=this.chain[this.chain.length-1];
    const b={index:this.chain.length,timestamp:Date.now(),prevHash:prev?prev.hash:"0".repeat(64),tx};
    b.hash=await this.hashBlock(b);this.chain.push(b);this.save();return b;
  },
  save(){store.set("evx.chain",this.chain);store.set("evx.voters",this.voters)},
  async idHash(id){return sha256("evx-salt:"+id)},
  async register(name,id){
    const h=await this.idHash(id);
    if(this.voters[h])throw new Error("Duplicate registration blocked: this National ID is already registered.");
    this.voters[h]={name,bio:await sha256("bio:"+id+name),voted:false};this.save();return h;
  },
  async encryptVote(choice){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const ct=await crypto.subtle.encrypt({name:"AES-GCM",iv},this.key,enc.encode(choice));
    return{cipher:b64(ct),iv:b64(iv)};
  },
  async cast(idh,choice){
    const v=this.voters[idh];
    if(!v)throw new Error("Voter not registered.");
    if(v.voted)throw new Error("DOUBLE VOTE BLOCKED: this voter has already voted.");
    const {cipher,iv}=await this.encryptVote(choice);
    const token=await sha256("token:"+idh+":"+crypto.getRandomValues(new Uint32Array(1))[0]); // anonymous token, not linkable to name
    const trackingId="EVX-"+(await sha256(token+cipher)).slice(0,16).toUpperCase();
    const b=await this.add({type:"vote",trackingId,token,cipher,iv});
    v.voted=true;this.save();return{block:b,trackingId};
  },
  async validate(){
    const bad=[];
    for(let i=0;i<this.chain.length;i++){
      const b=this.chain[i];
      if(b.hash!==await this.hashBlock(b))bad.push(i);
      else if(i>0&&b.prevHash!==this.chain[i-1].hash)bad.push(i);
    }
    return bad;
  },
  async tally(){
    const t=Object.fromEntries(CANDIDATES.map(c=>[c.id,0]));
    for(const b of this.chain){
      if(b.tx.type!=="vote")continue;
      try{const p=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(b.tx.iv)},this.key,unb64(b.tx.cipher));t[dec.decode(p)]++}catch{}
    }
    return t;
  },
  find(id){return this.chain.find(b=>b.tx.trackingId===id.trim().toUpperCase())},
  reset(){["evx.chain","evx.voters","evx.key"].forEach(k=>store.del(k))}
};
