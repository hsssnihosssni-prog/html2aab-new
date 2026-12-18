
let rewardedAd = null;
let adsReady = false;

async function loadRewarded() {
  if (typeof admob === 'undefined') {
    throw new Error('إضافة AdMob غير محمّلة');
  }

  rewardedAd = new admob.RewardedAd({
    adUnitId: CONFIG.REWARDED_AD_ID
  });

  await rewardedAd.load();
  adsReady = true;
}

async function initAds() {
  try {
    await admob.start();
    await loadRewarded();
    console.log('AdMob ready');
  } catch (e) {
    adsReady = false;
    console.error('AdMob error:', e);
  }
}

async function watchAdToUnlock() {
  const btn = $('unlockBtn');
  btn.disabled = true;

  let gotReward = false;

  try {
    if (!adsReady || !rewardedAd) {
      await loadRewarded();
    }

    rewardedAd.on('reward', () => {
      gotReward = true;
    });

    await rewardedAd.show();

    if (gotReward) {
      Pro.activate();
      alert('✅ تم تفعيل Pro لمدة 5 ساعات');
    } else {
      alert('لم يتم استلام المكافأة. حاول مجدداً.');
    }

  } catch (e) {
    console.error('Rewarded error:', e);
    alert('تعذر عرض الإعلان: ' + (e.message || e));

  } finally {
    btn.disabled = false;
    rewardedAd = null;
    adsReady = false;
    refreshUI();
    loadRewarded().catch(console.error);
  }
}
