// src/services/audioRecorderService.ts
export type RecorderErrorCode = 
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'BUSY'
  | 'INSECURE'
  | 'UNSUPPORTED'
  | 'UNKNOWN';

export interface RecordedAudio {
  blob: Blob;
  mimeType: string;
  durationSeconds: number;
}

export interface VadConfig {
  silenceThresholdMs?: number; // silence duration before auto-stopping (default: 1600ms)
  minSpeechDurationMs?: number; // minimum speech duration before silence counts (default: 450ms)
  speechRmsMultiplier?: number; // multiplier over ambient noise floor (default: 2.2)
}

export class AudioRecorderService {
  private mediaStream: MediaStream | null = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private startTime: number = 0;
  private durationInterval: number | null = null;
  private maxDurationTimeout: number | null = null;
  private isCancelled: boolean = false;
  private activeMimeType: string = '';

  // Web Audio VAD state
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private vadInterval: number | null = null;
  private isVadMuted: boolean = false;
  private hasSpoken: boolean = false;
  private speechStartTime: number = 0;
  private lastSpeechTimestamp: number = 0;
  private ambientNoiseFloor: number = 0.015;
  private isCalibrating: boolean = false;

  /**
   * Resolves the best supported audio MIME type across Chrome, Android, Safari/iOS, Firefox.
   */
  public getSupportedMimeType(): string {
    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
      return '';
    }

    const candidateMimeTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/aac',
      'audio/ogg;codecs=opus',
      'audio/wav',
    ];

    for (const mime of candidateMimeTypes) {
      if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    }

    return '';
  }

  /**
   * Checks whether the current browser environment supports audio recording.
   */
  public isRecordingSupported(): boolean {
    if (typeof window === 'undefined') return false;
    const hasMediaDevices = !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
    const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
    return hasMediaDevices && hasMediaRecorder;
  }

  /**
   * Maps DOMExceptions to standardized recorder error codes.
   */
  public mapRecorderError(error: unknown): RecorderErrorCode {
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      return 'INSECURE';
    }

    if (error instanceof DOMException || (error && typeof error === 'object' && 'name' in error)) {
      const errName = (error as { name?: string }).name;
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        return 'PERMISSION_DENIED';
      }
      if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        return 'NOT_FOUND';
      }
      if (errName === 'NotReadableError' || errName === 'TrackStartError') {
        return 'BUSY';
      }
      if (errName === 'SecurityError') {
        return 'INSECURE';
      }
    }

    return 'UNKNOWN';
  }

  /**
   * Temporarily mute VAD detection while the assistant is speaking
   * to prevent speaker audio from triggering speech detection.
   */
  public setVadMuted(muted: boolean): void {
    this.isVadMuted = muted;
    if (muted) {
      this.hasSpoken = false;
    }
  }

  /**
   * Releases all audio tracks immediately, turning off the browser hardware indicator.
   */
  public releaseHardware(): void {
    if (this.vadInterval !== null) {
      window.clearInterval(this.vadInterval);
      this.vadInterval = null;
    }

    if (this.audioCtx) {
      try {
        this.audioCtx.close();
      } catch (_) {}
      this.audioCtx = null;
      this.analyser = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
          track.enabled = false;
        } catch (_) {}
      });
      this.mediaStream = null;
    }

    if (this.durationInterval !== null) {
      window.clearInterval(this.durationInterval);
      this.durationInterval = null;
    }

    if (this.maxDurationTimeout !== null) {
      window.clearTimeout(this.maxDurationTimeout);
      this.maxDurationTimeout = null;
    }

    this.hasSpoken = false;
    this.isVadMuted = false;
  }

  /**
   * Starts microphone recording with automatic Web Audio VAD end-of-speech detection.
   */
  public async startRecording(
    maxDurationSeconds: number = 120,
    onDurationTick?: (elapsedSeconds: number) => void,
    onAutoStop?: () => void,
    onSpeechEnd?: () => void,
    vadConfig?: VadConfig
  ): Promise<void> {
    this.cancelRecording(); // Clean up any stale state first
    this.isCancelled = false;
    this.audioChunks = [];

    if (!this.isRecordingSupported()) {
      throw new Error('UNSUPPORTED');
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      // If user cancelled or unmounted while the permission prompt was open
      if (this.isCancelled) {
        stream.getTracks().forEach(t => t.stop());
        return;
      }

      this.mediaStream = stream;
      const selectedMime = this.getSupportedMimeType();
      this.activeMimeType = selectedMime;

      const options: MediaRecorderOptions = selectedMime ? { mimeType: selectedMime } : {};
      this.mediaRecorder = new MediaRecorder(stream, options);

      this.mediaRecorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          this.audioChunks.push(event.data);
        }
      };

      this.mediaRecorder.start(250); // collect chunks every 250ms
      this.startTime = Date.now();

      // Duration interval timer
      this.durationInterval = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - this.startTime) / 1000);
        if (onDurationTick) {
          onDurationTick(elapsed);
        }
      }, 500);

      // Max duration safety timeout (auto-stop)
      this.maxDurationTimeout = window.setTimeout(() => {
        if (this.mediaRecorder && this.mediaRecorder.state === 'recording') {
          if (onAutoStop) {
            onAutoStop();
          }
        }
      }, maxDurationSeconds * 1000);

      // Setup Web Audio VAD
      this.setupWebAudioVad(stream, onSpeechEnd, vadConfig);

    } catch (err: unknown) {
      this.releaseHardware();
      const code = this.mapRecorderError(err);
      throw new Error(code);
    }
  }

  /**
   * Sets up native Web Audio AnalyserNode to detect speech start and silence end.
   */
  private setupWebAudioVad(
    stream: MediaStream,
    onSpeechEnd?: () => void,
    config?: VadConfig
  ): void {
    if (typeof window === 'undefined') return;

    try {
      const AudioCtxClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtxClass) return;

      this.audioCtx = new AudioCtxClass();
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      const source = this.audioCtx.createMediaStreamSource(stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 512;
      this.analyser.smoothingTimeConstant = 0.2;
      source.connect(this.analyser);

      const bufferLength = this.analyser.fftSize;
      const dataArray = new Uint8Array(bufferLength);

      const silenceThresholdMs = config?.silenceThresholdMs || 1600; // comfortable for slower Indic speech
      const minSpeechDurationMs = config?.minSpeechDurationMs || 450;
      const speechMultiplier = config?.speechRmsMultiplier || 2.2;

      this.hasSpoken = false;
      this.isCalibrating = true;
      let calibrationSamples: number[] = [];
      const calibrationStart = Date.now();

      this.vadInterval = window.setInterval(() => {
        if (!this.analyser || this.isVadMuted || !this.mediaRecorder || this.mediaRecorder.state !== 'recording') {
          return;
        }

        this.analyser.getByteTimeDomainData(dataArray);

        // Compute RMS
        let sumSquares = 0;
        for (let i = 0; i < bufferLength; i++) {
          const norm = (dataArray[i] - 128) / 128;
          sumSquares += norm * norm;
        }
        const rms = Math.sqrt(sumSquares / bufferLength);

        // Noise calibration in initial 350ms
        if (this.isCalibrating) {
          calibrationSamples.push(rms);
          if (Date.now() - calibrationStart > 350) {
            this.isCalibrating = false;
            const avgNoise = calibrationSamples.reduce((a, b) => a + b, 0) / calibrationSamples.length;
            this.ambientNoiseFloor = Math.max(0.012, avgNoise);
          }
          return;
        }

        const speechThreshold = Math.max(0.03, this.ambientNoiseFloor * speechMultiplier);
        const silenceThreshold = Math.max(0.018, this.ambientNoiseFloor * 1.35);

        const now = Date.now();

        if (rms >= speechThreshold) {
          if (!this.hasSpoken) {
            this.hasSpoken = true;
            this.speechStartTime = now;
          }
          this.lastSpeechTimestamp = now;
        } else if (this.hasSpoken && rms < silenceThreshold) {
          const speechDuration = this.lastSpeechTimestamp - this.speechStartTime;
          const silenceDuration = now - this.lastSpeechTimestamp;

          if (speechDuration >= minSpeechDurationMs && silenceDuration >= silenceThresholdMs) {
            // Trigger automatic speech end!
            if (this.vadInterval !== null) {
              window.clearInterval(this.vadInterval);
              this.vadInterval = null;
            }
            if (onSpeechEnd) {
              onSpeechEnd();
            }
          }
        }
      }, 60);

    } catch (vadErr) {
      console.warn('Web Audio VAD setup notice (using manual/timeout fallback):', vadErr);
    }
  }

  /**
   * Stops recording and returns the compiled audio Blob in volatile memory.
   */
  public async stopRecording(): Promise<RecordedAudio> {
    return new Promise<RecordedAudio>((resolve, reject) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        this.releaseHardware();
        reject(new Error('NOT_RECORDING'));
        return;
      }

      const recorder = this.mediaRecorder;
      const durationSeconds = Math.max(1, Math.round((Date.now() - this.startTime) / 1000));

      recorder.onstop = () => {
        try {
          const blob = new Blob(this.audioChunks, {
            type: this.activeMimeType || 'audio/webm',
          });
          const mime = this.activeMimeType || blob.type || 'audio/webm';
          this.releaseHardware();
          resolve({
            blob,
            mimeType: mime,
            durationSeconds,
          });
        } catch (err) {
          this.releaseHardware();
          reject(err);
        }
      };

      try {
        recorder.stop();
      } catch (err) {
        this.releaseHardware();
        reject(err);
      }
    });
  }

  /**
   * Explicitly cancels active recording and wipes volatile audio buffers immediately.
   */
  public cancelRecording(): void {
    this.isCancelled = true;
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.onstop = null;
        this.mediaRecorder.stop();
      } catch (_) {}
    }
    this.audioChunks = [];
    this.releaseHardware();
  }
}

export const audioRecorderService = new AudioRecorderService();
