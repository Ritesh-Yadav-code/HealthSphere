import type { ClinicalFact } from '../types/clinicalVoice';
import type { LanguageCode } from '../constants/voiceContent';

export interface ReadBackSummary {
  formattedText: string;
  speechText: string; // clean text for TTS
  symptomsCount: number;
  medicationsCount: number;
  deniedCount: number;
}

export function generateDeterministicReadBack(
  facts: ClinicalFact[],
  language: LanguageCode,
  role: 'patient' | 'helper' = 'patient'
): ReadBackSummary {
  const presentSymptoms = facts.filter(f => f.category === 'symptom' && f.status === 'present');
  const deniedSymptoms = facts.filter(f => f.status === 'denied');
  const medications = facts.filter(f => f.category === 'medication');

  if (language === 'te') {
    const lines: string[] = [];
    const roleIntro = role === 'helper' 
      ? 'రోగి తరపున మీరు నమోదు చేసిన ఆరోగ్య వివరాలు:'
      : 'మీరు నమోదు చేసిన ఆరోగ్య వివరాలు:';
    lines.push(roleIntro);

    if (presentSymptoms.length > 0) {
      const items = presentSymptoms
        .map(s => s.patientWording + (s.detail ? ` (${s.detail})` : ''))
        .join(', ');
      lines.push(`• గుర్తించిన లక్షణాలు: ${items}`);
    } else {
      lines.push('• ప్రత్యేక లక్షణాలు ఏవీ నమోదు కాలేదు.');
    }

    if (deniedSymptoms.length > 0) {
      const items = deniedSymptoms.map(d => d.patientWording).join(', ');
      lines.push(`• లేవని ధృవీకరించినవి: ${items}`);
    }

    if (medications.length > 0) {
      const items = medications
        .map(m => m.patientWording + (m.detail ? ` (${m.detail})` : ''))
        .join(', ');
      lines.push(`• మందులు: ${items}`);
    }

    lines.push('దయచేసి పై సమాచారం సరైనదో కాదో సరిచూసుకోండి.');

    const speechText = lines.join(' ').replace(/• /g, '');

    return {
      formattedText: lines.join('\n'),
      speechText,
      symptomsCount: presentSymptoms.length,
      medicationsCount: medications.length,
      deniedCount: deniedSymptoms.length,
    };
  }

  if (language === 'hi') {
    const lines: string[] = [];
    const roleIntro = role === 'helper'
      ? 'मरीज़ की ओर से दर्ज किया गया स्वास्थ्य विवरण:'
      : 'आपके द्वारा दर्ज किया गया स्वास्थ्य विवरण:';
    lines.push(roleIntro);

    if (presentSymptoms.length > 0) {
      const items = presentSymptoms
        .map(s => s.patientWording + (s.detail ? ` (${s.detail})` : ''))
        .join(', ');
      lines.push(`• पहचाने गए लक्षण: ${items}`);
    } else {
      lines.push('• कोई विशेष लक्षण दर्ज नहीं हुआ।');
    }

    if (deniedSymptoms.length > 0) {
      const items = deniedSymptoms.map(d => d.patientWording).join(', ');
      lines.push(`• जो लक्षण नहीं हैं: ${items}`);
    }

    if (medications.length > 0) {
      const items = medications
        .map(m => m.patientWording + (m.detail ? ` (${m.detail})` : ''))
        .join(', ');
      lines.push(`• दवाइयाँ: ${items}`);
    }

    lines.push('कृपया पुष्टि करें कि क्या यह जानकारी सही है।');

    const speechText = lines.join(' ').replace(/• /g, '');

    return {
      formattedText: lines.join('\n'),
      speechText,
      symptomsCount: presentSymptoms.length,
      medicationsCount: medications.length,
      deniedCount: deniedSymptoms.length,
    };
  }

  // English
  const lines: string[] = [];
  const roleIntro = role === 'helper'
    ? 'Health summary reported on behalf of the patient:'
    : 'Summary of your reported health details:';
  lines.push(roleIntro);

  if (presentSymptoms.length > 0) {
    const items = presentSymptoms
      .map(s => s.patientWording + (s.detail ? ` (${s.detail})` : ''))
      .join(', ');
    lines.push(`• Reported symptoms: ${items}`);
  } else {
    lines.push('• No active symptoms recorded.');
  }

  if (deniedSymptoms.length > 0) {
    const items = deniedSymptoms.map(d => d.patientWording).join(', ');
    lines.push(`• Denied symptoms: ${items}`);
  }

  if (medications.length > 0) {
    const items = medications
      .map(m => m.patientWording + (m.detail ? ` (${m.detail})` : ''))
      .join(', ');
    lines.push(`• Medications: ${items}`);
  }

  lines.push('Please review and confirm these details.');

  const speechText = lines.join(' ').replace(/• /g, '');

  return {
    formattedText: lines.join('\n'),
    speechText,
    symptomsCount: presentSymptoms.length,
    medicationsCount: medications.length,
    deniedCount: deniedSymptoms.length,
  };
}
