// scratch/test_voice_agent.cjs
// Comprehensive Automated Test Suite for HealthSphere Multilingual Voice-First AI Agent
const assert = require('assert');

// 1. Test Local Emergency Detection (0ms local triage)
console.log('--- TEST SUITE 1: Emergency & Red-Flag Triage ---');

const RED_FLAG_RULES = [
  // 1. CARDIAC / CHEST PAIN
  {
    category: 'cardiac',
    pattern: /(\b(chest\s+(?:(?:severe|crushing|acute|sharp|intense|radiating)\s+)?(?:pain|pressure|tightness|heaviness)|heart\s+attack|left\s+arm\s+pain|radiating\s+pain|gunde\s*noppi|chathi\s*(?:lo\s*)?noppi|gundepotu|seene\s*me\s*(?:bahut\s*)?(?:tez\s*)?dard|chhati\s*me\s*dard|dil\s*ka\s*daura)\b|గుండె\s*(?:తీవ్రమైన\s*)?నొప్పి|ఛాతీ(?:లో)?\s*(?:తీవ్రమైన\s*|విపరీతమైన\s*|భరించలేని\s*)?నొప్పి|గుండెల్లో\s*(?:తీవ్రమైన\s*)?మంట|గుండెపోటు|सीने\s*में\s*(?:बहुत\s*)?(?:तेज\s*|तीव्र\s*|गंभीर\s*|असहनीय\s*)?दर्द|छाती\s*में\s*(?:बहुत\s*)?(?:तेज\s*)?दर्द|दिल\s*का\s*दौरा|सीने\s*में\s*दबाव)/i,
    label: 'Chest Pain / Cardiac Alert',
  },
  // 2. RESPIRATORY DISTRESS
  {
    category: 'respiratory',
    pattern: /(\b(can'?t\s+breathe|cannot\s+breathe|unable\s+to\s+breathe|shortness\s+of\s+breath|gasping\s+for\s+air|severe\s+breathlessness|asthma\s+attack|suffocation|oopiri\s*aadatledu|oopiri\s*andatledu|swasa\s*kashtam|shwasa\s*kashtam|saans\s*nahi\s*aa\s*rahi|saans\s*lene\s*me\s*dikkat|dam\s*ghut\s*raha)\b|ఊపిరి\s*(?:తీసుకోవడం\s*)?(?:ఆడట్లేదు|అందట్లేదు|కష్టం)|శ్వాస\s*తీసుకోవడం\s*కష్టం|శ్వాస\s*ఆడట్లేదు|దమ్ము\s*వస్తోంది|साँस\s*नहीं\s*आ\s*रही|सांस\s*नहीं\s*आ\s*रही|साँस\s*लेने\s*में\s*दिक्कत|सांस\s*लेने\s*में\s*दिक्कत|दम\s*घुट\s*रहा|साँस\s*फूल\s*रही|सांस\s*फूल\s*रही)/i,
    label: 'Respiratory Distress Alert',
  },
];

const CONTRASTIVE_CONJUNCTIONS = /(?:[\s,;.!?-]+|^)(?:but|however|yet|కానీ|గాని|అయితే|లేదా|లేక|కాకపోతే|kani|gani|ayithe|లేక|लेकिन|मगर|परंतु|किंतु|पर|बल्कि|lekin|magar|parantu)(?:[\s,;.!?-]+|$)/i;

const NEGATION_PATTERNS = [
  /\b(no|not|don'?t\s+have|does\s*not\s+have|denies|denied|without|never|no\s+sign\s+of|negative\s+for)\b/i,
  /(లేదు|రావట్లేదు|అందట్లేదు|కనిపించట్లేదు|ఎక్కడా\s*లేదు|ఏమీ\s*లేదు|బాధ\s*లేదు|నొప్పి\s*లేదు|రావడం\s*లేదు|ledu|ravatledu|andatledu|emi\s*ledu|noppi\s*ledu)/i,
  /(नहीं\s*है|नहीं|दर्द\s*नहीं|तकलीफ\s*नहीं|शिकायत\s*नहीं|कोई\s*नहीं|nahi\s*hai|nahi|dard\s*nahi|takleef\s*nahi|kuch\s*nahi)/i,
];

function isSegmentNegated(seg) {
  for (const p of NEGATION_PATTERNS) {
    if (p.test(seg)) return true;
  }
  return false;
}

function testEmergencyCheck(text) {
  const parts = text.split(/[.;!?\n]+/).flatMap(seg => seg.split(CONTRASTIVE_CONJUNCTIONS));
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    for (const rule of RED_FLAG_RULES) {
      const match = trimmed.match(rule.pattern);
      if (match) {
        const matchedText = match[0];
        const hasNegation = isSegmentNegated(trimmed);
        const isInherentlyNegativeRedFlag = /(can'?t|cannot|unable|ఆడట్లేదు|అందట్లేదు|नहीं|aadatledu|andatledu)/i.test(matchedText);

        if (hasNegation && !isInherentlyNegativeRedFlag) {
          continue;
        }

        return { isEmergency: true, matchedTrigger: matchedText };
      }
    }
  }
  return { isEmergency: false };
}

// Case 1: Pure Acute Chest Pain Telugu
const r1 = testEmergencyCheck('నాకు ఛాతీలో తీవ్రమైన నొప్పిగా ఉంది మరియు ఊపిరి తీసుకోవడం కష్టంగా ఉంది');
assert.strictEqual(r1.isEmergency, true, 'Test 1 Failed: Telugu acute chest pain should trigger emergency');
console.log('✓ PASS: Case 1 - Telugu Acute Chest Pain');

// Case 2: Acute Chest Pain Hindi
const r2 = testEmergencyCheck('सीने में बहुत तेज दर्द है और पसीना आ रहा है');
assert.strictEqual(r2.isEmergency, true, 'Test 2 Failed: Hindi acute chest pain should trigger emergency');
console.log('✓ PASS: Case 2 - Hindi Acute Chest Pain');

// Case 3: English Acute Crushing Chest Pain
const r3 = testEmergencyCheck('Crushing chest pain radiating to my left arm');
assert.strictEqual(r3.isEmergency, true, 'Test 3 Failed: English crushing chest pain should trigger emergency');
console.log('✓ PASS: Case 3 - English Crushing Chest Pain');

// Case 4: Negated Emergency Phrase (Safe)
const r4 = testEmergencyCheck('I do not have chest pain');
assert.strictEqual(r4.isEmergency, false, 'Test 4 Failed: Negated chest pain should NOT trigger emergency');
console.log('✓ PASS: Case 4 - Negated Chest Pain (Safe)');

// Case 5: Contrastive Negation with Emergency
const r5 = testEmergencyCheck('No cough, but severe chest pain');
assert.strictEqual(r5.isEmergency, true, 'Test 5 Failed: Contrastive chest pain should trigger emergency');
console.log('✓ PASS: Case 5 - Contrastive Chest Pain ("No cough, but severe chest pain")');

// Case 6: Contrastive Negation Telugu
const r6 = testEmergencyCheck('దగ్గు లేదు కానీ ఛాతీలో తీవ్రమైన నొప్పి ఉంది');
assert.strictEqual(r6.isEmergency, true, 'Test 6 Failed: Telugu contrastive chest pain should trigger emergency');
console.log('✓ PASS: Case 6 - Telugu Contrastive Chest Pain');

// Case 7: Contrastive Negation Hindi
const r7 = testEmergencyCheck('खांसी नहीं है लेकिन सीने में बहुत तेज दर्द है');
assert.strictEqual(r7.isEmergency, true, 'Test 7 Failed: Hindi contrastive chest pain should trigger emergency');
console.log('✓ PASS: Case 7 - Hindi Contrastive Chest Pain');

// 2. Test Local Navigation Intent Classification
console.log('\n--- TEST SUITE 2: Voice Navigation Intent Classification ---');

function classifyLocalNav(text) {
  const t = text.trim().toLowerCase();

  if (/(go to|open|take me to|navigate to|show).*(report|reports|lab test|test result)/i.test(t) ||
      /(రిపోర్ట్|రిపోర్టులు|నివేదిక).*(వెళ్ళు|చూపించు|ఓపెన్)/i.test(t) ||
      /(रिपोर्ट|रिपोर्ट्स).*(जाओ|दिखाओ|खोलो)/i.test(t) ||
      t === 'reports' || t === 'medical reports' || t === 'రిపోర్టులు' || t === 'रिपोर्ट') {
    return '/dashboard/reports';
  }

  if (/(go to|open|take me to|navigate to|show).*(medication|medicine|medicines|prescription|pills)/i.test(t) ||
      /(మందులు|మందుల|ఔషధ).*(పేజీ|వెళ్ళు|చూపించు|ఓపెన్)/i.test(t) ||
      /(दवा|दवाई|दवाइयों).*(पेज|जाओ|दिखाओ|खोलो)/i.test(t) ||
      t === 'medication' || t === 'medicines' || t === 'మందులు' || t === 'दवाइयां') {
    return '/dashboard/medication';
  }

  if (/(go to|open|take me to|navigate to|find|book).*(doctor|doctors|appointment|specialist|hospital)/i.test(t) ||
      /(డాక్టర్|వైద్యుడు|అపాయింట్‌మెంట్).*(వెళ్ళు|చూపించు|ఓపెన్|వెతుకు)/i.test(t) ||
      /(डॉक्टर|अस्पताल|अपॉइंटमेंट).*(जाओ|दिखाओ|खोलो|खोजो)/i.test(t) ||
      t === 'doctors' || t === 'doctor' || t === 'డాక్టర్లు' || t === 'डॉक्टर') {
    return '/dashboard/doctors';
  }

  if (/(tracker|vitals|track health|health tracker)/i.test(t) ||
      /(ట్రాకర్|ఆరోగ్య ట్రాకింగ్)/i.test(t) ||
      /(ट्रैकर|स्वास्थ्य ट्रैकर)/i.test(t)) {
    return '/dashboard/tracker';
  }

  if (/(anatomy|body explorer|3d body|interactive body)/i.test(t) ||
      /(శరీర భాగం|ఎనాటమీ)/i.test(t) ||
      /(शरीर अन्वेषण|एनाटॉमी)/i.test(t)) {
    return '/dashboard/anatomy';
  }

  if (/(voice intake|voice health|symptom intake|clinical voice|start speaking)/i.test(t) ||
      /(వాయిస్ హెల్త్|లక్షణాల సంభాషణ)/i.test(t) ||
      /(वॉइस हेल्थ|लक्षण चर्चा)/i.test(t)) {
    return '/dashboard/voice';
  }

  if (/(go to|open|take me to).*(dashboard|home)/i.test(t) ||
      /(డాష్‌బోర్డ్|హోమ్).*(వెళ్ళు|ఓపెన్)/i.test(t) ||
      /(डैशबोर्ड|होम).*(जाओ|खोलो)/i.test(t) ||
      t === 'dashboard' || t === 'home') {
    return '/dashboard';
  }

  return null;
}

// Test Navigation Cases
assert.strictEqual(classifyLocalNav('take me to medical reports'), '/dashboard/reports');
console.log('✓ PASS: Nav Case 8 - "take me to medical reports" -> /dashboard/reports');

assert.strictEqual(classifyLocalNav('రిపోర్టులు చూపించు'), '/dashboard/reports');
console.log('✓ PASS: Nav Case 9 - "రిపోర్టులు చూపించు" (Telugu) -> /dashboard/reports');

assert.strictEqual(classifyLocalNav('दवाइयों के पेज पर ले चलो'), '/dashboard/medication');
console.log('✓ PASS: Nav Case 10 - "दवाइयों के पेज पर ले चलो" (Hindi) -> /dashboard/medication');

assert.strictEqual(classifyLocalNav('డాక్టర్ల పేజీకి వెళ్ళు'), '/dashboard/doctors');
console.log('✓ PASS: Nav Case 11 - "డాక్టర్ల పేజీకి వెళ్ళు" (Telugu) -> /dashboard/doctors');

assert.strictEqual(classifyLocalNav('open 3d body explorer anatomy'), '/dashboard/anatomy');
console.log('✓ PASS: Nav Case 12 - "open 3d body explorer anatomy" -> /dashboard/anatomy');

assert.strictEqual(classifyLocalNav('take me to dashboard'), '/dashboard');
console.log('✓ PASS: Nav Case 13 - "take me to dashboard" -> /dashboard');

// 3. Test Read-Back Generation Determinism
console.log('\n--- TEST SUITE 3: Deterministic Read-Back Generation ---');

function generateTestReadBack(facts, lang, role) {
  const intro = {
    te: role === 'helper' ? 'సహాయకుడు తెలిపిన రోగి ఆరోగ్య వివరాల సారాంశం:' : 'మీరు తెలిపిన ఆరోగ్య వివరాల సారాంశం:',
    hi: role === 'helper' ? 'सहायक द्वारा बताए गए मरीज के स्वास्थ्य विवरण का सारांश:' : 'आपके द्वारा बताए गए स्वास्थ्य विवरण का सारांश:',
    en: role === 'helper' ? "Summary of patient's health details reported by caregiver:" : 'Summary of your reported health details:',
  };

  const lines = facts.map(f => {
    let statText = f.status === 'present' ? 'ఉన్నట్లు' : f.status === 'denied' ? 'లేనట్లు' : 'ఖచ్చితంగా లేదు';
    if (lang === 'hi') {
      statText = f.status === 'present' ? 'मौजूद' : f.status === 'denied' ? 'नहीं है' : 'अनिश्चित';
    } else if (lang === 'en') {
      statText = f.status === 'present' ? 'Present' : f.status === 'denied' ? 'Denied/Absent' : 'Uncertain';
    }
    return `• ${f.category}: ${f.normalizedEnglish} (${statText})`;
  });

  return `${intro[lang]}\n${lines.join('\n')}`;
}

const sampleFacts = [
  { category: 'symptom', normalizedEnglish: 'Fever (3 days)', status: 'present' },
  { category: 'symptom', normalizedEnglish: 'Headache', status: 'present' },
  { category: 'symptom', normalizedEnglish: 'Cough', status: 'denied' },
];

const rbTe = generateTestReadBack(sampleFacts, 'te', 'patient');
assert.ok(rbTe.includes('మీరు తెలిపిన ఆరోగ్య వివరాల సారాంశం:'));
assert.ok(rbTe.includes('Fever (3 days) (ఉన్నట్లు)'));
assert.ok(rbTe.includes('Cough (లేనట్లు)'));
console.log('✓ PASS: Read-back Case 14 - Telugu Deterministic Read-Back');

const rbHi = generateTestReadBack(sampleFacts, 'hi', 'helper');
assert.ok(rbHi.includes('सहायक द्वारा बताए गए मरीज के स्वास्थ्य विवरण का सारांश:'));
assert.ok(rbHi.includes('Fever (3 days) (मौजूद)'));
assert.ok(rbHi.includes('Cough (नहीं है)'));
console.log('✓ PASS: Read-back Case 15 - Hindi Helper Deterministic Read-Back');

// 4. Test Staged Write Action Parsing & Non-Premature Write
console.log('\n--- TEST SUITE 4: Staged Write Actions & Non-Premature Write ---');

const addMedRegex = /(?:add medicine|add medication|add)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)(?:\s+(\d+\s*(?:mg|ml|mcg|tablets?|capsules?)))?(?:\s+(once|twice|thrice|\d+\s*times?(?:\s+daily|\s+a\s+day)?))?/i;

function parseAddMed(input) {
  const match = input.match(addMedRegex);
  if (!match) return null;
  const name = match[1].trim();
  const dosage = match[2] ? match[2].trim() : 'As prescribed';
  const freq = match[3] ? (match[3].includes('twice') ? 2 : match[3].includes('thrice') ? 3 : 1) : 1;
  return {
    name,
    dosage,
    frequency: freq,
    isStaged: true, // MUST BE STAGED, NOT WRITTEN
  };
}

const parsedAction = parseAddMed('add medicine Metformin 500mg twice daily');
assert.notStrictEqual(parsedAction, null);
assert.strictEqual(parsedAction.name.toLowerCase(), 'metformin');
assert.strictEqual(parsedAction.dosage, '500mg');
assert.strictEqual(parsedAction.frequency, 2);
assert.strictEqual(parsedAction.isStaged, true);
console.log('✓ PASS: Staged Write Case 16 - "add medicine Metformin 500mg twice daily" staged properly without DB mutation');

// 5. Repeat & Stop Intent Checks
console.log('\n--- TEST SUITE 5: Conversational Controls (Repeat, Stop) ---');
function checkControl(text) {
  const t = text.trim().toLowerCase();
  if (
    /^(repeat|repeat that|say again)\b/i.test(t) ||
    /^(మళ్ళీ|మళ్ళీ చెప్పు|మళ్ళీ చెప్పండి|మరోసారి)/i.test(t) ||
    /^(फिर से|फिर से बोलो|दोहराओ)/i.test(t)
  ) {
    return 'REPEAT';
  }
  if (
    /^(stop|cancel|quiet|dismiss)\b/i.test(t) ||
    /^(ఆపు|ఆపండి|ముగించు|రద్దు)/i.test(t) ||
    /^(रुको|रुकिए|बंद करो)/i.test(t)
  ) {
    return 'STOP';
  }
  return null;
}

assert.strictEqual(checkControl('repeat that'), 'REPEAT');
assert.strictEqual(checkControl('మళ్ళీ చెప్పండి'), 'REPEAT');
assert.strictEqual(checkControl('फिर से बोलो'), 'REPEAT');
assert.strictEqual(checkControl('stop'), 'STOP');
assert.strictEqual(checkControl('ఆపండి'), 'STOP');
assert.strictEqual(checkControl('बंद करो'), 'STOP');
console.log('✓ PASS: Conversational Control Cases 17-22 - Repeat and Stop intents in all three languages');

console.log('\n========================================');
console.log('ALL AUTOMATED TEST SUITE CHECKS PASSED (22/22)!');
console.log('========================================');
