// Each space is written in one operation, including two-profile restores.
const Store = {
  space: 'device',
  snapshot: null,
  blocked: false,
  get slot() { return 'ironlog-v2:' + this.space },
  read() {
    this.snapshot = localStorage.getItem(this.slot);
    const data = this.snapshot === null ? {} : JSON.parse(this.snapshot);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('storage');
    return data;
  },
  legacy(p) {
    return localStorage.getItem(p === 'ece' ? 'ironlog-ece-v1' : 'ironlog-v1');
  },
  profile(p, data) {
    const old = this.space === 'device' && this.legacy(p);
    return data[p] ?? (old ? JSON.parse(old) : null);
  },
  write(updates) {
    if (this.blocked || localStorage.getItem(this.slot) !== this.snapshot) throw Error('conflict');
    const userEdit = this.space !== 'device' && !('_dirty' in updates);
    const next = JSON.stringify({...JSON.parse(this.snapshot || '{}'), ...updates,...(userEdit?{_dirty:true}:{})});
    localStorage.setItem(this.slot, next);
    this.snapshot = next;
    window.dispatchEvent(new CustomEvent('ironlog-saved',{detail:{userEdit}}));
  }
};
function load() {
  Store.blocked = false;
  S = fresh();
  if (profile === 'ece') Object.assign(S,{goal:null,start:null,calories:null,protein:null});
  try {
    const data = Store.profile(profile, Store.read());
    if (data) S = normalizeBackup(data, profile);
  } catch {
    Store.blocked = true;
  }
  PLAN = S.plan || JSON.parse(JSON.stringify(profile === 'ece' ? ECE_PLAN : ALP_PLAN));
  S.plan = PLAN;
}
function save() {
  try { Store.write({[profile]:S}); return true }
  catch {
    load();
    alert('Kayıt tamamlanamadı. Depolama alanını veya başka sekmede yapılan değişikliği kontrol et.');
    day=0;page='home';render();
    return false;
  }
}
function recoverRaw() {
  download('ironlog-kurtarma.json', JSON.stringify({store:localStorage.getItem(Store.slot),
    profile:profile, legacy:Store.space === 'device' ? Store.legacy(profile) : null}), 'application/json');
}
function summaryOf(d, end) {
  if (!Number.isFinite(d.firstSetAt)) return {};
  const elapsed = Math.max(0,end-d.firstSetAt);
  const kg = S.body.at(-1)?.kg ?? S.start;
  return {elapsed, kcal:kg > 0 ? Math.round(3.5 * 3.5 * kg / 200 * elapsed / 60000) : null};
}
function clockText(ms) {
  const seconds = Math.floor(ms/1000);
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function clockHtml() {
  return '<aside id="session-clock" aria-label="Antrenman süresi">00:00:00</aside>';
}
function updateSessionClock() {
  const clock = $('session-clock');
  if (!clock) return;
  const data = page === 'mu' ? S.mu?.drafts?.[S.mu.week+'-'+muDay] : S.drafts[PLAN[day][0]];
  clock.textContent = clockText(data?.firstSetAt == null ? 0 : Math.max(0,Date.now()-data.firstSetAt));
}
function resultHtml(record) {
  if (!Number.isFinite(record.elapsed)) return '';
  return '<p><b>'+clockText(record.elapsed)+'</b> · '+(record.kcal == null ? 'Kalori tahmini için kilo bilgisi gerekli' : 'Yaklaşık '+record.kcal+' kcal')+'</p><small>Dinlenmeler dahil toplam süre · Ortalama direnç antrenmanı tahmini (3,5 MET)</small>';
}
function startOnInput(d,value) {
  if (d.firstSetAt == null && value !== '' && Number.isFinite(+value)) d.firstSetAt=Date.now();
}
function saveAge() {
  const raw = $('age').value;
  if (raw && (!Number.isInteger(+raw) || +raw < 1 || +raw > 120)) return alert('1–120 arasında bir yaş gir.');
  S.age = raw ? +raw : null;
  if (save()) render();
}
function validateExtra(y) {
  const array=Array.isArray, obj=v=>v && typeof v==='object' && !array(v);
  const num=v=>typeof v==='number' && Number.isFinite(v);
  const inRange=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
  const cell=v=>v==='' || ((typeof v==='string'||num(v)) && Number.isFinite(+v));
  const stamp=d=>d.firstSetAt==null || num(d.firstSetAt);
  const m=y.mu;
  if (!obj(y.drafts) || !obj(m) || !inRange(m.week,1,8) || !array(m.records) || !obj(m.drafts) ||
      !array(m.tests) || !array(m.checks) || !m.checks.every(v=>v===null||typeof v==='boolean') ||
      !m.tests.every(t=>obj(t)&&num(t.date)&&array(t.values)&&t.values.length===4&&t.values.every(v=>v===null||inRange(v,0,100))) ||
      !m.records.every(r=>obj(r)&&num(r.date)&&inRange(r.week,1,8)&&inRange(r.day,0,1)&&array(r.rows)&&r.rows.every(x=>obj(x)&&array(x.values)&&x.values.every(v=>inRange(v,0,100)))) ||
      !Object.values(m.drafts).every(d=>obj(d)&&stamp(d)&&obj(d.rows)&&Object.values(d.rows).every(a=>array(a)&&a.every(v=>v===null||cell(v)))) ||
      !Object.values(y.drafts).every(d=>obj(d)&&stamp(d)&&inRange(d.week,1,12)&&obj(d.rows)&&Object.values(d.rows).every(a=>array(a)&&a.every(r=>obj(r)&&cell(r.kg)&&cell(r.reps)))) ||
      !y.history.every(h=>num(h.date)&&inRange(h.week,1,12)) || !y.body.every(b=>num(b.date)) ||
      ![y.goal,y.start,y.calories,y.protein].every(v=>v==null||num(v)) || (y.age!=null&&!inRange(y.age,1,120))) throw Error('Geçersiz profil');
  return y;
}
