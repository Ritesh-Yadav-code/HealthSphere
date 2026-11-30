import type { LanguageCode } from '../constants/voiceContent';

class SpeechService {
  private voices: SpeechSynthesisVoice[] = [];
  private isInitialized = false;

  constructor() {
    this.initVoices();
  }

  private initVoices(): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    const load = () => {
      this.voices = window.speechSynthesis.getVoices();
      if (this.voices.length > 0) {
        this.isInitialized = true;
      }
    };

    load();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = load;
    }
  }

  /**
   * Returns a matching SpeechSynthesisVoice for the requested language.
   * STRICT: Never returns an English voice for Telugu or Hindi.
   */
  public getVoiceForLanguage(lang: LanguageCode): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return null;
    }

    if (!this.isInitialized || this.voices.length === 0) {
      this.voices = window.speechSynthesis.getVoices();
    }

    if (lang === 'te') {
      // Find Telugu voice
      return (
        this.voices.find(v => v.lang.toLowerCase().startsWith('te')) || null
      );
    }

    if (lang === 'hi') {
      // Find Hindi voice
      return (
        this.voices.find(v => v.lang.toLowerCase().startsWith('hi')) || null
      );
    }

    if (lang === 'en') {
      // Find English voice (prefer en-IN, then any en)
      return (
        this.voices.find(v => v.lang.toLowerCase() === 'en-in') ||
        this.voices.find(v => v.lang.toLowerCase().startsWith('en')) ||
        null
      );
    }

    return null;
  }

  /**
   * Checks whether the current device supports TTS for the given language.
   */
  public isLanguageAudioAvailable(lang: LanguageCode): boolean {
    return this.getVoiceForLanguage(lang) !== null;
  }

  /**
   * Stops any currently playing speech utterance.
   */
  public stop(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  /**
   * Speaks the provided text in the target language.
   * Returns false if speech is unsupported or no matching voice exists.
   */
  public speak(
    text: string,
    lang: LanguageCode,
    onEnd?: () => void,
    onError?: (error: unknown) => void
  ): boolean {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return false;
    }

    // Always stop previous utterances before playing new one
    this.stop();

    const voice = this.getVoiceForLanguage(lang);
    if (!voice) {
      // Strict requirement: Never read Telugu or Hindi with an English voice
      return false;
    }

    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = voice;
      utterance.lang = voice.lang || (lang === 'te' ? 'te-IN' : lang === 'hi' ? 'hi-IN' : 'en-IN');
      utterance.rate = 0.95; // Slightly slower for clear medical enunciation
      utterance.pitch = 1.0;

      if (onEnd) {
        utterance.onend = () => onEnd();
      }
      if (onError) {
        utterance.onerror = (e) => onError(e);
      }

      window.speechSynthesis.speak(utterance);
      return true;
    } catch (err) {
      console.warn('Speech synthesis playback error:', err);
      if (onError) onError(err);
      return false;
    }
  }
}

export const speechService = new SpeechService();
