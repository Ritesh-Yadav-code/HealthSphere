// src/services/unifiedAssistantService.ts
import { GoogleGenerativeAI } from '@google/generative-ai';
import { supabase } from '../lib/supabase';
import { checkEmergency } from '../utils/emergencyDetector';
import { validateSpokenLanguage } from '../utils/languageValidator';
import type { SupportedLanguage } from '../types/clinicalVoice';
import type { StagedAction, VoiceActionResponse, StagedMedicationPayload, StagedAppointmentPayload } from '../types/voiceAction';
import {
  MOCK_DOCTORS,
  processVoiceActionIntent,
  executeConfirmedAddMedication,
  executeConfirmedBookAppointment,
} from './voiceActionService';
import { formBridge } from '../context/VoiceFormBridge';

export interface ConversationalActionState {
  flow: 'NONE' | 'BOOK_APPOINTMENT' | 'ADD_MEDICATION';
  step: 'IDLE' | 'NEED_DOCTOR' | 'NEED_SLOT' | 'NEED_MED_NAME' | 'NEED_MED_DOSAGE' | 'AWAITING_CONFIRMATION';
  appointmentData?: {
    doctorId?: string;
    doctorName?: string;
    specialty?: string;
    slot?: string;
    fee?: number;
    patientName?: string;
  };
  medicationData?: {
    name?: string;
    dosage?: string;
    frequency?: number;
  };
}

export interface UnifiedAssistantRequest {
  input: string;
  source: 'text' | 'voice';
  language: SupportedLanguage;
  userId?: string;
  conversationHistory?: Array<{ role: 'user' | 'assistant'; text: string }>;
  conversationalActionState?: ConversationalActionState;
  stagedAction?: StagedAction | null;
}

export interface UnifiedAssistantResponse {
  textReply: string;
  spokenReplyText: string;
  intent:
    | 'GENERAL_QA'
    | 'EMERGENCY'
    | 'NAVIGATE'
    | 'READ_MEDICATIONS'
    | 'READ_REPORTS'
    | 'READ_DOCTORS'
    | 'READ_APPOINTMENTS'
    | 'STAGE_ADD_MEDICATION'
    | 'STAGE_BOOK_APPOINTMENT'
    | 'ACTION_CONFIRMED'
    | 'ACTION_CANCELLED'
    | 'LANGUAGE_SWITCH'
    | 'LANGUAGE_REJECTED'
    | 'REPEAT'
    | 'STOP';
  navigationPath?: string;
  stagedAction?: StagedAction | null;
  isEmergency?: boolean;
  emergencyNumbers?: string[];
  switchedLanguage?: SupportedLanguage;
  updatedActionState?: ConversationalActionState;
}

const GEMINI_API_KEY = import.meta.env.VITE_GEMINI_API_KEY || '';

// Doctor lookup helper
function matchDoctor(text: string) {
  const lower = text.toLowerCase();
  for (const doc of MOCK_DOCTORS) {
    const nameParts = doc.full_name.toLowerCase().replace('dr.', '').trim().split(/\s+/);
    if (nameParts.some((part) => lower.includes(part))) {
      return doc;
    }
    if (lower.includes(doc.specialty.toLowerCase())) {
      return doc;
    }
  }
  if (lower.includes('cardio') || lower.includes('heart') || lower.includes('గుండె') || lower.includes('हृदय')) {
    return MOCK_DOCTORS[0]; // Dr. Ramesh Kumar
  }
  if (lower.includes('general') || lower.includes('fever') || lower.includes('physician') || lower.includes('జనరల్')) {
    return MOCK_DOCTORS[1]; // Dr. Priya Sharma
  }
  if (lower.includes('neuro') || lower.includes('brain') || lower.includes('మెదడు') || lower.includes('न्यूरो')) {
    return MOCK_DOCTORS[2]; // Dr. Ananya Reddy
  }
  return null;
}

// Time slot extraction helper
function matchTimeSlot(text: string): string | null {
  const match = text.match(/\b(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*(AM|PM|am|pm)\b/i);
  if (match) {
    const hour = match[1].padStart(2, '0');
    const min = match[2] ? match[2] : '00';
    const ampm = match[3].toUpperCase();
    return `${hour}:${min} ${ampm}`;
  }
  if (/\bmorning\b|ఉదయం|सुबह/i.test(text)) return '10:30 AM';
  if (/\bafternoon\b|మధ్యాహ్నం|दोपहर/i.test(text)) return '02:00 PM';
  if (/\bevening\b|సాయంత్రం|शाम/i.test(text)) return '04:30 PM';
  return null;
}

// Confirmation regex
const CONFIRM_PATTERN = /(?:\b(yes|confirm|book\s*it|save\s*it|proceed|sure|agree|do\s*it|ok|okay)\b|అవును|నిర్ధారించు|బుక్\s*చేయి|సేవ్\s*చేయి|సరే|ఖచ్చితంగా|हाँ|हाँ\s*जी|पुष्टि\s*करो|बुक\s*करो|सेव\s*करो|ठीक\s*है)/i;
const CANCEL_PATTERN = /(?:\b(no|cancel|stop|don'?t|never\s*mind|discard|abort)\b|వద్దు|రద్దు\s*చేయి|ఆపు|కాదు|नहीं|रद्द\s*करो|रोक\s*दो|मत\s*करो)/i;

/**
 * Single unified reasoning entry point for BOTH text chat and voice conversations.
 */
export async function processUnifiedAssistantMessage(
  req: UnifiedAssistantRequest
): Promise<UnifiedAssistantResponse> {
  const {
    input,
    source,
    language,
    userId,
    conversationHistory = [],
    conversationalActionState,
    stagedAction,
  } = req;
  const trimmed = input.trim();

  if (!trimmed) {
    return {
      textReply: 'Please provide a message or question.',
      spokenReplyText: 'Please provide a message or question.',
      intent: 'GENERAL_QA',
      updatedActionState: conversationalActionState,
    };
  }

  // 1. Language validation (for voice inputs, enforce language lock while exempting emergencies & switch commands)
  if (source === 'voice') {
    const langValidation = validateSpokenLanguage(trimmed, language);

    if (langValidation.isSwitchRequest && langValidation.targetLanguage) {
      const target = langValidation.targetLanguage;
      const ackMessages = {
        te: 'ఖచ్చితంగా, నేను తెలుగులోకి మారుతున్నాను. నేను మీకు ఎలా సహాయపడగలను?',
        hi: 'बिल्कुल, मैं हिंदी में बदल रहा हूँ। मैं आपकी कैसे मदद कर सकता हूँ?',
        en: 'Sure, switching to English. How can I help you today?',
      };
      return {
        textReply: ackMessages[target],
        spokenReplyText: ackMessages[target],
        intent: 'LANGUAGE_SWITCH',
        switchedLanguage: target,
        updatedActionState: conversationalActionState,
      };
    }

    if (!langValidation.isValid && langValidation.rejectionMessage) {
      const rejText = langValidation.rejectionMessage[language] || langValidation.rejectionMessage.en;
      return {
        textReply: rejText,
        spokenReplyText: rejText,
        intent: 'LANGUAGE_REJECTED',
        updatedActionState: conversationalActionState,
      };
    }
  }

  // Check explicit language switch in text too (e.g. "Switch to Hindi")
  if (source === 'text') {
    const langValidation = validateSpokenLanguage(trimmed, language);
    if (langValidation.isSwitchRequest && langValidation.targetLanguage) {
      const target = langValidation.targetLanguage;
      const ackMessages = {
        te: 'ఖచ్చితంగా, నేను తెలుగులోకి మారుతున్నాను. నేను మీకు ఎలా సహాయపడగలను?',
        hi: 'बिल्कुल, मैं हिंदी में बदल रहा हूँ। मैं आपकी कैसे मदद कर सकता हूँ?',
        en: 'Sure, switching to English. How can I help you today?',
      };
      return {
        textReply: ackMessages[target],
        spokenReplyText: ackMessages[target],
        intent: 'LANGUAGE_SWITCH',
        switchedLanguage: target,
        updatedActionState: conversationalActionState,
      };
    }
  }

  // 2. Emergency check: Life safety always takes immediate precedence
  const emergencyCheck = checkEmergency(trimmed);
  if (emergencyCheck.isEmergency) {
    const emergencyReplies = {
      te: 'అత్యవసర హెచ్చరిక! తీవ్రమైన లక్షణం గుర్తించబడింది. దయచేసి వెంటనే 108 లేదా 112 కు కాల్ చేయండి లేదా సమీపంలోని ఆసుపత్రి ఎమర్జెన్సీకి వెళ్లండి.',
      hi: 'आपातकालीन चेतावनी! गंभीर लक्षण पाया गया है। कृपया तुरंत 108 या 112 पर कॉल करें या नजदीकी अस्पताल के आपातकालीन विभाग में जाएं।',
      en: 'Emergency alert! Acute red-flag symptom detected. Please call 108 or 112 immediately or proceed to the nearest hospital emergency room.',
    };
    const replyText = emergencyReplies[language] || emergencyReplies.en;

    if (source === 'text' && userId) {
      saveChatHistory(userId, trimmed, replyText).catch(() => {});
    }

    return {
      textReply: replyText,
      spokenReplyText: replyText,
      intent: 'EMERGENCY',
      isEmergency: true,
      emergencyNumbers: emergencyCheck.emergencyNumbers || ['108', '112'],
      updatedActionState: { flow: 'NONE', step: 'IDLE' },
    };
  }

  // 3. User is Confirming or Cancelling an active staged action / pending confirmation
  const isAwaitingConfirm =
    stagedAction?.status === 'pending' ||
    conversationalActionState?.step === 'AWAITING_CONFIRMATION';

  if (isAwaitingConfirm) {
    if (CONFIRM_PATTERN.test(trimmed)) {
      // Execute confirmed action!
      if (
        stagedAction?.type === 'BOOK_APPOINTMENT' ||
        conversationalActionState?.flow === 'BOOK_APPOINTMENT'
      ) {
        const stagedPayload =
          stagedAction?.type === 'BOOK_APPOINTMENT'
            ? (stagedAction.payload as StagedAppointmentPayload)
            : undefined;
        const aptSlots = conversationalActionState?.appointmentData;
        const docName = stagedPayload?.doctor_name || aptSlots?.doctorName || 'Dr. Priya Sharma';
        const docSpecialty = stagedPayload?.specialty || aptSlots?.specialty || 'General Practice';
        const docSlot = stagedPayload?.slot || aptSlots?.slot || '10:30 AM';
        const docFee = stagedPayload?.fee || aptSlots?.fee || 500;

        const aptPayload: StagedAppointmentPayload = {
          doctor_name: docName,
          specialty: docSpecialty,
          slot: docSlot,
          consultation_type: 'physical',
          fee: docFee,
        };

        await executeConfirmedBookAppointment(aptPayload, userId);
        const confirmReplies = {
          en: `Appointment confirmed with ${aptPayload.doctor_name} for ${aptPayload.slot}. Your booking has been saved to your health records.`,
          te: `${aptPayload.doctor_name} తో ${aptPayload.slot} గంటలకు అపాయింట్‌మెంట్ విజయవంతంగా నిర్ధారించబడింది మరియు మీ రికార్డులలో భద్రపరచబడింది.`,
          hi: `${aptPayload.doctor_name} के साथ ${aptPayload.slot} बजे का अपॉइंटमेंट सफलतापूर्वक कन्फर्म कर दिया गया है और रिकॉर्ड में सहेज दिया गया है।`,
        };
        const replyText = confirmReplies[language] || confirmReplies.en;

        if (source === 'text' && userId) {
          saveChatHistory(userId, trimmed, replyText).catch(() => {});
        }

        return {
          textReply: replyText,
          spokenReplyText: replyText,
          intent: 'ACTION_CONFIRMED',
          stagedAction: null,
          updatedActionState: { flow: 'NONE', step: 'IDLE' },
        };
      }

      if (
        stagedAction?.type === 'ADD_MEDICATION' ||
        conversationalActionState?.flow === 'ADD_MEDICATION'
      ) {
        const stagedPayload =
          stagedAction?.type === 'ADD_MEDICATION'
            ? (stagedAction.payload as StagedMedicationPayload)
            : undefined;
        const medSlots = conversationalActionState?.medicationData;
        const medName = stagedPayload?.name || medSlots?.name || 'Prescribed Medicine';
        const medDosage = stagedPayload?.dosage || medSlots?.dosage || 'Standard dose';
        const medFreq = stagedPayload?.frequency || medSlots?.frequency || 1;

        const medPayload: StagedMedicationPayload = {
          name: medName,
          dosage: medDosage,
          frequency: medFreq,
          morning_time: '08:00 AM',
          evening_time: medFreq >= 2 ? '08:00 PM' : null,
        };

        await executeConfirmedAddMedication(medPayload, userId);
        const confirmReplies = {
          en: `Successfully saved ${medPayload.name} (${medPayload.dosage}) to your active medications list.`,
          te: `${medPayload.name} (${medPayload.dosage}) మందు మీ క్రియాశీల మందుల జాబితాలో విజయవంతంగా చేర్చబడింది.`,
          hi: `${medPayload.name} (${medPayload.dosage}) को आपकी सक्रिय दवाओं की सूची में सफलतापूर्वक जोड़ दिया गया है।`,
        };
        const replyText = confirmReplies[language] || confirmReplies.en;

        if (source === 'text' && userId) {
          saveChatHistory(userId, trimmed, replyText).catch(() => {});
        }

        return {
          textReply: replyText,
          spokenReplyText: replyText,
          intent: 'ACTION_CONFIRMED',
          stagedAction: null,
          updatedActionState: { flow: 'NONE', step: 'IDLE' },
        };
      }
    }

    if (CANCEL_PATTERN.test(trimmed)) {
      // Cancel staged action
      const cancelReplies = {
        en: 'Action cancelled. Nothing was saved to your records.',
        te: 'చర్య రద్దు చేయబడింది. ఏ వివరాలూ భద్రపరచబడలేదు.',
        hi: 'कार्रवाई रद्द कर दी गई। रिकॉर्ड में कुछ भी सहेजा नहीं गया।',
      };
      const replyText = cancelReplies[language] || cancelReplies.en;

      if (source === 'text' && userId) {
        saveChatHistory(userId, trimmed, replyText).catch(() => {});
      }

      return {
        textReply: replyText,
        spokenReplyText: replyText,
        intent: 'ACTION_CANCELLED',
        stagedAction: null,
        updatedActionState: { flow: 'NONE', step: 'IDLE' },
      };
    }
  }

  // 4. Handle Active Multi-Turn Flow (Slot Filling)
  if (conversationalActionState?.flow === 'BOOK_APPOINTMENT') {
    // Step: NEED_DOCTOR
    if (conversationalActionState.step === 'NEED_DOCTOR') {
      const doc = matchDoctor(trimmed);
      if (doc) {
        const slot = matchTimeSlot(trimmed);
        if (slot) {
          // Both doctor and slot provided in this turn!
          return stageAppointment(doc.full_name, doc.specialty, slot, doc.consultation_fee, language, source, userId);
        }

        // Doctor found, now ask for slot
        const askSlotReplies = {
          en: `${doc.full_name} (${doc.specialty}) is available. Available slots are 09:00 AM, 10:30 AM, 11:15 AM, 02:00 PM, and 04:30 PM. What time would you prefer?`,
          te: `${doc.full_name} (${doc.specialty}) అందుబాటులో ఉన్నారు. సమయాలు: ఉదయం 09:00, 10:30, 11:15, మధ్యాహ్నం 02:00, మరియు సాయంత్రం 04:30. మీకు ఏ సమయం అనుకూలంగా ఉంటుంది?`,
          hi: `${doc.full_name} (${doc.specialty}) उपलब्ध हैं। उपलब्ध समय हैं: सुबह 09:00, 10:30, 11:15, दोपहर 02:00, और शाम 04:30। आप कौन सा समय चुनना चाहेंगे?`,
        };
        const replyText = askSlotReplies[language] || askSlotReplies.en;

        if (source === 'text' && userId) {
          saveChatHistory(userId, trimmed, replyText).catch(() => {});
        }

        return {
          textReply: replyText,
          spokenReplyText: replyText,
          intent: 'STAGE_BOOK_APPOINTMENT',
          updatedActionState: {
            flow: 'BOOK_APPOINTMENT',
            step: 'NEED_SLOT',
            appointmentData: {
              doctorId: doc.id,
              doctorName: doc.full_name,
              specialty: doc.specialty,
              fee: doc.consultation_fee,
            },
          },
        };
      } else {
        const docListStr = MOCK_DOCTORS.map((d) => `${d.full_name} (${d.specialty})`).join(', ');
        const rePrompt = {
          en: `Please choose a doctor from our available specialists: ${docListStr}. Which one would you prefer?`,
          te: `దయచేసి అందుబాటులో ఉన్న నిపుణులలో ఒకరిని ఎంచుకోండి: ${docListStr}. ఎవరితో అపాయింట్‌మెంట్ కావాలి?`,
          hi: `कृपया उपलब्ध डॉक्टरों में से चुनें: ${docListStr}। आप किससे मिलना चाहेंगे?`,
        };
        const replyText = rePrompt[language] || rePrompt.en;
        return {
          textReply: replyText,
          spokenReplyText: replyText,
          intent: 'STAGE_BOOK_APPOINTMENT',
          updatedActionState: conversationalActionState,
        };
      }
    }

    // Step: NEED_SLOT
    if (conversationalActionState.step === 'NEED_SLOT') {
      const slot = matchTimeSlot(trimmed);
      const docName = conversationalActionState.appointmentData?.doctorName || 'Dr. Priya Sharma';
      const specialty = conversationalActionState.appointmentData?.specialty || 'General Practice';
      const fee = conversationalActionState.appointmentData?.fee || 500;

      if (slot) {
        return stageAppointment(docName, specialty, slot, fee, language, source, userId);
      } else {
        const reSlotPrompt = {
          en: `Please choose a time slot for ${docName}: 09:00 AM, 10:30 AM, 11:15 AM, 02:00 PM, or 04:30 PM.`,
          te: `దయచేసి ${docName} కోసం సమయాన్ని ఎంచుకోండి: ఉదయం 09:00, 10:30, 11:15, మధ్యాహ్నం 02:00, లేదా సాయంత్రం 04:30.`,
          hi: `कृपया ${docName} के लिए समय स्लॉट चुनें: सुबह 09:00, 10:30, 11:15, दोपहर 02:00, या शाम 04:30।`,
        };
        const replyText = reSlotPrompt[language] || reSlotPrompt.en;
        return {
          textReply: replyText,
          spokenReplyText: replyText,
          intent: 'STAGE_BOOK_APPOINTMENT',
          updatedActionState: conversationalActionState,
        };
      }
    }
  }

  // 5. Check if user is starting a NEW action
  // A. Book Appointment Trigger
  const isBookAptCommand =
    /(?:book|schedule|make|set\s*up)\s*(?:an?)?\s*appointment\b/i.test(trimmed) ||
    /(?:see|consult|visit)\s*(?:a|the)?\s*doctor\b/i.test(trimmed) ||
    /(?:అపాయింట్‌మెంట్|వైద్యుడిని|డాక్టర్‌ని)\s*(?:బుక్|కావాలి|కలవాలి)/i.test(trimmed) ||
    /(?:अपॉइंटमेंट|डॉक्टर)\s*(?:बुक|दिखाना|मिलना)/i.test(trimmed);

  if (isBookAptCommand) {
    const doc = matchDoctor(trimmed);
    const slot = matchTimeSlot(trimmed);

    if (doc && slot) {
      // 1-shot complete booking request!
      return stageAppointment(doc.full_name, doc.specialty, slot, doc.consultation_fee, language, source, userId);
    }

    if (doc) {
      // Doctor identified, ask for slot
      const askSlotReplies = {
        en: `${doc.full_name} (${doc.specialty}) is available. Available slots are 09:00 AM, 10:30 AM, 11:15 AM, 02:00 PM, and 04:30 PM. What time would you prefer?`,
        te: `${doc.full_name} (${doc.specialty}) అందుబాటులో ఉన్నారు. సమయాలు: ఉదయం 09:00, 10:30, 11:15, మధ్యాహ్నం 02:00, మరియు సాయంత్రం 04:30. మీకు ఏ సమయం అనుకూలంగా ఉంటుంది?`,
        hi: `${doc.full_name} (${doc.specialty}) उपलब्ध हैं। उपलब्ध समय हैं: सुबह 09:00, 10:30, 11:15, दोपहर 02:00, और शाम 04:30। आप कौन सा समय चुनना चाहेंगे?`,
      };
      const replyText = askSlotReplies[language] || askSlotReplies.en;

      if (source === 'text' && userId) {
        saveChatHistory(userId, trimmed, replyText).catch(() => {});
      }

      return {
        textReply: replyText,
        spokenReplyText: replyText,
        intent: 'STAGE_BOOK_APPOINTMENT',
        navigationPath: '/dashboard/doctors',
        updatedActionState: {
          flow: 'BOOK_APPOINTMENT',
          step: 'NEED_SLOT',
          appointmentData: {
            doctorId: doc.id,
            doctorName: doc.full_name,
            specialty: doc.specialty,
            fee: doc.consultation_fee,
          },
        },
      };
    }

    // Doctor not specified -> list doctors and initiate multi-turn flow
    const docListStr = MOCK_DOCTORS.map((d) => `${d.full_name} (${d.specialty})`).join(', ');
    const askDocReplies = {
      en: `I would be happy to book an appointment for you. We have available specialists: ${docListStr}. Which doctor would you like to see?`,
      te: `నేను మీ కోసం అపాయింట్‌మెంట్ బుక్ చేయడానికి సిద్ధంగా ఉన్నాను. అందుబాటులో ఉన్న నిపుణులు: ${docListStr}. మీరు ఏ డాక్టర్‌ను కలవాలనుకుంటున్నారు?`,
      hi: `मैं आपके लिए अपॉइंटमेंट बुक कर सकता हूँ। हमारे उपलब्ध डॉक्टर हैं: ${docListStr}। आप किस डॉक्टर से मिलना चाहते हैं?`,
    };
    const replyText = askDocReplies[language] || askDocReplies.en;

    if (source === 'text' && userId) {
      saveChatHistory(userId, trimmed, replyText).catch(() => {});
    }

    return {
      textReply: replyText,
      spokenReplyText: replyText,
      intent: 'STAGE_BOOK_APPOINTMENT',
      navigationPath: '/dashboard/doctors',
      updatedActionState: {
        flow: 'BOOK_APPOINTMENT',
        step: 'NEED_DOCTOR',
      },
    };
  }

  // B. Add Medication Trigger
  const addMedRegex = /(?:add medicine|add medication|add)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)(?:\s+(\d+\s*(?:mg|ml|mcg|tablets?|capsules?)))?(?:\s+((?:once|twice|thrice|\d+\s*times?)(?:\s+daily|\s+a\s+day)?))?/i;
  const addMedMatch = trimmed.match(addMedRegex);

  if (addMedMatch && addMedMatch[1] && !trimmed.includes('page') && !trimmed.includes('go to')) {
    const medName = addMedMatch[1].trim();
    if (!['doctor', 'report', 'reports', 'tracker', 'dashboard', 'anatomy'].includes(medName.toLowerCase())) {
      const dosage = addMedMatch[2] ? addMedMatch[2].trim() : '500mg';
      const freqText = addMedMatch[3] ? addMedMatch[3].toLowerCase() : 'once';
      const frequency = freqText.includes('twice') || freqText.includes('2') ? 2 : freqText.includes('thrice') || freqText.includes('3') ? 3 : 1;
      return stageMedication(medName, dosage, frequency, language, source, userId);
    }
  }

  // C. Fast-Path Local Intents (Navigation, Read Records, Repeat, Stop)
  const actionRes: VoiceActionResponse = await processVoiceActionIntent(trimmed, language);

  let replyText = '';
  if (actionRes.spokenReply) {
    replyText = actionRes.spokenReply[language] || actionRes.spokenReply.en || '';
  }

  if (actionRes.stagedAction) {
    if (actionRes.stagedAction.type === 'ADD_MEDICATION') {
      const medAdapter = formBridge.getMedicationAdapter();
      if (medAdapter) {
        const medPayload = actionRes.stagedAction.payload as StagedMedicationPayload;
        medAdapter.openModal({
          name: medPayload.name,
          dosage: medPayload.dosage,
          frequency: medPayload.frequency,
          morning_time: medPayload.morning_time || undefined,
          evening_time: medPayload.evening_time || undefined,
        });
      }
    } else if (actionRes.stagedAction.type === 'BOOK_APPOINTMENT') {
      const aptAdapter = formBridge.getAppointmentAdapter();
      if (aptAdapter) {
        aptAdapter.setBookingDetails(actionRes.stagedAction.payload as any);
      }
    }

    if (source === 'text' && userId) {
      saveChatHistory(userId, trimmed, replyText).catch(() => {});
    }

    return {
      textReply: replyText,
      spokenReplyText: replyText,
      intent: actionRes.intent as UnifiedAssistantResponse['intent'],
      navigationPath: actionRes.navigationPath,
      stagedAction: actionRes.stagedAction,
      isEmergency: actionRes.isEmergency,
      updatedActionState: {
        flow: actionRes.stagedAction.type === 'ADD_MEDICATION' ? 'ADD_MEDICATION' : 'BOOK_APPOINTMENT',
        step: 'AWAITING_CONFIRMATION',
      },
    };
  }

  // If intent was Navigation or Read Records, return directly
  if (
    actionRes.intent === 'NAVIGATE' ||
    actionRes.intent === 'READ_MEDICATIONS' ||
    actionRes.intent === 'READ_REPORTS' ||
    actionRes.intent === 'READ_DOCTORS' ||
    actionRes.intent === 'REPEAT' ||
    actionRes.intent === 'STOP'
  ) {
    if (source === 'text' && userId) {
      saveChatHistory(userId, trimmed, replyText).catch(() => {});
    }
    return {
      textReply: replyText,
      spokenReplyText: replyText,
      intent: actionRes.intent as UnifiedAssistantResponse['intent'],
      navigationPath: actionRes.navigationPath,
      updatedActionState: { flow: 'NONE', step: 'IDLE' },
    };
  }

  // 6. General Healthcare Q&A with Full Multi-Turn Conversation Memory
  if (GEMINI_API_KEY) {
    try {
      const genAI = new GoogleGenerativeAI(GEMINI_API_KEY);
      const model = genAI.getGenerativeModel({
        model: 'gemini-3.5-flash-lite',
      });

      const langInstructions = {
        te: 'Respond in natural, compassionate Telugu (తెలుగు లిపి). Use familiar terminology.',
        hi: 'Respond in natural, compassionate Hindi (हिंदी लिपि). Use clear, respectful language.',
        en: 'Respond in clear, professional and compassionate English.',
      };

      // Format previous turns for multi-turn context retention
      const formattedHistory = conversationHistory
        .slice(-6)
        .map((turn) => `${turn.role === 'user' ? 'User' : 'Assistant'}: "${turn.text}"`)
        .join('\n');

      const systemPrompt = `You are HealthSphere AI, an intelligent, empathetic medical assistant.
User language: ${language}. ${langInstructions[language]}

Safety & Clinical Guidelines:
1. Provide educational and wellness guidance only.
2. DO NOT provide a definitive diagnosis or prescribe unverified medications.
3. If red-flag symptoms are described, advise consulting a physician or calling emergency services (108 / 112).
4. Keep the answer clear, helpful, supportive, and concise (under 100 words).
5. Understand follow-up questions in the context of the previous conversation turns.
6. Never invent or hallucinate patient records.

${formattedHistory ? `Previous conversation context:\n${formattedHistory}\n` : ''}
Current User query:
"${trimmed}"`;

      const genRes = await model.generateContent(systemPrompt);
      const responseText = genRes.response.text();
      if (responseText && responseText.trim()) {
        replyText = responseText.trim();
      }
    } catch (err) {
      console.warn('Gemini general QA error, using fallback:', err);
    }
  } else {
    const unconfiguredMessages = {
      en: 'AI service not configured. Please set VITE_GEMINI_API_KEY in your environment to enable AI medical reasoning.',
      te: 'AI సేవ కాన్ఫిగర్ చేయబడలేదు. AI వైద్య విశ్లేషణ కోసం దయచేసి VITE_GEMINI_API_KEY ని సెట్ చేయండి.',
      hi: 'AI सेवा कॉन्फ़िगर नहीं है। AI मेडिकल रीज़निंग के लिए कृपया VITE_GEMINI_API_KEY सेट करें।',
    };
    replyText = unconfiguredMessages[language] || unconfiguredMessages.en;
  }

  if (source === 'text' && userId) {
    saveChatHistory(userId, trimmed, replyText).catch(() => {});
  }

  return {
    textReply: replyText,
    spokenReplyText: replyText,
    intent: 'GENERAL_QA',
    updatedActionState: { flow: 'NONE', step: 'IDLE' },
  };
}

// Staging appointment helper
function stageAppointment(
  docName: string,
  specialty: string,
  slot: string,
  fee: number,
  language: SupportedLanguage,
  source: 'text' | 'voice',
  userId?: string
): UnifiedAssistantResponse {
  const staged: StagedAction = {
    id: `staged-apt-${Date.now()}`,
    type: 'BOOK_APPOINTMENT',
    payload: {
      doctor_name: docName,
      specialty: specialty,
      slot: slot,
      fee: fee,
      consultation_type: 'physical',
    },
    readBack: {
      en: `I have prepared your appointment with ${docName} (${specialty}) at ${slot}. Consultation fee: ₹${fee}. Please confirm: would you like me to book this appointment?`,
      te: `నేను ${docName} (${specialty}) తో ${slot} గంటలకు అపాయింట్‌మెంట్ సిద్ధం చేశాను. కన్సల్టేషన్ ఫీజు: ₹${fee}. దయచేసి నిర్ధారించండి: ఈ అపాయింట్‌మెంట్‌ను బుక్ చేయమంటారా?`,
      hi: `मैंने ${docName} (${specialty}) के साथ ${slot} बजे का अपॉइंटमेंट तैयार कर लिया है। परामर्श शुल्क: ₹${fee}। कृपया पुष्टि करें: क्या मैं यह अपॉइंटमेंट बुक करूँ?`,
    },
    createdAt: Date.now(),
    status: 'pending',
  };

  const aptAdapter = formBridge.getAppointmentAdapter();
  if (aptAdapter) {
    const docObj = MOCK_DOCTORS.find((d) => d.full_name === docName) || MOCK_DOCTORS[1];
    aptAdapter.openBooking(docObj, slot, { consultationType: 'physical' });
  }

  const replyText = staged.readBack[language] || staged.readBack.en;

  if (source === 'text' && userId) {
    saveChatHistory(userId, `Book appointment with ${docName} at ${slot}`, replyText).catch(() => {});
  }

  return {
    textReply: replyText,
    spokenReplyText: replyText,
    intent: 'STAGE_BOOK_APPOINTMENT',
    navigationPath: '/dashboard/doctors',
    stagedAction: staged,
    updatedActionState: {
      flow: 'BOOK_APPOINTMENT',
      step: 'AWAITING_CONFIRMATION',
      appointmentData: {
        doctorName: docName,
        specialty,
        slot,
        fee,
      },
    },
  };
}

// Staging medication helper
function stageMedication(
  name: string,
  dosage: string,
  frequency: number,
  language: SupportedLanguage,
  source: 'text' | 'voice',
  userId?: string
): UnifiedAssistantResponse {
  const formattedName = name.charAt(0).toUpperCase() + name.slice(1);
  const staged: StagedAction = {
    id: `staged-med-${Date.now()}`,
    type: 'ADD_MEDICATION',
    payload: {
      name: formattedName,
      dosage: dosage,
      frequency: frequency,
      morning_time: '08:00 AM',
      evening_time: frequency >= 2 ? '08:00 PM' : null,
    },
    readBack: {
      en: `I have prepared to add ${formattedName} (${dosage}), ${frequency} time(s) a day. Please confirm: should I save this to your medications?`,
      te: `నేను ${formattedName} (${dosage}), రోజుకు ${frequency} సార్లు మందును చేర్చడానికి సిద్ధం చేశాను. దయచేసి నిర్ధారించండి: దీనిని సేవ్ చేయమంటారా?`,
      hi: `मैंने ${formattedName} (${dosage}), दिन में ${frequency} बार जोड़ने की तैयारी कर ली है। कृपया पुष्टि करें: क्या मैं इसे सहेज लूँ?`,
    },
    createdAt: Date.now(),
    status: 'pending',
  };

  const medAdapter = formBridge.getMedicationAdapter();
  if (medAdapter) {
    medAdapter.openModal({
      name: formattedName,
      dosage,
      frequency,
      morning_time: '08:00 AM',
      evening_time: frequency >= 2 ? '08:00 PM' : undefined,
    });
  }

  const replyText = staged.readBack[language] || staged.readBack.en;

  if (source === 'text' && userId) {
    saveChatHistory(userId, `Add medication ${formattedName} ${dosage}`, replyText).catch(() => {});
  }

  return {
    textReply: replyText,
    spokenReplyText: replyText,
    intent: 'STAGE_ADD_MEDICATION',
    navigationPath: '/dashboard/medication',
    stagedAction: staged,
    updatedActionState: {
      flow: 'ADD_MEDICATION',
      step: 'AWAITING_CONFIRMATION',
      medicationData: {
        name: formattedName,
        dosage,
        frequency,
      },
    },
  };
}

async function saveChatHistory(userId: string, userMessage: string, aiResponse: string) {
  try {
    await supabase.from('ai_chat_history').insert({
      user_id: userId,
      user_message: userMessage,
      ai_response: aiResponse,
    });
  } catch (err) {
    console.error('Failed to save chat history:', err);
  }
}

export { executeConfirmedAddMedication, executeConfirmedBookAppointment };
