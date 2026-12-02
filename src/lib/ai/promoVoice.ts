export type PromoMaleVoiceId = 'Fenrir' | 'Charon' | 'Puck';

export interface PromoVoiceProfile {
  id: PromoMaleVoiceId;
  labelAr: string;
  labelEn: string;
  labelFr: string;
  labelFf: string;
  stylePrompt: string;
}

export const DEFAULT_SUDANESE_PROMO_SCRIPT =
  'يا أهلنا وإخواننا في كل مكان، داخل السودان وخارجه... اللغة الفولانية هي هويتنا وتراثنا الأصيل، ومن واجبنا نحفظها للأجيال الجاية! عشان كده أطلقنا مشروع FULANI AI — فولاني للذكاء الاصطناعي؛ قاموس ذكي، وأطلس للهجات، ومساعد ذكي يخدم لغتنا في العالم الرقمي. يلا نقيف كلنا يد واحدة وندعم المشروع عبر بنك الخرطوم، رقم الحساب 2813955، أو تواصلوا معانا طوالي في واتساب. معاً نحفظ لغتنا، ونبني مستقبلها!';

export const PROMO_MALE_VOICES: PromoVoiceProfile[] = [
  {
    id: 'Fenrir',
    labelAr: 'صوت رجالي عميق وحماسي (Fenrir)',
    labelEn: 'Deep Enthusiastic Male (Fenrir)',
    labelFr: 'Voix masculine grave & enthousiaste (Fenrir)',
    labelFf: 'Daande worɓe luggunde e cuusal (Fenrir)',
    stylePrompt:
      'Enthusiastic, passionate, deep-voiced Sudanese Arabic male commercial announcer delivering an inspiring radio promo in warm Sudanese dialect with crisp diction and energetic pacing.',
  },
  {
    id: 'Charon',
    labelAr: 'صوت إذاعي رصين ومؤثر (Charon)',
    labelEn: 'Authoritative Broadcast Male (Charon)',
    labelFr: 'Voix de présentateur posée (Charon)',
    labelFf: 'Daande rajo laaɓtunde (Charon)',
    stylePrompt:
      'Confident, warm, authoritative Sudanese Arabic male broadcaster reading a community campaign spot in Sudanese dialect with strong emotional conviction.',
  },
  {
    id: 'Puck',
    labelAr: 'صوت شبابي حيوي ومُلهِم (Puck)',
    labelEn: 'Energetic Youthful Male (Puck)',
    labelFr: 'Voix masculine dynamique (Puck)',
    labelFf: 'Daande sukaaɓe yaawnde (Puck)',
    stylePrompt:
      'Upbeat, spirited, energetic young Sudanese Arabic male presenter delivering an exciting digital initiative promo in natural Sudanese dialect.',
  },
];

export const VALID_PROMO_VOICE_IDS: PromoMaleVoiceId[] = ['Fenrir', 'Charon', 'Puck'];

export interface ValidatedPromoVoiceRequest {
  valid: boolean;
  error?: string;
  script: string;
  voiceName: PromoMaleVoiceId;
  style: string;
}

export function getPromoVoiceStyle(voiceName: PromoMaleVoiceId): string {
  const matched = PROMO_MALE_VOICES.find((v) => v.id === voiceName);
  return (matched ?? PROMO_MALE_VOICES[0]).stylePrompt;
}

export function validatePromoVoiceRequest(body: unknown): ValidatedPromoVoiceRequest {
  const defaultVoice: PromoMaleVoiceId = 'Fenrir';
  if (!body || typeof body !== 'object') {
    return {
      valid: false,
      error: 'Request payload must be a JSON object.',
      script: '',
      voiceName: defaultVoice,
      style: getPromoVoiceStyle(defaultVoice),
    };
  }

  const record = body as Record<string, unknown>;
  const rawScript =
    typeof record.script === 'string'
      ? record.script.trim()
      : DEFAULT_SUDANESE_PROMO_SCRIPT;

  if (!rawScript) {
    return {
      valid: false,
      error: 'Promo script text is required.',
      script: '',
      voiceName: defaultVoice,
      style: getPromoVoiceStyle(defaultVoice),
    };
  }

  if (rawScript.length > 1500) {
    return {
      valid: false,
      error: 'Promo script must be 1500 characters or fewer.',
      script: '',
      voiceName: defaultVoice,
      style: getPromoVoiceStyle(defaultVoice),
    };
  }

  const requestedVoice = typeof record.voiceName === 'string' ? record.voiceName.trim() : '';
  const voiceName: PromoMaleVoiceId = VALID_PROMO_VOICE_IDS.includes(
    requestedVoice as PromoMaleVoiceId
  )
    ? (requestedVoice as PromoMaleVoiceId)
    : defaultVoice;

  return {
    valid: true,
    script: rawScript,
    voiceName,
    style: getPromoVoiceStyle(voiceName),
  };
}
