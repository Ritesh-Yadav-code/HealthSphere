// src/context/VoiceSessionContext.tsx
// Seamless backward-compatible alias of UnifiedAssistantContext

export {
  UnifiedAssistantProvider as VoiceSessionProvider,
  useUnifiedAssistant as useVoiceSession,
  type InteractionMode,
  type VoiceInteractionMode,
  type VoiceState,
  type ChatMessage,
} from './UnifiedAssistantContext';
