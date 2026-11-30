// src/components/voice/VoiceOnboardingModal.tsx
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, HeartHandshake, Mic, Sliders, Sparkles, Check, ArrowRight } from 'lucide-react';
import { useVoiceSession, type VoiceInteractionMode } from '../../context/VoiceSessionContext';
import type { UserRole, SupportedLanguage } from '../../types/clinicalVoice';

export default function VoiceOnboardingModal() {
  const { isOnboarded, completeOnboarding, role, mode, language, setLanguage } = useVoiceSession();
  
  const [selectedRole, setSelectedRole] = useState<UserRole>(role || 'patient');
  const [selectedMode, setSelectedMode] = useState<VoiceInteractionMode>(mode || 'hybrid');
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>(language || 'te');
  const [step, setStep] = useState<1 | 2>(1);

  if (isOnboarded) {
    return null;
  }

  const handleFinish = () => {
    setLanguage(selectedLang);
    completeOnboarding(selectedRole, selectedMode);
  };

  return (
    <div id="voice-onboarding-modal" className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden"
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-cyan-950 to-slate-900 text-white p-6 relative">
          <div className="flex items-center space-x-2 text-cyan-400 text-xs font-bold tracking-wider uppercase mb-1">
            <Sparkles className="w-4 h-4" />
            <span>HealthSphere Welcome</span>
          </div>
          <h2 className="text-2xl font-bold font-poppins text-white">Select Your Language</h2>
          <p className="text-xs text-slate-300 mt-1">
            Choose your language before entering HealthSphere. You can change this anytime in settings.
          </p>
          
          {/* Progress Dots */}
          <div className="flex items-center space-x-2 mt-4">
            <div className={`h-1.5 rounded-full transition-all duration-300 ${step === 1 ? 'w-8 bg-cyan-400' : 'w-2 bg-slate-600'}`} />
            <div className={`h-1.5 rounded-full transition-all duration-300 ${step === 2 ? 'w-8 bg-cyan-400' : 'w-2 bg-slate-600'}`} />
          </div>
        </div>

        <div className="p-6">
          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div
                key="step1"
                initial={{ opacity: 0, x: -15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 15 }}
                className="space-y-4"
              >
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Preferred Language</label>
                  <div className="grid grid-cols-3 gap-2 mt-1.5">
                    {[
                      { code: 'te', label: 'తెలుగు (Telugu)' },
                      { code: 'hi', label: 'हिंदी (Hindi)' },
                      { code: 'en', label: 'English' },
                    ].map((l) => (
                      <button
                        key={l.code}
                        type="button"
                        onClick={() => setSelectedLang(l.code as SupportedLanguage)}
                        className={`p-2.5 rounded-2xl text-xs font-semibold border text-center transition-all ${
                          selectedLang === l.code
                            ? 'border-cyan-500 bg-cyan-50 text-cyan-800 ring-2 ring-cyan-500/20'
                            : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Who will be using HealthSphere?</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
                    <button
                      type="button"
                      onClick={() => setSelectedRole('patient')}
                      className={`p-4 rounded-2xl border text-left transition-all relative ${
                        selectedRole === 'patient'
                          ? 'border-cyan-500 bg-cyan-50/50 ring-2 ring-cyan-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {selectedRole === 'patient' && (
                        <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-cyan-500 text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </div>
                      )}
                      <div className="w-10 h-10 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center mb-2">
                        <User className="w-5 h-5" />
                      </div>
                      <h4 className="font-bold text-sm text-slate-800">I am the Patient</h4>
                      <p className="text-xs text-slate-500 mt-0.5">I am tracking and managing my own health records.</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSelectedRole('helper')}
                      className={`p-4 rounded-2xl border text-left transition-all relative ${
                        selectedRole === 'helper'
                          ? 'border-cyan-500 bg-cyan-50/50 ring-2 ring-cyan-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {selectedRole === 'helper' && (
                        <div className="absolute top-3 right-3 w-5 h-5 rounded-full bg-cyan-500 text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </div>
                      )}
                      <div className="w-10 h-10 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center mb-2">
                        <HeartHandshake className="w-5 h-5" />
                      </div>
                      <h4 className="font-bold text-sm text-slate-800">Caregiver / Helper</h4>
                      <p className="text-xs text-slate-500 mt-0.5">I am assisting a family member, parent, or friend.</p>
                    </button>
                  </div>
                </div>

                <div className="pt-4 flex justify-end">
                  <button
                    id="voice-onboarding-next-btn"
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center px-5 py-2.5 rounded-xl bg-cyan-600 text-white font-semibold text-sm hover:bg-cyan-700 shadow-md shadow-cyan-600/20 transition-all"
                  >
                    <span>Next: Interaction Mode</span>
                    <ArrowRight className="w-4 h-4 ml-1.5" />
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="step2"
                initial={{ opacity: 0, x: 15 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -15 }}
                className="space-y-4"
              >
                <div>
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">How would you like to use HealthSphere?</label>
                  <div className="space-y-2.5 mt-2">
                    {/* 1. MANUAL */}
                    <button
                      type="button"
                      onClick={() => setSelectedMode('manual')}
                      className={`w-full p-3.5 rounded-2xl border text-left flex items-start space-x-3 transition-all ${
                        selectedMode === 'manual'
                          ? 'border-cyan-500 bg-cyan-50/50 ring-2 ring-cyan-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Sliders className="w-4 h-4" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-sm text-slate-800">1. MANUAL MODE</h4>
                          {selectedMode === 'manual' && <Check className="w-4 h-4 text-cyan-600" />}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">Use HealthSphere normally with clicks and typing. Microphone remains off.</p>
                      </div>
                    </button>

                    {/* 2. VOICE */}
                    <button
                      type="button"
                      onClick={() => setSelectedMode('voice')}
                      className={`w-full p-3.5 rounded-2xl border text-left flex items-start space-x-3 transition-all ${
                        selectedMode === 'voice'
                          ? 'border-cyan-500 bg-cyan-50/50 ring-2 ring-cyan-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-cyan-100 text-cyan-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Mic className="w-4 h-4" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-sm text-slate-800">2. VOICE MODE (Hands-Free)</h4>
                          {selectedMode === 'voice' && <Check className="w-4 h-4 text-cyan-600" />}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">Continuous spoken conversation. Assistant listens, detects silence, and replies aloud.</p>
                      </div>
                    </button>

                    {/* 3. HYBRID */}
                    <button
                      type="button"
                      onClick={() => setSelectedMode('hybrid')}
                      className={`w-full p-3.5 rounded-2xl border text-left flex items-start space-x-3 transition-all ${
                        selectedMode === 'hybrid'
                          ? 'border-cyan-500 bg-cyan-50/50 ring-2 ring-cyan-500/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-9 h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center flex-shrink-0 mt-0.5">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <h4 className="font-bold text-sm text-slate-800">3. HYBRID MODE (Recommended)</h4>
                          {selectedMode === 'hybrid' && <Check className="w-4 h-4 text-cyan-600" />}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">Use voice and manual interaction interchangeably on shared live application state.</p>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-3 py-2"
                  >
                    Back
                  </button>
                  <button
                    id="voice-onboarding-finish-btn"
                    type="button"
                    onClick={handleFinish}
                    className="inline-flex items-center px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 text-white font-bold text-sm hover:opacity-95 shadow-lg shadow-cyan-600/25 transition-all"
                  >
                    <span>Get Started</span>
                    <Check className="w-4 h-4 ml-1.5" />
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
