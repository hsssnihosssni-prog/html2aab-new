// ===== استبدل به الجزء القديم الخاص بالإعلانات في app.js =====
// true = إذا لم يعمل الإعلان (أو لم تُضف AdMob) يُفعَّل Pro على أي حال
const FALLBACK_UNLOCK = true;

let rewardedAd = null;
let adsReady = false;
let unlockBusy = false;

function adsAvailable() {
  return typeof admob !== 'undefined' &&
         typeof CONFIG !== 'undefined' &&
         CONFIG.REWARDED_AD_ID;
}

async function loadRewarded() {
  if (!adsAvailable()) throw new Error('إضافة AdMob غير محمّلة');
  rewardedAd = new admob.RewardedAd({ adUnitId: CONFIG.REWARDED_AD_ID });
  await rewardedAd.load();
  adsReady = true;
}

async function initAds() {
  try {
    if (!adsAvailable()) {
      console.warn('AdMob غير متوفر');
      return;
    }
    await admob.start();
    await loadRewarded();
    console.log('AdMob ready');
  } catch (e) {
    adsReady = false;
    console.error('AdMob error:', e);
  }
}

// يعرض الإعلان وينتظر حتى يغلقه المستخدم، ثم يرجع true إذا حصل على المكافأة
async function showRewardedAndWait() {
  if (!adsReady || !rewardedAd) await loadRewarded();

  const ad = rewardedAd;
  let gotReward = false;

  const closed = new Promise((resolve) => {
    ad.on('reward', () => { gotReward = true; });
    ad.on('dismiss', () => resolve());
    ad.on('showfail', () => resolve());
  });

  await ad.show();
  await closed;
  return gotReward;
}

async function watchAdToUnlock() {
  if (unlockBusy) return;
  unlockBusy = true;

  const btn = $('unlockBtn');
  if (btn) btn.disabled = true;

  try {
    let unlocked = false;

    try {
      unlocked = await showRewardedAndWait();
      if (!unlocked) alert('لم يتم استلام المكافأة. حاول مجدداً.');
    } catch (e) {
      console.error('Rewarded error:', e);
      if (FALLBACK_UNLOCK) {
        unlocked = true; // الإعلان غير متاح: افتح Pro مباشرة
      } else {
        alert('تعذر عرض الإعلان: ' + (e.message || e));
      }
    }

    if (unlocked) {
      Pro.activate();
      alert('✅ تم تفعيل Pro لمدة 5 ساعات');
    }
  } finally {
    unlockBusy = false;
    if (btn) btn.disabled = false;
    rewardedAd = null;
    adsReady = false;
    if (typeof refreshUI === 'function') refreshUI();
    if (adsAvailable()) loadRewarded().catch(console.error);
  }
}

// ربط الزر بشكل مضمون (لا يضر إن كان مربوطاً في HTML بسبب حارس unlockBusy)
function bindUnlock() {
  const btn = $('unlockBtn');
  if (btn && !btn.dataset.bound) {
    btn.dataset.bound = '1';
    btn.addEventListener('click', watchAdToUnlock);
  }
}

document.addEventListener('DOMContentLoaded', bindUnlock);
document.addEventListener('deviceready', () => { bindUnlock(); initAds(); });
