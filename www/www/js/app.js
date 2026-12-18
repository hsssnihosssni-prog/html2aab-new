const CONFIG = {
  REWARDED_AD_ID: 'ca-app-pub-3940256099942544/5224354917',
  PRO_DURATION_MS: 5 * 60 * 60 * 1000,
  STORAGE_KEY: 'pro_expiry',
  DEFAULT_SERVER: 'http://10.0.2.2:3000'
};
const $ = id => document.getElementById(id);

const Pro = {
  getExpiry() {
    try { return parseInt(localStorage.getItem(CONFIG.STORAGE_KEY) || '0', 10); }
    catch (e) { return 0; }
  },
  isActive() { return Date.now() < this.getExpiry(); },
  activate() {
    localStorage.setItem(CONFIG.STORAGE_KEY, String(Date.now() + CONFIG.PRO_DURATION_MS));
  },
  remaining() { return Math.max(0, this.getExpiry() - Date.now()); }
};

function fmt(ms) {
  const s = Math.floor(ms / 1000);
  const h = String(Math.floor(s / 3600)).padStart(2, '0');
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const sec = String(s % 60).padStart(2, '0');
  return h + ':' + m + ':' + sec;
}

function refreshUI() {
  const active = Pro.isActive();
  const badge = $('proBadge');
  badge.textContent = active ? '⭐ Pro مفعّل' : 'النسخة المجانية';
  badge.className = 'badge ' + (active ? 'pro' : 'free');
  $('timer').textContent = active ? fmt(Pro.remaining()) : '--:--:--';
  $('unlockBtn').textContent = active ? '🔄 تمديد Pro (شاهد إعلاناً)' : '🎬 شاهد إعلاناً لفتح Pro';
  document.querySelectorAll('.pro-only').forEach(el => el.classList.toggle('locked', !active));
  if (!active && $('outType').value === 'aab') $('outType').value = 'apk';
}

let rewardedAd = null;

async function loadRewarded() {
  if (typeof admob === 'undefined') throw new Error('إضافة AdMob غير محمّلة');
  rewardedAd = new admob.RewardedAd({ adUnitId: CONFIG.REWARDED_AD_ID });
  await rewardedAd.load();
}

async function initAds() {
  try {
    await admob.start();
    await loadRewarded();
  } catch (e) {
    console.error('AdMob init error', e);
  }
}

async function watchAdToUnlock() {
  const btn = $('unlockBtn');
  btn.disabled = true;
  let gotReward = false;
  const onReward = () => { gotReward = true; };
  document.addEventListener('admob.ad.reward', onReward);
  try {
    if (!rewardedAd) await loadRewarded();
    const dismissed = new Promise(resolve => {
      const h = () => { document.removeEventListener('admob.ad.dismiss', h); resolve(); };
      document.addEventListener('admob.ad.dismiss', h);
    });
    await rewardedAd.show();
    await dismissed;
    if (gotReward) {
      Pro.activate();
      alert('✅ تم تفعيل Pro لمدة 5 ساعات');
    } else {
      alert('يجب مشاهدة الإعلان كاملاً للحصول على Pro');
    }
  } catch (e) {
    alert('تعذّر عرض الإعلان: ' + (e && e.message ? e.message : e));
  } finally {
    document.removeEventListener('admob.ad.reward', onReward);
    btn.disabled = false;
    rewardedAd = null;
    loadRewarded().catch(() => {});
    refreshUI();
  }
}

function setProgress(p, text) {
  $('progressBox').classList.remove('hidden');
  $('barFill').style.width = p + '%';
  $('statusText').textContent = text;
}

function validate() {
  const name = $('appName').value.trim();
  const pkg = $('pkgName').value.trim();
  const zip = $('zipFile').files[0];
  if (!name) return 'أدخل اسم التطبيق';
  if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(pkg)) return 'اسم الحزمة غير صالح (مثال: com.example.app)';
  if (!zip) return 'اختر ملف ZIP للمشروع';
  if ($('outType').value === 'aab' && !Pro.isActive()) return 'إخراج AAB يتطلب Pro. شاهد إعلاناً أولاً.';
  return null;
}

function build() {
  const err = validate();
  if (err) return alert(err);
  const server = ($('serverUrl').value.trim() || CONFIG.DEFAULT_SERVER).replace(/\/$/, '');
  const fd = new FormData();
  fd.append('appName', $('appName').value.trim());
  fd.append('pkg', $('pkgName').value.trim());
  fd.append('version', $('version').value.trim() || '1.0.0');
  fd.append('type', $('outType').value);
  fd.append('pro', Pro.isActive() ? '1' : '0');
  fd.append('proExpiry', String(Pro.getExpiry()));
  fd.append('project', $('zipFile').files[0]);
  if (Pro.isActive() && $('iconFile').files[0]) fd.append('icon', $('iconFile').files[0]);

  $('downloadLink').classList.add('hidden');
  $('buildBtn').disabled = true;
  setProgress(5, 'جاري رفع الملفات...');

  const xhr = new XMLHttpRequest();
  xhr.open('POST', server + '/build');
  xhr.responseType = 'blob';
  xhr.upload.onprogress = e => {
    if (e.lengthComputable) setProgress(5 + (e.loaded / e.total) * 35, 'جاري الرفع...');
  };
  xhr.upload.onload = () => setProgress(45, 'جاري بناء التطبيق (قد يستغرق دقائق)...');
  let fake = 45;
  const tick = setInterval(() => { if (fake < 92) setProgress(fake += 1, 'جاري البناء...'); }, 3000);

  xhr.onload = () => {
    clearInterval(tick);
    $('buildBtn').disabled = false;
    if (xhr.status === 200) {
      const a = $('downloadLink');
      a.href = URL.createObjectURL(xhr.response);
      a.download = ($('appName').value.trim() || 'app') + '.' + $('outType').value;
      a.classList.remove('hidden');
      setProgress(100, '✅ تم البناء بنجاح');
    } else {
      const reader = new FileReader();
      reader.onload = () => setProgress(0, '❌ فشل البناء: ' + reader.result);
      reader.readAsText(xhr.response);
    }
  };
  xhr.onerror = () => {
    clearInterval(tick);
    $('buildBtn').disabled = false;
    setProgress(0, '❌ تعذّر الاتصال بالخادم');
  };
  xhr.send(fd);
}

/* الواجهة تعمل فوراً */
document.addEventListener('DOMContentLoaded', () => {
  try { $('serverUrl').value = localStorage.getItem('server') || ''; } catch (e) {}
  $('unlockBtn').addEventListener('click', watchAdToUnlock);
  $('buildBtn').addEventListener('click', build);
  $('saveServer').addEventListener('click', () => {
    try { localStorage.setItem('server', $('serverUrl').value.trim()); } catch (e) {}
    alert('تم الحفظ');
  });
  refreshUI();
  setInterval(refreshUI, 1000);
});

/* الإعلانات بعد جاهزية Cordova */
document.addEventListener('deviceready', initAds, false);
