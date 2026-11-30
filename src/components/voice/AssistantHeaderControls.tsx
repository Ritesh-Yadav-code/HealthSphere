// src/components/voice/AssistantHeaderControls.tsx
import { Mic, Volume2 } from 'lucide-react';
import { useVoiceSession, type InteractionMode } from '../../context/VoiceSessionContext';
import type { SupportedLanguage } from '../../types/clinicalVoice';

export default function AssistantHeaderControls() {
  const {
    mode,
    setMode,
    language,
    setLanguage,
    voiceState,
    startVoiceCapture,
    stopVoiceCapture,
    interruptSpeaking,
  } = useVoiceSession();

  const handleMicClick = async () => {
    if (mode === 'manual') {
      setMode('hybrid');
      await startVoiceCapture();
      return;
    }
    if (voiceState === 'listening') {
      await stopVoiceCapture();
    } else if (voiceState === 'speaking') {
      interruptSpeaking();
    } else {
      await startVoiceCapture();
    }
  };

  return (
    <div className="flex items-center space-x-2 sm:space-x-3 ml-auto">
      {/* Mode Selector */}
      <div id="header-mode-selector" className="flex items-center bg-white border border-gray-200/80 rounded-xl p-1 shadow-sm text-xs">
        <span className="hidden md:inline-block px-2 text-[10px] font-bold text-gray-400 uppercase tracking-wider">Mode</span>
        {(['manual', 'hybrid', 'voice'] as InteractionMode[]).map((m) => {
          const isActive = mode === m;
          return (
            <button
              key={m}
              id={`header-mode-${m}`}
              onClick={() => setMode(m)}
              className={`px-2.5 py-1 rounded-lg font-semibold capitalize transition-all duration-200 ${
                isActive
                  ? 'bg-primary text-white shadow-sm'
                  : 'text-gray-500 hover:text-slate-800 hover:bg-gray-50'
              }`}
              title={`${m.toUpperCase()} Mode: ${
                m === 'manual'
                  ? 'Text only, mic released'
                  : m === 'hybrid'
                  ? 'Push-to-talk + manual control'
                  : 'Hands-free continuous conversational loop'
              }`}
            >
              {m}
            </button>
          );
        })}
      </div>

      {/* Language Selector */}
      <div id="header-language-selector" className="flex items-center bg-white border border-gray-200/80 rounded-xl p-1 shadow-sm text-xs">
        {([
          { code: 'te', label: 'తెలుగు', short: 'తె' },
          { code: 'hi', label: 'हिंदी', short: 'हिं' },
          { code: 'en', label: 'English', short: 'EN' },
        ] as const).map(({ code, label, short }) => {
          const isActive = language === code;
          return (
            <button
              key={code}
              id={`header-lang-${code}`}
              onClick={() => setLanguage(code as SupportedLanguage)}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all duration-200 ${
                isActive
                  ? 'bg-cyan-600 text-white shadow-sm'
                  : 'text-gray-500 hover:text-slate-800 hover:bg-gray-50'
              }`}
              title={label}
            >
              {short}
            </button>
          );
        })}
      </div>

      {/* Live Voice Indicator / Mic Button (Only visible in Hybrid or Voice mode) */}
      {mode !== 'manual' && (
        <button
          id="header-mic-action"
          onClick={handleMicClick}
          className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold shadow-sm transition-all duration-200 ${
            voiceState === 'listening'
              ? 'bg-rose-50 border-rose-300 text-rose-600 animate-pulse'
              : voiceState === 'speaking'
              ? 'bg-cyan-50 border-cyan-300 text-cyan-600'
              : 'bg-white border-gray-200/80 text-slate-700 hover:bg-slate-50'
          }`}
          title={voiceState === 'listening' ? 'Listening... click to process' : 'Click to talk'}
        >
          {voiceState === 'listening' ? (
            <>
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping mr-0.5" />
              <Mic className="w-3.5 h-3.5 text-rose-600" />
              <span className="hidden sm:inline">Listening</span>
            </>
          ) : voiceState === 'speaking' ? (
            <>
              <Volume2 className="w-3.5 h-3.5 text-cyan-600 animate-pulse" />
              <span className="hidden sm:inline">Speaking</span>
            </>
          ) : (
            <>
              <Mic className="w-3.5 h-3.5 text-slate-600" />
              <span className="hidden sm:inline">Talk</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}
