import { useState, useRef, useEffect } from 'react';
import {
  Send,
  Bot,
  User,
  Sparkles,
  Image as ImageIcon,
  Paperclip,
  Mic,
  CheckCircle,
  Calendar,
  Pill,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useVoiceSession, type ChatMessage } from '../../context/VoiceSessionContext';
import { useAuth } from '../../hooks/useAuth';
import { supabase } from '../../lib/supabase';
import ReactMarkdown from 'react-markdown';

export default function AiAssistant() {
  const { user } = useAuth();
  const {
    messages,
    setMessages,
    processMessage,
    stagedAction,
    confirmStagedAction,
    cancelStagedAction,
    language,
    mode,
    voiceState,
    isListening,
    startVoiceCapture,
    stopVoiceCapture,
    interruptSpeaking,
  } = useVoiceSession();

  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Initial welcome greeting when history is empty
  const initialGreeting: ChatMessage = {
    id: 'initial-greeting',
    sender: 'agent',
    text:
      language === 'te'
        ? 'నమస్కారం! నేను మీ హెల్త్‌స్పియర్ AI సహాయకుడిని. మీకు ఎలా సహాయపడగలను? మీరు తెలుగు, హిందీ లేదా ఆంగ్లంలో అడగవచ్చు.'
        : language === 'hi'
        ? 'नमस्ते! मैं आपका हेल्थस्फ़ेयर AI सहायक हूँ। आज मैं आपकी कैसे मदद कर सकता हूँ? आप हिंदी, तेलुगु या अंग्रेजी में पूछ सकते हैं।'
        : "Hi! I'm your HealthSphere AI. How can I help you today? You can ask medical questions, review prescriptions, or book appointments in English, Hindi, or Telugu.",
    time: Date.now(),
  };

  const displayMessages = messages.length > 0 ? messages : [initialGreeting];

  useEffect(() => {
    const fetchHistory = async () => {
      if (!user || messages.length > 0) return;
      try {
        const { data, error } = await supabase
          .from('ai_chat_history')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: true });

        if (error) {
          console.error('Error fetching chat history:', error);
          return;
        }

        if (data && data.length > 0) {
          const historyMsgs: ChatMessage[] = [];
          data.forEach((row: any) => {
            historyMsgs.push({
              id: `${row.id}_user`,
              text: row.user_message,
              sender: 'user',
              time: new Date(row.created_at).getTime(),
              source: 'text',
            });
            historyMsgs.push({
              id: `${row.id}_ai`,
              text: row.ai_response,
              sender: 'agent',
              time: new Date(row.created_at).getTime(),
            });
          });
          setMessages(historyMsgs);
        }
      } catch (err) {
        console.error('Failed to load chat history:', err);
      }
    };
    fetchHistory();
  }, [user, messages.length, setMessages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [displayMessages, isTyping, stagedAction]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isTyping) return;

    const userText = input.trim();
    setInput('');
    setIsTyping(true);

    try {
      await processMessage(userText, 'text');
    } catch (error) {
      console.error('AI Error:', error);
    } finally {
      setIsTyping(false);
    }
  };

  const handleVoiceToggle = async () => {
    if (mode === 'manual') return;
    if (voiceState === 'listening') {
      await stopVoiceCapture();
    } else if (voiceState === 'speaking') {
      interruptSpeaking();
    } else {
      await startVoiceCapture();
    }
  };

  const handleConfirmAction = async () => {
    setIsConfirming(true);
    setConfirmStatus(null);
    const res = await confirmStagedAction();
    setIsConfirming(false);
    setConfirmStatus(res.message);
    setTimeout(() => setConfirmStatus(null), 4000);
  };

  const quickQuestionsByLang: Record<string, string[]> = {
    en: [
      "What's my sleep quality?",
      "Lower blood pressure diet",
      "Explain my blood test",
      "Book an appointment",
      "Add medication",
    ],
    te: [
      "రక్తపోటు నియంత్రణ ఆహారం",
      "డాక్టర్ అపాయింట్‌మెంట్ బుక్ చేయండి",
      "మందులు జోడించండి",
      "నా ప్రిస్క్రిప్షన్లు వివరించండి",
    ],
    hi: [
      "रक्तचाप कम करने का आहार",
      "डॉक्टर अपॉइंटमेंट बुक करें",
      "दवा जोड़ें",
      "मेरे स्वास्थ्य रिकॉर्ड दिखाएं",
    ],
  };

  const quickQuestions = quickQuestionsByLang[language] || quickQuestionsByLang.en;

  return (
    <div className="max-w-4xl mx-auto h-[calc(100vh-8rem)] flex flex-col">
      {/* Header */}
      <div className="flex items-center space-x-3 mb-6 flex-shrink-0">
        <div className="w-12 h-12 bg-primary text-white rounded-2xl flex items-center justify-center shadow-lg shadow-primary/30">
          <Sparkles className="w-6 h-6" />
        </div>
        <div>
          <h1 className="text-2xl font-poppins font-bold text-slate-900">HealthSphere AI</h1>
          <p className="text-gray-500 text-sm">
            {language === 'te'
              ? 'మీ వ్యక్తిగత వైద్య సహాయకుడు (వాయిస్ & టెక్స్ట్)'
              : language === 'hi'
              ? 'आपका व्यक्तिगत स्वास्थ्य साथी (ध्वनि और टेक्स्ट)'
              : 'Your personal medical companion (Voice & Text)'}
          </p>
        </div>
      </div>

      <div className="glass-card rounded-3xl flex-1 flex flex-col overflow-hidden relative">
        {/* Messages Stream */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <AnimatePresence initial={false}>
            {displayMessages.map((msg) => {
              const isUser = msg.sender === 'user';
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex items-start space-x-4 ${isUser ? 'flex-row-reverse space-x-reverse' : ''}`}
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm ${
                      !isUser
                        ? msg.isEmergency
                          ? 'bg-red-100 text-red-600'
                          : 'bg-gradient-to-br from-blue-100 to-blue-50 text-primary'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {!isUser ? <Bot className="w-5 h-5" /> : <User className="w-5 h-5" />}
                  </div>

                  <div
                    className={`max-w-[80%] rounded-2xl p-4 shadow-sm ${
                      !isUser
                        ? msg.isEmergency
                          ? 'bg-red-50 border border-red-200 text-red-900'
                          : 'bg-white border border-gray-100 text-slate-700'
                        : 'bg-primary text-white'
                    }`}
                  >
                    {!isUser ? (
                      <div className="prose prose-sm max-w-none prose-p:leading-relaxed prose-headings:font-bold prose-a:text-blue-600">
                        <ReactMarkdown>{msg.text}</ReactMarkdown>
                      </div>
                    ) : (
                      <p className="leading-relaxed">{msg.text}</p>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Staged Action Confirmation Card */}
          {stagedAction && (
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              className="p-5 bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 rounded-3xl space-y-3 shadow-md"
            >
              <div className="flex items-center space-x-2 text-amber-900 font-bold">
                {stagedAction.type === 'BOOK_APPOINTMENT' ? (
                  <Calendar className="w-5 h-5 text-amber-600" />
                ) : (
                  <Pill className="w-5 h-5 text-amber-600" />
                )}
                <span className="text-sm">
                  {language === 'te'
                    ? 'చర్య నిర్ధారణ అవసరం (Confirmation Required)'
                    : language === 'hi'
                    ? 'कार्रवाई की पुष्टि आवश्यक है (Confirmation Required)'
                    : 'Confirmation Required'}
                </span>
              </div>

              <p className="text-slate-800 text-sm leading-relaxed font-medium">
                {(stagedAction.readBack as Record<string, string>)[language] || stagedAction.readBack.en}
              </p>

              {confirmStatus && (
                <div className="p-3 bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-2xl text-xs font-semibold flex items-center">
                  <CheckCircle className="w-4 h-4 mr-1.5 text-emerald-600 flex-shrink-0" />
                  {confirmStatus}
                </div>
              )}

              <div className="flex items-center space-x-3 pt-1">
                <button
                  onClick={handleConfirmAction}
                  disabled={isConfirming}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors shadow-sm disabled:opacity-50 flex items-center"
                >
                  <CheckCircle className="w-4 h-4 mr-1.5" />
                  {isConfirming
                    ? 'Saving...'
                    : language === 'te'
                    ? 'నిర్ధారించండి (Confirm & Save)'
                    : language === 'hi'
                    ? 'पुष्टि करें (Confirm & Save)'
                    : 'Confirm & Save'}
                </button>
                <button
                  onClick={cancelStagedAction}
                  disabled={isConfirming}
                  className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold text-xs rounded-xl transition-colors disabled:opacity-50"
                >
                  {language === 'te' ? 'రద్దు (Cancel)' : language === 'hi' ? 'रद्द (Cancel)' : 'Cancel'}
                </button>
              </div>
            </motion.div>
          )}

          {isTyping && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-start space-x-4"
            >
              <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm bg-gradient-to-br from-blue-100 to-blue-50 text-primary">
                <Bot className="w-5 h-5" />
              </div>
              <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm flex items-center space-x-2">
                <span className="text-sm text-slate-500 italic mr-2">HealthSphere AI is thinking...</span>
                <motion.div
                  className="w-2 h-2 bg-gray-400 rounded-full"
                  animate={{ y: [0, -5, 0] }}
                  transition={{ repeat: Infinity, duration: 0.6 }}
                />
                <motion.div
                  className="w-2 h-2 bg-gray-400 rounded-full"
                  animate={{ y: [0, -5, 0] }}
                  transition={{ repeat: Infinity, duration: 0.6, delay: 0.2 }}
                />
                <motion.div
                  className="w-2 h-2 bg-gray-400 rounded-full"
                  animate={{ y: [0, -5, 0] }}
                  transition={{ repeat: Infinity, duration: 0.6, delay: 0.4 }}
                />
              </div>
            </motion.div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Bottom Input Area */}
        <div className="p-4 bg-white border-t border-gray-100">
          <div className="flex space-x-2 mb-4 overflow-x-auto pb-2 scrollbar-hide">
            {quickQuestions.map((q, i) => (
              <button
                key={i}
                onClick={() => {
                  setInput(q);
                }}
                className="whitespace-nowrap px-4 py-2 bg-blue-50 text-primary hover:bg-blue-100 rounded-full text-sm font-medium transition-colors border border-blue-100"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex items-center space-x-2 bg-gray-50 p-2 rounded-2xl border border-gray-200 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary transition-all"
          >
            <button
              type="button"
              className="p-2 text-gray-400 hover:text-primary transition-colors"
              title="Attach document"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            <button
              type="button"
              className="p-2 text-gray-400 hover:text-primary transition-colors"
              title="Attach image"
            >
              <ImageIcon className="w-5 h-5" />
            </button>

            {mode !== 'manual' && (
              <button
                type="button"
                onClick={handleVoiceToggle}
                className={`p-2.5 rounded-xl transition-all ${
                  isListening
                    ? 'bg-rose-500 text-white animate-pulse'
                    : 'text-gray-400 hover:text-primary hover:bg-gray-100'
                }`}
                title={isListening ? 'Stop listening' : 'Start speaking'}
              >
                <Mic className="w-5 h-5" />
              </button>
            )}

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === 'te'
                  ? 'మీ ఆరోగ్య సమస్య లేదా ప్రశ్నను టైప్ చేయండి...'
                  : language === 'hi'
                  ? 'अपनी स्वास्थ्य समस्या या प्रश्न लिखें...'
                  : 'Ask anything about your health, appointments, medications...'
              }
              className="flex-1 bg-transparent border-none focus:outline-none text-slate-700 px-2"
            />
            <button
              type="submit"
              disabled={!input.trim() || isTyping}
              className="p-3 bg-primary text-white rounded-xl hover:bg-blue-700 transition-colors shadow-md shadow-primary/20 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
