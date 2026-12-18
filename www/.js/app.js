// ===== www/js/app.js (ملف كامل - نسخة AdMob) =====
const $ = (id) => document.getElementById(id);

const CONFIG = {
  // معرّف وحدة إعلان مكافأة (Rewarded) للاختبار من Google.
  // استبدله بمعرّف وحدتك الحقيقية (يحتوي على / وليس ~) بعد نجاح الاختبار.
  REWARDED_AD_ID: 'ca-app-pub-3940256099942544/5224354917',
  PRO_HOURS: 5
};

// true  = إذا تعذر الإعلان يُفتح Pro مباشرة (للتجربة فقط)
// false = لا يُفتح Pro إلا بعد مشاهدة الإعلان فعلاً (للنشر)
const FALLBACK_UNLOCK = true;

// ---------- تخزين آمن ----------
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

// ---------- Pro ----------
const Pro = {
  KEY: 'pro_until',
  until() { return Number(lsGet(this.KEY)) || 0; },
  active() { return this.until() > Date.now(); },
  remaining() { return Math.max(0, this.until() - Date.now()); },
  activate() { lsSet(this.KEY, String(Date.now() + CONFIG.PRO_HOURS * 3600 * 1000)); }
};

function pad(n) { return String(n).padStart(2, '0'); }

function refreshUI() {
  const active = Pro.active();

  const badge = $('proBadge');
  badge.textContent = active ? 'Pro ✨' : 'النسخة المجانية';
  badge.className = 'badge ' + (active ? 'pro' : 'free');

  if (active) {
    const s = Math.floor(Pro.remaining() / 1000);
    $('timer').textContent =
      pad(Math.floor(s / 3600)) + ':' + pad(Math.floor((s % 3600) / 60)) + ':' + pad(s % 60);
  } else {
    $('timer').textContent = '--:--:--';
  }

  document.querySelectorAll('.pro-only').forEach((el) => {
    el.classList.toggle('locked', !active);
  });
  $('iconFile').disabled = !active;

  const aabOpt = $('outType').querySelector('option[value="aab"]');
  if (aabOpt) aabOpt.disabled = !active;
  if (!active && $('outType').value === 'aab') $('outType').value = 'apk';
}

// ---------- الإعلانات (AdMob) ----------
let rewardedAd = null;
let adsReady = false;
let unlockBusy = false;
let adsStarted = false;

function adsAvailable() {
  return typeof admob !== 'undefined' && !!CONFIG.REWARDED_AD_ID;
}

async function loadRewarded() {
  if (!adsAvailable()) throw new Error('إضافة AdMob غير محمّلة');
  rewardedAd = new admob.RewardedAd({ adUnitId: CONFIG.REWARDED_AD_ID });
  await rewardedAd.load();
  adsReady = true;
}

async function initAds() {
  if (adsStarted) return;
  adsStarted = true;
  try {
    if (!adsAvailable()) {
      console.warn('AdMob غير متوفر');
      return;
    }
    await admob.start();
    await loadRewarded();
  } catch (e) {
    adsReady = false;
    console.error('AdMob error:', e);
  }
}

// يعرض الإعلان وينتظر إغلاقه، ويرجع true إذا حصل المستخدم على المكافأة
async function showRewardedAndWait() {
  if (!adsReady || !rewardedAd) await loadRewarded();

  const ad = rewardedAd;
  let gotReward = false;

  const closed = new Promise((resolve) => {
    const onReward = () => { gotReward = true; };
    const onDone = () => resolve();

    // نستمع بالطريقتين لضمان التوافق بين إصدارات الإضافة
    if (typeof ad.on === 'function') {
      ad.on('reward', onReward);
      ad.on('dismiss', onDone);
      ad.on('showfail', onDone);
    }
    document.addEventListener('admob.ad.reward', onReward, { once: true });
    document.addEventListener('admob.ad.dismiss', onDone, { once: true });

    // حماية: لا ننتظر أكثر من 3 دقائق
    setTimeout(onDone, 180000);
  });

  await ad.show();
  await closed;
  return gotReward;
}

async function watchAdToUnlock() {
  if (unlockBusy) return;
  unlockBusy = true;

  const btn = $('unlockBtn');
  btn.disabled = true;

  try {
    let unlocked = false;

    try {
      unlocked = await showRewardedAndWait();
      if (!unlocked) alert('لم يتم استلام المكافأة. شاهد الإعلان كاملاً ثم حاول مجدداً.');
    } catch (e) {
      console.error('Rewarded error:', e);
      if (FALLBACK_UNLOCK) {
        unlocked = true;
      } else {
        alert('تعذر عرض الإعلان: ' + (e.message || e));
      }
    }

    if (unlocked) {
      Pro.activate();
      alert('✅ تم تفعيل Pro لمدة ' + CONFIG.PRO_HOURS + ' ساعات');
    }
  } finally {
    unlockBusy = false;
    btn.disabled = false;
    rewardedAd = null;
    adsReady = false;
    refreshUI();
    if (adsAvailable()) loadRewarded().catch(console.error);
  }
}

// ---------- إعدادات الخادم ----------
function saveServer() {
  lsSet('server_url', $('serverUrl').value.trim());
  alert('تم حفظ رابط الخادم');
}

// ---------- البناء ----------
function setProgress(pct, text) {
  $('progressBox').classList.remove('hidden');
  $('barFill').style.width = pct + '%';
  $('statusText').textContent = text || '';
}

async function startBuild() {
  const name = $('appName').value.trim();
  const pkg = $('pkgName').value.trim();
  const version = $('version').value.trim() || '1.0.0';
  const zip = $('zipFile').files[0];
  const outType = $('outType').value;
  const icon = $('iconFile').files[0];
  const server = (lsGet('server_url') || '').replace(/\/$/, '');

  if (!name) return alert('أدخل اسم التطبيق');
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/i.test(pkg)) {
    return alert('اسم الحزمة غير صحيح. مثال: com.example.myapp');
  }
  if (!zip) return alert('اختر ملف ZIP للمشروع');
  if (outType === 'aab' && !Pro.active()) return alert('AAB متاح في Pro فقط');
  if (!server) return alert('أدخل رابط الخادم في قسم إعدادات الخادم واضغط حفظ');

  const btn = $('buildBtn');
  btn.disabled = true;
  $('downloadLink').classList.add('hidden');

  try {
    setProgress(15, 'جاري رفع المشروع...');

    const fd = new FormData();
    fd.append('appName', name);
    fd.append('package', pkg);
    fd.append('version', version);
    fd.append('type', outType);
    fd.append('pro', Pro.active() ? '1' : '0');
    fd.append('project', zip);
    if (icon && Pro.active()) fd.append('icon', icon);

    // ملاحظة: عدّل المسار '/build' إذا كان خادمك يستخدم مساراً مختلفاً
    const res = await fetch(server + '/build', { method: 'POST', body: fd });
    setProgress(70, 'جاري البناء...');

    if (!res.ok) throw new Error('رد الخادم: ' + res.status);

    const blob = await res.blob();
    const link = $('downloadLink');
    link.href = URL.createObjectURL(blob);
    link.download = name.replace(/\s+/g, '_') + '.' + outType;
    link.classList.remove('hidden');
    setProgress(100, '✅ تم البناء بنجاح');
  } catch (e) {
    console.error(e);
    setProgress(0, '❌ فشل البناء: ' + (e.message || e));
  } finally {
    btn.disabled = false;
  }
}

// ---------- التشغيل ----------
function init() {
  if (init.done) return;
  init.done = true;

  $('unlockBtn').addEventListener('click', watchAdToUnlock);
  $('buildBtn').addEventListener('click', startBuild);
  $('saveServer').addEventListener('click', saveServer);
  $('serverUrl').value = lsGet('server_url') || '';

  refreshUI();
  setInterval(refreshUI, 1000);
}

document.addEventListener('DOMContentLoaded', init);
document.addEventListener('deviceready', () => { init(); initAds(); });
