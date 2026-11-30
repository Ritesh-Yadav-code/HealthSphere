export type SupportedLanguage = 'te' | 'hi' | 'en';
export type UserRole = 'patient' | 'helper';

export type FactStatus = 'present' | 'denied' | 'unsure' | 'declined';
export type FactCategory = 'symptom' | 'medication' | 'duration' | 'allergy' | 'medical_history';

export interface ClinicalFact {
  id: string; // unique slug e.g. 'fever', 'headache', 'paracetamol'
  category: FactCategory;
  status: FactStatus;
  patientWording: string; // exact native words e.g. "తీవ్రమైన జ్వరం", "तेज़ बुखार", "high fever"
  normalizedValue: string; // clinical English e.g. "Fever (High grade)", "Paracetamol"
  detail?: string; // e.g. "2 days", "650mg", "since yesterday"
  sourceTurn: number; // turn index where fact was introduced or updated
  confirmed: boolean; // confirmed by patient/helper
}

export interface FactUpdatePayload {
  added: Array<{
    id: string;
    category: FactCategory;
    status: FactStatus;
    patientWording: string;
    normalizedValue: string;
    detail?: string;
  }>;
  corrected: Array<{
    id: string;
    category?: FactCategory;
    status?: FactStatus;
    patientWording?: string;
    normalizedValue?: string;
    detail?: string;
  }>;
  removed: string[]; // ids of facts removed by correction
}

export interface ExtractionTurnResult {
  replyText: string;
  isUrgent: boolean;
  urgentReason?: string;
  factUpdates: FactUpdatePayload;
  nextQuestion: string | null;
  nextQuestionTopic: string | null;
  isConsultationComplete: boolean;
}

export interface EmergencyCheckResult {
  isUrgent: boolean;
  matchedTrigger?: string;
  matchedSymptom?: string;
  emergencyNumbers: string[];
}

export interface ConversationTurn {
  turnIndex: number;
  speaker: 'user' | 'assistant';
  text: string;
  audioDurationSeconds?: number;
  timestamp: string;
}
