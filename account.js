const cloud = window.IRONLOG_CLOUD;
const enabled = Boolean(cloud.url && cloud.publishableKey);
let session, cloudMode, statusText='', syncTimer, syncing=false, conflict=false;
const sessionKey='ironlog-auth-v1';
function accountGate() {
  if (!enabled) return false;
  if (cloudMode==='ready') {
    $('profiles').hidden=true;
    $('profiles').style.display='none';
    return false;
  }
  $('profiles').innerHTML='';
  $('nav').innerHTML='';
  const form = cloudMode==='login' ?
    '<label>E-posta<input id="mail" type="email" autocomplete="email"></label><label>Parola<input id="pass" type="password" autocomplete="current-password"></label><button onclick="signIn(false)">Giriş yap</button> <button onclick="signIn(true)">Hesap oluştur</button>' :
    cloudMode==='import' ? '<label>Program<select id="program"><option value="alperen">Alperen</option><option value="ece">Ece</option></select></label><label><input type="checkbox" id="importOld"> Bu cihazdaki seçili profili kendi hesabıma aktar</label><button onclick="startAccount()">Devam et</button>' :
    '<button onclick="location.reload()">Tekrar dene</button>';
  app.innerHTML='<section class="card"><h1>IronLog hesabı</h1>'+form+'<p role="status">'+esc(statusText)+'</p>'+(session?'<button onclick="signOut()">Oturumu kapat</button>':'')+'</section>';
  return true;
}
function report(s) {
  statusText=s;
  if (enabled && cloudMode!=='ready') accountGate();
  else if ($('cloud-status')) $('cloud-status').textContent=s;
}
async function request(path,options={},auth=true) {
  if(auth && session.expires_at*1000<Date.now()+30000) {
    const renewed=await request('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})},false);
    keepSession(renewed);
  }
  const response=await fetch(cloud.url.replace(/\/$/,'')+path,{...options,cache:'no-store',headers:{
    apikey:cloud.publishableKey,'Content-Type':'application/json',
    ...(auth?{Authorization:'Bearer '+session.access_token}:{}),...options.headers}});
  if(!response.ok) throw Error('Sunucu isteği tamamlanamadı ('+response.status+').');
  const body=await response.text();
  return body?JSON.parse(body):null;
}
function keepSession(v) {
  session=v;
  localStorage.setItem(sessionKey,JSON.stringify(v));
}
async function signIn(register) {
  try {
    const v=await request(register?'/auth/v1/signup':'/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:$('mail').value.trim(),password:$('pass').value})},false);
    if(!v.access_token)return report('E-postanı onayladıktan sonra giriş yap.');
    keepSession(v); await openAccount();
  } catch(e){report(e.message)}
}
function signOut() {
  if(syncing)return report('Eşitlemenin bitmesini bekle.');
  clearTimeout(syncTimer);
  localStorage.removeItem(sessionKey);
  location.reload();
}
const metadata=()=>JSON.parse(Store.snapshot||'{}');
function setReady() {
  const p=metadata()._program;
  if(!['alperen','ece'].includes(p))throw Error('Hesap programı okunamadı.');
  profile=p; load(); cloudMode='ready';render();
}
async function openAccount() {
  Store.space=session.user.id;
  cloudMode='wait';
  try {
    Store.read();
    if(metadata()._program){setReady();syncSoon();return}
    const rows=await request('/rest/v1/ironlog_profiles?select=program,data,revision&limit=1');
    if(!rows.length){cloudMode='import';report('Programını seç. Eski kayıtların cihazda korunur.');return}
    adopt(rows[0]); setReady();
  }catch(e){report(e.message)}
}
function adopt(row) {
  const data=normalizeBackup(row.data,row.program);
  Store.write({[row.program]:data,_program:row.program,_revision:row.revision,_dirty:false});
}
function startAccount() {
  try{
    const p=$('program').value;
    let data=fresh();
    if(p==='ece')Object.assign(data,{start:null,goal:null,protein:null,calories:null});
    if($('importOld').checked){
      const device=JSON.parse(localStorage.getItem('ironlog-v2:device')||'{}');
      const old=device[p]??JSON.parse(Store.legacy(p)||'null');
      if(!old)return report('Bu cihazda seçili profil için kayıt bulunamadı.');
      data=normalizeBackup(old,p);
      if(!confirm(p+' profili bu hesaba aktarılsın mı? '+data.history.length+' antrenman, '+data.body.length+' kilo kaydı, '+Object.keys(data.drafts).length+' taslak, '+data.mu.records.length+' skill seansı.'))return;
    }
    Store.write({[p]:data,_program:p,_revision:0,_dirty:true});setReady();syncSoon();
  }catch(e){report(e.message)}
}
function syncSoon() {
  if(!enabled||cloudMode!=='ready'||conflict)return;
  clearTimeout(syncTimer);syncTimer=setTimeout(sync,1200);
}
async function sync() {
  if(syncing||cloudMode!=='ready'||Store.blocked||conflict)return;
  syncing=true;
  try{
    const m=metadata(), rev=m._revision;
    if(m._dirty){
      const payload={program:profile,data:m[profile],revision:rev+1};
      const rows=await request('/rest/v1/ironlog_profiles'+(rev?'?revision=eq.'+rev:'?on_conflict=owner'),{
        method:rev?'PATCH':'POST',headers:{Prefer:'return=representation,resolution=ignore-duplicates'},body:JSON.stringify(payload)});
      if(!rows?.length){conflict=true;if(page==='settings')render();throw Error('Başka bir cihazda değişiklik var. Yerel kayıt korundu. Ayarlardan iki sürümü incele.')}
      const pending=JSON.stringify(metadata()[profile])!==JSON.stringify(m[profile]);
      Store.write({_revision:rev+1,_dirty:pending});
      report(pending?'Cihazda kayıtlı':'Eşitlendi');
      if(pending)syncSoon();
    }else{
      const [row]=await request('/rest/v1/ironlog_profiles?select=program,data,revision&limit=1');
      if(row && row.revision>rev && !metadata()._dirty){adopt(row);load();render()}
      report(metadata()._dirty?'Cihazda kayıtlı':'Eşitlendi');
    }
  }catch(e){report(navigator.onLine?e.message:'Cihazda kayıtlı · İnternet bekleniyor')}
  finally{syncing=false}
}
async function useCloudCopy() {
  try {
    const [row]=await request('/rest/v1/ironlog_profiles?select=program,data,revision&limit=1');
    if(!row || !confirm('Cihazdaki sürüm kurtarma kopyasında saklansın ve bulut sürümü açılsın mı?'))return;
    const old=Store.snapshot;
    localStorage.setItem(Store.slot+':recovery:'+Date.now(),old);
    backup();adopt(row);conflict=false;load();render();report('Bulut sürümü açıldı.');
  }catch(e){report(e.message)}
}
function accountPanel() {
  if(!enabled)return '';
  return '<section class="card"><h2>Hesabım</h2><p>'+esc(session.user.email)+'</p><p id="cloud-status" role="status">'+esc(statusText||'Cihazda kayıtlı')+'</p><button onclick="sync()">Eşitle</button> <button onclick="signOut()">Oturumu kapat</button>'+(conflict?'<button onclick="useCloudCopy()">Yerel yedeği al ve bulut sürümünü aç</button>':'')+
    '<h3>Antrenman arkadaşım</h3><p>Arkadaş kodun <code>'+esc(session.user.id)+'</code></p><label>Arkadaşının kodu<input id="friend-code"></label><button onclick="share(true)">Antrenmanlarımı paylaş</button> <button onclick="share(false)">Paylaşımı durdur</button><p class="small">Arkadaşın tamamlanan Full Body seanslarının hareket, set, ağırlık ve tekrarlarını görebilir.</p><button onclick="showFriends()">Paylaşılan antrenmanları göster</button><div id="friends"></div></section>';
}
async function share(add) {
  const viewer=$('friend-code').value.trim();
  if(!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(viewer)||viewer===session.user.id)return report('Geçerli bir arkadaş kodu gir.');
  try{
    await request('/rest/v1/ironlog_shares'+(add?'':'?owner=eq.'+session.user.id+'&viewer=eq.'+viewer),add?{method:'POST',headers:{Prefer:'resolution=ignore-duplicates'},body:JSON.stringify({viewer})}:{method:'DELETE'});
    report(add?'Antrenman paylaşımı açıldı.':'Paylaşım kapatıldı.');
  }catch(e){report(e.message)}
}
async function showFriends() {
  try{
    const rows=await request('/rest/v1/ironlog_workouts?owner=neq.'+session.user.id+'&order=finished.desc&limit=50');
    if(!$('friends'))return;
    $('friends').innerHTML=rows.map(r=>'<details><summary>'+esc(dateStr(r.finished))+' · Gün '+esc(r.day)+'</summary>'+r.exercises.map(e=>'<p>'+esc(byId[e.id]?.name||e.id)+' · '+e.sets.map(s=>esc(s.kg)+' kg × '+esc(s.reps)).join(', ')+'</p>').join('')+'</details>').join('')||'<p>Paylaşılan antrenman yok.</p>';
  }catch(e){report(e.message)}
}
function bootIronLog() {
  async function start() {
    if(!enabled){load();render();return}
    session=JSON.parse(localStorage.getItem(sessionKey)||'null');
    if(session){await openAccount();return}
    cloudMode='login';accountGate();
  }
  if(navigator.locks){
    navigator.locks.request('ironlog-editor',{ifAvailable:true},async lock=>{
      if(!lock){app.innerHTML='<p>IronLog başka sekmede açık. O sekmeyi kapatıp tekrar dene.</p><button onclick="location.reload()">Tekrar dene</button>';return}
      await start();await new Promise(()=>{});
    });
  }else start();
}
window.addEventListener('ironlog-saved',e=>{if(e.detail?.userEdit){report('Cihazda kayıtlı');syncSoon()}});
window.addEventListener('online',syncSoon);
window.addEventListener('focus',syncSoon);
