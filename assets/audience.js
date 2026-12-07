(() => {
  const preferenceKey = 'upstyle_audience_consent_v1';
  const endpoint = 'https://soft-tree-927f.stephane-0f5.workers.dev/page-view';
  const preferenceButton = document.getElementById('audiencePreference');
  let optedOut = false;
  let lastPath;
  try {
    optedOut = localStorage.getItem(preferenceKey) === 'refused';
  } catch {
    // Mesure possible si le navigateur n’autorise pas le stockage local.
  }

  function trackPageView() {
    if (optedOut || navigator.globalPrivacyControl === true) return;
    const pathname = location.pathname;
    const path = pathname === '/produit.html' ? '/produit/' : pathname.replace(/\/?$/, '/');
    if (!/^\/(?:[a-z0-9_-]+\/)*$/i.test(path) || path === lastPath) return;
    lastPath = path;
    fetch(endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({path}),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      keepalive: true
    }).then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
    }).catch(error => {
      if (lastPath === path) lastPath = undefined;
      console.warn('Statistiques Upstyle : page vue non confirmée', error);
    });
  }

  if (preferenceButton) {
    preferenceButton.disabled = navigator.globalPrivacyControl === true;
    const updateLabel = () => {
      preferenceButton.textContent = navigator.globalPrivacyControl === true
        ? 'Mesure désactivée par votre navigateur'
        : optedOut ? 'Réactiver la mesure d’audience' : 'Désactiver la mesure d’audience';
    };
    updateLabel();
    preferenceButton.addEventListener('click', () => {
      optedOut = !optedOut;
      try {
        if (optedOut) localStorage.setItem(preferenceKey, 'refused');
        else localStorage.removeItem(preferenceKey);
      } catch {
        // La préférence vaut au moins pour la page en cours.
      }
      lastPath = undefined;
      updateLabel();
      trackPageView();
    });
  }

  for (const method of ['pushState', 'replaceState']) {
    const navigate = history[method];
    history[method] = function (...args) {
      const result = navigate.apply(this, args);
      queueMicrotask(trackPageView);
      return result;
    };
  }
  window.addEventListener('popstate', () => queueMicrotask(trackPageView));
  trackPageView();
})();
