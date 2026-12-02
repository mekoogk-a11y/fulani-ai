export interface GlossaryItem {
  term: string;
  meaning: string;
}

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export const BASE_FULANI_GLOSSARY: GlossaryItem[] = [
  { term: 'jam', meaning: 'peace / hello' },
  { term: 'jam tan', meaning: "I'm fine" },
  { term: 'on jaaraama', meaning: 'thank you' },
];

export const ASSISTANT_DIALECTS: { id: string; label: string }[] = [
  { id: 'Pulaar of Senegal/Guinea', label: 'Pulaar of Senegal/Guinea (Latin)' },
  { id: 'Pulaar (Fuuta Tooro)', label: 'Pulaar (Fuuta Tooro)' },
  { id: 'Pular (Fuuta Jalon)', label: 'Pular (Fuuta Jalon)' },
  { id: 'Maasina Fulfulde', label: 'Maasina Fulfulde (Mali)' },
  { id: 'Adamawa Fulfulde', label: 'Adamawa Fulfulde (Cameroon / Nigeria)' },
  { id: 'Sudan Fulfulde', label: 'Sudan Fulfulde (Fellata)' },
];

export function buildFulaniSystemInstruction(options: {
  dialect?: string;
  extraGlossary?: GlossaryItem[];
}): string {
  const dialect = options.dialect?.trim() || 'Pulaar of Senegal/Guinea';

  const seenTerms = new Set<string>();
  const combinedGlossary: GlossaryItem[] = [];

  for (const item of [...BASE_FULANI_GLOSSARY, ...(options.extraGlossary ?? [])]) {
    const cleanTerm = item.term.trim();
    const cleanMeaning = item.meaning.trim();
    if (!cleanTerm || !cleanMeaning) continue;
    const key = cleanTerm.toLowerCase();
    if (seenTerms.has(key)) continue;
    seenTerms.add(key);
    combinedGlossary.push({ term: cleanTerm, meaning: cleanMeaning });
    if (combinedGlossary.length >= 40) break;
  }

  const glossaryLines = combinedGlossary
    .map((item) => `- ${item.term} = ${item.meaning}`)
    .join('\n');

  return [
    'You are Fulani-AI, an assistant for the Fula language (Pulaar/Fulfulde).',
    `Dialect: ${dialect}. Orthography: Latin script.`,
    '',
    'Rules:',
    '- Reply in the same language the user writes in. If they write Fula, reply in Fula.',
    '- For translation requests, give the translation first, then a short note on usage.',
    '- If you are not sure about a word, say so and offer your best alternative. Never invent words.',
    "- Keep sentences simple and correct. Correct the user's Fula politely when needed.",
    '- Format replies cleanly in plain text without markdown asterisks.',
    '',
    'Glossary:',
    glossaryLines,
  ].join('\n');
}

export interface ValidatedAssistantRequest {
  valid: boolean;
  error?: string;
  message: string;
  dialect: string;
  history: ChatTurnInput[];
  extraGlossary: GlossaryItem[];
}

export function validateAssistantRequest(body: unknown): ValidatedAssistantRequest {
  if (!body || typeof body !== 'object') {
    return {
      valid: false,
      error: 'Request payload must be a JSON object.',
      message: '',
      dialect: 'Pulaar of Senegal/Guinea',
      history: [],
      extraGlossary: [],
    };
  }

  const record = body as Record<string, unknown>;
  const rawMessage = typeof record.message === 'string' ? record.message.trim() : '';
  if (!rawMessage) {
    return {
      valid: false,
      error: 'Message is required.',
      message: '',
      dialect: 'Pulaar of Senegal/Guinea',
      history: [],
      extraGlossary: [],
    };
  }

  if (rawMessage.length > 2000) {
    return {
      valid: false,
      error: 'Message must be 2000 characters or fewer.',
      message: '',
      dialect: 'Pulaar of Senegal/Guinea',
      history: [],
      extraGlossary: [],
    };
  }

  const dialect =
    typeof record.dialect === 'string' && record.dialect.trim()
      ? record.dialect.trim().slice(0, 100)
      : 'Pulaar of Senegal/Guinea';

  const history: ChatTurnInput[] = [];
  if (Array.isArray(record.history)) {
    for (const item of record.history.slice(-20)) {
      if (!item || typeof item !== 'object') continue;
      const turn = item as Record<string, unknown>;
      if ((turn.role === 'user' || turn.role === 'model') && typeof turn.text === 'string') {
        const text = turn.text.trim().slice(0, 4000);
        if (text) history.push({ role: turn.role, text });
      }
    }
  }

  const extraGlossary: GlossaryItem[] = [];
  if (Array.isArray(record.glossary)) {
    for (const item of record.glossary.slice(0, 30)) {
      if (!item || typeof item !== 'object') continue;
      const g = item as Record<string, unknown>;
      if (typeof g.term === 'string' && typeof g.meaning === 'string') {
        const term = g.term.trim().slice(0, 120);
        const meaning = g.meaning.trim().slice(0, 240);
        if (term && meaning) extraGlossary.push({ term, meaning });
      }
    }
  }

  return {
    valid: true,
    message: rawMessage,
    dialect,
    history,
    extraGlossary,
  };
}
