import Groq from 'groq-sdk';
import { CONFIG } from './config';

const groq = new Groq({ apiKey: CONFIG.GROQ_API_KEY });

export async function transcribeAudio(buffer: Buffer): Promise<string> {
  try {
    const blob = new Blob([new Uint8Array(buffer)], { type: 'audio/ogg' });
    const file = new File([blob], 'voice.ogg', { type: 'audio/ogg' });

    const transcription = await groq.audio.transcriptions.create({
      file,
      model: 'whisper-large-v3',
      language: 'en',
    });

    return transcription.text || '[could not transcribe]';
  } catch (err) {
    console.error('Voice transcription failed:', err);
    return '[could not transcribe voice note]';
  }
}