// src/components/voice/GlobalVoiceWidget.tsx
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Mic,
  MicOff,
  Volume2,
  Square,
  Pause,
  Play,
  RotateCcw,
  X,
  Send,
  AlertTriangle,
  PhoneCall,
  CheckCircle,
  ExternalLink,
  Sparkles,
  Sliders,
} from 'lucide-react';
import { useVoiceSession, type VoiceInteractionMode } from '../../context/VoiceSessionContext';
import type { SupportedLanguage } from '../../types/clinicalVoice';
import { useNavigate } from 'react-router-dom';

export default function GlobalVoiceWidget() {
  const navigate = useNavigate();
  const {
    language,
    setLanguage,
    role,
    mode,
    setMode,
    voiceState,
    isListening,
    isProcessing,
    isSpeaking,
    isWidgetOpen,
    toggleWidget,
    lastSpokenText,
    history,
    stagedAction,
    emergencyAlert,
    clearEmergency,
    startVoiceCapture,
    stopVoiceCapture,
    processTextCommand,
    interruptSpeaking,
    repeatLastSpoken,
    pauseSession,
    resumeSession,
    confirmStagedAction,
    cancelStagedAction,
    resetOnboarding,
  } = useVoiceSession();

  const [inputVal, setInputVal] = useState('');
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<string | null>(null);

  const handleMicToggle = async () => {
    if (voiceState === 'listening') {
      await stopVoiceCapture();
    } else if (voiceState === 'speaking') {
      interruptSpeaking();
    } else if (voiceState === 'paused') {
      resumeSession();
    } else {
      await startVoiceCapture();
    }
  };

  const handleTextSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputVal.trim()) return;
    const text = inputVal;
    setInputVal('');
    await processTextCommand(text);
  };

  const handleConfirmAction = async () => {
    setIsConfirming(true);
    setConfirmStatus(null);
    const res = await confirmStagedAction();
    setIsConfirming(false);
    setConfirmStatus(res.message);
    setTimeout(() => setConfirmStatus(null), 4000);
  };

  const langNames: Record<SupportedLanguage, string> = {
    te: 'తెలుగు',
    hi: 'हिंदी',
    en: 'English',
  };

  // In MANUAL mode, completely hide the floating voice controller widget
  if (mode === 'manual') {
    return null;
  }

  // Current conversation caption (last message or live status)
  const lastUserMsg = [...history].reverse().find((m) => m.sender === 'user')?.text || '';

  return (
    <>
      {/* Floating Launcher Button */}
      <div id="global-voice-launcher" className="fixed bottom-6 right-6 z-[150] flex items-center space-x-2">
        <AnimatePresence>
          {!isWidgetOpen && (
            <motion.button
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              onClick={() => toggleWidget(true)}
              className="group flex items-center bg-gradient-to-r from-cyan-600 via-teal-600 to-cyan-500 text-white rounded-full p-3.5 shadow-2xl hover:shadow-cyan-500/40 hover:scale-105 transition-all duration-300 border border-white/20"
              title="HealthSphere Voice Assistant"
            >
              <div className="relative">
                <Mic className={`w-6 h-6 ${isListening ? 'animate-bounce text-red-200' : isSpeaking ? 'text-cyan-200 animate-pulse' : ''}`} />
                {voiceState === 'listening' ? (
                  <span className="absolute -top-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                  </span>
                ) : (
                  <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-200 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white"></span>
                  </span>
                )}
              </div>
              <span className="ml-2.5 mr-1 font-semibold text-sm max-w-0 overflow-hidden whitespace-nowrap group-hover:max-w-xs transition-all duration-300">
                Voice Assistant ({langNames[language]})
              </span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* Floating Voice Assistant Panel */}
      <AnimatePresence>
        {isWidgetOpen && (
          <motion.div
            id="global-voice-panel"
            initial={{ opacity: 0, y: 40, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.95 }}
            transition={{ duration: 0.25 }}
            className="fixed bottom-6 right-6 z-[160] w-[380px] sm:w-[420px] max-h-[85vh] flex flex-col bg-white/95 backdrop-blur-xl rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.2)] border border-slate-200/80 overflow-hidden"
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-900 text-white p-4 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
                  <Mic className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-white flex items-center">
                    HealthSphere Voice
                    <Sparkles className="w-3.5 h-3.5 ml-1 text-cyan-400" />
                  </h3>
                  <div className="flex items-center space-x-2 text-[11px] text-cyan-200/80">
                    <span className="capitalize font-semibold">{mode} Mode</span>
                    <span>•</span>
                    <span>{role === 'patient' ? 'Patient' : 'Caregiver'}</span>
                  </div>
                </div>
              </div>

              {/* Language Switcher Tabs */}
              <div className="flex items-center bg-white/10 rounded-xl p-1 space-x-1 text-xs">
                {(['te', 'hi', 'en'] as SupportedLanguage[]).map((lang) => (
                  <button
                    key={lang}
                    onClick={() => setLanguage(lang)}
                    className={`px-2 py-0.5 rounded-lg transition-all font-semibold ${
                      language === lang ? 'bg-cyan-500 text-white shadow-sm' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {lang === 'te' ? 'తె' : lang === 'hi' ? 'हि' : 'EN'}
                  </button>
                ))}
              </div>

              <button
                onClick={() => toggleWidget(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors ml-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Selector Strip */}
            <div className="bg-slate-100/90 border-b border-slate-200/60 px-4 py-1.5 flex items-center justify-between text-xs text-slate-600">
              <span className="font-semibold text-[11px] uppercase tracking-wider text-slate-500">Mode:</span>
              <div className="flex space-x-1">
                {(['manual', 'voice', 'hybrid'] as VoiceInteractionMode[]).map((m) => (
                  <button
                    key={m}
                    onClick={() => setMode(m)}
                    className={`px-2.5 py-0.5 rounded-lg capitalize font-medium text-[11px] transition-all ${
                      mode === m
                        ? 'bg-white text-cyan-800 shadow-sm font-bold border border-slate-200'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <button
                onClick={resetOnboarding}
                className="text-[10px] text-cyan-600 hover:underline flex items-center"
                title="Change setup preferences"
              >
                <Sliders className="w-3 h-3 mr-0.5" /> Setup
              </button>
            </div>

            {/* Emergency Banner Alert */}
            {emergencyAlert && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="bg-red-500 text-white px-4 py-3 border-b border-red-600 flex items-start space-x-3"
              >
                <AlertTriangle className="w-5 h-5 text-yellow-200 flex-shrink-0 mt-0.5 animate-bounce" />
                <div className="flex-1 text-xs">
                  <p className="font-bold text-sm">EMERGENCY ALERT (108 / 112)</p>
                  <p className="mt-0.5 text-red-100">
                    Acute medical concern detected. Call 108 or 112 immediately or proceed to the nearest ER.
                  </p>
                  <div className="mt-2 flex space-x-2">
                    <a
                      href="tel:108"
                      className="inline-flex items-center px-2.5 py-1 bg-white text-red-600 font-bold rounded-lg text-[11px] hover:bg-red-50 shadow-sm"
                    >
                      <PhoneCall className="w-3 h-3 mr-1" /> Call 108
                    </a>
                    <button
                      onClick={clearEmergency}
                      className="px-2 py-1 bg-red-700/70 text-red-100 rounded-lg text-[11px] hover:bg-red-700"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* Conversation Caption / Messages Display */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[160px] max-h-[260px] text-xs">
              {history.length === 0 ? (
                <div className="text-center py-6 text-slate-400 space-y-2">
                  <p className="font-semibold text-slate-600">
                    {language === 'te'
                      ? 'ఒక్కసారి మైక్ నొక్కండి — నిరంతర సంభాషణ ప్రారంభమవుతుంది'
                      : language === 'hi'
                      ? 'एक बार माइक दबाएं — निरंतर बातचीत शुरू हो जाएगी'
                      : 'Tap mic once — hands-free conversational loop starts'}
                  </p>
                  <p className="text-[11px]">
                    {language === 'te'
                      ? 'మీరు మాట్లాడటం ముగించగానే అసిస్టెంట్ స్వయంచాలకంగా సమాధానం ఇస్తుంది.'
                      : language === 'hi'
                      ? 'आपके बोलते ही सहायक स्वतः समझकर उत्तर देगा और पुनः सुनेगा।'
                      : 'Assistant detects when you stop speaking, replies aloud, and listens again.'}
                  </p>
                </div>
              ) : (
                history.slice(-6).map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 ${
                        msg.sender === 'user'
                          ? 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white rounded-br-none shadow-sm'
                          : msg.isEmergency
                          ? 'bg-red-50 text-red-800 border border-red-200 rounded-bl-none'
                          : 'bg-slate-100 text-slate-800 rounded-bl-none'
                      }`}
                    >
                      <p className="leading-relaxed">{msg.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Staged Action Confirmation Card (Phase 6 Live React Bridge) */}
            {stagedAction && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="mx-4 mb-3 p-3.5 bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 rounded-2xl text-xs space-y-2 shadow-sm"
              >
                <div className="flex items-center space-x-1.5 text-amber-900 font-bold">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>
                    {language === 'te'
                      ? 'చర్య నిర్ధారణ అవసరం (Confirmation Required)'
                      : language === 'hi'
                      ? 'कार्रवाई की पुष्टि आवश्यक है'
                      : 'Confirmation Required'}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed font-medium">
                  {(stagedAction.readBack as Record<string, string>)[language] || stagedAction.readBack.en}
                </p>

                {confirmStatus && (
                  <div className="p-2 bg-emerald-100 text-emerald-800 rounded-lg font-semibold flex items-center">
                    <CheckCircle className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                    {confirmStatus}
                  </div>
                )}

                <div className="flex items-center space-x-2 pt-1">
                  <button
                    onClick={handleConfirmAction}
                    disabled={isConfirming}
                    className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors shadow-sm disabled:opacity-50"
                  >
                    {isConfirming
                      ? 'Saving...'
                      : language === 'te'
                      ? 'నిర్ధారించండి (Confirm & Save)'
                      : language === 'hi'
                      ? 'पुष्टि करें (Confirm & Save)'
                      : 'Confirm & Save'}
                  </button>
                  <button
                    onClick={cancelStagedAction}
                    disabled={isConfirming}
                    className="py-1.5 px-3 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold rounded-xl transition-colors disabled:opacity-50"
                  >
                    {language === 'te' ? 'రద్దు' : language === 'hi' ? 'रद्द' : 'Cancel'}
                  </button>
                </div>
              </motion.div>
            )}

            {/* Essential Controls: Mic, State Indicator, Interrupt, Repeat, Pause */}
            <div className="p-4 bg-slate-50/90 border-t border-slate-100 flex flex-col items-center space-y-3">
              {/* Controls bar */}
              <div className="flex items-center justify-center space-x-5">
                {/* 1. Repeat Last Spoken */}
                <button
                  onClick={repeatLastSpoken}
                  disabled={!lastSpokenText}
                  className="p-2.5 rounded-full text-slate-500 hover:text-cyan-600 hover:bg-white shadow-sm border border-slate-200/50 transition-all disabled:opacity-30"
                  title="Repeat response"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>

                {/* 2. Pause / Resume Loop */}
                {voiceState === 'paused' ? (
                  <button
                    onClick={resumeSession}
                    className="p-2.5 rounded-full text-emerald-600 hover:bg-white shadow-sm border border-emerald-200 bg-emerald-50 transition-all"
                    title="Resume continuous voice loop"
                  >
                    <Play className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    onClick={pauseSession}
                    disabled={voiceState === 'off'}
                    className="p-2.5 rounded-full text-slate-500 hover:text-amber-600 hover:bg-white shadow-sm border border-slate-200/50 transition-all disabled:opacity-30"
                    title="Pause voice loop"
                  >
                    <Pause className="w-4 h-4" />
                  </button>
                )}

                {/* 3. Main Center Mic Button */}
                <div className="relative">
                  {isListening && (
                    <motion.div
                      animate={{ scale: [1, 1.35, 1], opacity: [0.6, 0.15, 0.6] }}
                      transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute -inset-3 rounded-full bg-cyan-400"
                    />
                  )}
                  {isSpeaking && (
                    <motion.div
                      animate={{ scale: [1, 1.25, 1], opacity: [0.5, 0.2, 0.5] }}
                      transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                      className="absolute -inset-2.5 rounded-full bg-teal-300"
                    />
                  )}
                  <button
                    onClick={handleMicToggle}
                    disabled={isProcessing}
                    className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center shadow-xl transition-transform duration-200 active:scale-95 ${
                      isListening
                        ? 'bg-red-500 text-white ring-4 ring-red-200'
                        : isSpeaking
                        ? 'bg-teal-500 text-white ring-4 ring-teal-200'
                        : isProcessing
                        ? 'bg-amber-500 text-white animate-spin'
                        : voiceState === 'paused'
                        ? 'bg-slate-400 text-white'
                        : 'bg-gradient-to-r from-cyan-600 to-teal-600 text-white hover:scale-105'
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="w-7 h-7" />
                    ) : isSpeaking ? (
                      <Volume2 className="w-7 h-7" />
                    ) : (
                      <Mic className="w-7 h-7" />
                    )}
                  </button>
                </div>

                {/* 4. Interrupt Assistant */}
                <button
                  onClick={interruptSpeaking}
                  disabled={!isSpeaking}
                  className="p-2.5 rounded-full text-slate-500 hover:text-red-600 hover:bg-white shadow-sm border border-slate-200/50 transition-all disabled:opacity-30"
                  title="Interrupt assistant speaking"
                >
                  <Square className="w-4 h-4 fill-current" />
                </button>
              </div>

              {/* State Status Caption */}
              <div className="flex items-center space-x-1.5 text-[11px] font-semibold text-slate-600 h-4">
                <span className={`w-2 h-2 rounded-full ${
                  isListening ? 'bg-red-500 animate-ping' : isSpeaking ? 'bg-teal-500 animate-pulse' : isProcessing ? 'bg-amber-500 animate-spin' : voiceState === 'paused' ? 'bg-amber-400' : 'bg-slate-300'
                }`} />
                <span>
                  {voiceState === 'listening'
                    ? language === 'te' ? 'వినబడుతోంది... మాట్లాడండి (Listening)' : language === 'hi' ? 'सुन रहा हूँ... बोलिए' : 'Listening... Speak naturally'
                    : voiceState === 'processing'
                    ? language === 'te' ? 'ఆలోచిస్తోంది... (Thinking)' : language === 'hi' ? 'प्रक्रिया जारी है...' : 'Processing audio...'
                    : voiceState === 'speaking'
                    ? language === 'te' ? 'సమాధానం చెబుతోంది (Speaking)' : language === 'hi' ? 'उत्तर दे रहा हूँ...' : 'Speaking reply aloud...'
                    : voiceState === 'awaiting_confirmation'
                    ? language === 'te' ? 'నిర్ధారణ కోసం వేచి ఉంది (Awaiting confirmation)' : language === 'hi' ? 'पुष्टि की प्रतीक्षा है...' : 'Awaiting your confirmation...'
                    : voiceState === 'paused'
                    ? language === 'te' ? 'తాత్కాలికంగా ఆపబడింది (Paused)' : language === 'hi' ? 'रोक दिया गया (Paused)' : 'Session paused'
                    : language === 'te' ? 'మాట్లాడటానికి మైక్ నొక్కండి' : language === 'hi' ? 'बोलने के लिए माइक दबाएं' : 'Tap mic to start conversational loop'}
                </span>
              </div>

              {/* Text Fallback Input */}
              <form onSubmit={handleTextSubmit} className="w-full flex items-center space-x-1.5">
                <input
                  type="text"
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  placeholder={
                    language === 'te'
                      ? 'టైప్ చేసి ఎంటర్ నొక్కండి...'
                      : language === 'hi'
                      ? 'टाइप करके एंटर दबाएं...'
                      : 'Type instruction or answer...'
                  }
                  className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                />
                <button
                  type="submit"
                  disabled={!inputVal.trim()}
                  className="p-1.5 bg-cyan-600 text-white rounded-xl hover:bg-cyan-700 disabled:opacity-40 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </form>

              {/* Footer Links */}
              <div className="w-full pt-1 border-t border-slate-200/60 flex items-center justify-between text-[11px] text-slate-500">
                <span className="truncate max-w-[170px]">
                  {lastUserMsg ? `User: "${lastUserMsg.slice(0, 20)}..."` : 'Ready'}
                </span>
                <button
                  onClick={() => {
                    toggleWidget(false);
                    navigate('/dashboard/voice');
                  }}
                  className="text-cyan-600 font-semibold hover:underline flex items-center space-x-1"
                >
                  <span>Full Clinical Intake</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
