import type { EmergencyCheckResult } from '../types/clinicalVoice';

interface RedFlagRule {
  category: 'cardiac' | 'respiratory' | 'neurological' | 'bleeding_unconscious';
  pattern: RegExp;
  label: string;
}

const RED_FLAG_RULES: RedFlagRule[] = [
  // 1. CARDIAC / CHEST PAIN
  {
    category: 'cardiac',
    pattern: /(\b(chest\s+(?:(?:severe|crushing|acute|sharp|intense|radiating)\s+)?(?:pain|pressure|tightness|heaviness)|heart\s+attack|left\s+arm\s+pain|radiating\s+pain|gunde\s*noppi|chathi\s*(?:lo\s*)?noppi|gundepotu|seene\s*me\s*(?:bahut\s*)?(?:tez\s*)?dard|chhati\s*me\s*dard|dil\s*ka\s*daura)\b|గుండె\s*(?:తీవ్రమైన\s*)?నొప్పి|ఛాతీ(?:లో)?\s*(?:తీవ్రమైన\s*|విపరీతమైన\s*|భరించలేని\s*)?నొప్పి|గుండెల్లో\s*(?:తీవ్రమైన\s*)?మంట|గుండెపోటు|सीने\s*में\s*(?:बहुत\s*)?(?:तेज\s*|तीव्र\s*|गंभीर\s*|असहनीय\s*)?दर्द|छाती\s*में\s*(?:बहुत\s*)?(?:तेज\s*)?दर्द|दिल\s*का\s*दौरा|सीने\s*में\s*दबाव)/i,
    label: 'Chest Pain / Cardiac Alert',
  },
  // 2. RESPIRATORY DISTRESS
  {
    category: 'respiratory',
    pattern: /(\b(can'?t\s+breathe|cannot\s+breathe|unable\s+to\s+breathe|shortness\s+of\s+breath|gasping\s+for\s+air|severe\s+breathlessness|asthma\s+attack|suffocation|oopiri\s*aadatledu|oopiri\s*andatledu|swasa\s*kashtam|shwasa\s*kashtam|saans\s*nahi\s*aa\s*rahi|saans\s*lene\s*me\s*dikkat|dam\s*ghut\s*raha)\b|ఊపిరి\s*ఆడట్లేదు|ఊపిరి\s*అందట్లేదు|శ్వాస\s*తీసుకోవడం\s*కష్టం|శ్వాస\s*ఆడట్లేదు|దమ్ము\s*వస్తోంది|సాँस\s*नहीं\s*आ\s*रही|सांस\s*नहीं\s*आ\s*रही|साँस\s*लेने\s*में\s*दिक्कत|दम\s*घुट\s*रहा|साँस\s*फूल\s*रही)/i,
    label: 'Respiratory Distress Alert',
  },
  // 3. STROKE / NEUROLOGICAL
  {
    category: 'neurological',
    pattern: /(\b(stroke|face\s+drooping|arm\s+weakness|slurred\s+speech|sudden\s+paralysis|loss\s+of\s+speech|pakshavatham|muthi\s*vankara|mata\s*muddaga|lakwa|falij|muh\s*tedha)\b|పక్షవాతం|మూతి\s*వంకర|మాట\s*ముద్దగా|కాలు\s*చెయ్యి\s*పడిపోయింది|लकवा|फालिज|मुँह\s*टेढ़ा|आधा\s*शरीर\s*सुन्न|आवाज़\s*लड़खड़ा)/i,
    label: 'Stroke / Neurological Alert',
  },
  // 4. MASSIVE BLEEDING / UNCONSCIOUSNESS
  {
    category: 'bleeding_unconscious',
    pattern: /(\b(unconscious|passed\s+out|heavy\s+bleeding|coughing\s+blood|vomiting\s+blood|fainted|unresponsive|spruha\s*thappipoyindi|raktham\s*karuthondi|raktham\s*vanthi|beheosh|khoon\s*beh\s*raha|khoon\s*ki\s*ulti)\b|స్పృహ\s*తప్పిపోయింది|రక్తం\s*కారుతోంది|రక్తం\s*వాంతి|बेहोश|खून\s*बह\s*रहा|खून\s*की\s*उल्टी)/i,
    label: 'Severe Bleeding / Unconscious Alert',
  },
];

// Unicode-aware contrastive conjunction divider
const CONTRASTIVE_CONJUNCTION_PATTERN = /(?:[\s,;.!?-]+|^)(?:but|however|yet|though|although|కానీ|గానీ|గాని|కాని|అయితే|kaani|kani|gaani|gani|ayithe|लेकिन|मगर|परंतु|किंतु|पर|lekin|magar|parantu|kintu)(?:[\s,;.!?-]+|$)/i;

// Negation cues across languages (Unicode safe)
const NEGATION_PATTERNS = [
  // English
  /\b(no|not|don'?t\s+have|does\s*not\s+have|denies|denied|without|never|no\s+sign\s+of|negative\s+for)\b/i,
  // Telugu native & romanized
  /(లేదు|రావట్లేదు|అందట్లేదు|కనిపించట్లేదు|ఎక్కడా\s*లేదు|ఏమీ\s*లేదు|బాధ\s*లేదు|నొప్పి\s*లేదు|రావడం\s*లేదు|ledu|ravatledu|andatledu|emi\s*ledu|noppi\s*ledu)/i,
  // Hindi native & romanized
  /(नहीं\s*है|नहीं|दर्द\s*नहीं|तकलीफ\s*नहीं|शिकायत\s*नहीं|कोई\s*नहीं|nahi\s*hai|nahi|dard\s*nahi|takleef\s*nahi|kuch\s*nahi)/i,
];

function isSegmentNegated(segment: string): boolean {
  for (const negPattern of NEGATION_PATTERNS) {
    if (negPattern.test(segment)) {
      return true;
    }
  }
  return false;
}

/**
 * Synchronous local check for severe emergency health red-flags.
 * Runs instantly in 0ms before network calls to Gemini.
 */
export function checkUrgentSymptomsLocally(text: string): EmergencyCheckResult {
  if (!text || text.trim() === '') {
    return {
      isUrgent: false,
      emergencyNumbers: ['108', '112'],
    };
  }

  // Split text into independent clauses by punctuation or contrastive conjunctions
  // e.g. "No chest pain, but I can't breathe" -> ["No chest pain", "I can't breathe"]
  const rawSegments = text
    .split(/[.;!?\n]+/)
    .flatMap(seg => seg.split(CONTRASTIVE_CONJUNCTION_PATTERN));

  for (const rawSeg of rawSegments) {
    const segment = rawSeg.trim();
    if (!segment) continue;

    for (const rule of RED_FLAG_RULES) {
      const match = segment.match(rule.pattern);
      if (match) {
        const matchedText = match[0];
        const hasNegation = isSegmentNegated(segment);

        // Check if the matched phrase is inherently expressing distress (e.g. "can't breathe", "ఊపిరి ఆడట్లేదు", "साँस नहीं आ रही")
        const isInherentlyNegativeRedFlag = /(can'?t|cannot|unable|ఆడట్లేదు|అందట్లేదు|नहीं|aadatledu|andatledu)/i.test(matchedText);

        if (hasNegation && !isInherentlyNegativeRedFlag) {
          // e.g. "No chest pain", "గుండె నొప్పి లేదు", "सीने में दर्द नहीं है"
          // Clear negation of a positive symptom -> suppressed
          continue;
        }

        if (hasNegation && isInherentlyNegativeRedFlag) {
          // Check if there is an EXTRA external negation (e.g. "it's not that I cannot breathe")
          const cleanWithoutMatch = segment.replace(matchedText, '').trim();
          if (isSegmentNegated(cleanWithoutMatch)) {
            continue;
          }
        }

        // Unsuppressed emergency symptom detected -> Alert immediately!
        return {
          isUrgent: true,
          matchedTrigger: matchedText,
          matchedSymptom: rule.label,
          emergencyNumbers: ['108', '112'],
        };
      }
    }
  }

  return {
    isUrgent: false,
    emergencyNumbers: ['108', '112'],
  };
}

export function checkEmergency(text: string) {
  const res = checkUrgentSymptomsLocally(text);
  return {
    isEmergency: res.isUrgent,
    ...res,
  };
}
