export const CONFIG = {
  BOT_JID: process.env.BOT_JID || '100657390428302@lid',
  BOT_NAME: (process.env.BOT_NAME || '@elly').toLowerCase(),
  GROQ_API_KEY: (() => {
    const key = process.env.GROQ_API_KEY;
    if (!key) throw new Error('GROQ_API_KEY is required in .env');
    return key;
  })(),
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  HEALTH_PORT: parseInt(process.env.HEALTH_PORT || '4000', 10),
  MAX_MEDIA_BYTES: 20 * 1024 * 1024,
  LLM_TIMEOUT_MS: 30_000,
};