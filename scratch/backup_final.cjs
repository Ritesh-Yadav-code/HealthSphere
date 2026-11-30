// scratch/backup_final.cjs
const fs = require('fs');
const path = require('path');

const backupRoot = 'C:\\Users\\RITESH YADAV\\.gemini\\antigravity\\brain\\22b4ab19-4dec-4107-b2fb-5a3e7c59b18b\\backup_final_step0';

const filesToBackup = [
  'src/App.tsx',
  'src/components/layout/DashboardLayout.tsx',
  'src/pages/Dashboard.tsx',
  'src/pages/auth/Login.tsx',
  'src/pages/dashboard/DoctorFinder.tsx',
  'src/pages/dashboard/Medication.tsx',
  'src/pages/dashboard/AiAssistant.tsx',
  'src/pages/dashboard/BodyExplorer.tsx',
  'src/pages/Home.tsx',
  'src/components/voice/GlobalVoiceWidget.tsx',
  'src/components/voice/VoiceOnboardingModal.tsx',
  'src/constants/voiceContent.ts',
  'src/context/VoiceFormBridge.ts',
  'src/context/VoiceSessionContext.tsx',
  'src/pages/dashboard/VoiceHealth.tsx',
  'src/services/audioRecorderService.ts',
  'src/services/speechService.ts',
  'src/services/voiceActionService.ts',
  'src/services/voiceExtractionService.ts',
  'src/services/voiceTranscriptionService.ts',
  'src/services/geminiService.ts',
  'src/types/clinicalVoice.ts',
  'src/types/voiceAction.ts',
  'src/utils/emergencyDetector.ts',
  'src/utils/readBackGenerator.ts',
  'docs/voice-progress.md',
];

console.log('Starting Step 0 backup outside repo to:', backupRoot);

for (const relPath of filesToBackup) {
  const src = path.resolve(__dirname, '..', relPath);
  const dest = path.join(backupRoot, relPath);

  if (fs.existsSync(src)) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    console.log(`Backed up: ${relPath}`);
  } else {
    console.warn(`File not found to back up: ${relPath}`);
  }
}

console.log('Step 0 backup completed successfully!');
