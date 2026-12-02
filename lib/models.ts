const FAMILIES = [
  [
    'gemini-3.6-flash',
    'gemini-3.5-flash',
    'gemini-3.7-flash',
    'gemini-3.8-flash',
  ],
  ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
] as const;

export const TRIAL_MODELS = {
  'groq:openai/gpt-oss-120b': {
    provider: 'groq',
    id: 'openai/gpt-oss-120b',
    label: 'GPT-OSS 120B · Groq',
  },
  'groq:openai/gpt-oss-20b': {
    provider: 'groq',
    id: 'openai/gpt-oss-20b',
    label: 'GPT-OSS 20B · Groq',
  },
  'openrouter:nvidia/nemotron-3.5-super-vl-20261015:free': {
    provider: 'openrouter',
    id: 'nvidia/nemotron-3.5-super-vl-20261015:free',
    label: 'Nemotron 3.5 Super VL · OpenRouter',
  },
  'openrouter:inclusionai/ling-3.2-flash:free': {
    provider: 'openrouter',
    id: 'inclusionai/ling-3.2-flash:free',
    label: 'Ling 3.2 Flash · OpenRouter',
  },
  'local:claude-opus': {
    provider: 'local',
    id: 'opus',
    label: 'Claude Opus · local',
  },
} as const;

type TrialModel = keyof typeof TRIAL_MODELS;

export function isTrialModel(id: string): id is TrialModel {
  return Object.hasOwn(TRIAL_MODELS, id);
}

export const DRAFTING_MODELS = [
  ...FAMILIES.flat(),
  ...Object.keys(TRIAL_MODELS).filter(isTrialModel),
];
export type DraftingModel = (typeof DRAFTING_MODELS)[number];

export function fallbackChain(model: DraftingModel): DraftingModel[] {
  if (isTrialModel(model)) return [model];
  const family = FAMILIES.find((f) =>
    (f as readonly string[]).includes(model),
  )!;
  return [model, ...family.filter((id) => id !== model)];
}

export function thinkingLevel(model: string): 'low' | null {
  return (FAMILIES[0] as readonly string[]).includes(model) ? 'low' : null;
}

const MODEL_FLEETS = {
  gemini: 'Gemini fleet',
  groq: 'Groq fleet',
  openrouter: 'OpenRouter fleet',
} as const;

export const MODEL_PLANS = [
  'gemini',
  'groq',
  'openrouter',
  ...DRAFTING_MODELS,
] as const;
export type ModelPlan = (typeof MODEL_PLANS)[number];
export const isModelPlan = (value: string): value is ModelPlan =>
  (MODEL_PLANS as readonly string[]).includes(value);
export type ModelPreference = DraftingModel | { plan: ModelPlan };

export const GEMINI_FIND = FAMILIES[0][0];
export const GEMINI_WRITE = FAMILIES[1][0];

export function modelsFor(
  preference: ModelPreference | null | undefined,
  defaults: DraftingModel[],
): DraftingModel[] {
  if (!preference) return defaults;
  if (typeof preference === 'string') return fallbackChain(preference);
  const { plan } = preference;
  if (plan === 'gemini') return defaults;
  if (plan === 'groq' || plan === 'openrouter')
    return DRAFTING_MODELS.filter(
      (id) => isTrialModel(id) && TRIAL_MODELS[id].provider === plan,
    );
  if (!isTrialModel(plan)) return fallbackChain(plan);
  const { provider } = TRIAL_MODELS[plan];
  if (provider === 'local') return [plan];
  return [
    plan,
    ...modelsFor({ plan: provider }, []).filter((id) => id !== plan),
  ];
}

export function modelPlanLabel(plan: ModelPlan): string {
  return plan === 'gemini' || plan === 'groq' || plan === 'openrouter'
    ? MODEL_FLEETS[plan]
    : isTrialModel(plan)
      ? TRIAL_MODELS[plan].label
      : plan;
}

export function availableModelPlan(plan: ModelPlan, models: DraftingModel[]) {
  return modelsFor({ plan }, [GEMINI_FIND]).every((id) => models.includes(id));
}

export function modelPlanShortLabel(plan: ModelPlan): string {
  if (plan === 'gemini' || plan === 'groq' || plan === 'openrouter')
    return MODEL_FLEETS[plan];
  if (isTrialModel(plan)) return TRIAL_MODELS[plan].label.split(' · ')[0]!;
  return plan
    .replace(/^gemini-/, 'Gemini ')
    .replace(/-flash-lite$/, ' Flash-Lite')
    .replace(/-flash$/, ' Flash');
}
