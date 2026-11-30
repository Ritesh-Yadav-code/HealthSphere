import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Volume2, Check, ArrowRight, ArrowLeft, 
  User, HeartHandshake, Sparkles, AlertCircle, RotateCcw,
  Mic, Square, X, RefreshCw, Edit3, Shield, Loader2, FileText,
  PhoneCall, AlertTriangle, Send, CheckCircle2
} from 'lucide-react';
import { 
  LANGUAGE_OPTIONS, 
  VOICE_STRINGS, 
  type LanguageCode, 
  type RoleCode 
} from '../../constants/voiceContent';
import type { 
  ClinicalFact, 
  ConversationTurn, 
  EmergencyCheckResult 
} from '../../types/clinicalVoice';
import { speechService } from '../../services/speechService';
import { audioRecorderService, type RecorderErrorCode } from '../../services/audioRecorderService';
import { voiceTranscriptionService } from '../../services/voiceTranscriptionService';
import { voiceExtractionService } from '../../services/voiceExtractionService';
import { checkUrgentSymptomsLocally } from '../../utils/emergencyDetector';
import { generateDeterministicReadBack } from '../../utils/readBackGenerator';

type WizardStep = 'language' | 'role' | 'consultation' | 'readback' | 'completed';
type InputMode = 'voice' | 'text';
type VoiceSubState = 'ready' | 'recording' | 'transcribing' | 'review';

export default function VoiceHealth() {
  // Wizard Setup State
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageCode | null>(null);
  const [selectedRole, setSelectedRole] = useState<RoleCode | null>(null);
  const [currentStep, setCurrentStep] = useState<WizardStep>('language');
  
  // Privacy & Consent
  const [hasConsented, setHasConsented] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);

  // App-Owned Fact Store & Conversation State
  const [facts, setFacts] = useState<ClinicalFact[]>([]);
  const [conversationHistory, setConversationHistory] = useState<ConversationTurn[]>([]);
  const [questionCount, setQuestionCount] = useState(0);
  const [currentAssistantReply, setCurrentAssistantReply] = useState<string | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<string | null>(null);
  const [isConsultationComplete, setIsConsultationComplete] = useState(false);

  // Emergency Triage State
  const [emergencyAlert, setEmergencyAlert] = useState<EmergencyCheckResult | null>(null);

  // Turn Input State (Voice vs Text)
  const [inputMode, setInputMode] = useState<InputMode>('voice');
  const [voiceSubState, setVoiceSubState] = useState<VoiceSubState>('ready');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [turnTranscript, setTurnTranscript] = useState('');
  const [hasEditedTranscript, setHasEditedTranscript] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  const [typedMessage, setTypedMessage] = useState('');
  
  // Processing & Error State
  const [isProcessingTurn, setIsProcessingTurn] = useState(false);
  const [activeError, setActiveError] = useState<string | null>(null);
  const [languageMismatchWarning, setLanguageMismatchWarning] = useState(false);
  const [emptyAudioNotice, setEmptyAudioNotice] = useState(false);

  // TTS State
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  // Refs for Cleanup
  const abortControllerRef = useRef<AbortController | null>(null);
  const isMountedRef = useRef(true);

  // Teardown speech and audio hardware on unmount
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      speechService.stop();
      audioRecorderService.cancelRecording();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Safe Guard: Incomplete wizard steps fall back to language
  useEffect(() => {
    if (currentStep === 'role' && !selectedLanguage) {
      setCurrentStep('language');
    } else if (
      (currentStep === 'consultation' || currentStep === 'readback' || currentStep === 'completed') && 
      (!selectedLanguage || !selectedRole)
    ) {
      setCurrentStep(selectedLanguage ? 'role' : 'language');
    }
  }, [currentStep, selectedLanguage, selectedRole]);

  // Audio Playback
  const handlePlayAudio = (text: string, lang: LanguageCode) => {
    setAudioNotice(null);
    const success = speechService.speak(
      text,
      lang,
      undefined,
      () => {
        const notice = VOICE_STRINGS[lang].audioUnavailable;
        setAudioNotice(notice);
      }
    );
    if (!success) {
      setAudioNotice(VOICE_STRINGS[lang].audioUnavailable);
    }
  };

  const currentStrings = selectedLanguage ? VOICE_STRINGS[selectedLanguage] : null;

  // Format MM:SS for recording
  const formatTime = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const getRecorderErrorMessage = (code: RecorderErrorCode): string => {
    if (!currentStrings) return 'Microphone error.';
    switch (code) {
      case 'PERMISSION_DENIED':
        return currentStrings.errors.permissionDenied;
      case 'NOT_FOUND':
        return currentStrings.errors.notFound;
      case 'BUSY':
        return currentStrings.errors.busy;
      case 'INSECURE':
        return currentStrings.errors.insecure;
      case 'UNSUPPORTED':
        return currentStrings.errors.unsupported;
      default:
        return currentStrings.errors.network;
    }
  };

  // =========================================================================
  // SUBMIT TURN (Text or Confirmed Transcript)
  // =========================================================================

  const handleProcessUserStatement = async (statementText: string) => {
    if (!statementText.trim() || !selectedLanguage || !selectedRole) return;
    const cleanText = statementText.trim();

    speechService.stop();
    setActiveError(null);
    setIsProcessingTurn(true);

    // 1. TIER 1 LOCAL URGENT SYMPTOMS CHECK (Runs in 0ms BEFORE network)
    const localCheck = checkUrgentSymptomsLocally(cleanText);
    if (localCheck.isUrgent) {
      setEmergencyAlert(localCheck);
      setIsProcessingTurn(false);
      return;
    }

    // Append to conversation history
    const userTurn: ConversationTurn = {
      turnIndex: conversationHistory.length + 1,
      speaker: 'user',
      text: cleanText,
      timestamp: new Date().toISOString(),
    };
    const updatedHistory = [...conversationHistory, userTurn];
    setConversationHistory(updatedHistory);

    try {
      abortControllerRef.current = new AbortController();

      // 2. EXTRACTION TURN VIA GEMINI
      const extraction = await voiceExtractionService.extractTurn({
        userMessage: cleanText,
        existingFacts: facts,
        language: selectedLanguage,
        role: selectedRole,
        questionCount,
        conversationHistory: updatedHistory,
        signal: abortControllerRef.current.signal,
      });

      if (!isMountedRef.current) return;

      // 3. TIER 2 MODEL URGENT CHECK
      if (extraction.isUrgent) {
        setEmergencyAlert({
          isUrgent: true,
          matchedTrigger: extraction.urgentReason || 'Severe symptoms detected',
          emergencyNumbers: ['108', '112'],
        });
        setIsProcessingTurn(false);
        return;
      }

      // 4. APP OWNS STATE: APPLY FACT UPDATES SAFELY
      setFacts(prevFacts => {
        let nextFacts = [...prevFacts];

        // Process removals
        if (extraction.factUpdates.removed.length > 0) {
          nextFacts = nextFacts.filter(f => !extraction.factUpdates.removed.includes(f.id));
        }

        // Process corrections (update in-place to avoid duplicates)
        for (const corr of extraction.factUpdates.corrected) {
          const idx = nextFacts.findIndex(f => f.id === corr.id);
          if (idx >= 0) {
            nextFacts[idx] = {
              ...nextFacts[idx],
              category: corr.category || nextFacts[idx].category,
              status: corr.status || nextFacts[idx].status,
              patientWording: corr.patientWording || nextFacts[idx].patientWording,
              normalizedValue: corr.normalizedValue || nextFacts[idx].normalizedValue,
              detail: corr.detail !== undefined ? corr.detail : nextFacts[idx].detail,
              sourceTurn: updatedHistory.length,
            };
          }
        }

        // Process additions (ensure no duplicate IDs)
        for (const added of extraction.factUpdates.added) {
          const existingIdx = nextFacts.findIndex(f => f.id === added.id);
          if (existingIdx >= 0) {
            // Already exists -> treat as correction
            nextFacts[existingIdx] = {
              ...nextFacts[existingIdx],
              ...added,
              sourceTurn: updatedHistory.length,
              confirmed: true,
            };
          } else {
            nextFacts.push({
              ...added,
              sourceTurn: updatedHistory.length,
              confirmed: true,
            });
          }
        }

        return nextFacts;
      });

      // Update Assistant Reply & Follow-up Question
      setCurrentAssistantReply(extraction.replyText);
      
      const assistantTurn: ConversationTurn = {
        turnIndex: updatedHistory.length + 1,
        speaker: 'assistant',
        text: extraction.replyText + (extraction.nextQuestion ? ` ${extraction.nextQuestion}` : ''),
        timestamp: new Date().toISOString(),
      };
      setConversationHistory(prev => [...prev, assistantTurn]);

      // Check if consultation is complete
      if (extraction.isConsultationComplete || !extraction.nextQuestion || questionCount >= 2) {
        setIsConsultationComplete(true);
        setCurrentQuestion(null);
      } else {
        setCurrentQuestion(extraction.nextQuestion);
        setQuestionCount(prev => prev + 1);
      }

      // Reset turn input state for next interaction
      setTurnTranscript('');
      setTypedMessage('');
      setHasEditedTranscript(false);
      setVoiceSubState('ready');
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      if (err instanceof DOMException && err.name === 'AbortError') return;

      console.error('Extraction error:', err);
      if (currentStrings) {
        setActiveError(currentStrings.errors.network);
      }
    } finally {
      setIsProcessingTurn(false);
      abortControllerRef.current = null;
    }
  };

  // =========================================================================
  // AUDIO RECORDING ACTIONS
  // =========================================================================

  const handleStartRecording = async () => {
    speechService.stop();
    setActiveError(null);
    setLanguageMismatchWarning(false);
    setEmptyAudioNotice(false);
    setRecordingSeconds(0);

    try {
      await audioRecorderService.startRecording(
        120, // 120s limit
        (seconds) => {
          if (isMountedRef.current) setRecordingSeconds(seconds);
        },
        () => {
          if (isMountedRef.current) handleStopRecording();
        }
      );
      if (isMountedRef.current) setVoiceSubState('recording');
    } catch (err: unknown) {
      if (isMountedRef.current) {
        const errCode = (err instanceof Error ? err.message : 'UNKNOWN') as RecorderErrorCode;
        setActiveError(getRecorderErrorMessage(errCode));
        setVoiceSubState('ready');
      }
    }
  };

  const handleStopRecording = async () => {
    if (voiceSubState !== 'recording') return;

    try {
      setVoiceSubState('transcribing');
      const recorded = await audioRecorderService.stopRecording();
      if (!selectedLanguage) return;

      abortControllerRef.current = new AbortController();

      const result = await voiceTranscriptionService.transcribeAudio({
        audioBlob: recorded.blob,
        mimeType: recorded.mimeType,
        language: selectedLanguage,
        signal: abortControllerRef.current.signal,
      });

      if (!isMountedRef.current) return;

      if (result.isLanguageMismatch) {
        setLanguageMismatchWarning(true);
        setVoiceSubState('ready');
        return;
      }

      if (result.isEmpty || !result.text) {
        setEmptyAudioNotice(true);
        setTurnTranscript('');
        setHasEditedTranscript(false);
        setVoiceSubState('review');
        return;
      }

      setTurnTranscript(result.text);
      setHasEditedTranscript(false);
      setVoiceSubState('review');
    } catch (err: unknown) {
      if (!isMountedRef.current) return;
      if (err instanceof DOMException && err.name === 'AbortError') {
        setVoiceSubState('ready');
        return;
      }
      console.error('Transcription error:', err);
      if (currentStrings) setActiveError(currentStrings.errors.network);
      setVoiceSubState('ready');
    } finally {
      abortControllerRef.current = null;
    }
  };

  const handleCancelRecording = () => {
    audioRecorderService.cancelRecording();
    setRecordingSeconds(0);
    setVoiceSubState('ready');
  };

  const handleRecordAgain = () => {
    if (hasEditedTranscript) {
      setShowDiscardConfirm(true);
    } else {
      setTurnTranscript('');
      setHasEditedTranscript(false);
      setVoiceSubState('ready');
    }
  };

  const confirmDiscardAndRecordAgain = () => {
    setShowDiscardConfirm(false);
    setTurnTranscript('');
    setHasEditedTranscript(false);
    setVoiceSubState('ready');
  };

  // Fact Chip Management on Read-Back
  const handleRemoveFact = (id: string) => {
    setFacts(prev => prev.filter(f => f.id !== id));
  };

  // Compile read-back summary deterministically
  const readBack = selectedLanguage 
    ? generateDeterministicReadBack(facts, selectedLanguage, selectedRole || 'patient')
    : null;

  // =========================================================================
  // RENDER
  // =========================================================================

  return (
    <div className="max-w-4xl mx-auto w-full font-inter pb-16 px-2 sm:px-4">
      {/* Module Header */}
      <div className="mb-6 sm:mb-8 pt-2">
        <div className="flex items-center space-x-3 mb-2">
          <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold">
            <Sparkles className="w-5 h-5 text-primary" />
          </div>
          <span className="text-xs sm:text-sm font-bold uppercase tracking-wider text-primary">
            HealthSphere Voice
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-poppins font-bold text-slate-900 tracking-tight">
          {currentStep === 'language' && 'Choose Your Language'}
          {currentStep === 'role' && (currentStrings?.question || 'Who is speaking today?')}
          {currentStep === 'consultation' && 'Voice Health Consultation'}
          {currentStep === 'readback' && (currentStrings?.readBack.title || 'Final Read-Back & Summary')}
          {currentStep === 'completed' && (currentStrings?.phase4Placeholder.title || 'Consultation Recorded')}
        </h1>
        <p className="text-slate-500 text-base sm:text-lg mt-1 font-medium">
          {currentStep === 'language' && 'Select the language you want to speak in. You can listen before selecting.'}
          {currentStep === 'role' && 'Tell us whether you are speaking for yourself or assisting someone else.'}
          {currentStep === 'consultation' && (currentStrings?.recording.prompt || 'Speak or type your symptoms freely.')}
          {currentStep === 'readback' && (currentStrings?.readBack.subtitle || 'Review the compiled clinical details.')}
          {currentStep === 'completed' && (currentStrings?.phase4Placeholder.subtitle || 'Your confirmed clinical handoff is ready.')}
        </p>
      </div>

      {/* Audio Unavailable Notification Banner */}
      <AnimatePresence>
        {audioNotice && (
          <motion.div 
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 flex items-start gap-3 shadow-sm"
            role="alert"
          >
            <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
            <div className="flex-1 text-base sm:text-lg font-medium leading-relaxed">
              {audioNotice}
            </div>
            <button 
              onClick={() => setAudioNotice(null)}
              className="text-xs font-bold text-amber-700 hover:text-amber-900 px-2 py-1"
            >
              Dismiss
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Container */}
      <div className="bg-white border border-slate-200 rounded-[28px] p-5 sm:p-8 lg:p-10 shadow-sm relative overflow-hidden">

        {/* ============================================================== */}
        {/* STEP 1: LANGUAGE SELECTION                                      */}
        {/* ============================================================== */}
        {currentStep === 'language' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:gap-5" role="radiogroup" aria-label="Language selection">
              {LANGUAGE_OPTIONS.map((lang) => {
                const isSelected = selectedLanguage === lang.code;

                return (
                  <div
                    key={lang.code}
                    className={`rounded-2xl border-2 transition-all p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      isSelected
                        ? 'border-primary bg-blue-50/40 shadow-md ring-2 ring-primary/20'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                    }`}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => {
                        setSelectedLanguage(lang.code);
                        setAudioNotice(null);
                      }}
                      className="flex-1 text-left flex items-center gap-4 min-h-[52px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border-2 transition-all ${
                        isSelected 
                          ? 'bg-primary border-primary text-white shadow-sm' 
                          : 'border-slate-300 bg-white'
                      }`}>
                        {isSelected && <Check className="w-5 h-5 stroke-[3]" />}
                      </div>

                      <div className="min-w-0" lang={lang.langTag}>
                        <div className="flex items-baseline gap-2 flex-wrap">
                          <span className="text-2xl sm:text-3xl font-poppins font-bold text-slate-900 leading-relaxed">
                            {lang.nativeName}
                          </span>
                          <span className="text-lg sm:text-xl font-medium text-slate-500">
                            – {lang.englishName}
                          </span>
                        </div>
                        <p className="text-base sm:text-lg text-slate-600 mt-1 font-medium leading-relaxed">
                          {lang.introText}
                        </p>
                      </div>
                    </button>

                    <div className="flex-shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePlayAudio(lang.introText, lang.code);
                        }}
                        aria-label={`Listen to sample introduction in ${lang.englishName}`}
                        className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-700 font-bold flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Volume2 className="w-5 h-5 text-primary" />
                        <span className="text-sm sm:text-base font-semibold">Listen</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                {selectedLanguage && (
                  <button
                    type="button"
                    onClick={() => {
                      const intro = VOICE_STRINGS[selectedLanguage].intro;
                      handlePlayAudio(intro, selectedLanguage);
                    }}
                    className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold flex items-center gap-2 text-base transition-colors focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
                  >
                    <Volume2 className="w-5 h-5 text-primary" />
                    <span>Repeat Audio</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                disabled={!selectedLanguage}
                onClick={() => {
                  speechService.stop();
                  setAudioNotice(null);
                  setCurrentStep('role');
                }}
                className="w-full sm:w-auto min-h-[48px] px-8 py-3.5 bg-primary text-white font-bold text-lg rounded-2xl shadow-md shadow-primary/20 hover:bg-blue-700 active:scale-[0.99] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
              >
                <span>Continue</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STEP 2: ROLE SELECTION                                          */}
        {/* ============================================================== */}
        {currentStep === 'role' && selectedLanguage && currentStrings && (
          <div className="space-y-6" lang={currentStrings.langTag}>
            <div className="grid grid-cols-1 gap-5" role="radiogroup" aria-label={currentStrings.question}>
              
              {/* Option A: Patient */}
              <div
                className={`rounded-2xl border-2 transition-all p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  selectedRole === 'patient'
                    ? 'border-primary bg-blue-50/40 shadow-md ring-2 ring-primary/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedRole === 'patient'}
                  onClick={() => setSelectedRole('patient')}
                  className="flex-1 text-left flex items-start sm:items-center gap-4 min-h-[52px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border-2 mt-1 sm:mt-0 transition-all ${
                    selectedRole === 'patient' 
                      ? 'bg-primary border-primary text-white shadow-sm' 
                      : 'border-slate-300 bg-white'
                  }`}>
                    {selectedRole === 'patient' && <Check className="w-5 h-5 stroke-[3]" />}
                  </div>

                  <div className="w-12 h-12 rounded-2xl bg-blue-100 text-primary flex items-center justify-center flex-shrink-0">
                    <User className="w-6 h-6" />
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-xl sm:text-2xl font-poppins font-bold text-slate-900 leading-relaxed">
                      {currentStrings.patient.title}
                    </h3>
                    <p className="text-base sm:text-lg text-slate-600 font-medium leading-relaxed mt-0.5">
                      {currentStrings.patient.description}
                    </p>
                  </div>
                </button>

                <div className="flex-shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const speechText = `${currentStrings.patient.title} ${currentStrings.patient.description}`;
                      handlePlayAudio(speechText, selectedLanguage);
                    }}
                    aria-label={`Listen to ${currentStrings.patient.title}`}
                    className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-700 font-bold flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Volume2 className="w-5 h-5 text-primary" />
                    <span className="text-sm sm:text-base font-semibold">{currentStrings.actions.repeat}</span>
                  </button>
                </div>
              </div>

              {/* Option B: Helper */}
              <div
                className={`rounded-2xl border-2 transition-all p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  selectedRole === 'helper'
                    ? 'border-primary bg-blue-50/40 shadow-md ring-2 ring-primary/20'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={selectedRole === 'helper'}
                  onClick={() => setSelectedRole('helper')}
                  className="flex-1 text-left flex items-start sm:items-center gap-4 min-h-[52px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-xl"
                >
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border-2 mt-1 sm:mt-0 transition-all ${
                    selectedRole === 'helper' 
                      ? 'bg-primary border-primary text-white shadow-sm' 
                      : 'border-slate-300 bg-white'
                  }`}>
                    {selectedRole === 'helper' && <Check className="w-5 h-5 stroke-[3]" />}
                  </div>

                  <div className="w-12 h-12 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center flex-shrink-0">
                    <HeartHandshake className="w-6 h-6" />
                  </div>

                  <div className="min-w-0">
                    <h3 className="text-xl sm:text-2xl font-poppins font-bold text-slate-900 leading-relaxed">
                      {currentStrings.helper.title}
                    </h3>
                    <p className="text-base sm:text-lg text-slate-600 font-medium leading-relaxed mt-0.5">
                      {currentStrings.helper.description}
                    </p>
                  </div>
                </button>

                <div className="flex-shrink-0 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const speechText = `${currentStrings.helper.title} ${currentStrings.helper.description}`;
                      handlePlayAudio(speechText, selectedLanguage);
                    }}
                    aria-label={`Listen to ${currentStrings.helper.title}`}
                    className="min-h-[48px] min-w-[48px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 active:bg-slate-200 text-slate-700 font-bold flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Volume2 className="w-5 h-5 text-primary" />
                    <span className="text-sm sm:text-base font-semibold">{currentStrings.actions.repeat}</span>
                  </button>
                </div>
              </div>

            </div>

            <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => {
                  speechService.stop();
                  setAudioNotice(null);
                  setCurrentStep('language');
                }}
                className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold flex items-center justify-center gap-2 text-base transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
                <span>{currentStrings.actions.back}</span>
              </button>

              <button
                type="button"
                disabled={!selectedRole}
                onClick={() => {
                  speechService.stop();
                  setAudioNotice(null);
                  setCurrentStep('consultation');
                }}
                className="w-full sm:w-auto min-h-[48px] px-8 py-3.5 bg-primary text-white font-bold text-lg rounded-2xl shadow-md shadow-primary/20 hover:bg-blue-700 active:scale-[0.99] transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                <span>{currentStrings.actions.continue}</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* STEP 3: CLINICAL CONSULTATION (Voice Turns & Extraction)        */}
        {/* ============================================================== */}
        {currentStep === 'consultation' && selectedLanguage && selectedRole && currentStrings && (
          <div className="space-y-6" lang={currentStrings.langTag}>

            {/* Profile Status Bar with Helper Banner & Fact Count Badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="flex items-center gap-3 flex-wrap">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Profile:</span>
                <span className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-800">
                  {LANGUAGE_OPTIONS.find(l => l.code === selectedLanguage)?.nativeName}
                </span>
                <span className="px-3 py-1 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-800 capitalize">
                  {selectedRole}
                </span>
                {facts.length > 0 && (
                  <span className="px-3 py-1 bg-blue-100 text-primary border border-blue-200 rounded-lg text-xs font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{facts.length} {currentStrings.chat.factsBadge}</span>
                  </span>
                )}
              </div>

              {selectedRole === 'helper' && (
                <div className="flex items-center gap-2 text-teal-700 bg-teal-50 px-3 py-1 rounded-xl text-xs sm:text-sm font-semibold border border-teal-200">
                  <HeartHandshake className="w-4 h-4 flex-shrink-0" />
                  <span>{currentStrings.helper.bannerNote}</span>
                </div>
              )}
            </div>

            {/* PRIVACY & CONSENT GATE */}
            {!hasConsented ? (
              <div className="p-6 sm:p-8 rounded-3xl bg-blue-50/50 border border-blue-100 space-y-6">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center flex-shrink-0 mt-1">
                    <Shield className="w-6 h-6 text-primary" />
                  </div>
                  <div className="space-y-2">
                    <h3 className="text-xl sm:text-2xl font-poppins font-bold text-slate-900 leading-snug">
                      {currentStrings.privacy.title}
                    </h3>
                    <p className="text-base sm:text-lg text-slate-600 font-medium leading-relaxed">
                      {currentStrings.privacy.notice}
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white border border-blue-200/60 shadow-sm flex items-center gap-3">
                  <input
                    type="checkbox"
                    id="consentCheckbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="w-5 h-5 rounded text-primary focus:ring-primary border-slate-300 cursor-pointer"
                  />
                  <label htmlFor="consentCheckbox" className="text-base sm:text-lg text-slate-800 font-semibold cursor-pointer select-none">
                    {currentStrings.privacy.consentCheckbox}
                  </label>
                </div>

                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setInputMode('text');
                      setHasConsented(true);
                    }}
                    className="w-full sm:w-auto text-sm sm:text-base font-bold text-slate-600 hover:text-slate-900 py-2.5 px-4 rounded-xl hover:bg-white transition-colors"
                  >
                    {currentStrings.actions.typeManually}
                  </button>

                  <button
                    type="button"
                    disabled={!consentChecked}
                    onClick={() => setHasConsented(true)}
                    className="w-full sm:w-auto min-h-[48px] px-8 py-3.5 bg-primary text-white font-bold text-lg rounded-2xl shadow-md shadow-primary/20 hover:bg-blue-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    <span>{currentStrings.actions.consentAndContinue}</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-6">

                {/* EMERGENCY RED-FLAG ALERT CARD (Unmissable Emergency UI) */}
                {emergencyAlert && (
                  <div className="p-6 sm:p-8 rounded-3xl bg-red-600 text-white shadow-xl shadow-red-600/30 space-y-6" role="alert">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center flex-shrink-0">
                        <AlertTriangle className="w-7 h-7 text-white" />
                      </div>
                      <div className="space-y-1">
                        <h2 className="text-2xl sm:text-3xl font-poppins font-bold tracking-tight text-white">
                          {currentStrings.emergency.title}
                        </h2>
                        <p className="text-red-100 text-base sm:text-lg font-medium leading-relaxed">
                          {currentStrings.emergency.warning}
                        </p>
                        {emergencyAlert.matchedTrigger && (
                          <p className="text-red-200 text-sm font-semibold pt-1">
                            Trigger detected: "{emergencyAlert.matchedTrigger}"
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Direct Emergency Call Buttons */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                      <a
                        href="tel:108"
                        className="min-h-[52px] px-6 py-3.5 bg-white text-red-700 font-bold text-lg rounded-2xl shadow-md hover:bg-red-50 flex items-center justify-center gap-3 transition-transform active:scale-95"
                      >
                        <PhoneCall className="w-5 h-5" />
                        <span>{currentStrings.emergency.call108}</span>
                      </a>
                      <a
                        href="tel:112"
                        className="min-h-[52px] px-6 py-3.5 bg-red-800 text-white font-bold text-lg rounded-2xl border border-white/30 hover:bg-red-900 flex items-center justify-center gap-3 transition-transform active:scale-95"
                      >
                        <PhoneCall className="w-5 h-5" />
                        <span>{currentStrings.emergency.call112}</span>
                      </a>
                    </div>
                  </div>
                )}

                {/* Error Banner */}
                {activeError && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-3 shadow-sm" role="alert">
                    <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-rose-600" />
                    <div className="flex-1 text-base sm:text-lg font-medium leading-relaxed">
                      {activeError}
                    </div>
                    <button 
                      onClick={() => setActiveError(null)}
                      className="text-xs font-bold text-rose-700 hover:text-rose-900 px-2 py-1"
                    >
                      {currentStrings.actions.dismiss}
                    </button>
                  </div>
                )}

                {/* Language Mismatch Warning */}
                {languageMismatchWarning && (
                  <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-800 flex items-start gap-3 shadow-sm" role="alert">
                    <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5 text-amber-600" />
                    <div className="flex-1 text-base sm:text-lg font-medium leading-relaxed">
                      {currentStrings.errors.languageMismatch}
                    </div>
                    <button 
                      onClick={() => setLanguageMismatchWarning(false)}
                      className="text-xs font-bold text-amber-700 hover:text-amber-900 px-2 py-1"
                    >
                      {currentStrings.actions.dismiss}
                    </button>
                  </div>
                )}

                {/* CONVERSATION FLOW (Assistant Speech / Question Card) */}
                {!emergencyAlert && currentAssistantReply && (
                  <div className="p-6 rounded-2xl bg-blue-50/60 border border-blue-200/80 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold uppercase tracking-wider text-primary">
                        {currentStrings.chat.replyLabel}
                      </span>
                      {questionCount > 0 && (
                        <span className="text-xs font-bold px-2.5 py-0.5 bg-blue-100 text-primary rounded-full">
                          {currentStrings.chat.questionProgress} {questionCount} / 3
                        </span>
                      )}
                    </div>

                    <p className="text-lg sm:text-xl font-medium text-slate-900 leading-relaxed">
                      {currentAssistantReply}
                    </p>

                    {currentQuestion && (
                      <p className="text-lg sm:text-xl font-bold text-primary leading-relaxed pt-1">
                        {currentQuestion}
                      </p>
                    )}

                    {/* Dedicated Speech Playback Button (prevents mobile autoplay drop) */}
                    <div className="pt-2 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const fullSpeech = `${currentAssistantReply} ${currentQuestion || ''}`;
                          handlePlayAudio(fullSpeech, selectedLanguage);
                        }}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-bold flex items-center gap-2 hover:bg-slate-50 transition-colors shadow-sm"
                      >
                        <Volume2 className="w-4 h-4 text-primary" />
                        <span className="text-sm">{currentStrings.chat.listenReply}</span>
                      </button>

                      {facts.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setCurrentStep('readback')}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 text-white font-bold text-sm flex items-center gap-2 hover:bg-blue-700 transition-colors ml-auto shadow-sm"
                        >
                          <span>{currentStrings.chat.proceedToSummary}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* PROCESSING SPINNER */}
                {isProcessingTurn && (
                  <div className="p-8 rounded-3xl bg-slate-50 border border-slate-200 flex flex-col items-center justify-center text-center space-y-3">
                    <Loader2 className="w-8 h-8 text-primary animate-spin" />
                    <p className="text-base sm:text-lg font-bold text-slate-700">
                      {currentStrings.transcribing.status}
                    </p>
                  </div>
                )}

                {/* TURN INPUT AREA (Only if no active emergency and not currently processing) */}
                {!emergencyAlert && !isProcessingTurn && (
                  <div className="space-y-6">

                    {/* Mode Selector Tabs (Voice vs Typed Text) */}
                    <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
                      <button
                        type="button"
                        onClick={() => setInputMode('voice')}
                        className={`px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
                          inputMode === 'voice'
                            ? 'bg-primary text-white shadow-sm'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <Mic className="w-4 h-4" />
                        <span>Voice Input</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setInputMode('text')}
                        className={`px-4 py-2 rounded-xl font-bold text-sm flex items-center gap-2 transition-all ${
                          inputMode === 'text'
                            ? 'bg-primary text-white shadow-sm'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        <Edit3 className="w-4 h-4" />
                        <span>Type Text</span>
                      </button>
                    </div>

                    {/* ==================================================== */}
                    {/* INPUT MODE: VOICE RECORDING                          */}
                    {/* ==================================================== */}
                    {inputMode === 'voice' && (
                      <div>
                        {/* Ready State */}
                        {voiceSubState === 'ready' && (
                          <div className="p-8 sm:p-10 rounded-3xl bg-slate-50 border-2 border-dashed border-slate-200 flex flex-col items-center text-center space-y-5">
                            <button
                              type="button"
                              onClick={handleStartRecording}
                              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-primary text-white flex items-center justify-center shadow-lg shadow-primary/30 hover:bg-blue-700 hover:scale-105 active:scale-95 transition-all"
                              aria-label={currentStrings.actions.startSpeaking}
                            >
                              <Mic className="w-10 h-10 text-white" />
                            </button>
                            <div className="max-w-md space-y-1">
                              <h3 className="text-xl sm:text-2xl font-poppins font-bold text-slate-900">
                                {currentStrings.actions.startSpeaking}
                              </h3>
                              <p className="text-sm sm:text-base text-slate-500 font-medium">
                                {currentStrings.chat.speakingTurnPrompt}
                              </p>
                              <p className="text-xs text-slate-400 font-medium">
                                {currentStrings.recording.maxDurationHint}
                              </p>
                            </div>
                          </div>
                        )}

                        {/* Active Recording State */}
                        {voiceSubState === 'recording' && (
                          <div className="p-8 rounded-3xl bg-rose-50/50 border-2 border-rose-200 flex flex-col items-center text-center space-y-6">
                            <div className="flex flex-col items-center gap-3">
                              <div className="flex items-center gap-2">
                                <span className="relative flex h-3.5 w-3.5">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-rose-600"></span>
                                </span>
                                <span className="text-sm font-bold text-rose-700 uppercase">
                                  {currentStrings.recording.listening}
                                </span>
                              </div>
                              <div className="text-4xl sm:text-5xl font-poppins font-bold text-slate-900 tabular-nums">
                                {formatTime(recordingSeconds)} <span className="text-xl text-slate-400">/ 02:00</span>
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={handleStopRecording}
                                className="min-h-[48px] px-8 py-3 bg-rose-600 text-white font-bold text-base rounded-2xl shadow-md hover:bg-rose-700 flex items-center gap-2"
                              >
                                <Square className="w-4 h-4 fill-current" />
                                <span>{currentStrings.actions.stopRecording}</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleCancelRecording}
                                className="min-h-[48px] px-5 py-3 bg-white border border-slate-300 text-slate-700 font-bold text-sm rounded-2xl hover:bg-slate-100 flex items-center gap-2"
                              >
                                <X className="w-4 h-4" />
                                <span>{currentStrings.actions.cancelRecording}</span>
                              </button>
                            </div>
                          </div>
                        )}

                        {/* Transcribing State */}
                        {voiceSubState === 'transcribing' && (
                          <div className="p-8 rounded-3xl bg-blue-50/40 border border-blue-100 flex flex-col items-center text-center space-y-4">
                            <Loader2 className="w-8 h-8 text-primary animate-spin" />
                            <h4 className="text-xl font-bold text-slate-800">
                              {currentStrings.transcribing.status}
                            </h4>
                          </div>
                        )}

                        {/* Transcript Check & Edit State (Decision 3: Patient must be able to review/edit misheard words) */}
                        {voiceSubState === 'review' && (
                          <div className="space-y-5">
                            <div>
                              <h4 className="text-xl font-poppins font-bold text-slate-900">
                                {currentStrings.review.title}
                              </h4>
                              <p className="text-sm text-slate-500 font-medium mt-0.5">
                                {currentStrings.review.subtitle}
                              </p>
                            </div>

                            {emptyAudioNotice && (
                              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm font-medium flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                                <span>{currentStrings.review.noSpeechDetected}</span>
                              </div>
                            )}

                            <textarea
                              value={turnTranscript}
                              onChange={(e) => {
                                setTurnTranscript(e.target.value);
                                setHasEditedTranscript(true);
                              }}
                              rows={4}
                              placeholder={currentStrings.review.textareaPlaceholder}
                              className="w-full rounded-2xl border-2 border-slate-200 p-4 text-base sm:text-lg text-slate-900 font-medium leading-relaxed focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                            />

                            {/* Discard Confirm Modal */}
                            <AnimatePresence>
                              {showDiscardConfirm && (
                                <motion.div
                                  initial={{ opacity: 0, scale: 0.95 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.95 }}
                                  className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-3"
                                >
                                  <p className="text-amber-900 font-bold text-sm">
                                    {currentStrings.review.discardConfirm}
                                  </p>
                                  <div className="flex justify-end gap-3">
                                    <button
                                      type="button"
                                      onClick={() => setShowDiscardConfirm(false)}
                                      className="px-4 py-2 rounded-xl bg-white border border-slate-300 font-bold text-xs text-slate-700"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={confirmDiscardAndRecordAgain}
                                      className="px-4 py-2 rounded-xl bg-amber-600 text-white font-bold text-xs"
                                    >
                                      Discard & Record Again
                                    </button>
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>

                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
                              <button
                                type="button"
                                onClick={handleRecordAgain}
                                className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-sm flex items-center justify-center gap-2"
                              >
                                <RefreshCw className="w-4 h-4 text-slate-500" />
                                <span>{currentStrings.actions.recordAgain}</span>
                              </button>

                              <button
                                type="button"
                                disabled={!turnTranscript.trim()}
                                onClick={() => handleProcessUserStatement(turnTranscript)}
                                className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 bg-primary text-white font-bold text-base rounded-2xl shadow-md hover:bg-blue-700 transition-all disabled:opacity-40 flex items-center justify-center gap-2"
                              >
                                <span>Send Statement</span>
                                <Send className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* ==================================================== */}
                    {/* INPUT MODE: TYPED TEXT (Manual Fallback)              */}
                    {/* ==================================================== */}
                    {inputMode === 'text' && (
                      <div className="space-y-4">
                        <textarea
                          value={typedMessage}
                          onChange={(e) => setTypedMessage(e.target.value)}
                          rows={4}
                          placeholder={currentStrings.manual.textareaPlaceholder}
                          className="w-full rounded-2xl border-2 border-slate-200 p-4 text-base sm:text-lg text-slate-900 font-medium leading-relaxed focus:border-primary focus:ring-4 focus:ring-primary/10 outline-none transition-all"
                        />

                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={!typedMessage.trim()}
                            onClick={() => handleProcessUserStatement(typedMessage)}
                            className="min-h-[44px] px-7 py-2.5 bg-primary text-white font-bold text-base rounded-2xl shadow-md hover:bg-blue-700 transition-all disabled:opacity-40 flex items-center gap-2"
                          >
                            <span>Send Message</span>
                            <Send className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                  </div>
                )}

                {/* Proceed to Read-Back Button (if complete or user has facts) */}
                {(isConsultationComplete || facts.length >= 2) && !emergencyAlert && (
                  <div className="pt-6 border-t border-slate-100 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setCurrentStep('readback')}
                      className="min-h-[48px] px-8 py-3.5 bg-emerald-600 text-white font-bold text-base sm:text-lg rounded-2xl shadow-md hover:bg-emerald-700 flex items-center gap-2 transition-transform active:scale-95"
                    >
                      <span>{currentStrings.chat.proceedToSummary}</span>
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </div>
                )}

              </div>
            )}

            {/* Back Button to Role */}
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  speechService.stop();
                  audioRecorderService.cancelRecording();
                  setCurrentStep('role');
                }}
                className="px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold flex items-center gap-2 text-sm"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{currentStrings.actions.back}</span>
              </button>
            </div>

          </div>
        )}

        {/* ============================================================== */}
        {/* STEP 4: FINAL READ-BACK & FACT EDITING (Decision 5)             */}
        {/* ============================================================== */}
        {currentStep === 'readback' && selectedLanguage && selectedRole && currentStrings && readBack && (
          <div className="space-y-6" lang={currentStrings.langTag}>
            
            <div>
              <h2 className="text-2xl sm:text-3xl font-poppins font-bold text-slate-900">
                {currentStrings.readBack.title}
              </h2>
              <p className="text-slate-500 text-base sm:text-lg font-medium mt-1">
                {currentStrings.readBack.subtitle}
              </p>
            </div>

            {/* Fact Chips Grid with In-Place Delete */}
            <div className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                {currentStrings.readBack.factsTitle}
              </h3>

              {facts.length === 0 ? (
                <p className="text-sm text-slate-400 italic">No facts recorded.</p>
              ) : (
                <div className="flex flex-wrap gap-2.5">
                  {facts.map((fact) => (
                    <div
                      key={fact.id}
                      className={`px-3.5 py-2 rounded-xl border text-sm font-semibold flex items-center gap-2 shadow-sm transition-all ${
                        fact.status === 'denied'
                          ? 'bg-slate-100 border-slate-300 text-slate-600 line-through'
                          : fact.category === 'medication'
                          ? 'bg-teal-50 border-teal-200 text-teal-800'
                          : 'bg-blue-50 border-blue-200 text-blue-900'
                      }`}
                    >
                      <span>
                        {fact.patientWording} {fact.detail ? `(${fact.detail})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFact(fact.id)}
                        className="w-5 h-5 rounded-full hover:bg-black/10 flex items-center justify-center text-slate-500 hover:text-slate-900 transition-colors"
                        title={currentStrings.readBack.deleteFact}
                        aria-label={`Remove ${fact.patientWording}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Deterministic Read-Back Box (Pure template output) */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Compiled Consultation Summary
                </span>
                <button
                  type="button"
                  onClick={() => handlePlayAudio(readBack.speechText, selectedLanguage)}
                  className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold text-xs flex items-center gap-1.5 hover:bg-slate-100 transition-colors shadow-sm"
                >
                  <Volume2 className="w-3.5 h-3.5 text-primary" />
                  <span>{currentStrings.actions.repeat}</span>
                </button>
              </div>

              <div className="text-base sm:text-lg font-medium text-slate-800 leading-relaxed whitespace-pre-line">
                {readBack.formattedText}
              </div>
            </div>

            {/* Read-Back Actions */}
            <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setCurrentStep('consultation')}
                className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold flex items-center justify-center gap-2 text-base transition-colors"
              >
                <ArrowLeft className="w-5 h-5" />
                <span>Add More Details</span>
              </button>

              <button
                type="button"
                onClick={() => setCurrentStep('completed')}
                className="w-full sm:w-auto min-h-[48px] px-8 py-3.5 bg-primary text-white font-bold text-lg rounded-2xl shadow-md shadow-primary/20 hover:bg-blue-700 flex items-center justify-center gap-2 transition-transform active:scale-95"
              >
                <span>{currentStrings.readBack.confirmAndFinalize}</span>
                <Check className="w-5 h-5 stroke-[2.5]" />
              </button>
            </div>

          </div>
        )}

        {/* ============================================================== */}
        {/* STEP 5: COMPLETED MILESTONE SCREEN                              */}
        {/* ============================================================== */}
        {currentStep === 'completed' && selectedLanguage && selectedRole && currentStrings && (
          <div className="space-y-8" lang={currentStrings.langTag}>
            
            {/* Completed Milestone Card */}
            <div className="p-8 sm:p-10 rounded-3xl bg-gradient-to-br from-blue-50/80 via-white to-slate-50 border-2 border-primary/20 flex flex-col items-center text-center space-y-4">
              <div className="w-16 h-16 rounded-3xl bg-emerald-100 text-emerald-600 flex items-center justify-center shadow-inner">
                <Check className="w-8 h-8 stroke-[3]" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-poppins font-bold text-slate-900 leading-snug max-w-lg">
                {currentStrings.phase4Placeholder.title}
              </h2>
              <p className="text-slate-500 text-base sm:text-lg font-medium max-w-md">
                {currentStrings.phase4Placeholder.subtitle}
              </p>
            </div>

            {/* Profile & Extracted Facts Summary */}
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Session Details</span>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 bg-white border border-slate-200 rounded text-xs font-bold text-slate-700 uppercase">
                    {selectedLanguage}
                  </span>
                  <span className="px-2.5 py-0.5 bg-white border border-slate-200 rounded text-xs font-bold text-slate-700 capitalize">
                    {selectedRole}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <FileText className="w-4 h-4 text-primary" />
                  <span>Clinical Hand-Off Records ({facts.length})</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {facts.map(fact => (
                    <div key={fact.id} className="p-3 bg-white rounded-xl border border-slate-200 text-sm">
                      <div className="font-bold text-slate-800">{fact.normalizedValue}</div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        Native: <span className="font-semibold text-slate-700">{fact.patientWording}</span>
                        {fact.detail && ` • ${fact.detail}`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Reset to Start New Consultation */}
            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  speechService.stop();
                  audioRecorderService.cancelRecording();
                  setFacts([]);
                  setConversationHistory([]);
                  setQuestionCount(0);
                  setCurrentAssistantReply(null);
                  setCurrentQuestion(null);
                  setEmergencyAlert(null);
                  setIsConsultationComplete(false);
                  setHasConsented(false);
                  setConsentChecked(false);
                  setSelectedRole(null);
                  setCurrentStep('language');
                }}
                className="px-6 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold flex items-center gap-2 text-sm transition-colors"
              >
                <RotateCcw className="w-4 h-4 text-slate-500" />
                <span>Start New Consultation</span>
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
