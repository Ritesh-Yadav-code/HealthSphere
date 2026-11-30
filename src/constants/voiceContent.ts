export type LanguageCode = 'te' | 'hi' | 'en';
export type RoleCode = 'patient' | 'helper';

export interface LanguageOption {
  code: LanguageCode;
  langTag: string; // BCP-47 tag for html lang attribute & speech synthesis
  nativeName: string;
  englishName: string;
  introText: string;
}

export interface VoiceText {
  langTag: string;
  nativeName: string;
  intro: string;
  question: string;
  patient: {
    title: string;
    description: string;
  };
  helper: {
    title: string;
    description: string;
    bannerNote: string;
  };
  actions: {
    continue: string;
    repeat: string;
    back: string;
    startSpeaking: string;
    stopRecording: string;
    cancelRecording: string;
    recordAgain: string;
    typeManually: string;
    switchToVoice: string;
    consentAndContinue: string;
    dismiss: string;
  };
  privacy: {
    title: string;
    notice: string;
    consentCheckbox: string;
  };
  recording: {
    prompt: string;
    listening: string;
    maxDurationHint: string;
    timeRemaining: string;
  };
  transcribing: {
    status: string;
    pleaseWait: string;
  };
  review: {
    title: string;
    subtitle: string;
    textareaPlaceholder: string;
    discardConfirm: string;
    noSpeechDetected: string;
    characterCount: string;
  };
  manual: {
    title: string;
    subtitle: string;
    textareaPlaceholder: string;
  };
  errors: {
    permissionDenied: string;
    notFound: string;
    busy: string;
    insecure: string;
    unsupported: string;
    network: string;
    languageMismatch: string;
  };
  emergency: {
    title: string;
    warning: string;
    call108: string;
    call112: string;
  };
  chat: {
    questionProgress: string;
    proceedToSummary: string;
    replyLabel: string;
    listenReply: string;
    speakingTurnPrompt: string;
    factsBadge: string;
  };
  readBack: {
    title: string;
    subtitle: string;
    factsTitle: string;
    confirmAndFinalize: string;
    editFact: string;
    deleteFact: string;
  };
  comingSoon: string;
  audioUnavailable: string;
  phase4Placeholder: {
    title: string;
    subtitle: string;
  };
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'te',
    langTag: 'te-IN',
    nativeName: 'తెలుగు',
    englishName: 'Telugu',
    introText: 'నమస్కారం. మీరు తెలుగులో మాట్లాడవచ్చు.',
  },
  {
    code: 'hi',
    langTag: 'hi-IN',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    introText: 'नमस्ते। आप हिन्दी में बात कर सकते हैं।',
  },
  {
    code: 'en',
    langTag: 'en-IN',
    nativeName: 'English',
    englishName: 'English',
    introText: 'Hello. You can speak in English.',
  },
];

export const VOICE_STRINGS: Record<LanguageCode, VoiceText> = {
  te: {
    langTag: 'te-IN',
    nativeName: 'తెలుగు',
    intro: 'నమస్కారం. మీరు తెలుగులో మాట్లాడవచ్చు.',
    question: 'ఈ రోజు ఎవరు మాట్లాడుతున్నారు?',
    patient: {
      title: 'నేనే రోగిని.',
      description: 'నా ఆరోగ్యం గురించి మాట్లాడుతున్నాను.',
    },
    helper: {
      title: 'నేను ఒకరికి సహాయం చేస్తున్నాను.',
      description: 'వేరొకరి ఆరోగ్యం గురించి మాట్లాడుతున్నాను.',
      bannerNote: 'సహాయకుడిగా మాట్లాడుతున్నారు — రోగి తరపున వారి ఆరోగ్యం గురించి మాట్లాడండి.',
    },
    actions: {
      continue: 'కొనసాగించండి',
      repeat: 'మళ్ళీ వినండి',
      back: 'వెనుకకు',
      startSpeaking: 'మాట్లాడటం ప్రారంభించండి',
      stopRecording: 'పూర్తయింది / ఆపండి',
      cancelRecording: 'రద్దు చేయండి',
      recordAgain: 'మళ్ళీ రికార్డ్ చేయండి',
      typeManually: 'టైప్ చేయడం ద్వారా చెప్పండి',
      switchToVoice: 'వాయిస్ ఉపయోగించండి',
      consentAndContinue: 'అంగీకరించి కొనసాగించండి',
      dismiss: 'సరే',
    },
    privacy: {
      title: 'గోప్యత మరియు ప్రాసెసింగ్ సమాచారం',
      notice: 'మీ వాయిస్ ఆడియో, టైప్ చేసిన సందేశాలు మరియు సంభాషణ వివరాలు సమాచార విశ్లేషణ కోసం Google Gemini కి సురక్షితంగా పంపబడతాయి. వ్యక్తిగత ఆడియో లేదా రికార్డులు మా సర్వర్లలో లేదా మీ బ్రౌజర్‌లో శాశ్వతంగా నిల్వ చేయబడవు.',
      consentCheckbox: 'నేను అర్థం చేసుకున్నాను మరియు విశ్లేషణ కోసం డేటా ప్రాసెసింగ్‌కు అంగీకరిస్తున్నాను.',
    },
    recording: {
      prompt: 'మీ ఆరోగ్య సమస్య లేదా లక్షణాల గురించి స్పష్టంగా మాట్లాడండి.',
      listening: 'వినబడుతోంది... మాట్లాడండి',
      maxDurationHint: 'గరిష్ట సమయం: 2 నిమిషాలు (120 సెకన్లు)',
      timeRemaining: 'మిగిలిన సమయం',
    },
    transcribing: {
      status: 'మీ మాటలను లిప్యంతరీకరణ చేస్తోంది...',
      pleaseWait: 'దయచేసి కొన్ని క్షణాలు వేచి ఉండండి...',
    },
    review: {
      title: 'మీ మాటలను సరిచూసుకోండి',
      subtitle: 'కింది పాఠ్యాన్ని చదవండి. ఏదైనా తప్పుగా నమోదైతే మీరు నేరుగా సవరించవచ్చు.',
      textareaPlaceholder: 'ఇక్కడ మీ మాటల పాఠ్యం కనిపిస్తుంది...',
      discardConfirm: 'మీరు చేసిన మార్పులను రద్దు చేసి మళ్ళీ రికార్డ్ చేయాలనుకుంటున్నారా?',
      noSpeechDetected: 'మాటలు గుర్తించబడలేదు. దయచేసి మళ్ళీ మాట్లాడండి లేదా కింద టైప్ చేయండి.',
      characterCount: 'అక్షరాలు',
    },
    manual: {
      title: 'మీ ఆరోగ్య వివరాలను టైప్ చేయండి',
      subtitle: 'మీ లక్షణాలు, మందులు లేదా సమస్యల గురించి ఇక్కడ రాయండి.',
      textareaPlaceholder: 'మీ ఆరోగ్య వివరాలు లేదా లక్షణాలను ఇక్కడ నమోదు చేయండి...',
    },
    errors: {
      permissionDenied: 'మైక్రోఫోన్ అనుమతి నిరాకరించబడింది. దయచేసి బ్రౌజర్ సెట్టింగ్స్‌లో మైక్రోఫోన్ అనుమతించండి.',
      notFound: 'ఈ పరికరంలో మైక్రోఫోన్ కనుగొనబడలేదు.',
      busy: 'మైక్రోఫోన్ వేరొక యాప్‌లో ఉపయోగింపబడుతోంది.',
      insecure: 'మైక్రోఫోన్ ఉపయోగించడానికి సురక్షిత కనెక్షన్ (HTTPS లేదా localhost) అవసరం.',
      unsupported: 'ఈ బ్రౌజర్‌లో ఆడియో రికార్డింగ్ అందుబాటులో లేదు.',
      network: 'లిప్యంతరీకరణ సేవతో అనుసంధానం కాలేకపోయింది. దయచేసి మళ్ళీ ప్రయత్నించండి.',
      languageMismatch: 'ఎంచుకున్న భాషలో కాకుండా వేరే భాషలో మాటలు గుర్తించబడ్డాయి. దయచేసి తెలుగులో మాట్లాడండి.',
    },
    emergency: {
      title: 'అత్యవసర ఆరోగ్య హెచ్చరిక',
      warning: 'తీవ్రమైన అత్యవసర లక్షణాలు గుర్తించబడ్డాయి. దయచేసి సాధారణ సంభాషణను ఆపి, వెంటనే వైద్య సహాయాన్ని సంప్రదించండి.',
      call108: '108 అంబులెన్స్‌కు కాల్ చేయండి',
      call112: '112 అత్యవసర నంబర్‌కు కాల్ చేయండి',
    },
    chat: {
      questionProgress: 'ప్రశ్న',
      proceedToSummary: 'పూర్తయింది — సారాంశం చూడండి',
      replyLabel: 'సహాయకుని సమాధానం:',
      listenReply: 'వినండి',
      speakingTurnPrompt: 'మీ సమాధానం చెప్పండి లేదా కింద టైప్ చేయండి:',
      factsBadge: 'నమోదైన అంశాలు',
    },
    readBack: {
      title: 'తుది సారాంశం మరియు సమీక్ష',
      subtitle: 'క్రింది వివరాలను చదివి లేదా విని ధృవీకరించండి. అవసరమైతే ఏ అంశాన్నైనా తొలగించవచ్చు.',
      factsTitle: 'గుర్తించిన ఆరోగ్య వివరాలు:',
      confirmAndFinalize: 'సమాచారం సరైనది — పూర్తి చేయండి',
      editFact: 'సవరించండి',
      deleteFact: 'తొలగించండి',
    },
    comingSoon: 'వాయిస్ రికార్డింగ్ త్వరలో వస్తుంది.',
    audioUnavailable: 'ఈ పరికరంలో ఆడియో అందుబాటులో లేదు.',
    phase4Placeholder: {
      title: 'కన్సల్టేషన్ వివరాలు విజయవంతంగా నమోదయ్యాయి',
      subtitle: 'నమోదైన ఆరోగ్య వివరాలు సమీక్షించబడ్డాయి. వైద్య రికార్డుకు సిద్ధంగా ఉన్నాయి.',
    },
  },
  hi: {
    langTag: 'hi-IN',
    nativeName: 'हिन्दी',
    intro: 'नमस्ते। आप हिन्दी में बात कर सकते हैं।',
    question: 'आज कौन बोल रहा है?',
    patient: {
      title: 'मैं मरीज़ हूँ।',
      description: 'बात मेरी अपनी सेहत की है।',
    },
    helper: {
      title: 'मैं किसी की मदद के लिए यहाँ हूँ।',
      description: 'बात किसी और की सेहत की है।',
      bannerNote: 'सहायक के रूप में बोल रहे हैं — मरीज़ की ओर से उनकी सेहत की बात कहें।',
    },
    actions: {
      continue: 'आगे बढ़ें',
      repeat: 'फिर से सुनें',
      back: 'वापस',
      startSpeaking: 'बोलना शुरू करें',
      stopRecording: 'समाप्त / रोकें',
      cancelRecording: 'रद्द करें',
      recordAgain: 'फिर से रिकॉर्ड करें',
      typeManually: 'लिखकर बताएँ',
      switchToVoice: 'आवाज़ का उपयोग करें',
      consentAndContinue: 'सहमति दें और आगे बढ़ें',
      dismiss: 'ठीक है',
    },
    privacy: {
      title: 'गोपनीयता और डेटा प्रोसेसिंग जानकारी',
      notice: 'आपकी आवाज़, लिखित संदेश और बातचीत के विवरण चिकित्सीय विश्लेषण के लिए Google Gemini पर सुरक्षित रूप से भेजे जाते हैं। आपकी रिकॉर्डिंग या स्वास्थ्य डेटा हमारे सर्वर पर स्थायी रूप से सहेजे नहीं जाते हैं।',
      consentCheckbox: 'मैं समझता/समझती हूँ और विश्लेषण हेतु डेटा प्रोसेसिंग की सहमति देता/देती हूँ।',
    },
    recording: {
      prompt: 'अपनी सेहत या लक्षणों के बारे में खुलकर बोलें।',
      listening: 'सुन रहे हैं... बोलिए',
      maxDurationHint: 'अधिकतम समय: 2 मिनट (120 सेकंड)',
      timeRemaining: 'शेष समय',
    },
    transcribing: {
      status: 'आपकी आवाज़ को टेक्स्ट में बदला जा रहा है...',
      pleaseWait: 'कृपया कुछ क्षण प्रतीक्षा करें...',
    },
    review: {
      title: 'अपनी बात की समीक्षा करें',
      subtitle: 'नीचे लिखे टेक्स्ट को पढ़ें। यदि कुछ गलत सुनाई दिया हो तो आप सीधे सुधार सकते हैं।',
      textareaPlaceholder: 'यहाँ आपकी कही गई बात दिखाई देगी...',
      discardConfirm: 'क्या आप बदलाव हटाकर फिर से रिकॉर्ड करना चाहते हैं?',
      noSpeechDetected: 'कोई आवाज़ पहचानी नहीं गई। कृपया पुनः बोलें या नीचे लिखकर बताएँ।',
      characterCount: 'अक्षर',
    },
    manual: {
      title: 'अपनी सेहत की जानकारी लिखें',
      subtitle: 'अपने लक्षण, दवाइयाँ या परेशानी यहाँ लिखें।',
      textareaPlaceholder: 'यहाँ अपने स्वास्थ्य लक्षण या विवरण लिखें...',
    },
    errors: {
      permissionDenied: 'माइक्रोफ़ोन की अनुमति अस्वीकृत की गई। कृपया ब्राउज़र सेटिंग्स में माइक्रोफ़ोन की अनुमति दें।',
      notFound: 'इस डिवाइस पर माइक्रोफ़ोन नहीं मिला।',
      busy: 'माइक्रोफ़ोन किसी अन्य ऐप द्वारा उपयोग में है।',
      insecure: 'माइक्रोफ़ोन उपयोग के लिए सुरक्षित कनेक्शन (HTTPS या localhost) आवश्यक है।',
      unsupported: 'इस ब्राउज़र में ऑडियो रिकॉर्डिंग समर्थित नहीं है।',
      network: 'ट्रांसक्रिप्शन सेवा से जुड़ने में समस्या हुई। कृपया पुनः प्रयास करें।',
      languageMismatch: 'चुनी गई भाषा से अलग भाषा की आवाज़ पहचानी गई। कृपया हिन्दी में बोलें।',
    },
    emergency: {
      title: 'आपातकालीन स्वास्थ्य चेतावनी',
      warning: 'गंभीर आपातकालीन लक्षण पहचाने गए हैं। कृपया सामान्य परामर्श रोकें और तुरंत आपातकालीन सहायता प्राप्त करें।',
      call108: '108 एम्बुलेंस को कॉल करें',
      call112: '112 आपातकालीन नंबर पर कॉल करें',
    },
    chat: {
      questionProgress: 'प्रश्न',
      proceedToSummary: 'समाप्त — सारांश देखें',
      replyLabel: 'सहायक का उत्तर:',
      listenReply: 'सुनें',
      speakingTurnPrompt: 'अपना उत्तर बोलें या नीचे लिखें:',
      factsBadge: 'दर्ज तथ्य',
    },
    readBack: {
      title: 'अंतिम सारांश और समीक्षा',
      subtitle: 'कृपया नीचे दिए गए विवरण को पढ़ें या सुनें। आवश्यक हो तो किसी तथ्य को हटा सकते हैं।',
      factsTitle: 'पहचाने गए स्वास्थ्य तथ्य:',
      confirmAndFinalize: 'जानकारी सही है — परामर्श समाप्त करें',
      editFact: 'सुधारें',
      deleteFact: 'हटाएँ',
    },
    comingSoon: 'आवाज़ रिकॉर्डिंग जल्द आ रही है।',
    audioUnavailable: 'इस डिवाइस पर ऑडियो उपलब्ध नहीं है।',
    phase4Placeholder: {
      title: 'परामर्श विवरण सफलतापूर्वक दर्ज हो गया है',
      subtitle: 'दर्ज स्वास्थ्य विवरण की पुष्टि हो चुकी है। चिकित्सीय रिकॉर्ड हेतु तैयार है।',
    },
  },
  en: {
    langTag: 'en-IN',
    nativeName: 'English',
    intro: 'Hello. You can speak in English.',
    question: 'Who is speaking today?',
    patient: {
      title: 'I am the patient.',
      description: 'I am speaking about my own health.',
    },
    helper: {
      title: 'I am helping someone.',
      description: "I am speaking about another person's health.",
      bannerNote: "Speaking as a Helper — describing symptoms on behalf of the patient.",
    },
    actions: {
      continue: 'Continue',
      repeat: 'Repeat audio',
      back: 'Back',
      startSpeaking: 'Start Speaking',
      stopRecording: 'Done / Stop',
      cancelRecording: 'Cancel',
      recordAgain: 'Record Again',
      typeManually: 'Type Notes Manually',
      switchToVoice: 'Use Voice Instead',
      consentAndContinue: 'Consent & Continue',
      dismiss: 'Dismiss',
    },
    privacy: {
      title: 'Privacy & Data Processing Disclosure',
      notice: 'Your voice audio, typed text, and conversation details are transmitted securely to Google Gemini for clinical fact extraction. Recordings and health summaries are not permanently stored on our servers or in your browser.',
      consentCheckbox: 'I understand and consent to data processing for clinical extraction.',
    },
    recording: {
      prompt: 'Speak clearly about your health symptoms, medications, or questions.',
      listening: 'Listening... Please speak now',
      maxDurationHint: 'Maximum duration: 2 minutes (120 seconds)',
      timeRemaining: 'Time remaining',
    },
    transcribing: {
      status: 'Transcribing your voice...',
      pleaseWait: 'Please wait a moment...',
    },
    review: {
      title: 'Review Your Transcript',
      subtitle: 'Review what was captured. You can edit any misheard words or dosage numbers directly below.',
      textareaPlaceholder: 'Transcribed text will appear here...',
      discardConfirm: 'Discard your current transcript and record again?',
      noSpeechDetected: 'No speech was detected. You can record again or type notes manually.',
      characterCount: 'characters',
    },
    manual: {
      title: 'Type Health Information Manually',
      subtitle: 'Enter your symptoms, medications, or questions below.',
      textareaPlaceholder: 'Type your health details or symptoms here...',
    },
    errors: {
      permissionDenied: 'Microphone access was denied. Please allow microphone permissions in your browser address bar or settings.',
      notFound: 'No microphone was detected on this device.',
      busy: 'The microphone is currently in use by another application.',
      insecure: 'Microphone access requires a secure connection (HTTPS or localhost).',
      unsupported: 'Audio recording is not supported in this browser.',
      network: 'Error connecting to the service. Please check your connection and try again.',
      languageMismatch: 'Speech detected in a different language than selected. Please speak in the chosen language.',
    },
    emergency: {
      title: 'Emergency Health Alert',
      warning: 'Severe red-flag symptoms detected. Please stop routine questions and seek emergency medical care immediately.',
      call108: 'Call 108 (Ambulance)',
      call112: 'Call 112 (Emergency Services)',
    },
    chat: {
      questionProgress: 'Question',
      proceedToSummary: 'I am finished — View Summary',
      replyLabel: 'Assistant Reply:',
      listenReply: 'Listen',
      speakingTurnPrompt: 'Speak your response or type below:',
      factsBadge: 'Facts Logged',
    },
    readBack: {
      title: 'Final Read-Back & Summary',
      subtitle: 'Review the compiled clinical details below. You can listen or remove any item.',
      factsTitle: 'Extracted Health Details:',
      confirmAndFinalize: 'Confirm Details & Complete Consultation',
      editFact: 'Edit',
      deleteFact: 'Remove',
    },
    comingSoon: 'Voice recording is coming soon.',
    audioUnavailable: 'Audio is not available on this device.',
    phase4Placeholder: {
      title: 'Consultation Successfully Recorded',
      subtitle: 'Extracted clinical facts have been confirmed and are prepared for your clinical record.',
    },
  },
};
