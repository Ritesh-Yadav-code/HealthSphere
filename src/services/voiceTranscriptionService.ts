import { GoogleGenerativeAI } from '@google/generative-ai';
import type { LanguageCode } from '../constants/voiceContent';

export interface TranscriptionResult {
  text: string;
  isLanguageMismatch: boolean;
  isEmpty: boolean;
}

export interface TranscriptionOptions {
  audioBlob: Blob;
  mimeType: string;
  language: LanguageCode;
  signal?: AbortSignal;
}

/**
 * Converts a Blob to a raw Base64 string without data-URL prefix.
 */
function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      if (!result) {
        resolve('');
        return;
      }
      const parts = result.split(',');
      resolve(parts.length > 1 ? parts[1] : parts[0]);
    };
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(blob);
  });
}

/**
 * Lazily retrieves the Generative Model instance.
 */
function getGenerativeModel(modelName: string) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
    throw new Error('MISSING_API_KEY');
  }

  const genAI = new GoogleGenerativeAI(apiKey.trim());
  return genAI.getGenerativeModel({ model: modelName });
}

export class VoiceTranscriptionService {
  /**
   * Builds the strict transcription prompt for the specified language.
   */
  private buildPrompt(language: LanguageCode): string {
    const languageConfig = {
      te: {
        name: 'Telugu',
        script: 'Telugu script (తెలుగు లిపి)',
        tag: 'te-IN',
      },
      hi: {
        name: 'Hindi',
        script: 'Devanagari script (देवनागरी लिपि)',
        tag: 'hi-IN',
      },
      en: {
        name: 'English',
        script: 'Latin script',
        tag: 'en-IN',
      },
    }[language];

    return `
You are an expert speech-to-text transcriber for HealthSphere Healthcare.
Selected Target Language: ${languageConfig.name} (${languageConfig.tag}).
Script: ${languageConfig.script}.

MANDATORY RULES:
1. Transcribe the speech VERBATIM into ${languageConfig.name} using ${languageConfig.script}.
2. Keep code-mixed English words (e.g. "fever", "tablet", "blood pressure", "doctor", "sugar", "pain", dosages) exactly as spoken.
3. Do NOT translate, summarize, correct, answer, diagnose, or advise.
4. If a word or phrase is inaudible or muffled, write [unclear]. Never invent missing words.
5. If the audio contains only silence, background noise, or no recognizable speech, return an empty string "". Do NOT output explanations or invented text.
6. If the audio is spoken clearly in a language other than ${languageConfig.name}, output exactly: [LANGUAGE_MISMATCH]
`;
  }

  /**
   * Transcribes an in-memory audio Blob via the Google Gemini API.
   * Tries gemini-3.5-transcribe first, falling back to gemini-3.5-flash-lite if unavailable.
   */
  public async transcribeAudio(options: TranscriptionOptions): Promise<TranscriptionResult> {
    const { audioBlob, mimeType, language, signal } = options;

    if (signal?.aborted) {
      throw new DOMException('Transcription cancelled by user', 'AbortError');
    }

    const base64Audio = await blobToBase64(audioBlob);
    if (!base64Audio || base64Audio.length === 0) {
      return { text: '', isLanguageMismatch: false, isEmpty: true };
    }

    if (signal?.aborted) {
      throw new DOMException('Transcription cancelled by user', 'AbortError');
    }

    const prompt = this.buildPrompt(language);

    // Normalize mimeType for Gemini inlineData
    // e.g. "audio/webm;codecs=opus" -> "audio/webm"
    const cleanMimeType = mimeType.split(';')[0].trim() || 'audio/webm';

    const candidateModels = ['gemini-3.5-transcribe', 'gemini-3.5-flash-lite'];
    let lastError: unknown = null;

    for (const modelName of candidateModels) {
      if (signal?.aborted) {
        throw new DOMException('Transcription cancelled by user', 'AbortError');
      }

      try {
        const model = getGenerativeModel(modelName);

        // Execute generation with timeout
        const generatePromise = model.generateContent([
          {
            inlineData: {
              mimeType: cleanMimeType,
              data: base64Audio,
            },
          },
          {
            text: prompt,
          },
        ]);

        const timeoutPromise = new Promise<never>((_, reject) => {
          const timer = setTimeout(() => {
            reject(new Error('TIMEOUT'));
          }, 25000);

          if (signal) {
            signal.addEventListener('abort', () => {
              clearTimeout(timer);
              reject(new DOMException('Transcription aborted', 'AbortError'));
            });
          }
        });

        const result = await Promise.race([generatePromise, timeoutPromise]);
        const response = await result.response;
        const rawText = (response.text() || '').trim();

        // Check for language mismatch token
        if (rawText.includes('[LANGUAGE_MISMATCH]')) {
          return {
            text: '',
            isLanguageMismatch: true,
            isEmpty: true,
          };
        }

        // Clean out quotes or trailing whitespace
        const cleanedText = rawText.replace(/^["']|["']$/g, '').trim();

        return {
          text: cleanedText,
          isLanguageMismatch: false,
          isEmpty: cleanedText.length === 0,
        };
      } catch (err: unknown) {
        lastError = err;
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }
        // If timeout or error, attempt next candidate model
        console.warn(`Model ${modelName} failed, trying fallback if available:`, err);
      }
    }

    // If both failed, rethrow user-safe error
    if (lastError instanceof Error) {
      throw lastError;
    }
    throw new Error('NETWORK_ERROR');
  }
}

export const voiceTranscriptionService = new VoiceTranscriptionService();
