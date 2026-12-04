(() => {
  const preferenceKey = 'upstyle_audience_consent_v1';
  const visitorKey = 'upstyle_visitor_id_v1';
  const endpoint = 'https://soft-tree-927f.stephane-0f5.workers.dev/track-visit';
  let preference;
  let lastTrackedPath;

  try {
    preference = localStorage.getItem(preferenceKey);
  } catch {
    return;
  }

  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Mesure d’audience');
  panel.style.cssText = 'margin:1rem auto;max-width:38rem;padding:1rem;background:#fff;color:#171717;border:1px solid #ccc;border-radius:12px;';
  panel.innerHTML = '<strong>Statistiques de visites</strong><p>Upstyle mesure la fréquentation du site avec votre accord. <a href="/informations/confidentialite/">Politique de confidentialité</a></p><button type="button" value="refused">Refuser</button> <button type="button" value="accepted">Accepter</button>';
  panel.hidden = preference === 'accepted' || preference === 'refused';
  const footer = document.querySelector('footer.upstyle-legal') || document.body;
  footer.append(panel);

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.textContent = 'Préférences de mesure d’audience';
  settings.addEventListener('click', () => {
    panel.hidden = false;
    panel.querySelector('button').focus();
  });
  footer.append(settings);

  function trackVisit() {
    if (preference !== 'accepted') return;
    let visitorId;
    try {
      visitorId = localStorage.getItem(visitorKey) || crypto.randomUUID();
      localStorage.setItem(visitorKey, visitorId);
    } catch {
      return;
    }

    const productId = location.pathname === '/produit.html'
      ? new URLSearchParams(location.search).get('id') : null;
    const path = location.pathname + (productId ? '?id=' + encodeURIComponent(productId) : '');
    if (path === lastTrackedPath) return;
    lastTrackedPath = path;
    fetch(endpoint, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        visitorId,
        path,
        pageTitle: document.title || 'Upstyle Destock',
        referrer: document.referrer ? new URL(document.referrer).origin : ''
      }),
      keepalive: true
    }).then(async response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
      if (!(await response.json()).ok) throw new Error('Visite non enregistrée');
    }).catch(error => {
      if (lastTrackedPath === path) lastTrackedPath = undefined;
      console.warn('Statistiques Upstyle : envoi de la visite impossible', error);
    });
  }

  panel.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => {
      preference = button.value;
      localStorage.setItem(preferenceKey, preference);
      if (preference === 'refused') {
        localStorage.removeItem(visitorKey);
        lastTrackedPath = undefined;
      }
      panel.hidden = true;
      settings.focus();
      trackVisit();
    });
  });

  // Les rayons et les fiches du catalogue changent d’URL sans recharger la page.
  for (const method of ['pushState', 'replaceState']) {
    const navigate = history[method];
    history[method] = function (...args) {
      const result = navigate.apply(this, args);
      queueMicrotask(trackVisit);
      return result;
    };
  }
  window.addEventListener('popstate', () => queueMicrotask(trackVisit));
  trackVisit();
})();
