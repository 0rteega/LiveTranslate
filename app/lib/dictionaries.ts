// Domain-specific dictionaries to improve transcription accuracy
// Each dictionary provides key terms, phrases, and context for a specific domain

export interface DomainDictionary {
  id: string;
  name: string;
  icon: string;
  description: string;
  // Key terms organized by language code
  terms: Record<string, string[]>;
  // Common phrases that the transcriber should recognise
  contextHint: string;
}

export const DOMAIN_DICTIONARIES: DomainDictionary[] = [
  {
    id: 'church',
    name: 'Church / Religious',
    icon: '⛪',
    description: 'Sermons, worship services, Bible studies, prayer meetings',
    contextHint: 'This is a church/religious service. The speaker may reference Bible verses, theological concepts, hymns, prayers, and spiritual teachings.',
    terms: {
      en: [
        // Core theology
        'God', 'Jesus', 'Christ', 'Holy Spirit', 'Lord', 'Savior', 'Messiah', 'Trinity',
        'Almighty', 'Heavenly Father', 'Son of God', 'Lamb of God', 'King of Kings',
        // Scripture & texts
        'Bible', 'Scripture', 'Gospel', 'Old Testament', 'New Testament', 'Psalm', 'Proverbs',
        'Genesis', 'Exodus', 'Revelation', 'Corinthians', 'Romans', 'Ephesians', 'Galatians',
        'Matthew', 'Mark', 'Luke', 'John', 'Acts', 'Hebrews', 'Philippians', 'Colossians',
        'Thessalonians', 'Timothy', 'James', 'Peter', 'Deuteronomy', 'Isaiah', 'Jeremiah',
        // Worship & practice
        'worship', 'praise', 'prayer', 'sermon', 'preaching', 'hymn', 'hallelujah', 'amen',
        'blessing', 'benediction', 'communion', 'Eucharist', 'baptism', 'tithe', 'offering',
        'altar', 'congregation', 'fellowship', 'testimony', 'confession', 'repentance',
        'anoint', 'anointing', 'consecration', 'ordination', 'laying of hands',
        // Theology concepts
        'salvation', 'redemption', 'grace', 'mercy', 'forgiveness', 'sin', 'atonement',
        'resurrection', 'crucifixion', 'ascension', 'second coming', 'rapture',
        'faith', 'hope', 'love', 'charity', 'righteousness', 'sanctification', 'justification',
        'covenant', 'prophecy', 'revelation', 'miracle', 'healing', 'deliverance',
        'heaven', 'eternal life', 'kingdom of God', 'Holy Land', 'Jerusalem', 'Zion',
        'disciple', 'apostle', 'prophet', 'evangelist', 'pastor', 'shepherd', 'flock',
        'parable', 'beatitudes', 'commandments', 'Sabbath', 'Pentecost', 'Easter', 'Christmas',
        'Advent', 'Lent', 'Good Friday', 'Palm Sunday', 'Ash Wednesday',
      ],
      es: [
        'Dios', 'Jesús', 'Cristo', 'Espíritu Santo', 'Señor', 'Salvador', 'Mesías', 'Trinidad',
        'Padre Celestial', 'Hijo de Dios', 'Cordero de Dios', 'Rey de Reyes', 'Todopoderoso',
        'Biblia', 'Escritura', 'Evangelio', 'Antiguo Testamento', 'Nuevo Testamento', 'Salmo',
        'adoración', 'alabanza', 'oración', 'sermón', 'predicación', 'himno', 'aleluya', 'amén',
        'bendición', 'comunión', 'Eucaristía', 'bautismo', 'diezmo', 'ofrenda',
        'altar', 'congregación', 'comunión', 'testimonio', 'confesión', 'arrepentimiento',
        'salvación', 'redención', 'gracia', 'misericordia', 'perdón', 'pecado', 'expiación',
        'resurrección', 'crucifixión', 'ascensión', 'segunda venida', 'rapto',
        'fe', 'esperanza', 'amor', 'caridad', 'justicia', 'santificación',
        'pacto', 'profecía', 'milagro', 'sanación', 'liberación',
        'cielo', 'vida eterna', 'reino de Dios', 'Tierra Santa', 'Jerusalén', 'Sión',
        'discípulo', 'apóstol', 'profeta', 'evangelista', 'pastor', 'rebaño',
        'parábola', 'bienaventuranzas', 'mandamientos', 'Pentecostés', 'Pascua', 'Navidad',
        'Cuaresma', 'Viernes Santo', 'Domingo de Ramos',
      ],
      fr: [
        'Dieu', 'Jésus', 'Christ', 'Saint-Esprit', 'Seigneur', 'Sauveur', 'Messie', 'Trinité',
        'Père Céleste', 'Fils de Dieu', 'Agneau de Dieu', 'Roi des Rois', 'Tout-Puissant',
        'Bible', 'Écriture', 'Évangile', 'Ancien Testament', 'Nouveau Testament', 'Psaume',
        'adoration', 'louange', 'prière', 'sermon', 'prédication', 'hymne', 'alléluia', 'amen',
        'bénédiction', 'communion', 'Eucharistie', 'baptême', 'dîme', 'offrande',
        'autel', 'congrégation', 'communion fraternelle', 'témoignage', 'confession', 'repentance',
        'salut', 'rédemption', 'grâce', 'miséricorde', 'pardon', 'péché', 'expiation',
        'résurrection', 'crucifixion', 'ascension', 'second avènement', 'enlèvement',
        'foi', 'espérance', 'amour', 'charité', 'justice', 'sanctification',
        'alliance', 'prophétie', 'miracle', 'guérison', 'délivrance',
        'ciel', 'vie éternelle', 'royaume de Dieu', 'Terre Sainte', 'Jérusalem', 'Sion',
        'disciple', 'apôtre', 'prophète', 'évangéliste', 'pasteur', 'troupeau',
        'parabole', 'béatitudes', 'commandements', 'Pentecôte', 'Pâques', 'Noël',
        'Carême', 'Vendredi Saint', 'Dimanche des Rameaux',
      ],
      de: [
        'Gott', 'Jesus', 'Christus', 'Heiliger Geist', 'Herr', 'Erlöser', 'Messias', 'Dreifaltigkeit',
        'Himmlischer Vater', 'Sohn Gottes', 'Lamm Gottes', 'König der Könige', 'Allmächtiger',
        'Bibel', 'Schrift', 'Evangelium', 'Altes Testament', 'Neues Testament', 'Psalm',
        'Anbetung', 'Lobpreis', 'Gebet', 'Predigt', 'Verkündigung', 'Hymne', 'Halleluja', 'Amen',
        'Segen', 'Abendmahl', 'Eucharistie', 'Taufe', 'Zehnter', 'Opfergabe',
        'Altar', 'Gemeinde', 'Gemeinschaft', 'Zeugnis', 'Beichte', 'Buße',
        'Erlösung', 'Gnade', 'Barmherzigkeit', 'Vergebung', 'Sünde', 'Sühne',
        'Auferstehung', 'Kreuzigung', 'Himmelfahrt', 'Wiederkunft', 'Entrückung',
        'Glaube', 'Hoffnung', 'Liebe', 'Nächstenliebe', 'Gerechtigkeit', 'Heiligung',
        'Bund', 'Prophezeiung', 'Wunder', 'Heilung', 'Befreiung',
        'Himmel', 'ewiges Leben', 'Reich Gottes', 'Heiliges Land', 'Jerusalem', 'Zion',
        'Jünger', 'Apostel', 'Prophet', 'Evangelist', 'Pastor', 'Hirte', 'Herde',
        'Gleichnis', 'Seligpreisungen', 'Gebote', 'Pfingsten', 'Ostern', 'Weihnachten',
        'Fastenzeit', 'Karfreitag', 'Palmsonntag',
      ],
      it: [
        'Dio', 'Gesù', 'Cristo', 'Spirito Santo', 'Signore', 'Salvatore', 'Messia', 'Trinità',
        'Padre Celeste', 'Figlio di Dio', 'Agnello di Dio', 'Re dei Re', 'Onnipotente',
        'Bibbia', 'Scrittura', 'Vangelo', 'Antico Testamento', 'Nuovo Testamento', 'Salmo',
        'adorazione', 'lode', 'preghiera', 'sermone', 'predicazione', 'inno', 'alleluia', 'amen',
        'benedizione', 'comunione', 'Eucaristia', 'battesimo', 'decima', 'offerta',
        'altare', 'congregazione', 'comunione fraterna', 'testimonianza', 'confessione', 'pentimento',
        'salvezza', 'redenzione', 'grazia', 'misericordia', 'perdono', 'peccato', 'espiazione',
        'risurrezione', 'crocifissione', 'ascensione', 'seconda venuta', 'rapimento',
        'fede', 'speranza', 'amore', 'carità', 'giustizia', 'santificazione',
        'alleanza', 'profezia', 'miracolo', 'guarigione', 'liberazione',
        'cielo', 'vita eterna', 'regno di Dio', 'Terra Santa', 'Gerusalemme', 'Sion',
        'discepolo', 'apostolo', 'profeta', 'evangelista', 'pastore', 'gregge',
        'parabola', 'beatitudini', 'comandamenti', 'Pentecoste', 'Pasqua', 'Natale',
        'Quaresima', 'Venerdì Santo', 'Domenica delle Palme',
      ],
      nl: [
        'God', 'Jezus', 'Christus', 'Heilige Geest', 'Heer', 'Verlosser', 'Messias', 'Drie-eenheid',
        'Hemelse Vader', 'Zoon van God', 'Lam Gods', 'Koning der Koningen', 'Almachtige',
        'Bijbel', 'Schrift', 'Evangelie', 'Oude Testament', 'Nieuwe Testament', 'Psalm',
        'aanbidding', 'lofprijs', 'gebed', 'preek', 'prediking', 'hymne', 'halleluja', 'amen',
        'zegen', 'avondmaal', 'Eucharistie', 'doop', 'tiende', 'offer',
        'altaar', 'gemeente', 'gemeenschap', 'getuigenis', 'belijdenis', 'berouw',
        'verlossing', 'genade', 'barmhartigheid', 'vergeving', 'zonde', 'verzoening',
        'opstanding', 'kruisiging', 'hemelvaart', 'wederkomst', 'opname',
        'geloof', 'hoop', 'liefde', 'naastenliefde', 'gerechtigheid', 'heiliging',
        'verbond', 'profetie', 'wonder', 'genezing', 'bevrijding',
        'hemel', 'eeuwig leven', 'koninkrijk van God', 'Heilig Land', 'Jeruzalem', 'Sion',
        'discipel', 'apostel', 'profeet', 'evangelist', 'dominee', 'herder', 'kudde',
        'gelijkenis', 'zaligsprekingen', 'geboden', 'Pinksteren', 'Pasen', 'Kerst',
        'Vastentijd', 'Goede Vrijdag', 'Palmzondag',
      ],
      pt: [
        // Controlled hotword experiment: known difficult terms first.
        // These are intentionally prioritized so the 300-character runtime budget
        // tests the terms that have repeatedly failed in the Tânia recording.
        'Ezequiel', 'Ezequiel 18',
        'Primeira Epístola de João', '1 João', 'João',
        'Jerusalém', 'Gaza', 'Etiópia', 'eunuco', 'Filipe',
        'Leviatã', 'primícia', 'primícias',
        'capítulo', 'versículo', 'versículos',
        'cruz', 'frutos da cruz', 'maldição', 'bênção',
        'arrependimento', 'salvação', 'libertação',

        // High-priority Scripture vocabulary.
        // buildDictionaryHotwords() preserves this order, so Bible books and
        // citation vocabulary are favored inside the 1000-character hotword budget.
        'Gênesis', 'Êxodo', 'Levítico', 'Números', 'Deuteronômio', 'Josué', 'Juízes', 'Rute',
        '1 Samuel', '2 Samuel', '1 Reis', '2 Reis', '1 Crônicas', '2 Crônicas',
        'Esdras', 'Neemias', 'Ester', 'Jó', 'Salmos', 'Provérbios', 'Eclesiastes', 'Cantares',
        'Isaías', 'Jeremias', 'Lamentações', 'Ezequiel', 'Daniel', 'Oséias', 'Joel', 'Amós',
        'Obadias', 'Jonas', 'Miquéias', 'Naum', 'Habacuque', 'Sofonias', 'Ageu', 'Zacarias',
        'Malaquias',
        'Mateus', 'Marcos', 'Lucas', 'João', 'Atos', 'Romanos',
        '1 Coríntios', '2 Coríntios', 'Gálatas', 'Efésios', 'Filipenses', 'Colossenses',
        '1 Tessalonicenses', '2 Tessalonicenses', '1 Timóteo', '2 Timóteo',
        'Tito', 'Filemom', 'Hebreus', 'Tiago', '1 Pedro', '2 Pedro',
        '1 João', '2 João', '3 João', 'Judas', 'Apocalipse',

        // Common Bible-reference language
        'Primeira Epístola de João', 'Segunda Epístola de João', 'Terceira Epístola de João',
        'Primeira aos Coríntios', 'Segunda aos Coríntios',
        'Primeira aos Tessalonicenses', 'Segunda aos Tessalonicenses',
        'Primeira a Timóteo', 'Segunda a Timóteo',
        'Primeira de Pedro', 'Segunda de Pedro',
        'capítulo', 'versículo', 'versículos', 'Escritura', 'Bíblia', 'palavra de Deus',

        // High-value biblical people, places, and sermon vocabulary
        'Jerusalém', 'Gaza', 'Etiópia', 'eunuco', 'Filipe', 'Leviatã', 'primícias',
        'Israel', 'Judá', 'Sião', 'Galileia', 'Belém', 'Nazaré', 'Jordão', 'Egito',
        'Abraão', 'Isaque', 'Jacó', 'Moisés', 'Davi', 'Salomão', 'Paulo', 'Pedro',
        'Maria', 'José', 'João Batista',

        // Core theology
        'Deus', 'Jesus', 'Cristo', 'Espírito Santo', 'Senhor', 'Salvador', 'Messias',
        'Trindade', 'Pai Celestial', 'Filho de Deus', 'Cordeiro de Deus',
        'Rei dos Reis', 'Todo-Poderoso',
        'Evangelho', 'Antigo Testamento', 'Novo Testamento',
        'cruz', 'frutos da cruz', 'reino de Deus', 'vida eterna',

        // Worship & practice
        'adoração', 'louvor', 'oração', 'sermão', 'pregação', 'hino', 'aleluia', 'amém',
        'bênção', 'comunhão', 'Eucaristia', 'batismo', 'dízimo', 'oferta',
        'altar', 'congregação', 'comunhão fraterna', 'testemunho', 'confissão',
        'arrependimento', 'unção', 'consagração', 'ordenação', 'imposição de mãos',
        'culto', 'célula', 'ministério', 'intercessão', 'vigília',
        'irmão', 'irmã', 'irmãos', 'bispo', 'diácono', 'presbítero',
        'avivamento', 'derramamento', 'clamor', 'jejum',

        // Theology concepts
        'salvação', 'redenção', 'graça', 'misericórdia', 'perdão', 'pecado', 'expiação',
        'ressurreição', 'crucificação', 'ascensão', 'segunda vinda', 'arrebatamento',
        'fé', 'esperança', 'amor', 'caridade', 'justiça', 'santificação', 'justificação',
        'aliança', 'profecia', 'revelação', 'milagre', 'cura', 'libertação',
        'céu', 'Terra Santa', 'discípulo', 'apóstolo', 'profeta', 'evangelista',
        'pastor', 'rebanho', 'parábola', 'bem-aventuranças', 'mandamentos',
        'sábado', 'Pentecostes', 'Páscoa', 'Natal', 'Advento', 'Quaresma',
        'Sexta-feira Santa', 'Domingo de Ramos', 'Quarta-feira de Cinzas',

        // Common Portuguese church expressions
        'glória a Deus', 'louvado seja', 'em nome de Jesus',
        'obra de Deus', 'mão de Deus', 'povo de Deus', 'casa de Deus',
        'caminho do Senhor', 'vontade de Deus', 'presença de Deus',
      ],
    },
  },
  {
    id: 'general',
    name: 'General Conference',
    icon: '🎤',
    description: 'General conferences, presentations, meetings',
    contextHint: 'This is a general conference or presentation. The speaker is addressing an audience on professional or educational topics.',
    terms: {},
  },
  {
    id: 'medical',
    name: 'Medical / Health',
    icon: '🏥',
    description: 'Medical conferences, health seminars',
    contextHint: 'This is a medical or health-related conference. The speaker may use medical terminology, drug names, and clinical terms.',
    terms: {
      en: [
        'diagnosis', 'prognosis', 'treatment', 'therapy', 'prescription', 'symptom',
        'chronic', 'acute', 'benign', 'malignant', 'clinical trial', 'placebo',
        'patient', 'physician', 'surgeon', 'nurse', 'specialist', 'oncologist',
        'cardiology', 'neurology', 'orthopedics', 'pediatrics', 'radiology',
        'MRI', 'CT scan', 'ultrasound', 'biopsy', 'surgery', 'anesthesia',
        'immune system', 'antibody', 'vaccine', 'pathogen', 'infection', 'inflammation',
      ],
    },
  },
  {
    id: 'tech',
    name: 'Technology / IT',
    icon: '💻',
    description: 'Tech conferences, software presentations',
    contextHint: 'This is a technology conference. The speaker may use technical jargon, programming terms, and industry-specific terminology.',
    terms: {
      en: [
        'algorithm', 'API', 'artificial intelligence', 'machine learning', 'deep learning',
        'cloud computing', 'database', 'framework', 'microservices', 'DevOps',
        'cybersecurity', 'encryption', 'blockchain', 'scalability', 'deployment',
        'frontend', 'backend', 'full stack', 'repository', 'pipeline',
      ],
    },
  },
];

export function getDictionary(domainId: string): DomainDictionary | undefined {
  return DOMAIN_DICTIONARIES.find((d) => d.id === domainId);
}

export function getDictionaryTermsForLanguage(domainId: string, langCode: string): string[] {
  const dict = getDictionary(domainId);
  if (!dict) return [];
  return dict.terms[langCode] ?? dict.terms['en'] ?? [];
}

export function buildDictionaryPrompt(domainId: string, langCode: string, customTerms?: string[]): string {
  const dict = getDictionary(domainId);
  if (!dict && (!customTerms || customTerms.length === 0)) return '';

  const parts: string[] = [];

  if (dict?.contextHint) {
    parts.push(dict.contextHint);
  }

  // Custom terms always take priority (they're most specific)
  const custom = customTerms ?? [];
  const terms = getDictionaryTermsForLanguage(domainId, langCode);
  // Keep it lean: custom terms + 20 key domain terms max to avoid prompt bloat
  const domainSample = terms.slice(0, Math.max(0, 20 - custom.length));
  const allTerms = [...custom, ...domainSample];

  if (allTerms.length > 0) {
    parts.push(`Key vocabulary: ${allTerms.join(', ')}.`);
  }

  return parts.join(' ');
}

/**
 * Build a bounded Faster-Whisper hotword string.
 *
 * Custom conference terms are prioritized first, followed by
 * domain vocabulary for the selected source language.
 *
 * The result is term-safe: it never truncates in the middle of
 * a word/phrase just to hit the character limit.
 */
export function buildDictionaryHotwords(
  domainId: string,
  langCode: string,
  customTerms?: string[],
  maximumCharacters = 300,
): string {
  if (maximumCharacters <= 0) {
    return '';
  }

  const custom =
    (customTerms ?? [])
      .map((term) => term.trim())
      .filter(Boolean);

  const domainTerms =
    getDictionaryTermsForLanguage(
      domainId,
      langCode,
    );

  const seen =
    new Set<string>();

  const orderedTerms = [
    ...custom,
    ...domainTerms,
  ].filter((term) => {
    const normalized =
      term.trim().toLocaleLowerCase();

    if (
      !normalized ||
      seen.has(normalized)
    ) {
      return false;
    }

    seen.add(normalized);

    return true;
  });

  const selectedTerms: string[] = [];
  let currentLength = 0;

  for (const term of orderedTerms) {
    const separatorLength =
      selectedTerms.length > 0
        ? 2
        : 0;

    const nextLength =
      currentLength +
      separatorLength +
      term.length;

    if (
      nextLength >
      maximumCharacters
    ) {
      continue;
    }

    selectedTerms.push(term);

    currentLength =
      nextLength;
  }

  return selectedTerms.join(', ');
}