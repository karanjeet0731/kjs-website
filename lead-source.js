// Remembers where a visitor first came from in this browser tab (ad, link or website),
// so the contact forms can save it with the enquiry. Nothing is sent from here.
(function () {
  var KEY = 'kjsLeadSource', saved = null;
  function clip(value) { return String(value || '').slice(0, 200); }
  try { saved = JSON.parse(sessionStorage.getItem(KEY)); } catch (e) {}
  if (!saved || typeof saved !== 'object') {
    var params = new URLSearchParams(location.search), host = '';
    saved = {};
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].forEach(function (name) {
      if (params.get(name)) saved[name] = clip(params.get(name));
    });
    if (params.get('gclid')) saved.click = 'google_ads';
    else if (params.get('fbclid')) saved.click = 'meta';
    try { host = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch (e) {}
    if (host && host !== location.hostname.replace(/^www\./, '')) saved.referrer = clip(host);
    saved.landing_page = clip(location.pathname);
    try { sessionStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {}
  }
  window.kjsLeadSource = saved;
})();
