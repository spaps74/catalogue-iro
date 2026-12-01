(() => {
  const preferenceKey = 'upstyle_audience_consent_v1';
  const visitorKey = 'upstyle_visitor_id_v1';
  const endpoint = 'https://soft-tree-927f.stephane-0f5.workers.dev/track-visit';
  let preference;
  let sent = false;

  try {
    preference = localStorage.getItem(preferenceKey);
  } catch {
    return;
  }

  const panel = document.createElement('section');
  panel.setAttribute('aria-label', 'Mesure d’audience');
  panel.style.cssText = 'position:fixed;left:1rem;right:1rem;bottom:1rem;margin:auto;max-width:38rem;padding:1rem;background:#fff;color:#171717;border:1px solid #ccc;border-radius:12px;box-shadow:0 4px 24px #0003;z-index:10000;';
  panel.innerHTML = '<strong>Statistiques de visites</strong><p>Upstyle mesure la fréquentation du site avec votre accord. <a href="/informations/confidentialite/">Politique de confidentialité</a></p><button type="button" value="refused">Refuser</button> <button type="button" value="accepted">Accepter</button>';
  panel.hidden = preference === 'accepted' || preference === 'refused';
  document.body.append(panel);

  const settings = document.createElement('button');
  settings.type = 'button';
  settings.textContent = 'Préférences de mesure d’audience';
  settings.addEventListener('click', () => {
    panel.hidden = false;
    panel.querySelector('button').focus();
  });
  (document.querySelector('footer.upstyle-legal') || document.body).append(settings);

  function trackVisit() {
    if (preference !== 'accepted' || sent) return;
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
    sent = true;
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
    }).then(response => {
      if (!response.ok) throw new Error('HTTP ' + response.status);
    }).catch(error => {
      sent = false;
      console.warn('Statistiques Upstyle : envoi de la visite impossible', error);
    });
  }

  panel.querySelectorAll('button').forEach(button => {
    button.addEventListener('click', () => {
      preference = button.value;
      localStorage.setItem(preferenceKey, preference);
      if (preference === 'refused') localStorage.removeItem(visitorKey);
      panel.hidden = true;
      settings.focus();
      trackVisit();
    });
  });

  trackVisit();
})();
