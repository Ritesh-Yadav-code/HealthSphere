// src/types/voiceAction.ts
import type { SupportedLanguage, UserRole } from './clinicalVoice';
export type { SupportedLanguage, UserRole };

export type ActionIntentType =
  | 'NAVIGATE'
  | 'READ_MEDICATIONS'
  | 'READ_REPORTS'
  | 'READ_DOCTORS'
  | 'STAGE_ADD_MEDICATION'
  | 'STAGE_BOOK_APPOINTMENT'
  | 'CLINICAL_INTAKE'
  | 'REPEAT'
  | 'STOP'
  | 'GENERAL_QA'
  | 'EMERGENCY';

export interface NavigationTarget {
  path: string;
  label: {
    en: string;
    te: string;
    hi: string;
  };
}

export interface StagedMedicationPayload {
  name: string;
  dosage: string;
  frequency: number;
  morning_time?: string | null;
  afternoon_time?: string | null;
  evening_time?: string | null;
}

export interface StagedAppointmentPayload {
  doctor_id?: string;
  doctor_name: string;
  specialty?: string;
  slot?: string;
  consultation_type?: 'physical' | 'online';
  fee?: number;
}

export interface StagedAction {
  id: string;
  type: 'ADD_MEDICATION' | 'BOOK_APPOINTMENT';
  payload: StagedMedicationPayload | StagedAppointmentPayload;
  readBack: {
    en: string;
    te: string;
    hi: string;
  };
  createdAt: number;
  status: 'pending' | 'confirmed' | 'cancelled';
}

export interface VoiceActionResponse {
  intent: ActionIntentType;
  spokenReply: {
    en: string;
    te: string;
    hi: string;
  };
  navigationPath?: string;
  stagedAction?: StagedAction;
  dataSummary?: string;
  isEmergency?: boolean;
}
