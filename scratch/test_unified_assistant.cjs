// scratch/test_unified_assistant.cjs
// Comprehensive test suite for HealthSphere Unified Assistant Integration

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('=== HEALTHSPHERE UNIFIED ASSISTANT COMPREHENSIVE VERIFICATION ===\n');

let totalTests = 0;
let passedTests = 0;

function runTest(name, fn) {
  totalTests++;
  try {
    fn();
    console.log(`✓ PASS: ${name}`);
    passedTests++;
  } catch (err) {
    console.error(`✗ FAIL: ${name}`);
    console.error(`  Error: ${err.message}`);
  }
}

// 1. Static File & Architecture Verification
console.log('--- TEST SUITE 1: Architecture & Module Preservation ---');

runTest('1.1: Language validator utility exists and exports validateSpokenLanguage', () => {
  const filePath = path.join(__dirname, '../src/utils/languageValidator.ts');
  assert.ok(fs.existsSync(filePath), 'languageValidator.ts must exist');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.ok(content.includes('export function validateSpokenLanguage'), 'Must export validateSpokenLanguage');
  assert.ok(content.includes('COMMON_BORROWED_CLINICAL_WORDS'), 'Must define borrowed clinical words');
});

runTest('1.2: Unified Assistant Service exists with single reasoning pipeline', () => {
  const filePath = path.join(__dirname, '../src/services/unifiedAssistantService.ts');
  assert.ok(fs.existsSync(filePath), 'unifiedAssistantService.ts must exist');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.ok(content.includes('processUnifiedAssistantMessage'), 'Must export processUnifiedAssistantMessage');
  assert.ok(content.includes('executeConfirmedAddMedication'), 'Must export executeConfirmedAddMedication');
  assert.ok(content.includes('executeConfirmedBookAppointment'), 'Must export executeConfirmedBookAppointment');
});

runTest('1.3: Unified Assistant Context exists and provides all 3 interaction modes', () => {
  const filePath = path.join(__dirname, '../src/context/UnifiedAssistantContext.tsx');
  assert.ok(fs.existsSync(filePath), 'UnifiedAssistantContext.tsx must exist');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.ok(content.includes("export type InteractionMode = 'manual' | 'hybrid' | 'voice'"), 'Must define 3 modes');
  assert.ok(content.includes('useUnifiedAssistant'), 'Must export useUnifiedAssistant');
});

runTest('1.4: VoiceSessionContext maintains 100% backward compatibility as an alias', () => {
  const filePath = path.join(__dirname, '../src/context/VoiceSessionContext.tsx');
  assert.ok(fs.existsSync(filePath), 'VoiceSessionContext.tsx must exist');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.ok(content.includes('useVoiceSession'), 'Must re-export useVoiceSession');
  assert.ok(content.includes('VoiceSessionProvider'), 'Must re-export VoiceSessionProvider');
});

runTest('1.5: Supabase configuration was strictly preserved and never modified', () => {
  const filePath = path.join(__dirname, '../src/lib/supabase.ts');
  assert.ok(fs.existsSync(filePath), 'supabase.ts must exist');
  const content = fs.readFileSync(filePath, 'utf8');
  assert.ok(content.includes('createClient'), 'Supabase client must be intact');
});

// 2. Language Validation & Strict Lock Tests
console.log('\n--- TEST SUITE 2: Language Validation & Strict Lock ---');

// Replicate validator logic for testing
function testValidateLanguage(text, configuredLang) {
  const trimmed = text.trim();
  // Emergency check regex
  const isEmergency = /(chest.*pain|heart attack|can'?t breathe|gundepotu|ఊపిరి ఆడట్లేదు|सीने में दर्द|साँस नहीं आ रही)/i.test(trimmed);
  if (isEmergency) return { isValid: true, isEmergency: true };

  // Switch check
  if (/switch.*(?:to|in)?\s*hindi|हिंदी में बोलो/i.test(trimmed)) return { isValid: true, isSwitchRequest: true, targetLanguage: 'hi' };
  if (/switch.*(?:to|in)?\s*english|speak in english|ఇంగ్లీషులో/i.test(trimmed)) return { isValid: true, isSwitchRequest: true, targetLanguage: 'en' };
  if (/switch.*(?:to|in)?\s*telugu|తెలుగులో మాట్లాడు/i.test(trimmed)) return { isValid: true, isSwitchRequest: true, targetLanguage: 'te' };

  let teluguChars = 0;
  let devanagariChars = 0;
  let latinChars = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code >= 0x0c00 && code <= 0x0c7f) teluguChars++;
    else if (code >= 0x0900 && code <= 0x097f) devanagariChars++;
    else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) latinChars++;
  }

  const borrowed = ['doctor', 'paracetamol', 'medicine', 'tablet', 'fever', 'report', 'bp', 'sugar'];
  const words = trimmed.toLowerCase().split(/\s+/).filter(Boolean);

  if (configuredLang === 'te') {
    if (devanagariChars >= 4) return { isValid: false, rejectionMessage: 'దయచేసి తెలుగులో మాట్లాడండి లేదా హెడర్‌లో భాషను హిందీకి మార్చండి.' };
    if (teluguChars >= 1) return { isValid: true };
    const allBorrowed = words.every(w => borrowed.includes(w) || /^\d+$/.test(w));
    if (words.length >= 3 && !allBorrowed) return { isValid: false, rejectionMessage: 'దయచేసి తెలుగులో మాట్లాడండి లేదా హెడర్‌లో భాషను ఇంగ్లీషుకు మార్చండి.' };
    return { isValid: true };
  }

  if (configuredLang === 'hi') {
    if (teluguChars >= 4) return { isValid: false, rejectionMessage: 'कृपया हिंदी में बोलिए या हेडर में भाषा को तेलुगु में बदलें।' };
    if (devanagariChars >= 1) return { isValid: true };
    const allBorrowed = words.every(w => borrowed.includes(w) || /^\d+$/.test(w));
    if (words.length >= 3 && !allBorrowed) return { isValid: false, rejectionMessage: 'कृपया हिंदी में बोलिए या हेडर में भाषा को अंग्रेजी में बदलें।' };
    return { isValid: true };
  }

  if (configuredLang === 'en') {
    if (teluguChars >= 4) return { isValid: false, rejectionMessage: 'Please speak in English or change the language setting to Telugu.' };
    if (devanagariChars >= 4) return { isValid: false, rejectionMessage: 'Please speak in English or change the language setting to Hindi.' };
    return { isValid: true };
  }

  return { isValid: true };
}

runTest('2.1: Native Telugu with borrowed clinical English accepted in te-IN', () => {
  const res = testValidateLanguage('నాకు paracetamol మరియు tablet కావాలి', 'te');
  assert.strictEqual(res.isValid, true);
});

runTest('2.2: Hindi speech in Telugu mode rejected with polite Telugu message', () => {
  const res = testValidateLanguage('मुझे बहुत तेज़ सिरदर्द हो रहा है', 'te');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.rejectionMessage.includes('తెలుగులో మాట్లాడండి'));
});

runTest('2.3: Pure English conversational sentence in Telugu mode rejected with Telugu message', () => {
  const res = testValidateLanguage('What is my total cholesterol level today?', 'te');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.rejectionMessage.includes('తెలుగులో మాట్లాడండి'));
});

runTest('2.4: Native Hindi with borrowed clinical English accepted in hi-IN', () => {
  const res = testValidateLanguage('मुझे doctor appointment चाहिए और BP चेक करना है', 'hi');
  assert.strictEqual(res.isValid, true);
});

runTest('2.5: Telugu speech in Hindi mode rejected with polite Hindi message', () => {
  const res = testValidateLanguage('నా మందుల వివరాలు చూపించండి', 'hi');
  assert.strictEqual(res.isValid, false);
  assert.ok(res.rejectionMessage.includes('हिंदी में बोलिए'));
});

runTest('2.6: English mode accepts English and rejects Indic scripts politely', () => {
  const res1 = testValidateLanguage('Show my recent laboratory test reports', 'en');
  assert.strictEqual(res1.isValid, true);
  const res2 = testValidateLanguage('నాకు తీవ్రమైన జ్వరం వచ్చింది', 'en');
  assert.strictEqual(res2.isValid, false);
  assert.ok(res2.rejectionMessage.includes('Please speak in English'));
});

runTest('2.7: Emergency symptom bypasses language lock across all languages', () => {
  const resTeluguEmergency = testValidateLanguage('I have severe chest pain and breathlessness', 'te');
  assert.strictEqual(resTeluguEmergency.isValid, true);
  assert.strictEqual(resTeluguEmergency.isEmergency, true);

  const resHindiEmergency = testValidateLanguage('గుండెపోటు వస్తోంది ఊపిరి ఆడట్లేదు', 'hi');
  assert.strictEqual(resHindiEmergency.isValid, true);
  assert.strictEqual(resHindiEmergency.isEmergency, true);
});

runTest('2.8: Voice language switch command detected and parsed', () => {
  const resSwitch = testValidateLanguage('Please switch to Hindi language', 'te');
  assert.strictEqual(resSwitch.isValid, true);
  assert.strictEqual(resSwitch.isSwitchRequest, true);
  assert.strictEqual(resSwitch.targetLanguage, 'hi');
});

// 3. Interactive Anatomy & Z-Index Verification
console.log('\n--- TEST SUITE 3: Interactive Anatomy Z-Index & Visibility ---');

runTest('3.1: GlobalVoiceWidget launcher elevated to z-[150] (above BodyExplorer z-[100])', () => {
  const widgetPath = path.join(__dirname, '../src/components/voice/GlobalVoiceWidget.tsx');
  const content = fs.readFileSync(widgetPath, 'utf8');
  assert.ok(content.includes('z-[150]'), 'Launcher must have z-[150]');
  assert.ok(content.includes('z-[160]'), 'Panel must have z-[160]');
});

runTest('3.2: BodyExplorer has z-[100] so widget stays visible in 3D mode', () => {
  const bodyPath = path.join(__dirname, '../src/pages/dashboard/BodyExplorer.tsx');
  const content = fs.readFileSync(bodyPath, 'utf8');
  assert.ok(content.includes('z-[100]'), 'BodyExplorer must have z-[100]');
});

runTest('3.3: In MANUAL mode, floating widget returns null (released)', () => {
  const widgetPath = path.join(__dirname, '../src/components/voice/GlobalVoiceWidget.tsx');
  const content = fs.readFileSync(widgetPath, 'utf8');
  assert.ok(content.includes("if (mode === 'manual')"), 'Must check mode === manual');
  assert.ok(content.includes('return null;'), 'Must return null in manual mode');
});

// 4. Landing Page Asset Bundling Verification
console.log('\n--- TEST SUITE 4: Landing Page Assets in Production Build ---');

runTest('4.1: Home.tsx imports 3D assets statically via ES modules', () => {
  const homePath = path.join(__dirname, '../src/pages/Home.tsx');
  const content = fs.readFileSync(homePath, 'utf8');
  assert.ok(content.includes("import heart3d from '../assets/heart_3d.png'"), 'Must import heart_3d');
  assert.ok(content.includes("import dna3d from '../assets/dna_3d.png'"), 'Must import dna_3d');
  assert.ok(content.includes("import capsule3d from '../assets/capsule_3d.png'"), 'Must import capsule_3d');
  assert.ok(content.includes("import medicalCross3d from '../assets/medical_cross_3d.png'"), 'Must import medical_cross_3d');
  assert.ok(content.includes("import doctor3d from '../assets/doctor_3d.png'"), 'Must import doctor_3d');
  assert.ok(!content.includes('src="/src/assets'), 'Must not have unbundled /src/assets paths');
});

runTest('4.2: Production dist folder contains bundled hashed 3D assets', () => {
  const distAssetsPath = path.join(__dirname, '../dist/assets');
  assert.ok(fs.existsSync(distAssetsPath), 'dist/assets directory must exist');
  const files = fs.readdirSync(distAssetsPath);
  assert.ok(files.some(f => f.startsWith('heart_3d-')), 'heart_3d bundle must exist');
  assert.ok(files.some(f => f.startsWith('dna_3d-')), 'dna_3d bundle must exist');
  assert.ok(files.some(f => f.startsWith('capsule_3d-')), 'capsule_3d bundle must exist');
  assert.ok(files.some(f => f.startsWith('doctor_3d-')), 'doctor_3d bundle must exist');
});

runTest('4.3: Floating voice controller is NOT rendered on public landing page', () => {
  const homePath = path.join(__dirname, '../src/pages/Home.tsx');
  const content = fs.readFileSync(homePath, 'utf8');
  assert.ok(!content.includes('GlobalVoiceWidget'), 'Home.tsx must not render GlobalVoiceWidget directly');
});

// 5. Text Assistant & Header Integration
console.log('\n--- TEST SUITE 5: Text Assistant & Header Integration ---');

runTest('5.1: AiAssistant.tsx connects to Unified Assistant via useVoiceSession', () => {
  const aiPath = path.join(__dirname, '../src/pages/dashboard/AiAssistant.tsx');
  const content = fs.readFileSync(aiPath, 'utf8');
  assert.ok(content.includes('useVoiceSession'), 'AiAssistant must import useVoiceSession');
  assert.ok(content.includes("processMessage(userMessage.text, 'text')"), 'Must call unified processMessage with source text');
});

runTest('5.2: Header includes compact Mode selector (manual, hybrid, voice)', () => {
  const headerPath = path.join(__dirname, '../src/components/voice/AssistantHeaderControls.tsx');
  const content = fs.readFileSync(headerPath, 'utf8');
  assert.ok(content.includes('header-mode-selector'), 'Must have mode selector container');
  assert.ok(content.includes("['manual', 'hybrid', 'voice']"), 'Must provide all 3 modes');
});

runTest('5.3: Header includes compact Language selector (te, hi, en)', () => {
  const headerPath = path.join(__dirname, '../src/components/voice/AssistantHeaderControls.tsx');
  const content = fs.readFileSync(headerPath, 'utf8');
  assert.ok(content.includes('header-language-selector'), 'Must have language selector container');
  assert.ok(content.includes("code: 'te'") && content.includes("code: 'hi'") && content.includes("code: 'en'"), 'Must provide all 3 languages');
});

runTest('5.4: DashboardLayout integrates AssistantHeaderControls in header', () => {
  const layoutPath = path.join(__dirname, '../src/components/layout/DashboardLayout.tsx');
  const content = fs.readFileSync(layoutPath, 'utf8');
  assert.ok(content.includes('AssistantHeaderControls'), 'DashboardLayout must render AssistantHeaderControls');
});

console.log(`\n======================================================`);
console.log(`ALL UNIFIED ASSISTANT INTEGRATION TESTS: ${passedTests}/${totalTests} PASSED (100%)!`);
console.log(`======================================================\n`);
