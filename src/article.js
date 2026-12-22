// Lectura de una noticia a partir de su HTML: titular, texto, autor, fecha, enlaces.
// Funciona con la página abierta (extensión) y con un documento descargado y
// leído con DOMParser (versión web), por eso recibe el documento y su dirección.
(function (root) {
  const C = (root.Contraste = root.Contraste || {});

  const ARTICLE_TYPES = /^(NewsArticle|ReportageNewsArticle|AnalysisNewsArticle|OpinionNewsArticle|BackgroundNewsArticle|ReviewNewsArticle|Article|BlogPosting|LiveBlogPosting|Report)$/;
  const SHARE_HOSTS = /(facebook\.com\/(sharer|dialog)|twitter\.com\/(intent|share)|x\.com\/intent|wa\.me|whatsapp\.com|t\.me\/share|linkedin\.com\/share|reddit\.com\/submit|pinterest\.com\/pin|mailto:|telegram\.me\/share|news\.google\.com|flipboard\.com)/i;

  // Devuelve el primer artículo del JSON-LD y, en ldTypes, los tipos de artículo vistos.
  function readJsonLd(doc, ldTypes) {
    const found = [];
    const visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(visit);
      const types = [].concat(node['@type'] || []);
      if (types.some((t) => ARTICLE_TYPES.test(String(t)))) { found.push(node); ldTypes.push(...types.map(String)); }
      if (node['@graph']) visit(node['@graph']);
      if (node.mainEntity) visit(node.mainEntity);
    };
    doc.querySelectorAll('script[type="application/ld+json"]').forEach((s) => {
      try { visit(JSON.parse(s.textContent)); } catch { /* JSON-LD mal formado: lo ignoramos */ }
    });
    return found[0] || null;
  }

  const metaOf = (doc) => (sel) => {
    const el = doc.querySelector(sel);
    return el ? (el.getAttribute('content') || '').trim() : '';
  };

  function authorFrom(doc, ld, meta) {
    if (ld && ld.author) {
      const a = [].concat(ld.author).map((x) => (typeof x === 'string' ? x : x && x.name)).filter(Boolean);
      if (a.length) return a.join(', ');
    }
    const m = meta('meta[name="author"]') || meta('meta[property="article:author"]');
    if (m && !/^https?:/.test(m)) return m;
    const el = doc.querySelector('[rel="author"], [itemprop="author"], .byline, .author, .autor, .firma, [class*="byline"], [class*="author-name"], [class*="autor"]');
    const t = el && el.textContent.replace(/\s+/g, ' ').trim();
    return t && t.length < 120 ? t : '';
  }

  function dateFrom(doc, ld, meta) {
    const raw = (ld && (ld.datePublished || ld.dateCreated)) ||
      meta('meta[property="article:published_time"]') ||
      meta('meta[name="date"]') || meta('meta[itemprop="datePublished"]') ||
      (doc.querySelector('time[datetime]') || { getAttribute: () => '' }).getAttribute('datetime');
    const ms = raw ? Date.parse(raw) : NaN;
    return isNaN(ms) ? null : ms;
  }

  function bodyContainer(doc) {
    const candidates = [...doc.querySelectorAll('[itemprop="articleBody"], article, main, [role="main"], .article-body, .article__body, .story-body, .entry-content, .post-content')];
    let best = null, bestLen = 0;
    for (const el of candidates) {
      const len = [...el.querySelectorAll('p')].reduce((n, p) => n + p.textContent.length, 0);
      if (len > bestLen) { best = el; bestLen = len; }
    }
    return best || doc.body || doc.documentElement;
  }

  /** doc: Document; pageUrl: dirección de la noticia (string). */
  C.extractArticle = function (doc, pageUrl) {
    const url = new URL(pageUrl);
    const meta = metaOf(doc);
    const ldTypes = [];
    const ld = readJsonLd(doc, ldTypes);
    const container = bodyContainer(doc);
    const paraEls = [...container.querySelectorAll('p')]
      .filter((p) => !p.closest('contraste-panel') && p.textContent.replace(/\s+/g, ' ').trim().length > 40);
    const paragraphs = paraEls.map((p) => ({
      text: p.textContent.replace(/\s+/g, ' ').trim(),
      hasLink: !!p.querySelector('a[href^="http"]')
    }));
    const text = paragraphs.map((p) => p.text).join('\n');

    let title = (ld && ld.headline) || meta('meta[property="og:title"]') ||
      ((container.querySelector('h1') || doc.querySelector('h1') || {}).textContent || '') ||
      doc.title;
    title = String(title).replace(/\s+/g, ' ').trim().replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, '');

    const host = url.hostname.replace(/^www\./, '');
    const siteRoot = host.split('.').slice(-2).join('.');
    const outbound = new Set();
    container.querySelectorAll('a[href]').forEach((a) => {
      try {
        const u = new URL(a.getAttribute('href'), url);
        if (!/^https?:$/.test(u.protocol) || SHARE_HOSTS.test(u.href)) return;
        const h = u.hostname.replace(/^www\./, '');
        if (h === host || h.endsWith('.' + siteRoot) || h === siteRoot) return;
        outbound.add(h);
      } catch { /* enlace raro */ }
    });

    const ogType = meta('meta[property="og:type"]');
    const words = text.split(/\s+/).length;
    const knownSite = C.matchDomain(host, C.ESTABLISHED) || C.matchDomain(host, C.SATIRE) || C.matchDomain(host, C.FACTCHECKERS);
    const image = meta('meta[property="og:image"]');
    const author = authorFrom(doc, ld, meta);
    const publishedAt = dateFrom(doc, ld, meta);
    // ¿Es una noticia? Lo decide detect.js con varias señales a la vez.
    const detection = C.looksLikeNews({
      hostname: host,
      pathname: url.pathname,
      ldTypes,
      ogType,
      hasPublishedTime: !!publishedAt && !!(ld || meta('meta[property="article:published_time"]') || doc.querySelector('time[datetime]')),
      hasAuthor: !!author,
      words,
      hasArticleEl: !!doc.querySelector('article h1, h1 + article, [itemprop="articleBody"]'),
      suspicious: (() => {
        const l = C.analyzeLanguage(title, text);
        return l.manipulation.length > 0 || l.sensational.length >= 2 || l.titleCaps > 0.3 || l.titleExclaims > 0;
      })(),
      hasPasswordField: !!doc.querySelector('input[type="password"]'),
      knownSite: !!knownSite
    });

    return {
      isArticle: detection.isNews,
      detection,
      knownSite: !!knownSite,
      title,
      text,
      paragraphs,
      paraEls,
      author,
      publishedAt,
      hostname: host,
      isHttps: url.protocol === 'https:',
      outboundDomains: outbound.size,
      imageUrl: image ? abs(image, url) : '',
      lang: (doc.documentElement.getAttribute('lang') || meta('meta[property="og:locale"]') || 'es').slice(0, 2).toLowerCase()
    };
  };

  function abs(href, base) {
    try { return new URL(href, base).href; } catch { return ''; }
  }

  // Verificadores según el idioma de la noticia.
  const CHECKERS = {
    es: [['Maldita.es', 'https://maldita.es/?s=%s'], ['Newtral', 'https://www.newtral.es/?s=%s'],
      ['EFE Verifica', 'https://www.google.com/search?q=%s+site%3Averifica.efe.com'], ['Chequeado', 'https://chequeado.com/?s=%s'],
      ['AFP Factual', 'https://www.google.com/search?q=%s+site%3Afactual.afp.com']],
    en: [['Snopes', 'https://www.snopes.com/search/?q=%s'], ['PolitiFact', 'https://www.politifact.com/search/?q=%s'],
      ['FactCheck.org', 'https://www.factcheck.org/search/#gsc.q=%s'], ['Full Fact', 'https://fullfact.org/search/?q=%s'],
      ['AP Fact Check', 'https://www.google.com/search?q=%s+site%3Aapnews.com%2Fhub%2Fap-fact-check']],
    pt: [['Lupa', 'https://www.google.com/search?q=%s+site%3Alupa.uol.com.br'], ['Aos Fatos', 'https://www.aosfatos.org/noticias/?q=%s'],
      ['Polígrafo', 'https://poligrafo.sapo.pt/?s=%s'], ['Comprova', 'https://www.google.com/search?q=%s+site%3Aprojetocomprova.com.br'],
      ['AFP Checamos', 'https://www.google.com/search?q=%s+site%3Achecamos.afp.com']]
  };

  // Enlaces para buscar por tu cuenta: [texto, url].
  C.searchLinks = function (q, lang, imageUrl) {
    const t = C.t;
    const enc = encodeURIComponent(q);
    const items = [
      [t('search_news'), `https://news.google.com/search?q=${enc}&hl=${lang}`],
      [t('search_factcheck'), `https://toolbox.google.com/factcheck/explorer/search/${enc};hl=${lang}`]
    ].concat((CHECKERS[lang] || CHECKERS.en).map(([n, u]) => [n, u.replace('%s', enc)]));
    if (imageUrl) items.push([t('search_photo'), `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(imageUrl)}`]);
    return items;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
