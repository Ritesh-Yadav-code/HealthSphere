import { GoogleGenerativeAI } from '@google/generative-ai';
import type { 
  ClinicalFact, 
  ExtractionTurnResult, 
  ConversationTurn,
  FactCategory,
  FactStatus
} from '../types/clinicalVoice';
import type { LanguageCode, RoleCode } from '../constants/voiceContent';

export interface ExtractionOptions {
  userMessage: string;
  existingFacts: ClinicalFact[];
  language: LanguageCode;
  role: RoleCode;
  questionCount: number;
  conversationHistory: ConversationTurn[];
  signal?: AbortSignal;
}

function getGenerativeModel(modelName = 'gemini-3.5-flash-lite') {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim() === '') {
    throw new Error('MISSING_API_KEY');
  }

  const genAI = new GoogleGenerativeAI(apiKey.trim());
  return genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.2, // low temperature for precise extraction
    },
  });
}

export class VoiceExtractionService {
  /**
   * Builds the clinical extraction prompt.
   */
  private buildPrompt(options: ExtractionOptions): string {
    const { userMessage, existingFacts, language, role, questionCount, conversationHistory } = options;

    const langName = { te: 'Telugu', hi: 'Hindi', en: 'English' }[language];
    const scriptName = { te: 'Telugu script (తెలుగు)', hi: 'Devanagari script (हिन्दी)', en: 'English Latin' }[language];

    const existingFactsJson = JSON.stringify(
      existingFacts.map(f => ({
        id: f.id,
        category: f.category,
        status: f.status,
        patientWording: f.patientWording,
        normalizedValue: f.normalizedValue,
        detail: f.detail,
      })),
      null,
      2
    );

    const historyFormatted = conversationHistory
      .slice(-4)
      .map(h => `${h.speaker.toUpperCase()}: ${h.text}`)
      .join('\n');

    return `
You are the HealthSphere Clinical Voice Extraction Engine.
Target Language: ${langName} (${scriptName}).
User Role: ${role === 'helper' ? 'Helper speaking on behalf of a patient' : 'Patient speaking for themselves'}.
Current Question Count: ${questionCount} of 3 maximum allowed clarification questions.

Existing Confirmed Facts in App Memory:
${existingFactsJson}

Recent Conversation:
${historyFormatted || 'None'}

Latest User Statement:
"${userMessage}"

CRITICAL CLINICAL RULES:
1. REPLY TEXT:
   - Provide a supportive, empathetic, brief reply in ${langName} using ${scriptName}.
   ${role === 'helper' ? '- Refer to the patient in 3rd person (e.g. "వారికి / मरीज़ को / the patient").' : '- Speak directly to the patient.'}
   - Never provide a final medical diagnosis or prescribe medications.

2. FACT EXTRACTION & UPDATES:
   - Identify symptoms, medications, durations, or allergies mentioned.
   - If a fact was previously recorded and the user changes a detail (e.g. fever was 2 days, now says 3 days), put it in "corrected".
   - If a new fact is mentioned, put it in "added".
   - If the user explicitly denies a symptom (e.g. "no chest pain", "తలనొప్పి లేదు", "खाँसी नहीं है"), status is "denied".
   - If the user is unsure or doesn't know a name or dose, status is "unsure" or record detail as "name unknown" / "dose unknown".
   - DO NOT INVENT missing medication names, dosages, or durations.
   - DO NOT add unmentioned symptoms. Only extract what the user explicitly stated.
   - "patientWording" MUST be the exact words used by the user.
   - "normalizedValue" MUST be standardized clinical English (e.g. "Fever (High grade)", "Paracetamol", "Headache").

3. FOLLOW-UP QUESTIONS:
   - If Current Question Count >= 3, you MUST set "nextQuestion": null and "isConsultationComplete": true.
   - If Current Question Count < 3 and key clinical details (like symptom duration or whether medications were taken) are missing, you may ask EXACTLY ONE question.
   - NEVER ask compound or multi-part questions (e.g. "Do you have headache or vomiting?" is strictly forbidden).
   - If the user previously answered "I don't know", accept it and DO NOT ask about that detail again.

4. URGENT SYMPTOMS:
   - Set "isUrgent": true if the statement describes active, un-negated chest pain, severe shortness of breath, stroke signs, or severe bleeding.

RETURN VALID JSON STRICTLY FOLLOWING THIS SCHEMA:
{
  "replyText": "Short supportive acknowledgment in ${langName}",
  "isUrgent": false,
  "urgentReason": "",
  "factUpdates": {
    "added": [
      {
        "id": "slug_identifier",
        "category": "symptom | medication | duration | allergy | medical_history",
        "status": "present | denied | unsure | declined",
        "patientWording": "exact patient words",
        "normalizedValue": "standardized English value",
        "detail": "optional details such as duration or dosage"
      }
    ],
    "corrected": [
      {
        "id": "existing_slug_to_update",
        "category": "symptom | medication | duration | allergy | medical_history",
        "status": "present | denied | unsure | declined",
        "patientWording": "updated patient wording",
        "normalizedValue": "standardized English value",
        "detail": "updated details"
      }
    ],
    "removed": []
  },
  "nextQuestion": "Exactly one follow-up question in ${langName}, or null if complete",
  "nextQuestionTopic": "topic_slug or null",
  "isConsultationComplete": false
}
`;
  }

  /**
   * Sanitizes and parses JSON from Gemini output.
   */
  private parseResponse(rawText: string, language: LanguageCode): ExtractionTurnResult {
    let cleanJson = rawText.trim();

    // Strip markdown code fences if model wrapped the JSON
    if (cleanJson.startsWith('```json')) {
      cleanJson = cleanJson.replace(/^```json\s*/, '').replace(/\s*```$/, '');
    } else if (cleanJson.startsWith('```')) {
      cleanJson = cleanJson.replace(/^```\s*/, '').replace(/\s*```$/, '');
    }

    try {
      const parsed = JSON.parse(cleanJson);

      const replyText = typeof parsed.replyText === 'string' && parsed.replyText.trim()
        ? parsed.replyText.trim()
        : {
            te: 'ధన్యవాదాలు. మీ వివరాలు నమోదు చేయబడ్డాయి.',
            hi: 'धन्यवाद। आपका विवरण दर्ज कर लिया गया है।',
            en: 'Thank you. Your details have been recorded.',
          }[language];

      const factUpdates = {
        added: Array.isArray(parsed.factUpdates?.added)
          ? parsed.factUpdates.added.map((f: any) => ({
              id: String(f.id || f.normalizedValue || Date.now()).toLowerCase().replace(/\s+/g, '_'),
              category: (f.category || 'symptom') as FactCategory,
              status: (f.status || 'present') as FactStatus,
              patientWording: String(f.patientWording || ''),
              normalizedValue: String(f.normalizedValue || f.id || 'Symptom'),
              detail: f.detail ? String(f.detail) : undefined,
            }))
          : [],
        corrected: Array.isArray(parsed.factUpdates?.corrected)
          ? parsed.factUpdates.corrected.map((f: any) => ({
              id: String(f.id || '').toLowerCase().replace(/\s+/g, '_'),
              category: f.category as FactCategory | undefined,
              status: f.status as FactStatus | undefined,
              patientWording: f.patientWording ? String(f.patientWording) : undefined,
              normalizedValue: f.normalizedValue ? String(f.normalizedValue) : undefined,
              detail: f.detail ? String(f.detail) : undefined,
            }))
          : [],
        removed: Array.isArray(parsed.factUpdates?.removed)
          ? parsed.factUpdates.removed.map((id: any) => String(id))
          : [],
      };

      return {
        replyText,
        isUrgent: Boolean(parsed.isUrgent),
        urgentReason: parsed.urgentReason ? String(parsed.urgentReason) : undefined,
        factUpdates,
        nextQuestion: parsed.nextQuestion && typeof parsed.nextQuestion === 'string' && parsed.nextQuestion.trim()
          ? parsed.nextQuestion.trim()
          : null,
        nextQuestionTopic: parsed.nextQuestionTopic ? String(parsed.nextQuestionTopic) : null,
        isConsultationComplete: Boolean(parsed.isConsultationComplete),
      };
    } catch (parseError) {
      console.warn('Failed to parse Gemini JSON output, using safe fallback:', parseError);
      return {
        replyText: {
          te: 'ధన్యవాదాలు. మీ సమాచారం నమోదు చేయబడింది. దయచేసి వివరాలను సరిచూసుకోండి.',
          hi: 'धन्यवाद। आपकी जानकारी दर्ज कर ली गई है। कृपया विवरण की समीक्षा करें।',
          en: 'Thank you. Your information has been recorded. Please review the details.',
        }[language],
        isUrgent: false,
        factUpdates: { added: [], corrected: [], removed: [] },
        nextQuestion: null,
        nextQuestionTopic: null,
        isConsultationComplete: true,
      };
    }
  }

  /**
   * Executes a clinical extraction turn with Gemini.
   */
  public async extractTurn(options: ExtractionOptions): Promise<ExtractionTurnResult> {
    const { signal, language } = options;

    if (signal?.aborted) {
      throw new DOMException('Extraction aborted', 'AbortError');
    }

    const model = getGenerativeModel();
    const prompt = this.buildPrompt(options);

    let lastError: unknown = null;
    let delayMs = 1200;

    for (let attempt = 0; attempt < 3; attempt++) {
      if (signal?.aborted) {
        throw new DOMException('Extraction aborted', 'AbortError');
      }

      try {
        const callPromise = model.generateContent(prompt);

        const timeoutPromise = new Promise<never>((_, reject) => {
          const timer = setTimeout(() => {
            reject(new Error('TIMEOUT'));
          }, 20000);

          if (signal) {
            signal.addEventListener('abort', () => {
              clearTimeout(timer);
              reject(new DOMException('Extraction aborted', 'AbortError'));
            });
          }
        });

        const result = await Promise.race([callPromise, timeoutPromise]);
        const response = await result.response;
        const rawText = response.text();

        return this.parseResponse(rawText, language);
      } catch (err: unknown) {
        lastError = err;
        if (err instanceof DOMException && err.name === 'AbortError') {
          throw err;
        }

        const is503 = err instanceof Error && (err.message.includes('503') || err.message.includes('high demand') || err.message.includes('ResourceExhausted'));
        if (is503 && attempt < 2) {
          await new Promise(r => setTimeout(r, delayMs));
          delayMs *= 2;
          continue;
        }

        break;
      }
    }

    if (lastError instanceof Error) {
      throw lastError;
    }
    throw new Error('EXTRACTION_FAILED');
  }
}

export const voiceExtractionService = new VoiceExtractionService();
