// src/context/UnifiedAssistantContext.tsx
import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import type { SupportedLanguage, UserRole } from '../types/clinicalVoice';
import type { StagedAction, StagedMedicationPayload } from '../types/voiceAction';
import { speechService } from '../services/speechService';
import { AudioRecorderService } from '../services/audioRecorderService';
import { voiceTranscriptionService } from '../services/voiceTranscriptionService';
import {
  processUnifiedAssistantMessage,
  executeConfirmedAddMedication,
  executeConfirmedBookAppointment,
  type UnifiedAssistantResponse,
  type ConversationalActionState,
} from '../services/unifiedAssistantService';
import { formBridge } from './VoiceFormBridge';
import { useAuth } from '../hooks/useAuth';

export type InteractionMode = 'manual' | 'hybrid' | 'voice';
export type VoiceInteractionMode = InteractionMode; // alias for backwards compatibility
export type VoiceState = 'off' | 'listening' | 'processing' | 'speaking' | 'awaiting_confirmation' | 'paused' | 'error';

export interface ChatMessage {
  id: string;
  sender: 'user' | 'agent' | 'ai';
  text: string;
  time: number;
  source?: 'text' | 'voice';
  intent?: string;
  isEmergency?: boolean;
  stagedAction?: StagedAction | null;
}

export interface UnifiedAssistantContextType {
  // Mode & Language Controls
  mode: InteractionMode;
  setMode: (mode: InteractionMode) => void;
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  role: UserRole;
  setRole: (role: UserRole) => void;
  isOnboarded: boolean;
  completeOnboarding: (role: UserRole, mode: InteractionMode) => void;
  resetOnboarding: () => void;

  // Voice State Machine
  voiceState: VoiceState;
  isListening: boolean;
  isTranscribing: boolean;
  isProcessing: boolean;
  isSpeaking: boolean;
  activeTurnId: string | null;

  // UI Widget & Shared Messages Controls
  isWidgetOpen: boolean;
  toggleWidget: (open?: boolean) => void;
  transcript: string;
  setTranscript: (text: string) => void;
  lastSpokenText: string;
  history: ChatMessage[];
  messages: ChatMessage[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
  stagedAction: StagedAction | null;
  conversationalActionState: ConversationalActionState;
  emergencyAlert: boolean;
  clearEmergency: () => void;

  // Unified Pipeline
  startVoiceCapture: () => Promise<void>;
  stopVoiceCapture: () => Promise<void>;
  processTextCommand: (text: string, options?: { source?: 'text' | 'voice'; speak?: boolean }) => Promise<any>;
  processMessage: (text: string, source: 'text' | 'voice') => Promise<UnifiedAssistantResponse>;
  interruptSpeaking: () => void;
  repeatLastSpoken: () => void;
  pauseSession: () => void;
  resumeSession: () => void;
  confirmStagedAction: () => Promise<{ success: boolean; message: string }>;
  cancelStagedAction: () => void;
}

const UnifiedAssistantContext = createContext<UnifiedAssistantContextType | null>(null);

const STORAGE_LANG_KEY = 'healthsphere_assistant_lang';
const STORAGE_ROLE_KEY = 'healthsphere_assistant_role';
const STORAGE_MODE_KEY = 'healthsphere_assistant_mode';
const STORAGE_ONBOARDED_PREFIX = 'healthsphere_onboarded_';

export const UnifiedAssistantProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();

  // 1. Language & Mode State
  const [language, setLanguageState] = useState<SupportedLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LANG_KEY) || localStorage.getItem('healthsphere_voice_lang');
      if (saved === 'te' || saved === 'hi' || saved === 'en') return saved;
    } catch { /* ignore */ }
    return 'te';
  });

  const [role, setRoleState] = useState<UserRole>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_ROLE_KEY) || localStorage.getItem('healthsphere_voice_role');
      if (saved === 'patient' || saved === 'helper') return saved;
    } catch { /* ignore */ }
    return 'patient';
  });

  const [mode, setModeState] = useState<InteractionMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_MODE_KEY) || localStorage.getItem('healthsphere_voice_mode');
      if (saved === 'manual' || saved === 'voice' || saved === 'hybrid') return saved;
    } catch { /* ignore */ }
    return 'hybrid';
  });

  // Post-login language onboarding state
  const [isOnboarded, setIsOnboarded] = useState<boolean>(() => {
    try {
      const userKey = user?.id || 'guest';
      return localStorage.getItem(`${STORAGE_ONBOARDED_PREFIX}${userKey}`) === 'true';
    } catch { /* ignore */ }
    return false;
  });

  useEffect(() => {
    const userKey = user?.id || 'guest';
    const onboarded = localStorage.getItem(`${STORAGE_ONBOARDED_PREFIX}${userKey}`) === 'true';
    setIsOnboarded(onboarded);
  }, [user?.id]);

  // 2. Voice State Machine
  const [voiceState, setVoiceState] = useState<VoiceState>('off');
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);

  // 3. Widget, Chat & Staged Action
  const [isWidgetOpen, setIsWidgetOpen] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [lastSpokenText, setLastSpokenText] = useState('');
  const [history, setHistory] = useState<ChatMessage[]>([]);
  const [stagedAction, setStagedAction] = useState<StagedAction | null>(null);
  const [emergencyAlert, setEmergencyAlert] = useState(false);

  // Multi-Turn Conversational Action State (Slots for Booking & Medication)
  const actionStateRef = useRef<ConversationalActionState>({ flow: 'NONE', step: 'IDLE' });
  const [conversationalActionState, setConversationalActionState] = useState<ConversationalActionState>({
    flow: 'NONE',
    step: 'IDLE',
  });

  // 4. Audio Recorder & Refs
  const recorderRef = useRef<AudioRecorderService | null>(null);
  const isContinuousLoopActiveRef = useRef<boolean>(false);
  const currentTurnIdRef = useRef<string | null>(null);
  const speechWatchdogTimeoutRef = useRef<number | null>(null);

  // Status flags
  const isListening = voiceState === 'listening';
  const isTranscribing = voiceState === 'processing';
  const isProcessing = voiceState === 'processing';
  const isSpeaking = voiceState === 'speaking';

  // Persistence helpers
  const setLanguage = useCallback((lang: SupportedLanguage) => {
    setLanguageState(lang);
    try {
      localStorage.setItem(STORAGE_LANG_KEY, lang);
      localStorage.setItem('healthsphere_voice_lang', lang);
    } catch { /* ignore */ }
  }, []);

  const setRole = useCallback((r: UserRole) => {
    setRoleState(r);
    try {
      localStorage.setItem(STORAGE_ROLE_KEY, r);
      localStorage.setItem('healthsphere_voice_role', r);
    } catch { /* ignore */ }
  }, []);

  const cleanupSession = useCallback(() => {
    isContinuousLoopActiveRef.current = false;
    currentTurnIdRef.current = null;
    setActiveTurnId(null);
    setVoiceState('off');
    if (recorderRef.current) {
      recorderRef.current.cancelRecording();
    }
    speechService.stop();
    if (speechWatchdogTimeoutRef.current !== null) {
      window.clearTimeout(speechWatchdogTimeoutRef.current);
      speechWatchdogTimeoutRef.current = null;
    }
  }, []);

  const setMode = useCallback((m: InteractionMode) => {
    setModeState(m);
    try {
      localStorage.setItem(STORAGE_MODE_KEY, m);
      localStorage.setItem('healthsphere_voice_mode', m);
    } catch { /* ignore */ }
    if (m === 'manual') {
      cleanupSession();
      setIsWidgetOpen(false);
    }
  }, [cleanupSession]);

  const completeOnboarding = useCallback((selectedRole: UserRole, selectedMode: InteractionMode) => {
    setRole(selectedRole);
    setMode(selectedMode);
    setIsOnboarded(true);
    try {
      const userKey = user?.id || 'guest';
      localStorage.setItem(`${STORAGE_ONBOARDED_PREFIX}${userKey}`, 'true');
    } catch { /* ignore */ }
  }, [setRole, setMode, user?.id]);

  const resetOnboarding = useCallback(() => {
    try {
      const userKey = user?.id || 'guest';
      localStorage.removeItem(`${STORAGE_ONBOARDED_PREFIX}${userKey}`);
    } catch { /* ignore */ }
    setIsOnboarded(false);
  }, [user?.id]);

  const toggleWidget = useCallback((open?: boolean) => {
    setIsWidgetOpen((prev) => (open !== undefined ? open : !prev));
  }, []);

  const clearEmergency = useCallback(() => {
    setEmergencyAlert(false);
  }, []);

  // Cleanup on unmount or user change
  useEffect(() => {
    return () => {
      cleanupSession();
    };
  }, [cleanupSession]);

  // Invalidate pending confirmation if manual form edit occurs (Hybrid Mode)
  useEffect(() => {
    const unsubscribe = formBridge.subscribe(() => {
      if (stagedAction && stagedAction.status === 'pending') {
        const medAdapter = formBridge.getMedicationAdapter();
        if (medAdapter) {
          const currentData = medAdapter.getFormData();
          const stagedData = stagedAction.payload as StagedMedicationPayload;
          if (
            (currentData.dosage && currentData.dosage !== stagedData.dosage) ||
            (currentData.name && currentData.name !== stagedData.name)
          ) {
            setStagedAction(null);
            setVoiceState(mode === 'voice' ? 'listening' : 'off');
            const alertMsg = {
              en: `I noticed you updated the dosage to ${currentData.dosage}. Shall I submit this updated value?`,
              te: `మీరు మోతాదును ${currentData.dosage} కి మార్చినట్లు గమనించాను. ఈ వివరాలను సేవ్ చేయమంటారా?`,
              hi: `मैंने देखा कि आपने खुराक बदलकर ${currentData.dosage} कर दी है। क्या मैं यह नया विवरण सहेज लूँ?`,
            };
            const textToSpeak = alertMsg[language] || alertMsg.en;
            if (mode !== 'manual') {
              speechService.speak(textToSpeak, language);
            }
          }
        }
      }
    });
    return unsubscribe;
  }, [stagedAction, language, mode]);

  /**
   * Speak response aloud with automatic conversational turn resumption (VOICE mode)
   */
  const speakWithContinuousLoop = useCallback(
    (textToSpeak: string, lang: SupportedLanguage, onDone?: () => void) => {
      // In manual mode, never speak aloud
      if (mode === 'manual') {
        setVoiceState('off');
        return;
      }

      setLastSpokenText(textToSpeak);
      setVoiceState('speaking');

      // Mute VAD during speech output to prevent acoustic feedback
      if (recorderRef.current) {
        recorderRef.current.setVadMuted(true);
      }

      // Safety watchdog: recover if speech synthesis hangs or fails to fire onend
      if (speechWatchdogTimeoutRef.current !== null) {
        window.clearTimeout(speechWatchdogTimeoutRef.current);
      }
      const estimatedDurationMs = Math.max(3000, textToSpeak.length * 80);
      speechWatchdogTimeoutRef.current = window.setTimeout(() => {
        handleSpeechFinished();
      }, estimatedDurationMs + 4000);

      const handleSpeechFinished = () => {
        if (speechWatchdogTimeoutRef.current !== null) {
          window.clearTimeout(speechWatchdogTimeoutRef.current);
          speechWatchdogTimeoutRef.current = null;
        }

        if (recorderRef.current) {
          recorderRef.current.setVadMuted(false);
        }

        if (onDone) {
          onDone();
        }

        // In continuous hands-free VOICE mode: automatically listen again!
        if (isContinuousLoopActiveRef.current && mode === 'voice') {
          setVoiceState('listening');
          window.setTimeout(() => {
            if (isContinuousLoopActiveRef.current && mode === 'voice') {
              startVoiceCaptureInternal();
            }
          }, 400);
        } else {
          setVoiceState('off');
        }
      };

      const spoken = speechService.speak(
        textToSpeak,
        lang,
        () => handleSpeechFinished(),
        () => handleSpeechFinished()
      );

      if (!spoken) {
        handleSpeechFinished();
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, mode]
  );

  /**
   * Core unified message processing pipeline
   */
  const processMessage = useCallback(
    async (rawText: string, source: 'text' | 'voice'): Promise<UnifiedAssistantResponse> => {
      const cleanText = rawText.trim();
      const thisTurnId = currentTurnIdRef.current;

      if (!cleanText) {
        setVoiceState(mode === 'voice' ? 'listening' : 'off');
        return {
          textReply: 'Please speak or type your request.',
          spokenReplyText: 'Please speak or type your request.',
          intent: 'GENERAL_QA',
        };
      }

      // Add user message to volatile session history
      const userMsg: ChatMessage = {
        id: `msg-u-${Date.now()}`,
        sender: 'user',
        text: cleanText,
        time: Date.now(),
      };
      setHistory((prev) => [...prev, userMsg]);
      setVoiceState('processing');

      try {
        const result = await processUnifiedAssistantMessage({
          input: cleanText,
          source,
          language,
          userId: user?.id,
          conversationHistory: history.map((h) => ({
            role: h.sender === 'user' ? 'user' : 'assistant',
            text: h.text,
          })),
          conversationalActionState: actionStateRef.current,
          stagedAction,
        });

        // Discard result if turn was cancelled while processing
        if (source === 'voice' && currentTurnIdRef.current !== thisTurnId && thisTurnId !== null) {
          return result;
        }

        // Update multi-turn action slots
        if (result.updatedActionState) {
          actionStateRef.current = result.updatedActionState;
          setConversationalActionState(result.updatedActionState);
        }

        // Update staged action
        if (result.stagedAction !== undefined) {
          setStagedAction(result.stagedAction);
        }

        // Language switch requested via speech or text
        if (result.intent === 'LANGUAGE_SWITCH' && result.switchedLanguage) {
          setLanguage(result.switchedLanguage);
        }

        // Emergency handling
        if (result.isEmergency) {
          setEmergencyAlert(true);
        }

        // Action: Repeat
        if (result.intent === 'REPEAT') {
          if (lastSpokenText && mode !== 'manual') {
            speakWithContinuousLoop(lastSpokenText, language);
          }
          return result;
        }

        // Action: Stop
        if (result.intent === 'STOP') {
          cleanupSession();
          return result;
        }

        // Action: Navigation
        if (result.intent === 'NAVIGATE' && result.navigationPath) {
          navigate(result.navigationPath);
        }

        // Action: Staged Write Form Interaction
        if (result.stagedAction) {
          if (result.intent === 'STAGE_ADD_MEDICATION') {
            const medPayload = result.stagedAction.payload as StagedMedicationPayload;
            if (location.pathname !== '/dashboard/medication') {
              navigate('/dashboard/medication');
            }
            window.setTimeout(() => {
              const medAdapter = formBridge.getMedicationAdapter();
              if (medAdapter) {
                medAdapter.openModal({
                  name: medPayload.name,
                  dosage: medPayload.dosage,
                  frequency: medPayload.frequency,
                  morning_time: medPayload.morning_time || '08:00 AM',
                  evening_time: medPayload.evening_time || undefined,
                });
              }
            }, 300);
          }
          setStagedAction(result.stagedAction);
          setVoiceState('awaiting_confirmation');
        }

        // Add agent response to volatile session history
        const agentMsg: ChatMessage = {
          id: `msg-a-${Date.now()}`,
          sender: 'agent',
          text: result.textReply,
          time: Date.now(),
          intent: result.intent,
          isEmergency: result.isEmergency,
        };
        setHistory((prev) => [...prev, agentMsg]);

        // If voice or hybrid mode and not manual, speak aloud
        if (source === 'voice' || mode === 'voice') {
          speakWithContinuousLoop(result.spokenReplyText, language);
        } else {
          setVoiceState('off');
        }

        return result;
      } catch (err) {
        console.error('Error in unified assistant pipeline:', err);
        const fallbackReply = {
          en: 'Sorry, I encountered an issue. Please try again.',
          te: 'క్షమించండి, ప్రాసెస్ చేయడంలో సమస్య ఎదురైంది. దయచేసి మళ్ళీ ప్రయత్నించండి.',
          hi: 'क्षमा करें, समस्या आई। कृपया पुनः प्रयास करें।',
        };
        const textToSpeak = fallbackReply[language] || fallbackReply.en;
        if (source === 'voice' || mode === 'voice') {
          speakWithContinuousLoop(textToSpeak, language);
        } else {
          setVoiceState('off');
        }
        return {
          textReply: textToSpeak,
          spokenReplyText: textToSpeak,
          intent: 'GENERAL_QA',
        };
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, mode, lastSpokenText, location.pathname, navigate, speakWithContinuousLoop, cleanupSession, user?.id]
  );

  /**
   * Adapter for backward compatibility with processTextCommand
   */
  const processTextCommand = useCallback(
    async (text: string, options?: { source?: 'text' | 'voice'; speak?: boolean }) => {
      return await processMessage(text, options?.source || 'voice');
    },
    [processMessage]
  );

  /**
   * Internal recorder loop
   */
  const startVoiceCaptureInternal = useCallback(async () => {
    if (mode === 'manual') return;

    if (!recorderRef.current) {
      recorderRef.current = new AudioRecorderService();
    }

    const newTurnId = `turn-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    currentTurnIdRef.current = newTurnId;
    setActiveTurnId(newTurnId);
    setVoiceState('listening');

    try {
      await recorderRef.current.startRecording(
        60,
        undefined,
        () => {
          stopVoiceCapture();
        },
        () => {
          stopVoiceCapture();
        },
        {
          silenceThresholdMs: 1600,
          minSpeechDurationMs: 450,
        }
      );
    } catch (err) {
      console.error('Failed to start recording:', err);
      setVoiceState('error');
      isContinuousLoopActiveRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const startVoiceCapture = useCallback(async () => {
    if (mode === 'manual') return;
    speechService.stop();
    isContinuousLoopActiveRef.current = true;
    await startVoiceCaptureInternal();
  }, [mode, startVoiceCaptureInternal]);

  const stopVoiceCapture = useCallback(async () => {
    if (!recorderRef.current || voiceState !== 'listening') return;

    try {
      setVoiceState('processing');
      const recorded = await recorderRef.current.stopRecording();

      // Silent turn rejection (< 0.3s)
      if (!recorded || recorded.durationSeconds < 0.3) {
        if (isContinuousLoopActiveRef.current && mode === 'voice') {
          setVoiceState('listening');
          startVoiceCaptureInternal();
        } else {
          setVoiceState('off');
        }
        return;
      }

      // Transcribe via Gemini
      const transResult = await voiceTranscriptionService.transcribeAudio({
        audioBlob: recorded.blob,
        mimeType: recorded.mimeType,
        language: language,
      });

      if (transResult.text && !transResult.isEmpty) {
        setTranscript(transResult.text);
        await processMessage(transResult.text, 'voice');
      } else {
        if (isContinuousLoopActiveRef.current && mode === 'voice') {
          setVoiceState('listening');
          startVoiceCaptureInternal();
        } else {
          setVoiceState('off');
        }
      }
    } catch (err: any) {
      console.error('Error during audio capture/transcription:', err);
      setVoiceState('error');
      if (err?.message === 'MISSING_API_KEY') {
        const missingKeyMsg = {
          en: 'AI service not configured. Please set VITE_GEMINI_API_KEY in your environment to enable speech transcription.',
          te: 'AI సేవ కాన్ఫిగర్ చేయబడలేదు. దయచేసి VITE_GEMINI_API_KEY ని సెట్ చేయండి.',
          hi: 'AI सेवा कॉन्फ़िगर नहीं है। कृपया VITE_GEMINI_API_KEY सेट करें।',
        };
        const textToDisplay = missingKeyMsg[language] || missingKeyMsg.en;
        setTranscript(textToDisplay);
      }
    }
  }, [language, mode, processMessage, startVoiceCaptureInternal, voiceState]);

  const interruptSpeaking = useCallback(() => {
    speechService.stop();
    if (speechWatchdogTimeoutRef.current !== null) {
      window.clearTimeout(speechWatchdogTimeoutRef.current);
      speechWatchdogTimeoutRef.current = null;
    }
    if (recorderRef.current) {
      recorderRef.current.setVadMuted(false);
    }
    if (mode === 'voice') {
      setVoiceState('listening');
      if (isContinuousLoopActiveRef.current) {
        startVoiceCaptureInternal();
      }
    } else {
      setVoiceState('off');
    }
  }, [mode, startVoiceCaptureInternal]);

  const repeatLastSpoken = useCallback(() => {
    if (lastSpokenText && mode !== 'manual') {
      speakWithContinuousLoop(lastSpokenText, language);
    }
  }, [lastSpokenText, language, mode, speakWithContinuousLoop]);

  const pauseSession = useCallback(() => {
    isContinuousLoopActiveRef.current = false;
    speechService.stop();
    if (recorderRef.current) {
      recorderRef.current.cancelRecording();
    }
    setVoiceState('paused');
  }, []);

  const resumeSession = useCallback(() => {
    if (mode === 'manual') return;
    isContinuousLoopActiveRef.current = true;
    startVoiceCaptureInternal();
  }, [mode, startVoiceCaptureInternal]);

  const confirmStagedAction = useCallback(async (): Promise<{ success: boolean; message: string }> => {
    if (!stagedAction) return { success: false, message: 'No pending action.' };

    try {
      let result = { success: false, message: '' };

      if (stagedAction.type === 'ADD_MEDICATION') {
        const medAdapter = formBridge.getMedicationAdapter();
        if (medAdapter && medAdapter.isOpen) {
          result = await medAdapter.submitForm();
        } else {
          result = await executeConfirmedAddMedication(stagedAction.payload as any, user?.id);
        }
      } else {
        const aptAdapter = formBridge.getAppointmentAdapter();
        if (aptAdapter && aptAdapter.isOpen) {
          result = await aptAdapter.submitBooking();
        } else {
          result = await executeConfirmedBookAppointment(stagedAction.payload as any, user?.id);
        }
      }

      if (result.success) {
        const spokenDone = {
          en: `Confirmed and saved. ${result.message}`,
          te: `నిర్ధారించబడింది. ${result.message}`,
          hi: `पुष्टि हो गई और सुरक्षित कर लिया गया। ${result.message}`,
        };
        const msgText = (spokenDone as Record<string, string>)[language] || spokenDone.en;
        if (mode !== 'manual') {
          speakWithContinuousLoop(msgText, language);
        }
        const agentConfirmMsg: ChatMessage = {
          id: `msg-a-conf-${Date.now()}`,
          sender: 'agent',
          text: msgText,
          time: Date.now(),
          intent: 'ACTION_CONFIRMED',
        };
        setHistory((prev) => [...prev, agentConfirmMsg]);
        actionStateRef.current = { flow: 'NONE', step: 'IDLE' };
        setConversationalActionState({ flow: 'NONE', step: 'IDLE' });
        setStagedAction(null);
      }
      return result;
    } catch (err: any) {
      console.error('Error confirming action:', err);
      return { success: false, message: err.message || 'Action failed.' };
    }
  }, [language, mode, speakWithContinuousLoop, stagedAction, user?.id]);

  const cancelStagedAction = useCallback(() => {
    if (!stagedAction) return;

    if (stagedAction.type === 'ADD_MEDICATION') {
      const medAdapter = formBridge.getMedicationAdapter();
      if (medAdapter && medAdapter.isOpen) {
        medAdapter.closeModal();
      }
    } else {
      const aptAdapter = formBridge.getAppointmentAdapter();
      if (aptAdapter && aptAdapter.isOpen) {
        aptAdapter.closeBooking();
      }
    }

    actionStateRef.current = { flow: 'NONE', step: 'IDLE' };
    setConversationalActionState({ flow: 'NONE', step: 'IDLE' });
    setStagedAction(null);
    const cancelMsg = {
      en: 'Action cancelled. Nothing was saved.',
      te: 'చర్య రద్దు చేయబడింది. ఏ వివరాలూ భద్రపరచబడలేదు.',
      hi: 'कार्रवाई रद्द कर दी गई। कुछ भी सहेजा नहीं गया।',
    };
    const msgText = (cancelMsg as Record<string, string>)[language] || cancelMsg.en;
    if (mode !== 'manual') {
      speakWithContinuousLoop(msgText, language);
    }
  }, [language, mode, speakWithContinuousLoop, stagedAction]);

  return (
    <UnifiedAssistantContext.Provider
      value={{
        mode,
        setMode,
        language,
        setLanguage,
        role,
        setRole,
        isOnboarded,
        completeOnboarding,
        resetOnboarding,
        voiceState,
        isListening,
        isTranscribing,
        isProcessing,
        isSpeaking,
        activeTurnId,
        isWidgetOpen,
        toggleWidget,
        transcript,
        setTranscript,
        lastSpokenText,
        history,
        messages: history,
        setMessages: setHistory,
        stagedAction,
        conversationalActionState,
        emergencyAlert,
        clearEmergency,
        startVoiceCapture,
        stopVoiceCapture,
        processTextCommand,
        processMessage,
        interruptSpeaking,
        repeatLastSpoken,
        pauseSession,
        resumeSession,
        confirmStagedAction,
        cancelStagedAction,
      }}
    >
      {children}
    </UnifiedAssistantContext.Provider>
  );
};

export const useUnifiedAssistant = () => {
  const context = useContext(UnifiedAssistantContext);
  if (!context) {
    throw new Error('useUnifiedAssistant must be used within a UnifiedAssistantProvider');
  }
  return context;
};
