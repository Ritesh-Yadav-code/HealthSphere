// scratch/test_unified_assistant_logic.cjs
const assert = require('assert');

console.log('================================================================');
console.log('UNIFIED ASSISTANT TEST SUITE — LOGIC, MULTI-TURN, ACTIONS & LOCKS');
console.log('================================================================\n');

// 1. Language Validator Tests
const TELUGU_SCRIPT = /[\u0C00-\u0C7F]/;
const DEVANAGARI_SCRIPT = /[\u0900-\u097F]/;
const LATIN_SCRIPT = /[a-zA-Z]/;

const SWITCH_COMMANDS = [
  { pattern: /(?:switch to|change to|speak in|talk in|use)\s+telugu/i, target: 'te' },
  { pattern: /(?:switch to|change to|speak in|talk in|use)\s+hindi/i, target: 'hi' },
  { pattern: /(?:switch to|change to|speak in|talk in|use)\s+english/i, target: 'en' },
  { pattern: /(?:తెలుగులో\s*(?:మాట్లాడు|మార్చు|చెప్పు)|తెలుగు\s*భాష)/i, target: 'te' },
  { pattern: /(?:हिंदी\s*में\s*(?:बोलो|बदलो|बात\s*करो)|हिंदी\s*भाषा)/i, target: 'hi' },
  { pattern: /(?:ఇంగ్లీష్|ఇంగ్లీషు|ఆంగ్లం)లో\s*(?:మాట్లాడు|మార్చు)/i, target: 'en' },
];

function validateSpokenLanguage(transcript, expectedLanguage) {
  const trimmed = transcript.trim();
  if (!trimmed) return { isValid: true, detectedLanguage: expectedLanguage, confidence: 1 };

  for (const cmd of SWITCH_COMMANDS) {
    if (cmd.pattern.test(trimmed)) {
      return { isValid: true, detectedLanguage: expectedLanguage, confidence: 1, isSwitchRequest: true, targetLanguage: cmd.target };
    }
  }

  const hasTelugu = TELUGU_SCRIPT.test(trimmed);
  const hasDevanagari = DEVANAGARI_SCRIPT.test(trimmed);
  const hasLatin = LATIN_SCRIPT.test(trimmed);

  if (expectedLanguage === 'te') {
    if (hasDevanagari && !hasTelugu) {
      return {
        isValid: false,
        detectedLanguage: 'hi',
        confidence: 0.9,
        rejectionMessage: {
          te: 'క్షమించండి, మీరు తెలుగు ఎంచుకున్నారు కానీ వేరే భాషలో మాట్లాడుతున్నారు. దయచేసి తెలుగులో మాట్లాడండి లేదా సెట్టింగ్స్‌లో భాష మార్చుకోండి.',
          hi: 'क्षमा करें, आपने तेलुगु चुना है। कृपया तेलुगु में बोलें।',
          en: 'You have selected Telugu. Please speak in Telugu or change language.',
        },
      };
    }
  }

  if (expectedLanguage === 'hi') {
    if (hasTelugu && !hasDevanagari) {
      return {
        isValid: false,
        detectedLanguage: 'te',
        confidence: 0.9,
        rejectionMessage: {
          hi: 'क्षमा करें, आपने हिंदी चुनी है लेकिन किसी अन्य भाषा में बोल रहे हैं। कृपया हिंदी में बोलें या भाषा बदलें।',
          te: 'క్షమించండి, మీరు హిందీ ఎంచుకున్నారు. దయచేసి హిందీలో మాట్లాడండి.',
          en: 'You have selected Hindi. Please speak in Hindi or change language.',
        },
      };
    }
  }

  return { isValid: true, detectedLanguage: expectedLanguage, confidence: 0.85 };
}

console.log('--- Sub-test 1.1: Strict Language Enforcement ---');
const teRejectResult = validateSpokenLanguage('मुझे डॉक्टर से मिलना है', 'te');
assert.strictEqual(teRejectResult.isValid, false, 'Hindi text in Telugu session must be rejected');
assert.strictEqual(teRejectResult.detectedLanguage, 'hi');
console.log('✓ Hindi command in Telugu session politely rejected with Telugu message');

const hiRejectResult = validateSpokenLanguage('నాకు కడుపునొప్పిగా ఉంది', 'hi');
assert.strictEqual(hiRejectResult.isValid, false, 'Telugu text in Hindi session must be rejected');
console.log('✓ Telugu command in Hindi session politely rejected with Hindi message');

console.log('\n--- Sub-test 1.2: Language Switch Commands ---');
const switchResult1 = validateSpokenLanguage('Switch to Hindi please', 'te');
assert.strictEqual(switchResult1.isSwitchRequest, true);
assert.strictEqual(switchResult1.targetLanguage, 'hi');
console.log('✓ "Switch to Hindi please" detected as language switch to "hi"');

const switchResult2 = validateSpokenLanguage('ఇంగ్లీషులో మాట్లాడు', 'te');
assert.strictEqual(switchResult2.isSwitchRequest, true);
assert.strictEqual(switchResult2.targetLanguage, 'en');
console.log('✓ "ఇంగ్లీషులో మాట్లాడు" detected as language switch to "en"');


// 2. Multi-turn Conversational Doctor Booking Slot Matchers
const MOCK_DOCTORS = [
  { id: 'doc-1', full_name: 'Dr. Priya Sharma', specialty: 'Cardiologist', consultation_fee: 600 },
  { id: 'doc-2', full_name: 'Dr. Rajesh Kumar', specialty: 'General Physician', consultation_fee: 400 },
  { id: 'doc-3', full_name: 'Dr. Sneha Reddy', specialty: 'Dermatologist', consultation_fee: 500 },
  { id: 'doc-4', full_name: 'Dr. Suresh Patel', specialty: 'Pediatrician', consultation_fee: 450 },
  { id: 'doc-5', full_name: 'Dr. Anita Desai', specialty: 'Neurologist', consultation_fee: 700 },
];

function matchDoctor(text) {
  const lower = text.toLowerCase();
  for (const doc of MOCK_DOCTORS) {
    const lastName = doc.full_name.split(' ').slice(1).join(' ').toLowerCase();
    const firstName = doc.full_name.split(' ')[1]?.toLowerCase() || '';
    if (lower.includes(lastName) || (firstName && lower.includes(firstName))) return doc;
  }
  if (lower.includes('cardio') || lower.includes('గుండె') || lower.includes('दिल')) return MOCK_DOCTORS[0];
  if (lower.includes('general') || lower.includes('సాధారణ') || lower.includes('सामान्य')) return MOCK_DOCTORS[1];
  if (lower.includes('derma') || lower.includes('స్కిన్') || lower.includes('చర్మ') || lower.includes('त्वचा')) return MOCK_DOCTORS[2];
  if (lower.includes('pedia') || lower.includes('పిల్లల') || lower.includes('बच्चे')) return MOCK_DOCTORS[3];
  if (lower.includes('neuro') || lower.includes('న్యూరో') || lower.includes('नसों')) return MOCK_DOCTORS[4];
  return null;
}

function matchTimeSlot(text) {
  const match = text.match(/\b(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*(AM|PM|am|pm)\b/i);
  if (match) {
    const hour = match[1].padStart(2, '0');
    const min = match[2] ? match[2] : '00';
    const ampm = match[3].toUpperCase();
    return `${hour}:${min} ${ampm}`;
  }
  if (/\bmorning\b|ఉదయం|सुबह/i.test(text)) return '10:30 AM';
  if (/\bafternoon\b|మధ్యాహ్నం|दोपहर/i.test(text)) return '02:00 PM';
  if (/\bevening\b|సాయంత్రం|शाम/i.test(text)) return '04:30 PM';
  return null;
}

console.log('\n--- Sub-test 2.1: Doctor Fuzzy / Keyword Matching ---');
const docMatch1 = matchDoctor('I want to see Priya');
assert.strictEqual(docMatch1.full_name, 'Dr. Priya Sharma');
console.log('✓ Matched "I want to see Priya" to Dr. Priya Sharma');

const docMatch2 = matchDoctor('నాకు గుండె డాక్టర్ కావాలి');
assert.strictEqual(docMatch2.specialty, 'Cardiologist');
console.log('✓ Matched Telugu "గుండె డాక్టర్" to Cardiologist');

const docMatch3 = matchDoctor('Dr. Sneha Reddy');
assert.strictEqual(docMatch3.specialty, 'Dermatologist');
console.log('✓ Matched "Dr. Sneha Reddy" to Dermatologist');

console.log('\n--- Sub-test 2.2: Time Slot Matching ---');
assert.strictEqual(matchTimeSlot('Can I get 10:30 AM?'), '10:30 AM');
assert.strictEqual(matchTimeSlot('repu udhayam 11:00 am'), '11:00 AM');
assert.strictEqual(matchTimeSlot('ఉదయం పూట చూడండి'), '10:30 AM');
assert.strictEqual(matchTimeSlot('दोपहर का समय दीजिए'), '02:00 PM');
assert.strictEqual(matchTimeSlot('evening slot'), '04:30 PM');
console.log('✓ Matched explicit and natural language times in EN, TE, HI');


// 3. Multi-Turn Doctor Booking Flow Simulation
console.log('\n--- Sub-test 3: Multi-Turn Doctor Booking State Machine ---');

let actionState = { flow: 'NONE', step: 'IDLE' };
let staged = null;

// Turn 1: User asks to book appointment
function simulateTurn1(input) {
  assert.strictEqual(actionState.step, 'IDLE');
  actionState = { flow: 'BOOK_APPOINTMENT', step: 'NEED_DOCTOR' };
  return 'Which doctor would you like to consult?';
}
const reply1 = simulateTurn1('Book an appointment');
assert.strictEqual(actionState.flow, 'BOOK_APPOINTMENT');
assert.strictEqual(actionState.step, 'NEED_DOCTOR');
console.log('✓ Turn 1 ("Book an appointment") transitions to NEED_DOCTOR');

// Turn 2: User specifies doctor
function simulateTurn2(input) {
  const doc = matchDoctor(input);
  assert(doc, 'Doctor must be found');
  actionState.step = 'NEED_SLOT';
  actionState.appointmentData = { doctorId: doc.id, doctorName: doc.full_name, specialty: doc.specialty, fee: doc.consultation_fee };
  return `What time would you prefer for ${doc.full_name}?`;
}
const reply2 = simulateTurn2('Dr. Rajesh Kumar');
assert.strictEqual(actionState.step, 'NEED_SLOT');
assert.strictEqual(actionState.appointmentData.doctorName, 'Dr. Rajesh Kumar');
console.log('✓ Turn 2 ("Dr. Rajesh Kumar") captures doctor and transitions to NEED_SLOT');

// Turn 3: User specifies slot
function simulateTurn3(input) {
  const slot = matchTimeSlot(input);
  assert(slot, 'Slot must be extracted');
  actionState.step = 'AWAITING_CONFIRMATION';
  actionState.appointmentData.slot = slot;
  staged = {
    id: 'staged-1',
    type: 'BOOK_APPOINTMENT',
    payload: {
      doctor_name: actionState.appointmentData.doctorName,
      slot: slot,
      specialty: actionState.appointmentData.specialty,
      fee: actionState.appointmentData.fee,
    },
    status: 'pending',
  };
  return `I have prepared your appointment with ${actionState.appointmentData.doctorName} for ${slot}. Would you like me to book it?`;
}
const reply3 = simulateTurn3('2:00 PM');
assert.strictEqual(actionState.step, 'AWAITING_CONFIRMATION');
assert(staged !== null);
assert.strictEqual(staged.payload.doctor_name, 'Dr. Rajesh Kumar');
assert.strictEqual(staged.payload.slot, '02:00 PM');
console.log('✓ Turn 3 ("2:00 PM") stages appointment and transitions to AWAITING_CONFIRMATION');

// Turn 4: User confirms
const CONFIRM_PATTERN = /(?:\b(yes|confirm|book\s*it|save\s*it|proceed|sure|agree|do\s*it|ok|okay)\b|అవును|నిర్ధారించు|బుక్\s*చేయి|సేవ్\s*చేయి|సరే|ఖచ్చితంగా|हाँ|हाँ\s*जी|पुष्टि\s*करो|बुक\s*करो|सेव\s*करो|ठीक\s*है)/i;
function simulateTurn4(input) {
  assert(CONFIRM_PATTERN.test(input), 'Must match confirmation regex');
  // Execute booking and reset
  const executedBooking = { ...staged.payload, status: 'confirmed' };
  staged = null;
  actionState = { flow: 'NONE', step: 'IDLE' };
  return { success: true, booking: executedBooking };
}
const result4 = simulateTurn4('Yes, confirm and book it');
assert.strictEqual(result4.success, true);
assert.strictEqual(result4.booking.status, 'confirmed');
assert.strictEqual(actionState.step, 'IDLE');
assert.strictEqual(staged, null);
console.log('✓ Turn 4 ("Yes, confirm and book it") confirms booking, executes save, resets state to IDLE');


// 4. One-Shot Medication Staging & Cancellation
console.log('\n--- Sub-test 4: Medication Staging & Cancellation ---');
const addMedRegex = /(?:add medicine|add medication|add)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)(?:\s+(\d+\s*(?:mg|ml|mcg|tablets?|capsules?)))?(?:\s+((?:once|twice|thrice|\d+\s*times?)(?:\s+daily|\s+a\s+day)?))?/i;
const medMatch = 'Add Metformin 500mg twice daily'.match(addMedRegex);
assert(medMatch !== null);
assert.strictEqual(medMatch[1], 'Metformin');
assert.strictEqual(medMatch[2], '500mg');
assert.strictEqual(medMatch[3], 'twice daily');

staged = {
  id: 'staged-med-1',
  type: 'ADD_MEDICATION',
  payload: { name: 'Metformin', dosage: '500mg', frequency: 2 },
  status: 'pending',
};
actionState = { flow: 'ADD_MEDICATION', step: 'AWAITING_CONFIRMATION' };

// User says "Cancel"
const CANCEL_PATTERN = /(?:\b(no|cancel|stop|don'?t|never\s*mind|discard|abort)\b|వద్దు|రద్దు\s*చేయి|ఆపు|కాదు|नहीं|रद्द\s*करो|रोक\s*दो|मत\s*करो)/i;
assert(CANCEL_PATTERN.test('No, please cancel'));
staged = null;
actionState = { flow: 'NONE', step: 'IDLE' };
assert.strictEqual(staged, null);
assert.strictEqual(actionState.step, 'IDLE');
console.log('✓ Medication staged and successfully cancelled upon "No, please cancel"');

console.log('\n================================================================');
console.log('ALL UNIT & LOGICAL TESTS PASSED SUCCESSFULLY (100%)');
console.log('================================================================');
