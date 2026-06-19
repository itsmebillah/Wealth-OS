(function(){
  const INSTALL_PROMPT_KEY = 'wealthos_pwa_install_prompt_dismissed_until';
  const INSTALLED_KEY = 'wealthos_pwa_installed';
  const DISMISS_DELAY_MS = 7 * 24 * 60 * 60 * 1000;

  let deferredInstallPrompt = null;

  function isStandalone(){
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
      || window.navigator.standalone === true;
  }

  function isInstalled(){
    return localStorage.getItem(INSTALLED_KEY) === 'true' || isStandalone();
  }

  function dismissedUntil(){
    return Number(localStorage.getItem(INSTALL_PROMPT_KEY) || 0);
  }

  function shouldShowInstallPrompt(){
    return Boolean(deferredInstallPrompt)
      && !isInstalled()
      && Date.now() >= dismissedUntil();
  }

  function installBanner(){
    return document.getElementById('pwa-install-banner');
  }

  function showInstallBanner(){
    const banner = installBanner();
    if(!banner || !shouldShowInstallPrompt()) return;
    banner.hidden = false;
    requestAnimationFrame(() => banner.classList.add('show'));
  }

  function hideInstallBanner(){
    const banner = installBanner();
    if(!banner) return;
    banner.classList.remove('show');
    window.setTimeout(() => {
      if(!banner.classList.contains('show')) banner.hidden = true;
    }, 240);
  }

  function markInstalled(){
    localStorage.setItem(INSTALLED_KEY, 'true');
    localStorage.removeItem(INSTALL_PROMPT_KEY);
  }

  async function triggerInstall(){
    if(!deferredInstallPrompt) {
      hideInstallBanner();
      return;
    }

    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    hideInstallBanner();

    promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if(choice && choice.outcome === 'accepted') {
      markInstalled();
    }
  }

  function dismissInstall(){
    localStorage.setItem(INSTALL_PROMPT_KEY, String(Date.now() + DISMISS_DELAY_MS));
    hideInstallBanner();
  }

  function registerServiceWorker(){
    if(!('serviceWorker' in navigator)) return;
    if(!/^https?:$/.test(window.location.protocol)) return;
    navigator.serviceWorker.register('sw.js')
      .then(registration => registration.update())
      .catch(() => {});
  }

  function bindInstallControls(){
    const installButton = document.getElementById('pwa-install-btn');
    const dismissButton = document.getElementById('pwa-dismiss-btn');
    if(installButton) installButton.addEventListener('click', triggerInstall);
    if(dismissButton) dismissButton.addEventListener('click', dismissInstall);
  }

  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    window.setTimeout(showInstallBanner, 600);
  });

  window.addEventListener('appinstalled', () => {
    markInstalled();
    deferredInstallPrompt = null;
    hideInstallBanner();
  });

  document.addEventListener('DOMContentLoaded', () => {
    if(isStandalone()) markInstalled();
    bindInstallControls();
    registerServiceWorker();
  });
})();
