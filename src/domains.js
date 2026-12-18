// Listas de dominios que usa Contraste para valorar la fuente.
// Son deliberadamente cortas y conservadoras. Cualquiera puede ampliarlas
// desde la página de opciones (lista personal) o proponiendo cambios aquí.
(function (root) {
  const C = (root.Contraste = root.Contraste || {});

  // Medios y agencias con redacción identificable, línea editorial pública
  // y política de correcciones. No significa "siempre aciertan": significa
  // que responden de lo que publican.
  C.ESTABLISHED = [
    // Agencias
    'efe.com', 'europapress.es', 'reuters.com', 'apnews.com', 'afp.com',
    'ansa.it', 'dpa.com', 'servimedia.es',
    // Servicios públicos
    'rtve.es', 'bbc.com', 'bbc.co.uk', 'dw.com', 'france24.com', 'npr.org',
    'pbs.org', 'rfi.fr', 'euronews.com', 'ccma.cat', 'eitb.eus', 'telemadrid.es',
    'canalsur.es', 'apuntmedia.es', 'crtvg.es', 'rtpa.es',
    // España
    'elpais.com', 'elmundo.es', 'abc.es', 'lavanguardia.com', 'elconfidencial.com',
    'eldiario.es', '20minutos.es', 'elperiodico.com', 'larazon.es', 'cadenaser.com',
    'cope.es', 'ondacero.es', 'antena3.com', 'lasexta.com', 'telecinco.es',
    'expansion.com', 'cincodias.elpais.com', 'eleconomista.es', 'publico.es',
    'infolibre.es', 'elespanol.com', 'heraldo.es', 'lavozdegalicia.es',
    'elcorreo.com', 'diariovasco.com', 'ara.cat', 'naciodigital.cat',
    'levante-emv.com', 'lasprovincias.es', 'diariodesevilla.es', 'farodevigo.es',
    'lne.es', 'diariodenavarra.es', 'laverdad.es', 'ideal.es', 'sur.es',
    'elnortedecastilla.es', 'canarias7.es', 'eldia.es', 'diariodemallorca.es',
    // Latinoamérica
    'clarin.com', 'lanacion.com.ar', 'infobae.com', 'pagina12.com.ar',
    'eltiempo.com', 'elespectador.com', 'semana.com', 'elcomercio.pe',
    'larepublica.pe', 'eluniversal.com.mx', 'milenio.com', 'excelsior.com.mx',
    'jornada.com.mx', 'proceso.com.mx', 'animalpolitico.com', 'emol.com',
    'latercera.com', 'biobiochile.cl', 'elobservador.com.uy', 'elpais.com.uy',
    'eluniverso.com', 'elcomercio.com', 'prensa.com', 'nacion.com',
    'elnuevodia.com', 'eldeber.com.bo', 'abc.com.py', 'efectococuyo.com',
    'elfaro.net', 'laprensa.hn', 'prensalibre.com', 'listindiario.com',
    // Internacional
    'nytimes.com', 'washingtonpost.com', 'wsj.com', 'theguardian.com',
    'ft.com', 'economist.com', 'bloomberg.com', 'lemonde.fr', 'lefigaro.fr',
    'liberation.fr', 'corriere.it', 'repubblica.it', 'spiegel.de', 'zeit.de',
    'faz.net', 'sueddeutsche.de', 'publico.pt', 'expresso.pt', 'cnn.com',
    'cbsnews.com', 'nbcnews.com', 'abcnews.go.com', 'aljazeera.com',
    'politico.com', 'politico.eu', 'axios.com', 'latimes.com', 'usatoday.com',
    'independent.co.uk', 'thetimes.co.uk', 'telegraph.co.uk', 'nature.com',
    'science.org', 'scientificamerican.com'
  ];

  // Verificadores de datos (la mayoría firmantes de la IFCN o del EFCSN).
  C.FACTCHECKERS = [
    'maldita.es', 'newtral.es', 'verifica.efe.com', 'verificat.cat',
    'chequeado.com', 'colombiacheck.com', 'ecuadorchequea.com', 'factchequeado.com',
    'lasillavacia.com', 'ojo-publico.com', 'aosfatos.org', 'lupa.uol.com.br',
    'snopes.com', 'politifact.com', 'factcheck.org', 'fullfact.org',
    'factuel.afp.com', 'factual.afp.com', 'leadstories.com', 'correctiv.org',
    'pagellapolitica.it', 'poligrafo.sapo.pt', 'observador.pt'
  ];

  // Sitios de humor que publican noticias inventadas a propósito.
  C.SATIRE = [
    'elmundotoday.com', 'theonion.com', 'babylonbee.com', 'thebeaverton.com',
    'elchiguirebipolar.net', 'eldeforma.com', 'newsthump.com', 'legorafi.fr',
    'lercio.it', 'der-postillon.com', 'waterfordwhispersnews.com',
    'revistabarcelona.com', 'actualidadpanamericana.com'
  ];

  // Devuelve el dominio "registrable" aproximado y comprueba si coincide
  // con alguno de la lista (incluye subdominios: www.elpais.com -> elpais.com).
  C.matchDomain = function (hostname, list) {
    const host = String(hostname || '').toLowerCase().replace(/^www\./, '');
    return list.find((d) => host === d || host.endsWith('.' + d)) || null;
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
