// src/utils/languageValidator.ts
import type { SupportedLanguage } from '../types/clinicalVoice';
import { checkEmergency } from './emergencyDetector';

export interface LanguageValidationResult {
  isValid: boolean;
  isEmergency?: boolean;
  isSwitchRequest?: boolean;
  targetLanguage?: SupportedLanguage;
  rejectionMessage?: {
    en: string;
    te: string;
    hi: string;
  };
  detectedScript?: 'telugu' | 'devanagari' | 'latin' | 'mixed';
}

// Common borrowed clinical & technical words in English frequently spoken in Indian clinics
const COMMON_BORROWED_CLINICAL_WORDS = new Set([
  'doctor', 'dr', 'appointment', 'medicine', 'medicines', 'medication', 'medications',
  'tablet', 'tablets', 'pill', 'pills', 'syrup', 'injection', 'capsule', 'capsules',
  'paracetamol', 'metformin', 'aspirin', 'atorvastatin', 'amlodipine', 'insulin',
  'blood', 'pressure', 'bp', 'sugar', 'glucose', 'report', 'reports', 'test', 'tests',
  'lab', 'scan', 'xray', 'mri', 'ct', 'hospital', 'clinic', 'icu', 'emergency',
  'prescription', 'dashboard', 'profile', 'settings', 'tracker', 'anatomy',
  'fever', 'cough', 'cold', 'infection', 'allergy', 'pain', 'headache', 'stomach',
  'heart', 'chest', 'lung', 'kidney', 'liver', 'diet', 'sleep', 'weight',
  'morning', 'evening', 'night', 'daily', 'today', 'yesterday', 'tomorrow',
  'hi', 'hello', 'ok', 'okay', 'yes', 'no', 'thank', 'thanks', 'please'
]);

// Explicit language switch request patterns
const SWITCH_TO_ENGLISH_PATTERNS = [
  /\b(?:switch|change|speak|talk)\s+(?:to|in)?\s*english\b/i,
  /\b(?:english\s+(?:please|lo|me|bhasha))\b/i,
  /(?:ఇంగ్లీషులో\s*(?:మాట్లాడు|మాట్లాడండి|చెప్పు|చెప్పండి)|ఇంగ్లీష్\s*భాష)/i,
  /(?:अंग्रेजी\s*(?:में\s*(?:बोलो|बोलिए|बात\s*करो)|भाषा))/i,
];

const SWITCH_TO_HINDI_PATTERNS = [
  /\b(?:switch|change|speak|talk)\s+(?:to|in)?\s*hindi\b/i,
  /\b(?:hindi\s+(?:please|lo|me|bhasha))\b/i,
  /(?:హిందీలో\s*(?:మాట్లాడు|మాట్లాడండి|చెప్పు|చెప్పండి)|హిందీ\s*భాష)/i,
  /(?:हिंदी\s*(?:में\s*(?:बोलो|बोलिए|बात\s*करो)|भाषा))/i,
];

const SWITCH_TO_TELUGU_PATTERNS = [
  /\b(?:switch|change|speak|talk)\s+(?:to|in)?\s*telugu\b/i,
  /\b(?:telugu\s+(?:please|lo|me|bhasha))\b/i,
  /(?:తెలుగులో\s*(?:మాట్లాడు|మాట్లాడండి|చెప్పు|చెప్పండి)|తెలుగు\s*భాష)/i,
  /(?:तेलुगु\s*(?:में\s*(?:बोलो|बोलिए|बात\s*करो)|भाषा))/i,
];

// Romanized Indic cues
const ROMANIZED_TELUGU_KEYWORDS = [
  'naku', 'naaku', 'undi', 'undi', 'ledu', 'noppi', 'jwaram', 'mandulu', 'mandi',
  'kavali', 'cheppandi', 'cheppu', 'ela', 'enti', 'ekkada', 'chudu', 'chudandi',
  'ivvandi', 'ravatledu', 'andatledu', 'bagundi', 'baga', 'chala', 'ippudu', 'repu'
];

const ROMANIZED_HINDI_KEYWORDS = [
  'mujhe', 'mera', 'meri', 'mere', 'kya', 'hai', 'hain', 'batao', 'bataiye',
  'dawa', 'dawai', 'bukhar', 'dard', 'nahi', 'chahiye', 'karo', 'kijiye',
  'kaise', 'kahan', 'dikhao', 'aaj', 'kal', 'bahut', 'thoda', 'kripya'
];

/**
 * Validates that spoken text aligns with the selected language.
 * Enforces strict language lock while:
 * 1. NEVER suppressing emergencies regardless of language.
 * 2. Allowing explicit voice commands to switch languages.
 * 3. Tolerating natural borrowed medical/technical words in English.
 */
export function validateSpokenLanguage(
  text: string,
  configuredLanguage: SupportedLanguage
): LanguageValidationResult {
  const trimmed = text.trim();
  if (!trimmed) {
    return { isValid: false };
  }

  // 1. Emergency Bypass (0ms check): Life safety overrides language lock
  const emergencyCheck = checkEmergency(trimmed);
  if (emergencyCheck.isEmergency) {
    return {
      isValid: true,
      isEmergency: true,
    };
  }

  // 2. Check for explicit language switch requests
  for (const p of SWITCH_TO_ENGLISH_PATTERNS) {
    if (p.test(trimmed)) {
      return { isValid: true, isSwitchRequest: true, targetLanguage: 'en' };
    }
  }
  for (const p of SWITCH_TO_HINDI_PATTERNS) {
    if (p.test(trimmed)) {
      return { isValid: true, isSwitchRequest: true, targetLanguage: 'hi' };
    }
  }
  for (const p of SWITCH_TO_TELUGU_PATTERNS) {
    if (p.test(trimmed)) {
      return { isValid: true, isSwitchRequest: true, targetLanguage: 'te' };
    }
  }

  // 3. Script character count
  let teluguChars = 0;
  let devanagariChars = 0;
  let latinChars = 0;

  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code >= 0x0c00 && code <= 0x0c7f) {
      teluguChars++;
    } else if (code >= 0x0900 && code <= 0x097f) {
      devanagariChars++;
    } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      latinChars++;
    }
  }

  // 4. Validate according to configuredLanguage
  if (configuredLanguage === 'te') {
    // If predominantly Devanagari script (Hindi spoken while in Telugu mode)
    if (devanagariChars >= 4) {
      return {
        isValid: false,
        detectedScript: 'devanagari',
        rejectionMessage: {
          te: 'దయచేసి తెలుగులో మాట్లాడండి లేదా హెడర్‌లో భాషను హిందీకి మార్చండి.',
          en: 'Please speak in Telugu or switch language to Hindi in the header.',
          hi: 'कृपया तेलुगु में बोलें या हेडर में भाषा को हिंदी में बदलें।',
        },
      };
    }

    // If native Telugu script present, it's valid (even with English borrowed clinical terms)
    if (teluguChars >= 1) {
      return { isValid: true, detectedScript: 'telugu' };
    }

    // If only Latin characters: check if it's Romanized Telugu or purely English
    const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
    const hasRomanizedTelugu = words.some(w => ROMANIZED_TELUGU_KEYWORDS.includes(w));
    const allBorrowed = words.every(w => COMMON_BORROWED_CLINICAL_WORDS.has(w) || /^\d+$/.test(w));

    if (hasRomanizedTelugu || allBorrowed) {
      return { isValid: true, detectedScript: 'latin' };
    }

    // Pure English sentence spoken when Telugu is active
    if (words.length >= 3 && !hasRomanizedTelugu) {
      return {
        isValid: false,
        detectedScript: 'latin',
        rejectionMessage: {
          te: 'దయచేసి తెలుగులో మాట్లాడండి లేదా హెడర్‌లో భాషను ఇంగ్లీషుకు మార్చండి.',
          en: 'Please speak in Telugu or switch language to English in the header.',
          hi: 'कृपया तेलुगु में बोलें या हेडर में भाषा को अंग्रेजी में बदलें।',
        },
      };
    }

    return { isValid: true, detectedScript: 'latin' };
  }

  if (configuredLanguage === 'hi') {
    // If predominantly Telugu script (Telugu spoken while in Hindi mode)
    if (teluguChars >= 4) {
      return {
        isValid: false,
        detectedScript: 'telugu',
        rejectionMessage: {
          hi: 'कृपया हिंदी में बोलिए या हेडर में भाषा को तेलुगु में बदलें।',
          en: 'Please speak in Hindi or switch language to Telugu in the header.',
          te: 'దయచేసి హిందీలో మాట్లాడండి లేదా హెడర్‌లో భాషను తెలుగుకి మార్చండి.',
        },
      };
    }

    // If native Devanagari script present, it's valid
    if (devanagariChars >= 1) {
      return { isValid: true, detectedScript: 'devanagari' };
    }

    // If only Latin characters: check if it's Romanized Hindi or purely English
    const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);
    const hasRomanizedHindi = words.some(w => ROMANIZED_HINDI_KEYWORDS.includes(w));
    const allBorrowed = words.every(w => COMMON_BORROWED_CLINICAL_WORDS.has(w) || /^\d+$/.test(w));

    if (hasRomanizedHindi || allBorrowed) {
      return { isValid: true, detectedScript: 'latin' };
    }

    // Pure English sentence spoken when Hindi is active
    if (words.length >= 3 && !hasRomanizedHindi) {
      return {
        isValid: false,
        detectedScript: 'latin',
        rejectionMessage: {
          hi: 'कृपया हिंदी में बोलिए या हेडर में भाषा को अंग्रेजी में बदलें।',
          en: 'Please speak in Hindi or switch language to English in the header.',
          te: 'దయచేసి హిందీలో మాట్లాడండి లేదా హెడర్‌లో భాషను ఇంగ్లీషుకి మార్చండి.',
        },
      };
    }

    return { isValid: true, detectedScript: 'latin' };
  }

  // configuredLanguage === 'en'
  if (configuredLanguage === 'en') {
    if (teluguChars >= 4) {
      return {
        isValid: false,
        detectedScript: 'telugu',
        rejectionMessage: {
          en: 'Please speak in English or change the language setting to Telugu.',
          te: 'దయచేసి ఇంగ్లీషులో మాట్లాడండి లేదా భాషను తెలుగుకి మార్చండి.',
          hi: 'कृपया अंग्रेजी में बोलें या भाषा को तेलुगु में बदलें।',
        },
      };
    }
    if (devanagariChars >= 4) {
      return {
        isValid: false,
        detectedScript: 'devanagari',
        rejectionMessage: {
          en: 'Please speak in English or change the language setting to Hindi.',
          hi: 'कृपया अंग्रेजी में बोलें या भाषा को हिंदी में बदलें।',
          te: 'దయచేసి ఇంగ్లీషులో మాట్లాడండి లేదా భాషను హిందీకి మార్చండి.',
        },
      };
    }

    return { isValid: true, detectedScript: 'latin' };
  }

  return { isValid: true };
}
