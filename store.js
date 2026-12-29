/* Storage for the standalone app. Everything is kept on this device (works offline).
   With a GitHub key it is also merged into progress/progress.json in the repository,
   so the laptop, the tablet and Claude see the same progress. */
{
/* the repository is read from the address (owner.github.io/repo), so the site can be moved to another account */
const REPO={owner:/\.github\.io$/.test(location.hostname)?location.hostname.split('.')[0]:'khvdovychenko',repo:location.pathname.split('/')[1]&&/\.github\.io$/.test(location.hostname)?location.pathname.split('/')[1]:'calculus-helsinki',branch:'main',path:'progress/progress.json'};
const LS='calc-store-v1',LK='calc-key';
const Store=window.Store={docs:{},key:'',sha:null,kind:'local',msg:'',last:0,dirty:false,timer:null,running:null};
try{Store.docs=JSON.parse(localStorage.getItem(LS))||{};Store.key=localStorage.getItem(LK)||'';Store.dirty=!!localStorage.getItem(LS+'-dirty')}catch(e){}
const stamp=d=>Date.parse(d?.at||d?.updatedAt||0)||0;
function keep(){localStorage.setItem(LS,JSON.stringify(Store.docs));Store.dirty?localStorage.setItem(LS+'-dirty','1'):localStorage.removeItem(LS+'-dirty')}
function merge(remote){let changed=0;for(const [k,v] of Object.entries(remote||{}))if(!Store.docs[k]||stamp(v)>stamp(Store.docs[k])){Store.docs[k]=v;changed++}return changed}
const GH=`https://api.github.com/repos/${REPO.owner}/${REPO.repo}`,head=k=>({Authorization:'Bearer '+k,Accept:'application/vnd.github+json'});
const enc=s=>{let b='';new TextEncoder().encode(s).forEach(c=>b+=String.fromCharCode(c));return btoa(b)},dec=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
async function pull(){const r=await fetch(`${GH}/contents/${REPO.path}?ref=${REPO.branch}`,{headers:head(Store.key),cache:'no-store'});
  if(r.status===404){Store.sha=null;return{n:0,docs:{}}}if(r.status===401||r.status===403)throw Error('key');if(!r.ok)throw Error('GitHub '+r.status);
  const j=await r.json();Store.sha=j.sha;let t=j.content&&j.encoding==='base64'?dec(j.content):null;
  if(t===null){const q=await fetch(`${GH}/contents/${REPO.path}?ref=${REPO.branch}`,{headers:{...head(Store.key),Accept:'application/vnd.github.raw+json'},cache:'no-store'});if(!q.ok)throw Error('GitHub '+q.status);t=await q.text()}
  const docs=JSON.parse(t).docs||{};return{n:merge(docs),docs}}
/* one sync at a time: read, merge by time, write only if this device has something newer */
function sync(){if(!Store.key){Store.kind='local';show();return Promise.resolve(0)}clearTimeout(Store.timer);Store.timer=null;
  return Store.running??=(async()=>{Store.kind='sync';show();let got=0;
    try{for(let i=0;i<4;i++){const {n,docs}=await pull();got+=n;keep();
        if(!Object.entries(Store.docs).some(([k,v])=>stamp(v)>stamp(docs[k]))){Store.dirty=false;break}
        const body=JSON.stringify({docs:Store.docs},null,1),sent=body;const r=await fetch(`${GH}/contents/${REPO.path}`,{method:'PUT',headers:head(Store.key),body:JSON.stringify({message:'Progress',content:enc(body),branch:REPO.branch,...(Store.sha?{sha:Store.sha}:{})})});
        if(r.status===409||r.status===422){await new Promise(z=>setTimeout(z,500*(i+1)));continue}if(r.status===401)throw Error('key');if(r.status===403||r.status===404)throw Error('perm');if(!r.ok)throw Error('GitHub '+r.status);
        if(JSON.stringify({docs:Store.docs},null,1)===sent)Store.dirty=false;break}
      Store.kind=Store.dirty?'wait':'ok';Store.last=Date.now()}
    catch(e){Store.kind=navigator.onLine===false||e instanceof TypeError?'offline':['key','perm'].includes(e.message)?e.message:'err'}
    keep();Store.running=null;show();if(Store.dirty&&Store.kind==='wait')later();return got})()}
function later(){if(Store.key&&!Store.timer)Store.timer=setTimeout(sync,12000)}
const SAY={local:'On this device only',sync:'Syncing',ok:'Synced',wait:'Waiting to sync',offline:'Offline, kept on this device',key:'GitHub key not accepted',perm:'The key cannot write to this repository',err:'Sync failed, kept on this device'};
function show(){document.querySelectorAll('[data-sync]').forEach(e=>e.textContent=SAY[Store.kind])}
/* the same small interface the lesson uses for its database */
const snap=d=>({exists:!!d,data:()=>d,metadata:{fromCache:false}});
const first=Store.key?Promise.race([sync(),new Promise(r=>setTimeout(r,5000))]):Promise.resolve();
window.claude={use:async n=>{if(n!=='db')return null;await first;return{
  doc:p=>({get:async()=>snap(Store.docs[p]),set:async d=>{Store.docs[p]=JSON.parse(JSON.stringify(d));Store.dirty=true;keep();later()}}),
  collection:c=>{const w=[],q={where:(f,o,v)=>(w.push([f,v]),q),limit:()=>q,get:async()=>({docs:Object.entries(Store.docs).filter(([k,d])=>k.startsWith(c+'/')&&w.every(([f,v])=>d[f]===v)).map(([k,d])=>snap(d))})};return q}}}};
/* === SETTINGS CARD === */
function settings(){over(`<h3 style="font-size:70px">Sync between devices</h3><p><b data-sync></b></p><div lang="uk" style="font-size:28px"><p>Без ключа прогрес лишається тільки на цьому пристрої. З ключем ноутбук, планшет і Claude бачать те саме.</p><p>Ключ GitHub вставляється один раз на кожному пристрої. Не надсилай його в чат.</p></div><div class="row" style="margin-top:22px"><input class="ans" id="gk" type="password" autocomplete="off" placeholder="github_pat_..." aria-label="GitHub key" style="width:640px"><button class="b c" id="gs">Save key</button></div><p id="gm" style="font-size:28px;min-height:44px"></p><div class="row"><button class="b" id="gn">Sync now</button>${Store.key?'<button class="b o" id="gd">Remove key</button>':''}<button class="b o" data-act="close">Close</button></div>`);show();
  const m=t=>{const e=$('#gm');if(e)e.textContent=t};
  $('#gs').onclick=async()=>{const k=$('#gk').value.trim();if(!k)return m('Paste the key first.');m('Checking');try{const r=await fetch(GH,{headers:head(k),cache:'no-store'});const j=r.ok?await r.json():null;if(!j)return m('GitHub did not accept this key.');if(j.permissions&&!j.permissions.push)return m('This key can read but not write. It needs Contents: Read and write.');
      Store.key=k;localStorage.setItem(LK,k);$('#gk').value='';await sync();if(Store.kind==='ok'){await load();toast('Done. Progress is synced.')}else m(Store.kind==='perm'?'Ключ правильний, але без права запису. У GitHub: Resource owner = odd-hours-lab, Contents = Read and write.':SAY[Store.kind])}catch(e){m('No connection. Try again.')}};
  $('#gn').onclick=async()=>{const n=await sync();m(SAY[Store.kind]);if(n)await load()};const d=$('#gd');if(d)d.onclick=()=>{Store.key='';localStorage.removeItem(LK);Store.kind='local';show();m('Key removed from this device.')}}
addEventListener('online',()=>sync());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){if(Store.dirty)sync()}else if(Store.key&&Date.now()-Store.last>30000)sync().then(n=>{if(n&&(local.atMenu||!$('#wb')&&!$('.over')))load()})});
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker' in navigator&&location.protocol==='https:')addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
Object.assign(window,{syncNow:sync,showSync:show,syncSettings:settings});
}
