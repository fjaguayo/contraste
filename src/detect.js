// Contraste: decide si una página es una noticia antes de mostrar nada.
// Funciones puras, sin DOM, para poder probarlas con node.
(function (root) {
  const C = root.Contraste = root.Contraste || {};

  // Tipos de schema.org que solo usan las noticias.
  const NEWS_TYPES = /^(NewsArticle|ReportageNewsArticle|AnalysisNewsArticle|OpinionNewsArticle|BackgroundNewsArticle|ReviewNewsArticle|LiveBlogPosting)$/;

  // Redes, herramientas de trabajo, correo, tiendas, buscadores: nunca son una noticia.
  C.NOT_NEWS = [
    'google.com', 'youtube.com', 'facebook.com', 'instagram.com', 'x.com', 'twitter.com', 'tiktok.com',
    'linkedin.com', 'reddit.com', 'whatsapp.com', 'telegram.org', 'pinterest.com', 'twitch.tv',
    'github.com', 'gitlab.com', 'bitbucket.org', 'stackoverflow.com', 'stackexchange.com',
    'atlassian.net', 'atlassian.com', 'notion.so', 'notion.site', 'slack.com', 'trello.com', 'asana.com',
    'monday.com', 'clickup.com', 'figma.com', 'canva.com', 'miro.com', 'airtable.com', 'zoom.us',
    'microsoft.com', 'office.com', 'live.com', 'outlook.com', 'sharepoint.com', 'microsoftonline.com',
    'salesforce.com', 'force.com', 'hubspot.com', 'zendesk.com', 'freshdesk.com', 'workday.com',
    'sap.com', 'oracle.com', 'servicenow.com', 'bamboohr.com', 'odoo.com', 'holded.com',
    'amazon.com', 'amazon.es', 'aliexpress.com', 'ebay.com', 'wallapop.com',
    'wikipedia.org', 'wikimedia.org', 'bing.com', 'duckduckgo.com', 'yahoo.com', 'chatgpt.com', 'openai.com', 'claude.ai',
    'icloud.com', 'dropbox.com', 'box.com', 'wetransfer.com', 'paypal.com', 'stripe.com'
  ];

  const INTERNAL_TLD = /\.(local|localhost|lan|internal|intranet|corp|home|test|example|invalid)$/i;
  const APP_SUBDOMAIN = /^(intranet|extranet|portal|sso|login|auth|admin|app|apps|dashboard|panel|mail|webmail|correo|erp|crm|hr|rrhh|vpn|jira|confluence|wiki|docs|drive|calendar|meet|teams|my|mi|cuenta|account|accounts|campus|aula|moodle)\./i;

  // Señales de la página: lo que el script de contenido sabe leer del DOM.
  //   hostname, pathname, ldTypes (array), ogType, hasPublishedTime, hasAuthor,
  //   words, hasArticleEl (un <article> con el titular dentro), hasPasswordField, knownSite,
  //   suspicious (el texto usa fórmulas de bulo o tono sensacionalista)
  // Devuelve { isNews, score, reason } para poder explicar la decisión en las pruebas.
  C.looksLikeNews = function (s) {
    const host = String(s.hostname || '').toLowerCase().replace(/^www\./, '');
    const no = (reason) => ({ isNews: false, score: 0, reason });

    if (!host || host === 'localhost' || /^[\d.]+$/.test(host) || host.includes(':') || !host.includes('.')) return no('host-interno');
    if (INTERNAL_TLD.test(host)) return no('host-interno');
    // Un medio conocido se analiza aunque tenga subdominio raro (p. ej. "app.medio.com" no).
    if (!s.knownSite) {
      if (C.matchDomain(host, C.NOT_NEWS)) return no('no-es-medio');
      if (APP_SUBDOMAIN.test(host)) return no('aplicacion');
    }
    if (!s.pathname || s.pathname === '/' || s.pathname.length < 2) return no('portada');
    if (s.hasPasswordField) return no('formulario-acceso');
    if ((s.words || 0) < 80) return no('poco-texto');

    const types = (s.ldTypes || []).map(String);
    let score = 0;
    if (types.some((t) => NEWS_TYPES.test(t))) score += 3;
    else if (types.some((t) => /^(Article|BlogPosting|Report)$/.test(t))) score += 1;
    if (s.knownSite) score += 3;
    if (s.ogType === 'article') score += 1;
    if (s.hasPublishedTime) score += 1;
    if (s.hasAuthor) score += 1;
    if (s.hasArticleEl) score += 1;
    // Los bulos suelen venir de webs sin metadatos: si el texto ya suena a bulo, mejor analizarlo.
    if (s.suspicious) score += 2;

    const isNews = score >= 4;
    return { isNews, score, reason: isNews ? 'noticia' : 'pocas-senales' };
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
