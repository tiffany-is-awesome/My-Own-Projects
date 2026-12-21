/* ---------- Account + sync: one sign-in with Puter ----------
   Signing in with Puter does two things at once: it turns on the free AI and it saves your
   kitchen to your own Puter account (Puter's private per-app storage), so there's no second
   account, password or confirmation email. */
const KV_KEY="p2p.kitchen", BASE_KEY="p2p.syncbase";
/* Two phones on one account: each save is merged with what the other phone saved, food by food,
   using the last copy both agreed on ("base"). Something one person added and something the other
   removed are both kept; if both changed the same thing, the newer change wins. */
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const idOf=x=>x&&typeof x==="object"?(x.id!=null?"i:"+x.id:x.key!=null?"k:"+x.key:null):null;
function mergeVal(b,l,r,localNewer){
  if(same(l,r)) return l;
  if(same(l,b)) return r;           // only the other phone changed it
  if(same(r,b)) return l;           // only this phone changed it
  const arr=v=>Array.isArray(v);
  if(arr(l)&&arr(r)){
    const keyed=v=>v.length&&v.every(x=>idOf(x));
    if((keyed(l)||!l.length)&&(keyed(r)||!r.length)&&(l.length||r.length)){
      const bm=new Map((arr(b)?b:[]).filter(idOf).map(x=>[idOf(x),x])), lm=new Map(l.map(x=>[idOf(x),x])), rm=new Map(r.map(x=>[idOf(x),x]));
      const order=[...r.map(idOf),...l.map(idOf).filter(k=>!rm.has(k))], out=[];
      for(const k of order){
        const bx=bm.get(k), lx=lm.get(k), rx=rm.get(k);
        if(lx&&rx) out.push(mergeVal(bx,lx,rx,localNewer));
        else if(lx){ if(!bx||!same(lx,bx)) out.push(lx); }   // added here, or changed here after the other phone removed it
        else if(rx){ if(!bx||!same(rx,bx)) out.push(rx); }
      }
      return out;
    }
    if(l.concat(r).every(x=>typeof x!=="object")){         // lists of names: basics, cookbooks
      const bs=new Set(arr(b)?b:[]), ls=new Set(l), rs=new Set(r);
      return [...new Set([...r,...l])].filter(x=>!(bs.has(x)&&(!ls.has(x)||!rs.has(x))));
    }
    return localNewer?l:r;
  }
  const obj=v=>v&&typeof v==="object"&&!arr(v);
  if(obj(l)&&obj(r)){
    const bo=obj(b)?b:{}, out={};
    for(const k of new Set([...Object.keys(l),...Object.keys(r)])){
      const v=mergeVal(bo[k],l[k],r[k],localNewer);
      if(v!==undefined) out[k]=v;
    }
    return out;
  }
  return localNewer?l:r;
}
function mergeKitchens(base,local,remote){
  const m=mergeVal(base||{},local,remote,(local.savedAt||0)>=(remote.savedAt||0));
  m.savedAt=Math.max(Date.now(),(local.savedAt||0)+1,(remote.savedAt||0)+1); m.sample=false;
  return m;
}
function syncBase(){ try{ const b=JSON.parse(localStorage.getItem(BASE_KEY)||"null"); return b&&Cloud.user&&b.owner===Cloud.user.id?b:null; }catch(e){ return null; } }
function setSyncBase(d){ try{ localStorage.setItem(BASE_KEY,JSON.stringify({...d,owner:Cloud.user&&Cloud.user.id})); }catch(e){} }
const Cloud={
  user:null,status:"",timer:null,busy:false,
  async ready(){ await AI.loadPuter(); return window.puter; },
  async restore(){
    try{ const p=await this.ready(); if(await p.auth.isSignedIn()){ await this.adopt(); } }
    catch(e){ console.warn("Session restore failed",e); }
    renderAccount();
  },
  async adopt(){
    // The AI works as soon as you're signed in; saving the kitchen is a separate step that can't block it.
    S.puterConnected=true; renderAiStatus(); setTimeout(()=>rerender(),0); // pictures start turning into realistic photos
    let u=null; try{ u=await window.puter.auth.getUser(); }catch(e){ console.warn("Couldn't read the Puter profile",e); }
    if(!u||!u.uuid||!window.puter.kv){ this.user=null; this.setStatus("Not synced"); renderAccount(); return; }
    this.user={ id:"puter:"+u.uuid, name:u.username||"you" };
    await this.pull(); renderAccount();
  },
  /* Must run straight from a click: Puter opens its sign-in in a pop-up window. */
  async signIn(){ await AI.puterSignIn(); if(!(await AI.puterSignedIn())) throw {code:"not_confirmed"}; await this.adopt(); },
  async signOut(){
    clearTimeout(this.timer); if(this.user&&this.status!=="Synced") await this.push();
    try{ window.puter&&window.puter.auth.signOut(); }catch(e){}
    this.user=null; this.status=""; S.puterConnected=false; resetToSample(); renderAccount(); renderAiStatus(); rerender();
  },
  setStatus(t){this.status=t;const el=document.getElementById("syncState");if(el)el.textContent=t;const b=$("#acctBtn");if(b&&this.user)b.title="Account · "+t;},
  /* Your kitchen in Puter storage (split into parts if it's bigger than one entry can hold). */
  async load(){
    const kv=window.puter.kv, head=await kv.get(KV_KEY);
    if(!head) return null;
    const h=typeof head==="string"?JSON.parse(head):head;
    if(!h.parts) return h;
    let txt=""; for(let i=0;i<h.parts;i++){ txt+=await kv.get(KV_KEY+":"+i)||""; }
    return JSON.parse(txt);
  },
  async save(data){
    const kv=window.puter.kv, txt=JSON.stringify(data), max=Math.max(20000,(kv.MAX_VALUE_SIZE||400000)-2000);
    if(txt.length<=max){ await kv.set(KV_KEY,data); return; }
    const parts=Math.ceil(txt.length/max);
    for(let i=0;i<parts;i++) await kv.set(KV_KEY+":"+i,txt.slice(i*max,(i+1)*max));
    await kv.set(KV_KEY,{parts,savedAt:data.savedAt});
  },
  /* Sync rules: never overwrite newer data.
     - First sign-in on a device: the account's data wins, and if this device had its own kitchen,
       you're asked whether to add it to the account (nothing is merged silently).
     - Afterwards: whichever side was changed most recently wins. */
  async pull(){
    if(!this.user||this.busy) return; this.busy=true; this.setStatus("Syncing…");
    try{
      const remote=await this.load(), remoteAt=remote?(remote.savedAt||1):0;
      const mine=S.owner===this.user.id;
      const localOwn=!S.sample&&(S.pantry.length||S.saved.length);
      const base=syncBase();
      if(remote&&!mine){
        const local=snapshot();
        applySnapshot({...remote,savedAt:remoteAt}); S.owner=this.user.id; saveLocal(); setSyncBase(remote); rerender();
        if(localOwn) offerMerge(local);
        this.setStatus("Synced");
      }else if(remote&&base&&remoteAt>(base.savedAt||0)){
        // The other phone saved since we last synced.
        if((S.savedAt||0)>(base.savedAt||0)){ this.busy=false; await this.push(); return; } // we changed things too: merge
        applySnapshot({...remote,savedAt:remoteAt}); S.owner=this.user.id; saveLocal(); setSyncBase(remote); rerender(); this.setStatus("Synced");
      }else if(remote&&!base&&remoteAt>(S.savedAt||0)){
        applySnapshot({...remote,savedAt:remoteAt}); S.owner=this.user.id; saveLocal(); setSyncBase(remote); rerender(); this.setStatus("Synced");
      }else{ S.owner=this.user.id; this.busy=false; await this.push(); }
    }catch(e){console.warn("Cloud pull failed",e);this.setStatus("Not synced");}
    finally{this.busy=false;}
  },
  schedule(){if(!this.user)return;clearTimeout(this.timer);this.setStatus("Saving…");this.timer=setTimeout(()=>this.push(),1200);},
  async push(){
    if(!this.user) return;
    try{
      if(!S.savedAt) S.savedAt=Date.now();
      // Don't overwrite a newer copy saved from another device: take that one instead.
      const cur=await this.load(), base=syncBase();
      S.owner=this.user.id;
      if(cur&&(cur.savedAt||0)>((base&&base.savedAt)||0)&&!same(cur,base)){
        // Someone saved from another phone since this one last synced: keep both people's changes.
        const merged=mergeKitchens(base,snapshot(),cur); merged.owner=this.user.id;
        applySnapshot(merged); saveLocal(); await this.save(merged); setSyncBase(merged); rerender();
        this.setStatus("Synced"); toast("Added changes from your other phone."); return;
      }
      const snap=snapshot(); await this.save(snap); saveLocal(); setSyncBase(snap); this.setStatus("Synced");
    }catch(e){console.warn("Cloud push failed",e);this.setStatus("Not synced");}
  }
};
/* Check for the other phone's changes whenever Koken is opened again or comes back on screen. */
let lastPull=0;
function pullSoon(){ if(!Cloud.user||document.hidden||Date.now()-lastPull<15000) return; lastPull=Date.now(); Cloud.pull(); }
document.addEventListener("visibilitychange",pullSoon); window.addEventListener("focus",pullSoon); setInterval(pullSoon,120000);
/* Recipe reports go to the site owner without needing an account (insert-only, nobody can read others'). */
async function sendFeedback(row){
  try{
    const r=await fetch(CONFIG.SUPABASE_URL+"/rest/v1/pantry_feedback",{method:"POST",headers:{apikey:CONFIG.SUPABASE_KEY,Authorization:"Bearer "+CONFIG.SUPABASE_KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify(row)});
    return r.ok;
  }catch(e){return false;}
}

/* ---------- Account UI ---------- */
function renderAccount(){
  const b=$("#acctBtn"); if(!b) return;
  b.hidden=!CLOUD_OK;
  if(Cloud.user){const n=Cloud.user.name||"?";
    b.classList.remove("out");b.innerHTML=`<span class="avatar" aria-hidden="true">${esc(n.trim()[0]||"?").toUpperCase()}</span>Account`;}
  else{b.classList.add("out");b.textContent="Sign in";}
}
function openAuth(mode,msg,kind){
  const box=$("#authBox"), u=Cloud.user;
  const note=msg?`<div class="msg ${kind||"err"}" role="alert">${esc(msg)}</div>`:"";
  box.innerHTML=(mode==="account"&&u
    ? `<h2 id="authTitle">Your account</h2>${note}
      <dl><dt>Signed in as</dt><dd>${esc(u.name)} <span class="muted">(Puter)</span></dd><dt>Free AI</dt><dd>On</dd><dt>Sync</dt><dd id="syncState">${esc(Cloud.status||"Synced")}</dd></dl>
      <p>Your kitchen, basics, plan and saved recipes save to your own Puter account automatically, so they follow you to every device.</p>
      <button class="btn" data-act="sign-out">Sign out</button>`
    : `<div class="signin-art">${typeof ill==="function"?ill("fridge"):""}</div><h2 id="authTitle">Sign in with Puter</h2>${note}
      <p>One free sign-in does two things:</p>
      <ul class="signin-list"><li>${icon("fridge")}<span><b>Saves your kitchen</b> so it follows you to your phone and other devices</span></li>
      <li>${icon("spark")}<span><b>Turns on the free AI</b> for new recipe ideas, dish fixes and photo scanning</span></li></ul>
      <button class="btn primary big" data-act="puter-connect">Sign in with Puter</button>
      <p class="small muted">No Puter account yet? You can create one for free in the same window. Your data is kept in your own Puter account.</p>`)
    +`<button class="linkbtn" data-act="auth-close" style="align-self:center">${mode==="account"?"Close":"Not now"}</button>`;
  $("#authModal").hidden=false;
  box.querySelector(".btn").focus();
}
async function submitAuth(){ /* no forms any more: sign-in happens in Puter's window */ }
