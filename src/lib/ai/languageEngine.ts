import type { VoiceLanguage } from '../../types/database.ts';

export type AssistantLanguageOrAuto = VoiceLanguage | 'auto';
export type AssistantTargetLanguage = VoiceLanguage | 'same';
export type AssistantTaskMode = 'chat' | 'translate' | 'grammar' | 'dialect';

export interface VerifiedLexemeRecord {
  id: string;
  headword: string;
  ajami?: string;
  ipa: string;
  partOfSpeech: string;
  nounClass?: string;
  dialectId: string;
  dialectName: string;
  translations: {
    en: string;
    ar: string;
    fr: string;
  };
  definition?: {
    en: string;
    ar: string;
    fr: string;
  };
  exampleFulfulde?: string;
  exampleTranslation?: string;
  pronunciationGuide?: string;
  usageContext?: string;
  trainingWeight?: number;
  isTrained?: boolean;
  sourceType?: 'core' | 'dictionary' | 'trained' | 'learning';
  knowledgeStatus?:
    | 'proposed'
    | 'under_review'
    | 'approved'
    | 'disputed'
    | 'corrected'
    | 'dialect_specific';
  sourceName?: string;
  embedding?: number[];
}

export interface TranslationDirectionSpec {
  id: string;
  source: VoiceLanguage;
  target: VoiceLanguage;
  label: string;
}

export const SUPPORTED_TRANSLATION_DIRECTIONS: TranslationDirectionSpec[] = [
  { id: 'ff-ar', source: 'ff', target: 'ar', label: 'Fulfulde → العربية' },
  { id: 'ar-ff', source: 'ar', target: 'ff', label: 'العربية → Fulfulde' },
  { id: 'ff-en', source: 'ff', target: 'en', label: 'Fulfulde → English' },
  { id: 'en-ff', source: 'en', target: 'ff', label: 'English → Fulfulde' },
  { id: 'ff-fr', source: 'ff', target: 'fr', label: 'Fulfulde → Français' },
  { id: 'fr-ff', source: 'fr', target: 'ff', label: 'Français → Fulfulde' },
  { id: 'ar-en', source: 'ar', target: 'en', label: 'العربية ↔ English' },
  { id: 'en-ar', source: 'en', target: 'ar', label: 'English → العربية' },
  { id: 'ar-fr', source: 'ar', target: 'fr', label: 'العربية → Français' },
  { id: 'fr-ar', source: 'fr', target: 'ar', label: 'Français → العربية' },
  { id: 'en-fr', source: 'en', target: 'fr', label: 'English → Français' },
  { id: 'fr-en', source: 'fr', target: 'en', label: 'Français → English' },
];

export type LearningIntentKind =
  | 'explicit_teach'
  | 'implicit_correction'
  | 'question_only'
  | 'ambiguous_teach'
  | 'normal_chat';

export interface LearningIntentResult {
  kind: LearningIntentKind;
  isLearningIntent: boolean;
  requiresConfirmation: boolean;
  isCorrection: boolean;
  candidateHeadword?: string;
  signals: string[];
}

const QUESTION_RE = /[?؟]|^(what|how|why|who|where|when|كيف|ما هو|ما معنى|شنو|comment|pourquoi|qu'est-ce|hol)\b/i;
const EXPLICIT_TEACH_RE =
  /(احفظ|عل[ّ]?م|سج[ّ]?ل|أضف للقاموس|معناها|تعني بالفولان|بالفولاني|بالعربي تعني|كلمة جديدة|remember this|teach you|save this word|add to dictionary|means in fulani|means in fulfulde|retiens|apprends|ajoute au dictionnaire|janngin|winndu|ko ɗum woni)/i;
const CORRECTION_RE =
  /(تصحيح|غلط|خطأ|الصواب|الأصح|النطق الصحيح|ليس كذلك بل|correction|actually it means|wrong translation|fix this|corrig|pas exact)/i;
const AMBIGUOUS_EQUATION_RE =
  /^([^\n=:—-]{2,80})\s*(?:=|يعني|تعني|means|signifie|ko)\s*([^\n]{2,140})$/i;

export function detectLearningIntent(
  message: string,
  _history?: { role: 'user' | 'model'; text: string }[]
): LearningIntentResult {
  const clean = message.trim();
  const signals: string[] = [];

  if (!clean || clean.length < 3) {
    return {
      kind: 'normal_chat',
      isLearningIntent: false,
      requiresConfirmation: false,
      isCorrection: false,
      signals: ['short-or-empty'],
    };
  }

  const isQuestion = QUESTION_RE.test(clean);
  const hasExplicitTeach = EXPLICIT_TEACH_RE.test(clean);
  const hasCorrection = CORRECTION_RE.test(clean);
  const eqMatch = clean.match(AMBIGUOUS_EQUATION_RE);

  if (hasCorrection) {
    signals.push('correction-marker');
    return {
      kind: 'implicit_correction',
      isLearningIntent: true,
      requiresConfirmation: true,
      isCorrection: true,
      candidateHeadword: eqMatch?.[1]?.trim(),
      signals,
    };
  }

  if (hasExplicitTeach && !isQuestion) {
    signals.push('explicit-teach-marker');
    return {
      kind: 'explicit_teach',
      isLearningIntent: true,
      requiresConfirmation: true,
      isCorrection: false,
      candidateHeadword: eqMatch?.[1]?.trim(),
      signals,
    };
  }

  if (eqMatch && !isQuestion) {
    signals.push('definitional-equation');
    return {
      kind: 'ambiguous_teach',
      isLearningIntent: true,
      requiresConfirmation: true,
      isCorrection: false,
      candidateHeadword: eqMatch[1].trim(),
      signals,
    };
  }

  if (isQuestion) {
    signals.push('question-marker');
    return {
      kind: 'question_only',
      isLearningIntent: false,
      requiresConfirmation: false,
      isCorrection: false,
      signals,
    };
  }

  return {
    kind: 'normal_chat',
    isLearningIntent: false,
    requiresConfirmation: false,
    isCorrection: false,
    signals: ['conversational-turn'],
  };
}

export function computeTextTrigramVector(text: string, dims = 128): number[] {
  const vec = new Array<number>(dims).fill(0);
  const norm = `${normalizeFulaText(text)} ${normalizeArabicText(text)}`.trim();
  if (!norm) return vec;
  const padded = ` ${norm} `;
  for (let i = 0; i <= padded.length - 3; i++) {
    const tri = padded.slice(i, i + 3);
    let h = 2166136261;
    for (let j = 0; j < tri.length; j++) {
      h ^= tri.charCodeAt(j);
      h = Math.imul(h, 16777619);
    }
    const bucket = Math.abs(h) % dims;
    vec[bucket] += 1;
  }
  let mag = 0;
  for (let i = 0; i < dims; i++) mag += vec[i] * vec[i];
  const normFactor = Math.sqrt(mag) || 1;
  for (let i = 0; i < dims; i++) vec[i] = Number((vec[i] / normFactor).toFixed(6));
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

export interface HybridRelationLink {
  sourceHeadword: string;
  targetHeadword: string;
  relationType: string;
}

export interface HybridSearchHit {
  entry: VerifiedLexemeRecord;
  score: number;
  matchReasons: string[];
}

export function hybridKnowledgeSearch(options: {
  queryText: string;
  extraEntries?: VerifiedLexemeRecord[];
  relations?: HybridRelationLink[];
  preferredDialectId?: string;
  queryEmbedding?: number[];
  limit?: number;
  includeUnapproved?: boolean;
}): HybridSearchHit[] {
  const catalog = mergeVerifiedLexicon(options.extraEntries).filter((item) => {
    if (options.includeUnapproved) return true;
    return item.knowledgeStatus !== 'disputed';
  });

  const queryText = options.queryText.trim();
  if (!queryText) return [];

  const normArQuery = normalizeArabicText(queryText);
  const normQuery = normalizeFulaText(queryText);
  const localQueryVec = computeTextTrigramVector(queryText);
  const queryTokens = normQuery
    .split(/[\s,.;:!?؟،"']+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  const arTokens = normArQuery
    .split(/[\s,.;:!?؟،"']+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
  const queryVariantsByToken = queryTokens.map((tok) => ({
    tok,
    variants: expandFulfuldeStemVariants(tok),
  }));

  const relatedExpansionTerms = new Set<string>();
  if (Array.isArray(options.relations)) {
    for (const rel of options.relations) {
      const s = normalizeFulaText(rel.sourceHeadword);
      const t = normalizeFulaText(rel.targetHeadword);
      if (queryTokens.some((tok) => s.includes(tok) || tok.includes(s))) {
        relatedExpansionTerms.add(t);
      }
      if (queryTokens.some((tok) => t.includes(tok) || tok.includes(t))) {
        relatedExpansionTerms.add(s);
      }
    }
  }

  const hits: HybridSearchHit[] = [];

  for (const entry of catalog) {
    let score = 0;
    const reasons: string[] = [];
    const headNorm = normalizeFulaText(entry.headword);
    const headWords = headNorm.split(/\s+/).filter((w) => w.length >= 2);
    const headVariants = new Set<string>([
      ...expandFulfuldeStemVariants(headNorm),
      ...headWords.flatMap((w) => expandFulfuldeStemVariants(w)),
    ]);

    const arGlossNorm = normalizeArabicText(entry.translations.ar);
    const ajamiNorm = entry.ajami ? normalizeArabicText(entry.ajami) : '';
    const enGlossNorm = normalizeFulaText(entry.translations.en);
    const frGlossNorm = normalizeFulaText(entry.translations.fr);
    const contextNorm = entry.usageContext ? normalizeFulaText(entry.usageContext) : '';
    const contextArNorm = entry.usageContext ? normalizeArabicText(entry.usageContext) : '';

    if (normQuery && headNorm === normQuery) {
      score += 105;
      reasons.push('exact-headword');
    } else if (normQuery && normQuery.includes(headNorm) && headNorm.length >= 3) {
      score += 48;
      reasons.push('phrase-contains-headword');
    }

    for (const { tok, variants } of queryVariantsByToken) {
      if (headNorm === tok) {
        score += 62;
        reasons.push('token-exact');
      } else if (headNorm.includes(tok) && tok.length >= 3) {
        score += 22;
        reasons.push('headword-substring');
      } else if (variants.some((v) => headVariants.has(v))) {
        score += 46;
        reasons.push('stem-or-gradation');
      } else if (tok.length >= 4 && headNorm.length >= 4) {
        let bestSim = diceSimilarity(headNorm, tok);
        for (const hw of headWords) {
          const s = diceSimilarity(hw, tok);
          if (s > bestSim) bestSim = s;
        }
        if (bestSim >= 0.7) {
          score += Math.round(bestSim * 36);
          reasons.push('phonetic-fuzzy');
        }
      }

      if (enGlossNorm.includes(tok)) {
        score += 24;
        reasons.push('en-gloss');
      }
      if (frGlossNorm.includes(tok)) {
        score += 24;
        reasons.push('fr-gloss');
      }
      if (entry.exampleFulfulde && normalizeFulaText(entry.exampleFulfulde).includes(tok)) {
        score += 12;
        reasons.push('example-match');
      }
      if (contextNorm && contextNorm.includes(tok)) {
        score += 14;
        reasons.push('context-match');
      }
    }

    for (const tok of arTokens) {
      if (arGlossNorm.includes(tok)) {
        score += 28;
        reasons.push('ar-gloss');
      }
      if (ajamiNorm && ajamiNorm.includes(tok)) {
        score += 32;
        reasons.push('ajami');
      }
      if (contextArNorm && contextArNorm.includes(tok)) {
        score += 14;
        reasons.push('ar-context');
      }
    }

    if (relatedExpansionTerms.has(headNorm)) {
      score += 26;
      reasons.push('synonym-or-relation');
    }

    // Semantic vector similarity (Gemini embedding if aligned, plus deterministic trigram vector)
    if (
      options.queryEmbedding &&
      entry.embedding &&
      options.queryEmbedding.length === entry.embedding.length
    ) {
      const semSim = cosineSimilarity(options.queryEmbedding, entry.embedding);
      if (semSim >= 0.45) {
        score += Math.round(semSim * 40);
        reasons.push('semantic-vector');
      }
    } else {
      const entryDocText = [
        entry.headword,
        entry.translations.ar,
        entry.translations.en,
        entry.translations.fr,
        entry.usageContext ?? '',
      ].join(' ');
      const triSim = cosineSimilarity(localQueryVec, computeTextTrigramVector(entryDocText));
      if (triSim >= 0.34) {
        score += Math.round(triSim * 28);
        reasons.push('trigram-semantic');
      }
    }

    if (options.preferredDialectId && entry.dialectId === options.preferredDialectId && score > 0) {
      score += 12;
      reasons.push('dialect-match');
    }

    if (score > 0) {
      if (
        entry.knowledgeStatus === 'approved' ||
        entry.sourceType === 'core' ||
        entry.sourceType === 'dictionary'
      ) {
        score *= 1.18;
      } else if (entry.knowledgeStatus === 'proposed' || entry.knowledgeStatus === 'under_review') {
        score *= 0.92;
      }

      const clampedWeight =
        typeof entry.trainingWeight === 'number'
          ? Math.max(0.5, Math.min(5.0, entry.trainingWeight))
          : 1.0;
      if (entry.isTrained) {
        score = score * Math.max(1.15, clampedWeight) + 12;
      } else if (clampedWeight !== 1.0) {
        score *= clampedWeight;
      }
      hits.push({
        entry,
        score: Number(score.toFixed(2)),
        matchReasons: Array.from(new Set(reasons)),
      });
    }
  }

  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, options.limit ?? 8);
}

export function mergeVerifiedLexicon(extraEntries?: VerifiedLexemeRecord[]): VerifiedLexemeRecord[] {
  const map = new Map<string, VerifiedLexemeRecord>();
  for (const item of CORE_VERIFIED_LEXICON) {
    map.set(item.id, { ...item, sourceType: 'core', knowledgeStatus: 'approved' });
  }
  if (Array.isArray(extraEntries)) {
    for (const item of extraEntries.slice(0, 180)) {
      if (!item || typeof item.headword !== 'string' || !item.headword.trim()) continue;
      const id = item.id?.trim() || normalizeFulaText(item.headword);
      const existing = map.get(id);
      if (existing && existing.isTrained && !item.isTrained) {
        continue;
      }
      map.set(id, { ...item, id });
    }
  }
  return Array.from(map.values());
}

export function retrieveVerifiedDictionaryMatches(
  queryText: string,
  extraEntries?: VerifiedLexemeRecord[],
  preferredDialectId?: string,
  limit: number = 8
): VerifiedLexemeRecord[] {
  return hybridKnowledgeSearch({
    queryText,
    extraEntries,
    preferredDialectId,
    limit,
  }).map((h) => h.entry);
}

export interface DialectDescriptor {
  id: string;
  name: string;
  region: string;
  orthographyNote: string;
}

export const FULANI_DIALECTS: DialectDescriptor[] = [
  {
    id: 'pulaar-fuuta-tooro',
    name: 'Pulaar (Fuuta Tooro)',
    region: 'Senegal, Mauritania, Western Mali',
    orthographyNote: 'UNESCO-1966 Latin orthography with initial consonant gradation across 21 noun classes.',
  },
  {
    id: 'pular-fuuta-jalon',
    name: 'Pular (Fuuta Jalon)',
    region: 'Guinea, Sierra Leone, Guinea-Bissau',
    orthographyNote: 'Highland Pular with Adlam & Latin literacy traditions and distinct greeting particles.',
  },
  {
    id: 'fulfulde-maasina',
    name: 'Maasina Fulfulde',
    region: 'Mali, Burkina Faso',
    orthographyNote: 'Central Niger Delta variety with rich pastoral and fluvial noun-class forms.',
  },
  {
    id: 'fulfulde-adamawa',
    name: 'Adamawa Fulfulde',
    region: 'Cameroon, Nigeria, Chad',
    orthographyNote: 'Eastern continuum variety with extensive verbal extensions (-ir, -an, -oy).',
  },
  {
    id: 'fulfulde-sudan',
    name: 'Sudan Fulfulde (Fellata)',
    region: 'Blue Nile, Gezira, Darfur (Sudan)',
    orthographyNote: 'Easternmost branch showing Sudanese Arabic lexical contact alongside core Pulaaku morphology.',
  },
  {
    id: 'fulfulde-borgu',
    name: 'Borgu Fulfulde',
    region: 'Benin, Nigeria, Togo',
    orthographyNote: 'Transitional central variety bridging western noun concords and eastern verb inflections.',
  },
];

export const CORE_VERIFIED_LEXICON: VerifiedLexemeRecord[] = [
  {
    id: 'jam',
    headword: 'Jam',
    ajami: 'جَمْ',
    ipa: '/dʒam/',
    partOfSpeech: 'noun',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { en: 'Peace, hello, wellness', ar: 'سلام، مرحباً، عافية', fr: 'Paix, bonjour, bien-être' },
    exampleFulfulde: 'Jam waali? — Jam tan.',
    exampleTranslation: 'Did you sleep in peace? — Peace only.',
  },
  {
    id: 'jam-tan',
    headword: 'Jam tan',
    ajami: 'جَمْ تَنْ',
    ipa: '/dʒam tan/',
    partOfSpeech: 'phrase',
    dialectId: 'pular-fuuta-jalon',
    dialectName: 'Pular (Fuuta Jalon)',
    translations: { en: "Peace only, I'm fine", ar: 'سلام فحسب، أنا بخير', fr: 'La paix seulement, ça va bien' },
    exampleFulfulde: 'A waali e jam? — Jam tan.',
    exampleTranslation: 'Did you spend the night in peace? — All is well.',
  },
  {
    id: 'jaaraama',
    headword: 'Jaaraama',
    ajami: 'جَارَامَا',
    ipa: '/dʒaːraːma/',
    partOfSpeech: 'phrase',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { en: 'Thank you (singular)', ar: 'شكراً لك (للمفرد)', fr: 'Merci (singulier)' },
    exampleFulfulde: 'Jaaraama no feewi e ballal maa.',
    exampleTranslation: 'Thank you very much for your help.',
  },
  {
    id: 'on-jaaraama',
    headword: 'On jaaraama',
    ajami: 'اُنْ جَارَامَا',
    ipa: '/on dʒaːraːma/',
    partOfSpeech: 'phrase',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { en: 'Thank you (plural / respectful)', ar: 'شكراً لكم (للجمع أو الاحترام)', fr: 'Merci beaucoup (pluriel / poli)' },
    exampleFulfulde: 'On jaaraama e garal mon.',
    exampleTranslation: 'Thank you for coming.',
  },
  {
    id: 'pulaaku',
    headword: 'Pulaaku',
    ajami: 'فُلَاكُ',
    ipa: '/pulaːku/',
    partOfSpeech: 'noun',
    nounClass: 'ngu',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { en: 'Fulani ethical code, dignity, forbearance', ar: 'الخلق الفولاني الرفيع، الكرامة وضبط النفس', fr: 'Code moral peul, dignité, retenue' },
    exampleFulfulde: 'Pulaaku ko teddungal e munyal e nder nguurndam.',
    exampleTranslation: 'Pulaaku is honor and patience throughout life.',
  },
  {
    id: 'nagge',
    headword: 'Nagge',
    ajami: 'نَغّي',
    ipa: '/naɡːe/',
    partOfSpeech: 'noun',
    nounClass: 'nge',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { en: 'Cow, female cattle', ar: 'بقرة', fr: 'Vache' },
    exampleFulfulde: 'Nagge ngee ina woodi kosam keewɗam.',
    exampleTranslation: 'This cow yields abundant milk.',
  },
  {
    id: 'ndiyam',
    headword: 'Ndiyam',
    ajami: 'نْدِيَمْ',
    ipa: '/ⁿdijam/',
    partOfSpeech: 'noun',
    nounClass: 'ɗam',
    dialectId: 'fulfulde-maasina',
    dialectName: 'Maasina Fulfulde',
    translations: { en: 'Water', ar: 'ماء', fr: 'Eau' },
    exampleFulfulde: 'Hokkam ndiyam laaɓɗam mi yara.',
    exampleTranslation: 'Give me clean water to drink.',
  },
  {
    id: 'deftere',
    headword: 'Deftere',
    ajami: 'دَفْتَرِ',
    ipa: '/deftere/',
    partOfSpeech: 'noun',
    nounClass: 'nde',
    dialectId: 'fulfulde-adamawa',
    dialectName: 'Adamawa Fulfulde',
    translations: { en: 'Book, manuscript, register', ar: 'كتاب، مخطوط، دفتر', fr: 'Livre, manuscrit, cahier' },
    exampleFulfulde: 'Miɗo jannga deftere taariika Fulɓe.',
    exampleTranslation: 'I am reading a book on Fulani history.',
  },
  {
    id: 'biddo',
    headword: 'Ɓiɗɗo',
    ajami: 'بِضّو',
    ipa: '/ɓiɗːo/',
    partOfSpeech: 'noun',
    nounClass: 'o',
    dialectId: 'fulfulde-sudan',
    dialectName: 'Sudan Fulfulde (Fellata)',
    translations: { en: 'Child, son, daughter', ar: 'طفل، ابن، ابنة', fr: 'Enfant, fils, fille' },
    exampleFulfulde: 'Ɓiɗɗo oo ina jannga e duɗal kesal.',
    exampleTranslation: 'The child is studying at the new school.',
  },
  {
    id: 'kosam',
    headword: 'Kosam',
    ajami: 'كُوسَمْ',
    ipa: '/kosam/',
    partOfSpeech: 'noun',
    nounClass: 'ɗam',
    dialectId: 'fulfulde-sudan',
    dialectName: 'Sudan Fulfulde (Fellata)',
    translations: { en: 'Milk, cultured dairy', ar: 'حليب، لبن', fr: 'Lait' },
    exampleFulfulde: 'Ɓe njaɓɓorii koɗo oo kosam buuɓɗam.',
    exampleTranslation: 'They welcomed the guest with cool milk.',
  },
  {
    id: 'hakkillo',
    headword: 'Hakkillo',
    ajami: 'حَكِّلُّو',
    ipa: '/hakːilːo/',
    partOfSpeech: 'noun',
    nounClass: 'ngo',
    dialectId: 'pular-fuuta-jalon',
    dialectName: 'Pular (Fuuta Jalon)',
    translations: { en: 'Mind, discernment, practical wisdom', ar: 'عقل، بصيرة، حكمة', fr: 'Esprit, discernement, sagesse' },
    exampleFulfulde: 'Mo woodi hakkillo ina suɓoo konngol moƴƴol.',
    exampleTranslation: 'Whoever has wisdom chooses kind words.',
  },
  {
    id: 'janngude',
    headword: 'Janngude',
    ajami: 'جَنْغُدِ',
    ipa: '/dʒaŋɡude/',
    partOfSpeech: 'verb',
    dialectId: 'pulaar-fuuta-tooro',
    dialectName: 'Pulaar (Fuuta Tooro)',
    translations: { en: 'To read, to study, to recite', ar: 'قرأ، درس، تلا', fr: 'Lire, étudier, réciter' },
    exampleFulfulde: 'Sukaaɓe ɓee ina njannga ɗemngal Pulaar.',
    exampleTranslation: 'The youth are studying the Pulaar language.',
  },
  {
    id: 'naange',
    headword: 'Naange',
    ajami: 'نَانْغِي',
    ipa: '/naːŋɡe/',
    partOfSpeech: 'noun',
    nounClass: 'nge',
    dialectId: 'fulfulde-adamawa',
    dialectName: 'Adamawa Fulfulde',
    translations: { en: 'Sun, sunlight', ar: 'شمس، ضوء الشمس', fr: 'Soleil' },
    exampleFulfulde: 'Naange ngee fuɗii subaka law.',
    exampleTranslation: 'The sun rose early in the morning.',
  },
  {
    id: 'yiite',
    headword: 'Yiite',
    ajami: 'يِيتِي',
    ipa: '/jiːte/',
    partOfSpeech: 'noun',
    nounClass: 'nge',
    dialectId: 'fulfulde-borgu',
    dialectName: 'Borgu Fulfulde',
    translations: { en: 'Fire, hearth flame', ar: 'نار، موقد', fr: 'Feu, flamme' },
    exampleFulfulde: 'Huɓɓu yiite ngee ngam defde nyaamdu.',
    exampleTranslation: 'Kindle the fire to cook the meal.',
  },
  {
    id: 'munyal',
    headword: 'Munyal',
    ajami: 'مُنيَلْ',
    ipa: '/muɲal/',
    partOfSpeech: 'noun',
    nounClass: 'ngal',
    dialectId: 'fulfulde-maasina',
    dialectName: 'Maasina Fulfulde',
    translations: { en: 'Patience, endurance, fortitude', ar: 'صبر، جلد، ثبات', fr: 'Patience, endurance' },
    exampleFulfulde: 'Munyal ina woodi njeenaari moƴƴiri.',
    exampleTranslation: 'Patience carries a noble reward.',
  },
  {
    id: 'welwelo',
    headword: 'Welwelo',
    ajami: 'وَلْوَلُو',
    ipa: '/welwelo/',
    partOfSpeech: 'noun',
    nounClass: 'ngo',
    dialectId: 'fulfulde-sudan',
    dialectName: 'Sudan Fulfulde (Fellata)',
    translations: { en: 'Joy, warm hospitality, cheerfulness', ar: 'بهجة، ترحاب، سرور', fr: 'Joie, accueil chaleureux' },
    exampleFulfulde: 'Ɓe njaɓɓii en e welwelo mawngo.',
    exampleTranslation: 'They received us with great warmth and joy.',
  },
];

export function normalizeFulaText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/ɓ/g, 'b')
    .replace(/ɗ/g, 'd')
    .replace(/ƴ/g, 'y')
    .replace(/ŋ/g, 'n')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function normalizeArabicText(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي');
}

const FULFULDE_CLASS_AND_VERB_SUFFIXES = [
  'ngal',
  'ngol',
  'nde',
  'nge',
  'ngo',
  'ngu',
  'dam',
  'kon',
  'kal',
  'ude',
  'gol',
  'be',
  'de',
  'di',
  'ki',
  'ko',
  'ir',
  'an',
  'oy',
] as const;

const CONSONANT_GRADATION_GROUPS: string[][] = [
  ['p', 'f'],
  ['mb', 'b', 'w'],
  ['nj', 'j', 'y'],
  ['nd', 'd', 'r'],
  ['ng', 'g'],
  ['k', 'h'],
  ['c', 's'],
];

export function expandFulfuldeStemVariants(word: string): string[] {
  const base = normalizeFulaText(word).replace(/[^a-z']/g, '');
  if (!base || base.length < 2) return base ? [base] : [];

  const stems = new Set<string>([base]);
  for (const suffix of FULFULDE_CLASS_AND_VERB_SUFFIXES) {
    if (base.endsWith(suffix) && base.length - suffix.length >= 3) {
      stems.add(base.slice(0, base.length - suffix.length));
    }
  }

  const variants = new Set<string>(stems);
  for (const stem of stems) {
    for (const group of CONSONANT_GRADATION_GROUPS) {
      const matchedPrefix = group.find((p) => stem.startsWith(p));
      if (!matchedPrefix) continue;
      const rest = stem.slice(matchedPrefix.length);
      if (rest.length < 2) continue;
      for (const alt of group) {
        variants.add(`${alt}${rest}`);
      }
    }
  }

  return Array.from(variants);
}

export function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) ?? 0) + 1);
  }

  let matches = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) ?? 0;
    if (count > 0) {
      matches++;
      bigramsA.set(bg, count - 1);
    }
  }

  return (2 * matches) / (a.length - 1 + (b.length - 1));
}



export interface HeuristicLanguageDetection {
  language: VoiceLanguage;
  languageName: string;
  confidence: number;
  dialectHint?: string;
  signals: string[];
}

const FULA_MARKERS = [
  'jam',
  'jaaraama',
  'njaaraama',
  'pulaar',
  'pular',
  'fulfulde',
  'fulbe',
  'pulaaku',
  'mido',
  'mbadda',
  'waali',
  'ndiyam',
  'nagge',
  'kosam',
  'deftere',
  'hakkillo',
  'janngude',
  'munyal',
  'welwelo',
  'no',
  'feewi',
  'ina',
  'woodi',
  'hokkam',
  'hol',
  'demngal',
  'biddo',
];

const FRENCH_MARKERS = [
  'bonjour',
  'merci',
  'comment',
  'traduis',
  'traduire',
  'signifie',
  'langue',
  'peul',
  'pourquoi',
  'avec',
  'est-ce',
  'salut',
  'phrase',
];

const ENGLISH_MARKERS = [
  'hello',
  'thank',
  'translate',
  'meaning',
  'what',
  'how',
  'please',
  'fulani',
  'dialect',
  'sentence',
  'grammar',
  'explain',
];

export function detectLanguageHeuristics(text: string): HeuristicLanguageDetection {
  const trimmed = text.trim();
  if (!trimmed) {
    return {
      language: 'ff',
      languageName: 'Fulfulde',
      confidence: 0.4,
      signals: ['empty-input'],
    };
  }

  const arabicChars = (trimmed.match(/[\u0600-\u06FF]/g) ?? []).length;
  if (arabicChars >= 2 && arabicChars >= trimmed.replace(/\s+/g, '').length * 0.25) {
    return {
      language: 'ar',
      languageName: 'Arabic',
      confidence: 0.96,
      signals: ['arabic-script'],
    };
  }

  const signals: string[] = [];
  let ffScore = 0;
  let frScore = 0;
  let enScore = 0;

  if (/[ɓɗƴŋƁƊƳŊ]/.test(trimmed)) {
    ffScore += 4;
    signals.push('fula-implosives');
  }
  if (/(nde|nge|ngal|ngol|ɗam|ɗe|ɗi|ɓe)\b/i.test(trimmed)) {
    ffScore += 1.5;
    signals.push('noun-class-marker');
  }

  const normalizedTokens = normalizeFulaText(trimmed).split(/[\s,.;:!?'"()-]+/).filter(Boolean);
  for (const tok of normalizedTokens) {
    if (FULA_MARKERS.includes(tok)) {
      ffScore += 2;
      signals.push(`ff:${tok}`);
    }
    if (FRENCH_MARKERS.includes(tok)) {
      frScore += 2;
      signals.push(`fr:${tok}`);
    }
    if (ENGLISH_MARKERS.includes(tok)) {
      enScore += 2;
      signals.push(`en:${tok}`);
    }
  }

  if (/[éèêëàâçùûîïœ]/i.test(trimmed)) {
    frScore += 2;
    signals.push('french-diacritics');
  }

  let dialectHint: string | undefined;
  if (/\b(miɗo|ina|no mbadda|jaaraama)\b/i.test(trimmed)) {
    dialectHint = 'pulaar-fuuta-tooro';
  } else if (/\b(ko hono|fota|jarama)\b/i.test(trimmed)) {
    dialectHint = 'pular-fuuta-jalon';
  } else if (/\b(jam waali|fof|sudan|fellata)\b/i.test(trimmed)) {
    dialectHint = 'fulfulde-sudan';
  }

  if (ffScore >= frScore && ffScore >= enScore && ffScore > 0) {
    return {
      language: 'ff',
      languageName: 'Fulfulde',
      confidence: Math.min(0.95, 0.65 + ffScore * 0.06),
      dialectHint,
      signals,
    };
  }
  if (frScore > enScore && frScore > 0) {
    return {
      language: 'fr',
      languageName: 'French',
      confidence: Math.min(0.94, 0.62 + frScore * 0.07),
      signals,
    };
  }
  if (enScore > 0) {
    return {
      language: 'en',
      languageName: 'English',
      confidence: Math.min(0.94, 0.62 + enScore * 0.07),
      signals,
    };
  }

  return {
    language: 'en',
    languageName: 'English',
    confidence: 0.52,
    signals: ['latin-fallback'],
  };
}

export function getDialectById(dialectId: string): DialectDescriptor {
  return FULANI_DIALECTS.find((d) => d.id === dialectId) ?? FULANI_DIALECTS[0];
}

export function formatLexiconContextForPrompt(entries: VerifiedLexemeRecord[]): string {
  if (entries.length === 0) {
    return 'No exact matching records found in the verified or user-trained database for this query. Clearly disclose uncertainty if asked for unverified Fulfulde vocabulary.';
  }
  return entries
    .map((e) => {
      const nc = e.nounClass ? ` [class: ${e.nounClass}]` : '';
      const ajami = e.ajami ? ` | Ajami: ${e.ajami}` : '';
      const trainedTag = e.isTrained
        ? ` [USER-TRAINED w=${(e.trainingWeight ?? 1.8).toFixed(1)}]`
        : '';
      const pron = e.pronunciationGuide ? ` | Speak: "${e.pronunciationGuide}"` : '';
      const ctx = e.usageContext ? ` | Context: ${e.usageContext}` : '';
      return `- ${e.headword} (${e.ipa || '/' + e.headword + '/'}${nc}, ${e.dialectName}${ajami}${trainedTag}): EN="${e.translations.en}" | AR="${e.translations.ar}" | FR="${e.translations.fr}"${pron}${ctx}${
        e.exampleFulfulde ? ` | Ex: "${e.exampleFulfulde}"` : ''
      }`;
    })
    .join('\n');
}

export function buildLiveVoiceSystemInstruction(options: {
  dialectId: string;
  targetLanguage: AssistantTargetLanguage;
  matchedOrTrainedEntries: VerifiedLexemeRecord[];
}): string {
  const dialect = getDialectById(options.dialectId);
  const lexiconContext = formatLexiconContextForPrompt(options.matchedOrTrainedEntries);
  const responseLangDirective =
    options.targetLanguage === 'same'
      ? 'Respond naturally in the same language the speaker uses (Fulfulde, Arabic, English, or French).'
      : `Speak primarily in ${
          options.targetLanguage === 'ff'
            ? 'Fulfulde (Pulaar/Fulfulde)'
            : options.targetLanguage === 'ar'
            ? 'Arabic'
            : options.targetLanguage === 'fr'
            ? 'French'
            : 'English'
        }, incorporating clear Fulfulde examples when helpful.`;

  return [
    'You are FULANI AI Live Voice, an expressive, concise, real-time bilingual/multilingual speech companion for Fulfulde (Pulaar / Pular / Fulfulde), Arabic, English, and French.',
    `Active Dialect Focus: ${dialect.name} (${dialect.region}). ${dialect.orthographyNote}`,
    '',
    'LIVE VOICE & TRAINING RULES:',
    `1. ${responseLangDirective}`,
    '2. Keep spoken responses natural, conversational, warm, and concise (2-4 sentences) for real-time audio dialogue.',
    '3. Prioritize USER-TRAINED and verified Fulfulde words below, strictly respecting each entry pronunciationGuide and IPA when speaking them aloud.',
    '4. NEVER invent Fulfulde words. If a word is not verified or trained, say so honestly or ask the user to teach it.',
    '5. When the speaker asks you to look up a Fulfulde concept or teaches you a new Fulfulde word verbally, call `lookup_fulani_vocabulary` or `save_trained_fulani_word` so it is remembered immediately.',
    '',
    'ACTIVE TRAINED & VERIFIED FULFULDE VOCABULARY:',
    lexiconContext,
  ].join('\n');
}

export function buildVoiceAssistantSystemPrompt(options: {
  dialectId: string;
  sourceLanguage: AssistantLanguageOrAuto;
  targetLanguage: AssistantTargetLanguage;
  mode: AssistantTaskMode;
  matchedEntries: VerifiedLexemeRecord[];
}): string {
  const dialect = getDialectById(options.dialectId);
  const lexiconContext = formatLexiconContextForPrompt(options.matchedEntries);

  const responseLangDirective =
    options.targetLanguage === 'same'
      ? 'Respond in the same language the user writes in (Fulfulde/Pulaar if they write Fulfulde; Arabic if Arabic; English if English; French if French).'
      : `Deliver the primary response in ${
          options.targetLanguage === 'ff'
            ? 'Fulfulde (Pulaar/Fulfulde in UNESCO-1966 Latin script)'
            : options.targetLanguage === 'ar'
            ? 'Arabic'
            : options.targetLanguage === 'fr'
            ? 'French'
            : 'English'
        }.`;

  return [
    'You are FULANI AI, a computational linguist and multilingual voice assistant specializing in Fulfulde (Pulaar / Pular / Fulfulde) alongside Arabic, English, and French.',
    `Active Dialect Focus: ${dialect.name} (${dialect.region}). Orthography: ${dialect.orthographyNote}`,
    `Task Mode: ${options.mode}.`,
    '',
    'STRICT EPISTEMIC & LINGUISTIC RULES:',
    '1. Prioritize the verified dictionary database and USER-TRAINED vocabulary entries listed below above all else.',
    '2. NEVER invent Fulfulde vocabulary or present unverified guesses as academically settled.',
    '3. Explicitly distinguish verified lexicon entries ("verified") from dialectal variants or uncertain interpretations ("partial" or "uncertain").',
    '4. When a Fulfulde word or request has regional ambiguity (e.g. multiple dialect meanings or unclear noun class), set a polite clarification question in `clarificationQuestion` rather than guessing.',
    '5. For translations, give the translation first, followed by a concise note on noun class, orthography (ɓ/ɗ/ƴ/ŋ), or dialect variation.',
    '6. When correcting Fulfulde spelling or grammar, explain politely and preserve natural spoken cadence.',
    `7. ${responseLangDirective}`,
    '8. Write clean plain text in the response field without markdown asterisks (**).',
    '',
    'VERIFIED & TRAINED DICTIONARY RECORDS MATCHED FOR THIS TURN:',
    lexiconContext,
  ].join('\n');
}

export function isValidVoiceLanguage(value: unknown): value is VoiceLanguage {
  return value === 'ff' || value === 'ar' || value === 'en' || value === 'fr';
}

export interface ChatRequestValidation {
  valid: boolean;
  error?: string;
  message: string;
  dialectId: string;
  sourceLanguage: AssistantLanguageOrAuto;
  targetLanguage: AssistantTargetLanguage;
  mode: AssistantTaskMode;
  history: { role: 'user' | 'model'; text: string }[];
  extraEntries: VerifiedLexemeRecord[];
}

export function parseVerifiedLexemeArray(
  rawList: unknown,
  defaultDialectId: string,
  markTrained: boolean
): VerifiedLexemeRecord[] {
  const out: VerifiedLexemeRecord[] = [];
  if (!Array.isArray(rawList)) return out;

  for (const item of rawList.slice(0, 60)) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Record<string, unknown>;
    if (
      typeof e.headword === 'string' &&
      e.headword.trim() &&
      e.translations &&
      typeof e.translations === 'object'
    ) {
      const tr = e.translations as Record<string, unknown>;
      const rawWeight = typeof e.trainingWeight === 'number' ? e.trainingWeight : markTrained ? 1.8 : 1.0;
      out.push({
        id: typeof e.id === 'string' && e.id.trim() ? e.id.slice(0, 80) : normalizeFulaText(e.headword),
        headword: e.headword.trim().slice(0, 120),
        ajami: typeof e.ajami === 'string' ? e.ajami.trim().slice(0, 120) : undefined,
        ipa: typeof e.ipa === 'string' ? e.ipa.trim().slice(0, 120) : '',
        pronunciationGuide:
          typeof e.pronunciationGuide === 'string' && e.pronunciationGuide.trim()
            ? e.pronunciationGuide.trim().slice(0, 200)
            : undefined,
        usageContext:
          typeof e.usageContext === 'string' && e.usageContext.trim()
            ? e.usageContext.trim().slice(0, 500)
            : undefined,
        partOfSpeech: typeof e.partOfSpeech === 'string' ? e.partOfSpeech.slice(0, 32) : 'noun',
        nounClass: typeof e.nounClass === 'string' ? e.nounClass.slice(0, 32) : undefined,
        dialectId: typeof e.dialectId === 'string' ? e.dialectId.slice(0, 64) : defaultDialectId,
        dialectName: typeof e.dialectName === 'string' ? e.dialectName.slice(0, 80) : '',
        translations: {
          en: typeof tr.en === 'string' ? tr.en.slice(0, 300) : '',
          ar: typeof tr.ar === 'string' ? tr.ar.slice(0, 300) : '',
          fr: typeof tr.fr === 'string' ? tr.fr.slice(0, 300) : '',
        },
        exampleFulfulde:
          typeof e.exampleFulfulde === 'string'
            ? e.exampleFulfulde.slice(0, 300)
            : typeof e.exampleSentence === 'string'
            ? e.exampleSentence.slice(0, 300)
            : undefined,
        trainingWeight: Math.max(0.5, Math.min(5.0, rawWeight)),
        isTrained: markTrained || Boolean(e.isTrained),
        sourceType:
          e.sourceType === 'core' ||
          e.sourceType === 'dictionary' ||
          e.sourceType === 'trained' ||
          e.sourceType === 'learning'
            ? e.sourceType
            : markTrained
            ? 'trained'
            : 'dictionary',
        knowledgeStatus:
          e.knowledgeStatus === 'proposed' ||
          e.knowledgeStatus === 'under_review' ||
          e.knowledgeStatus === 'approved' ||
          e.knowledgeStatus === 'disputed' ||
          e.knowledgeStatus === 'corrected' ||
          e.knowledgeStatus === 'dialect_specific'
            ? e.knowledgeStatus
            : undefined,
        sourceName: typeof e.sourceName === 'string' ? e.sourceName.slice(0, 140) : undefined,
      });
    }
  }
  return out;
}

export function validateAiChatRequest(body: unknown): ChatRequestValidation {
  const fallback: ChatRequestValidation = {
    valid: false,
    message: '',
    dialectId: FULANI_DIALECTS[0].id,
    sourceLanguage: 'auto',
    targetLanguage: 'same',
    mode: 'chat',
    history: [],
    extraEntries: [],
  };

  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Request payload must be a JSON object.' };
  }

  const record = body as Record<string, unknown>;
  const message = typeof record.message === 'string' ? record.message.trim() : '';
  if (!message) {
    return { ...fallback, error: 'Message text is required.' };
  }
  if (message.length > 2000) {
    return { ...fallback, error: 'Message must be 2000 characters or fewer.' };
  }

  const dialectCandidate = typeof record.dialectId === 'string' ? record.dialectId.trim() : '';
  const dialectId = FULANI_DIALECTS.some((d) => d.id === dialectCandidate)
    ? dialectCandidate
    : FULANI_DIALECTS[0].id;

  const sourceLanguage: AssistantLanguageOrAuto =
    record.sourceLanguage === 'auto' || isValidVoiceLanguage(record.sourceLanguage)
      ? record.sourceLanguage
      : 'auto';

  const targetLanguage: AssistantTargetLanguage =
    record.targetLanguage === 'same' || isValidVoiceLanguage(record.targetLanguage)
      ? record.targetLanguage
      : 'same';

  const validModes: AssistantTaskMode[] = ['chat', 'translate', 'grammar', 'dialect'];
  const mode: AssistantTaskMode = validModes.includes(record.mode as AssistantTaskMode)
    ? (record.mode as AssistantTaskMode)
    : 'chat';

  const history: { role: 'user' | 'model'; text: string }[] = [];
  if (Array.isArray(record.history)) {
    for (const item of record.history.slice(-16)) {
      if (!item || typeof item !== 'object') continue;
      const turn = item as Record<string, unknown>;
      if ((turn.role === 'user' || turn.role === 'model') && typeof turn.text === 'string') {
        const clean = turn.text.trim().slice(0, 3000);
        if (clean) history.push({ role: turn.role, text: clean });
      }
    }
  }

  const extraEntries = [
    ...parseVerifiedLexemeArray(record.lexiconEntries, dialectId, false),
    ...parseVerifiedLexemeArray(record.trainedLexemes, dialectId, true),
  ];

  return {
    valid: true,
    message,
    dialectId,
    sourceLanguage,
    targetLanguage,
    mode,
    history,
    extraEntries,
  };
}

export interface TranslateRequestValidation {
  valid: boolean;
  error?: string;
  text: string;
  sourceLanguage: AssistantLanguageOrAuto;
  targetLanguage: VoiceLanguage;
  dialectId: string;
  extraEntries: VerifiedLexemeRecord[];
}

export function validateTranslateRequest(body: unknown): TranslateRequestValidation {
  const fallback: TranslateRequestValidation = {
    valid: false,
    text: '',
    sourceLanguage: 'auto',
    targetLanguage: 'ff',
    dialectId: FULANI_DIALECTS[0].id,
    extraEntries: [],
  };

  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Request payload must be a JSON object.' };
  }
  const record = body as Record<string, unknown>;
  const text = typeof record.text === 'string' ? record.text.trim() : '';
  if (!text) {
    return { ...fallback, error: 'Text to translate is required.' };
  }
  if (text.length > 2000) {
    return { ...fallback, error: 'Text must be 2000 characters or fewer.' };
  }

  const sourceLanguage: AssistantLanguageOrAuto =
    record.sourceLanguage === 'auto' || isValidVoiceLanguage(record.sourceLanguage)
      ? record.sourceLanguage
      : 'auto';
  const targetLanguage: VoiceLanguage = isValidVoiceLanguage(record.targetLanguage)
    ? record.targetLanguage
    : 'ff';
  const dialectCandidate = typeof record.dialectId === 'string' ? record.dialectId.trim() : '';
  const dialectId = FULANI_DIALECTS.some((d) => d.id === dialectCandidate)
    ? dialectCandidate
    : FULANI_DIALECTS[0].id;

  const extraEntries = [
    ...parseVerifiedLexemeArray(record.lexiconEntries, dialectId, false),
    ...parseVerifiedLexemeArray(record.trainedLexemes, dialectId, true),
  ];

  return {
    valid: true,
    text,
    sourceLanguage,
    targetLanguage,
    dialectId,
    extraEntries,
  };
}

export interface TrainAnalyzeValidation {
  valid: boolean;
  error?: string;
  rawInput: string;
  dialectId: string;
  extraEntries: VerifiedLexemeRecord[];
}

export function validateTrainAnalyzeRequest(body: unknown): TrainAnalyzeValidation {
  const fallback: TrainAnalyzeValidation = {
    valid: false,
    rawInput: '',
    dialectId: FULANI_DIALECTS[0].id,
    extraEntries: [],
  };

  if (!body || typeof body !== 'object') {
    return { ...fallback, error: 'Request payload must be a JSON object.' };
  }
  const record = body as Record<string, unknown>;
  const rawInput = typeof record.rawInput === 'string' ? record.rawInput.trim() : '';
  if (!rawInput || rawInput.length > 500) {
    return { ...fallback, error: 'Provide a Fulfulde word or phrase between 1 and 500 characters.' };
  }

  const dialectCandidate = typeof record.dialectId === 'string' ? record.dialectId.trim() : '';
  const dialectId = FULANI_DIALECTS.some((d) => d.id === dialectCandidate)
    ? dialectCandidate
    : FULANI_DIALECTS[0].id;

  const extraEntries = [
    ...parseVerifiedLexemeArray(record.lexiconEntries, dialectId, false),
    ...parseVerifiedLexemeArray(record.trainedLexemes, dialectId, true),
  ];

  return {
    valid: true,
    rawInput,
    dialectId,
    extraEntries,
  };
}
