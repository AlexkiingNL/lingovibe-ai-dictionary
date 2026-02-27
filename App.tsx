import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Language, WordData, ViewState, UserSettings, ChatMessage } from './types';
import { lookupWord, generateWordImage, generateSpeech, generateStory, chatAboutWord, playAudioBuffer, warmUpAudioContext } from './services/geminiService';
import { 
  BookOpen, 
  Mic, 
  Send, 
  Settings, 
  Sparkles, 
  Volume2, 
  ArrowRight, 
  Save, 
  ChevronLeft, 
  Library, 
  RefreshCw,
  GraduationCap,
  X,
  Languages,
  AlertCircle,
  Loader2
} from 'lucide-react';

// --- Sub-Components ---

// 1. Language Selector (Onboarding)
const LanguageSelection = ({ 
  onComplete, 
  initialSettings 
}: { 
  onComplete: (settings: UserSettings) => void, 
  initialSettings?: UserSettings | null 
}) => {
  const [native, setNative] = useState<Language>(initialSettings?.nativeLang || Language.ENGLISH);
  const [target, setTarget] = useState<Language>(initialSettings?.targetLang || Language.SPANISH);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-indigo-600 to-purple-700 p-6 text-white">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center space-y-2">
          <h1 className="text-4xl font-bold tracking-tight">LingoVibe</h1>
          <p className="text-indigo-100 text-lg">Your AI language buddy.</p>
        </div>

        <div className="bg-white/10 backdrop-blur-lg rounded-2xl p-6 space-y-6 border border-white/20 shadow-xl">
          <div className="space-y-2">
            <label className="text-sm font-medium text-indigo-200 uppercase tracking-wider">I speak</label>
            <select 
              value={native} 
              onChange={(e) => setNative(e.target.value as Language)}
              className="w-full bg-indigo-900/50 border border-indigo-400/30 rounded-xl p-4 text-lg focus:outline-none focus:ring-2 focus:ring-pink-500 transition-all"
            >
              {Object.values(Language).map(l => <option key={l} value={l} className="text-slate-900">{l}</option>)}
            </select>
          </div>

          <div className="flex justify-center">
            <ArrowRight className="text-pink-400 animate-pulse" size={24} />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-indigo-200 uppercase tracking-wider">I want to learn</label>
            <select 
              value={target} 
              onChange={(e) => setTarget(e.target.value as Language)}
              className="w-full bg-indigo-900/50 border border-indigo-400/30 rounded-xl p-4 text-lg focus:outline-none focus:ring-2 focus:ring-pink-500 transition-all"
            >
              {Object.values(Language).map(l => <option key={l} value={l} className="text-slate-900">{l}</option>)}
            </select>
          </div>
        </div>

        <button 
          onClick={() => onComplete({ nativeLang: native, targetLang: target })}
          className="w-full bg-pink-500 hover:bg-pink-600 text-white font-bold py-4 rounded-xl shadow-lg shadow-pink-500/30 transition-all transform active:scale-95 flex items-center justify-center gap-2"
        >
          Let's Go <Sparkles size={20} />
        </button>
      </div>
    </div>
  );
};

// 2. Main App
export default function App() {
  // -- State --
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [view, setView] = useState<ViewState>('onboarding');
  const [notebook, setNotebook] = useState<WordData[]>([]);
  
  // Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<WordData | null>(null);
  
  // Chat State
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatting, setIsChatting] = useState(false);

  // Audio State
  const [playingAudio, setPlayingAudio] = useState<string | null>(null);

  // Story State
  const [story, setStory] = useState<string | null>(null);
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);

  // Init
  useEffect(() => {
    const savedSettings = localStorage.getItem('lingovibe_settings');
    const savedNotebook = localStorage.getItem('lingovibe_notebook');
    if (savedSettings) {
      setSettings(JSON.parse(savedSettings));
      setView('search');
    }
    if (savedNotebook) {
      setNotebook(JSON.parse(savedNotebook));
    }
  }, []);

  useEffect(() => {
    if (notebook.length > 0) {
      localStorage.setItem('lingovibe_notebook', JSON.stringify(notebook));
    }
  }, [notebook]);

  const handleOnboardingComplete = (s: UserSettings) => {
    setSettings(s);
    localStorage.setItem('lingovibe_settings', JSON.stringify(s));
    setView('search');
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchTerm.trim() || !settings) return;

    // 1. Warm up audio context immediately on user interaction
    warmUpAudioContext();

    setIsSearching(true);
    setSearchError(null);
    setCurrentResult(null);
    setView('result');
    setChatHistory([]); // Reset chat for new word

    try {
      // 2. Get Text Data
      const data = await lookupWord(searchTerm, settings.nativeLang, settings.targetLang);
      
      // Create temp result object. Note: data.term is the Target Language Headword.
      const tempResult: WordData = {
        id: Date.now().toString(),
        term: data.term, 
        nativeDefinition: data.nativeDefinition,
        phonetic: data.phonetic,
        examples: data.examples,
        chattyExplanation: data.chattyExplanation,
        createdAt: Date.now()
      };
      setCurrentResult(tempResult);
      setIsSearching(false); // Show text immediately

      // 3. PREFETCH AUDIO (Background)
      // Fire and forget audio generation so it's ready when user clicks.
      // Using the deduplicated generateSpeech service.
      generateSpeech(tempResult.term, settings.targetLang);
      tempResult.examples.forEach(ex => {
        generateSpeech(ex.target, settings.targetLang);
      });

      // 4. Get Image (Background)
      generateWordImage(data.term, settings.targetLang).then(img => {
        if (img) {
          setCurrentResult(prev => prev ? { ...prev, imageUrl: img } : null);
        }
      });

    } catch (err) {
      console.error(err);
      setSearchError("Could not translate. Please check your connection or try a simpler phrase.");
      setIsSearching(false);
    }
  };

  const handleSaveToNotebook = () => {
    if (currentResult && !notebook.find(n => n.term === currentResult.term)) {
      setNotebook(prev => [currentResult, ...prev]);
    }
  };

  const handleTTS = async (text: string) => {
    if (!settings) return;
    if (playingAudio) return; // Prevent double clicking

    setPlayingAudio(text);
    const buffer = await generateSpeech(text, settings.targetLang);
    
    if (buffer) {
      await playAudioBuffer(buffer);
    }
    
    // Reset loading state after a brief delay to allow for playback start
    setPlayingAudio(null);
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !currentResult || !settings) return;

    const newMsg: ChatMessage = { role: 'user', text: chatInput };
    const newHistory = [...chatHistory, newMsg];
    setChatHistory(newHistory);
    setChatInput('');
    setIsChatting(true);

    try {
      const reply = await chatAboutWord(newHistory, currentResult, settings.nativeLang, settings.targetLang);
      setChatHistory([...newHistory, { role: 'model', text: reply }]);
    } catch (err) {
      console.error(err);
    } finally {
      setIsChatting(false);
    }
  };

  const handleGenerateStory = async () => {
    if (!settings || notebook.length < 3) return;
    setIsGeneratingStory(true);
    setStory(null);
    // Pick random 5 words max
    const words = notebook.slice(0, 5).map(w => w.term);
    try {
      const s = await generateStory(words, settings.nativeLang, settings.targetLang);
      setStory(s);
    } catch (err) {
      console.error(err);
    } finally {
      setIsGeneratingStory(false);
    }
  };

  // -- Render Views --

  if (view === 'onboarding') return <LanguageSelection onComplete={handleOnboardingComplete} initialSettings={settings} />;

  return (
    <div className="min-h-screen bg-slate-50 pb-24 font-sans">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-200 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2" onClick={() => setView('search')}>
          <div className="bg-indigo-600 text-white p-1.5 rounded-lg cursor-pointer">
            <Sparkles size={18} />
          </div>
          <span className="font-bold text-slate-800 text-lg cursor-pointer">LingoVibe</span>
        </div>
        <div className="flex gap-3 items-center">
           <button 
             onClick={() => setView('onboarding')} 
             className="flex items-center gap-2 px-3 py-1.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-full transition text-sm font-medium"
             title="Change Languages"
           >
             <Languages size={16} />
             <span>Languages</span>
           </button>
        </div>
      </header>

      {/* SEARCH VIEW */}
      {view === 'search' && (
        <div className="p-6 flex flex-col items-center justify-center h-[80vh] space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
          <div className="text-center space-y-2">
            <h2 className="text-3xl font-bold text-slate-800">What's on your mind?</h2>
            <p className="text-slate-500">Type a word, phrase, or sentence in any language.</p>
          </div>
          <form onSubmit={handleSearch} className="w-full max-w-md relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Enter ${settings?.nativeLang} or ${settings?.targetLang}...`}
              className="w-full bg-white border-2 border-indigo-100 focus:border-indigo-500 rounded-2xl p-5 pr-12 text-lg shadow-xl shadow-indigo-100/50 outline-none transition-all"
            />
            <button 
              type="submit"
              disabled={!searchTerm.trim()}
              className="absolute right-3 top-3.5 p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition disabled:opacity-50"
            >
              <ArrowRight size={20} />
            </button>
          </form>

          <div className="flex gap-4 w-full max-w-md">
            <button onClick={() => setView('notebook')} className="flex-1 bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition flex flex-col items-center gap-2 text-slate-600">
              <BookOpen size={24} className="text-pink-500" />
              <span className="font-medium">Notebook</span>
            </button>
             <button onClick={() => setView('flashcards')} className="flex-1 bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:border-indigo-300 hover:shadow-md transition flex flex-col items-center gap-2 text-slate-600">
              <GraduationCap size={24} className="text-indigo-500" />
              <span className="font-medium">Study</span>
            </button>
          </div>
        </div>
      )}

      {/* RESULT VIEW */}
      {view === 'result' && (
        <div className="p-4 max-w-2xl mx-auto space-y-6">
          {isSearching ? (
            <div className="flex flex-col items-center justify-center h-64 space-y-4">
              <div className="w-12 h-12 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin"></div>
              <p className="text-slate-500 animate-pulse">Consulting the vibes...</p>
            </div>
          ) : searchError ? (
            <div className="flex flex-col items-center justify-center h-64 space-y-4 text-center">
              <div className="w-16 h-16 bg-red-100 text-red-500 rounded-full flex items-center justify-center">
                <AlertCircle size={32} />
              </div>
              <div className="space-y-2">
                 <h3 className="text-xl font-bold text-slate-800">Vibe Check Failed</h3>
                 <p className="text-slate-500 max-w-xs mx-auto">{searchError}</p>
              </div>
              <button 
                onClick={() => setView('search')}
                className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-medium hover:bg-indigo-700 transition"
              >
                Try Again
              </button>
            </div>
          ) : currentResult ? (
            <>
              {/* Main Card */}
              <div className="bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-100">
                <div className="relative h-48 bg-indigo-50 flex items-center justify-center overflow-hidden group">
                  {currentResult.imageUrl ? (
                    <img src={currentResult.imageUrl} alt={currentResult.term} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  ) : (
                     <div className="text-indigo-200"><Sparkles size={48} /></div>
                  )}
                  <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-4">
                    <h2 className="text-3xl font-bold text-white">{currentResult.term}</h2>
                    <div className="flex items-center gap-3 mt-1">
                      {currentResult.phonetic && <p className="text-white/80 font-mono">{currentResult.phonetic}</p>}
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleTTS(currentResult.term); }}
                        disabled={playingAudio === currentResult.term}
                        className="text-white/90 hover:text-white bg-white/20 hover:bg-white/30 p-1.5 rounded-full transition"
                      >
                        {playingAudio === currentResult.term ? <Loader2 size={20} className="animate-spin" /> : <Volume2 size={20} />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-6">
                  {/* Definition */}
                  <div>
                    <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-1">Meaning</h3>
                    <p className="text-xl text-slate-800 font-medium">{currentResult.nativeDefinition}</p>
                  </div>

                  {/* The "Vibe" Check */}
                  <div className="bg-pink-50 p-4 rounded-2xl border border-pink-100">
                    <h3 className="flex items-center gap-2 text-pink-600 font-bold mb-2">
                      <Sparkles size={16} /> The Vibe Check
                    </h3>
                    <p className="text-slate-700 leading-relaxed text-sm">{currentResult.chattyExplanation}</p>
                  </div>

                  {/* Examples */}
                  <div>
                    <h3 className="text-sm font-semibold text-slate-400 uppercase tracking-wide mb-3">Examples</h3>
                    <div className="space-y-3">
                      {currentResult.examples.map((ex, idx) => (
                        <div key={idx} className="bg-slate-50 p-3 rounded-xl border border-slate-100">
                          <div className="flex justify-between items-start gap-2">
                            <p className="text-indigo-900 font-medium">{ex.target}</p>
                            <button 
                              onClick={() => handleTTS(ex.target)} 
                              disabled={playingAudio === ex.target}
                              className="text-indigo-400 hover:text-indigo-600 p-1"
                            >
                              {playingAudio === ex.target ? <Loader2 size={16} className="animate-spin" /> : <Volume2 size={16} />}
                            </button>
                          </div>
                          <p className="text-slate-500 text-sm mt-1">{ex.native}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button 
                    onClick={handleSaveToNotebook}
                    disabled={!!notebook.find(n => n.term === currentResult.term)}
                    className="w-full py-3 rounded-xl border-2 border-indigo-100 text-indigo-600 font-bold hover:bg-indigo-50 hover:border-indigo-200 transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {notebook.find(n => n.term === currentResult.term) ? 'Saved' : 'Save to Notebook'} <Save size={18} />
                  </button>
                </div>
              </div>

              {/* Chat Interface */}
              <div className="bg-white rounded-3xl shadow-lg border border-slate-100 p-4 space-y-4">
                <h3 className="font-bold text-slate-800">Have questions?</h3>
                <div className="max-h-60 overflow-y-auto space-y-3 no-scrollbar p-1">
                  {chatHistory.map((msg, idx) => (
                    <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[85%] p-3 rounded-2xl text-sm ${msg.role === 'user' ? 'bg-indigo-600 text-white rounded-tr-none' : 'bg-slate-100 text-slate-700 rounded-tl-none'}`}>
                        {msg.text}
                      </div>
                    </div>
                  ))}
                   {isChatting && <div className="text-xs text-slate-400 animate-pulse pl-2">Thinking...</div>}
                </div>
                <form onSubmit={handleChatSubmit} className="flex gap-2">
                  <input 
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-indigo-400"
                    placeholder="Ask specifically about this word..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                  />
                  <button type="submit" disabled={!chatInput.trim() || isChatting} className="bg-indigo-600 text-white p-2 rounded-xl disabled:opacity-50">
                    <Send size={18} />
                  </button>
                </form>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* NOTEBOOK VIEW */}
      {view === 'notebook' && (
        <div className="p-4 max-w-2xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
             <h2 className="text-2xl font-bold text-slate-800">Your Notebook</h2>
             {notebook.length >= 3 && (
               <button onClick={() => setView('story')} className="text-sm bg-pink-100 text-pink-600 px-3 py-1.5 rounded-lg font-medium hover:bg-pink-200 transition">
                 Create Story
               </button>
             )}
          </div>
          
          {notebook.length === 0 ? (
            <div className="text-center py-20 text-slate-400">
              <Library size={48} className="mx-auto mb-4 opacity-50" />
              <p>No words saved yet.</p>
            </div>
          ) : (
            <div className="grid gap-4">
              {notebook.map((word) => (
                <div key={word.id} className="bg-white p-4 rounded-xl shadow-sm border border-slate-100 flex gap-4 items-center">
                  {word.imageUrl ? (
                     <img src={word.imageUrl} alt={word.term} className="w-16 h-16 rounded-lg object-cover bg-indigo-50" />
                  ) : (
                     <div className="w-16 h-16 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-300"><Sparkles size={20} /></div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start">
                       <h3 className="font-bold text-lg text-slate-800 truncate">{word.term}</h3>
                       <button 
                         onClick={() => handleTTS(word.term)} 
                         disabled={playingAudio === word.term}
                         className="text-slate-400 hover:text-indigo-500"
                        >
                          {playingAudio === word.term ? <Loader2 size={18} className="animate-spin" /> : <Volume2 size={18} />}
                        </button>
                    </div>
                    <p className="text-sm text-slate-500 truncate">{word.nativeDefinition}</p>
                  </div>
                  <button 
                    onClick={() => {
                      setCurrentResult(word);
                      setView('result');
                    }}
                    className="p-2 text-indigo-600 bg-indigo-50 rounded-lg hover:bg-indigo-100"
                  >
                    <ChevronLeft className="rotate-180" size={20} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STORY VIEW */}
      {view === 'story' && (
         <div className="p-6 max-w-2xl mx-auto min-h-[80vh] flex flex-col">
           <div className="mb-6 flex items-center gap-4">
             <button onClick={() => setView('notebook')} className="p-2 bg-slate-100 rounded-full"><ChevronLeft size={20} /></button>
             <h2 className="text-2xl font-bold">AI Storytime</h2>
           </div>

           {!story && !isGeneratingStory && (
             <div className="text-center py-10">
                <p className="mb-6 text-slate-600">Combine your saved words into a fun mini-story to help you remember them contextually!</p>
                <button 
                  onClick={handleGenerateStory}
                  className="bg-indigo-600 text-white px-8 py-4 rounded-xl font-bold shadow-lg shadow-indigo-500/30 animate-bounce-slow"
                >
                  Generate Story
                </button>
             </div>
           )}

           {isGeneratingStory && (
             <div className="flex-1 flex flex-col items-center justify-center gap-4">
                <div className="w-12 h-12 border-4 border-pink-200 border-t-pink-600 rounded-full animate-spin"></div>
                <p className="text-slate-500">Weaving a tale...</p>
             </div>
           )}

           {story && (
             <div className="bg-white p-6 rounded-2xl shadow-xl border border-slate-100 prose prose-indigo prose-lg">
               <div className="whitespace-pre-wrap text-slate-800">{story}</div>
               <div className="mt-8 pt-6 border-t border-slate-100 flex justify-end">
                 <button onClick={handleGenerateStory} className="text-sm text-indigo-600 font-medium hover:underline">Create Another</button>
               </div>
             </div>
           )}
         </div>
      )}

      {/* FLASHCARDS VIEW */}
      {view === 'flashcards' && (
        <FlashcardMode notebook={notebook} onExit={() => setView('search')} />
      )}

      {/* Bottom Nav (Mobile First) - Only show on Search/Notebook/Result */}
      {['search', 'result', 'notebook'].includes(view) && (
        <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-2 flex justify-around z-50 pb-safe">
          <button onClick={() => setView('search')} className={`p-3 rounded-xl transition ${view === 'search' || view === 'result' ? 'text-indigo-600 bg-indigo-50' : 'text-slate-400'}`}>
            <RefreshCw size={24} />
          </button>
          <button onClick={() => setView('notebook')} className={`p-3 rounded-xl transition ${view === 'notebook' ? 'text-indigo-600 bg-indigo-50' : 'text-slate-400'}`}>
            <BookOpen size={24} />
          </button>
        </nav>
      )}
    </div>
  );
}

// 3. Flashcard Component (Isolated to avoid complexity in main file)
const FlashcardMode = ({ notebook, onExit }: { notebook: WordData[], onExit: () => void }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  if (notebook.length === 0) {
    return (
      <div className="p-6 flex flex-col items-center justify-center h-[80vh] text-center">
        <div className="bg-indigo-100 p-4 rounded-full mb-4 text-indigo-600"><GraduationCap size={32} /></div>
        <h3 className="text-xl font-bold mb-2">No words to study</h3>
        <p className="text-slate-500 mb-6">Save some words to your notebook first!</p>
        <button onClick={onExit} className="text-indigo-600 font-medium">Go Back</button>
      </div>
    );
  }

  const currentCard = notebook[currentIndex];

  const nextCard = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsFlipped(false);
    setTimeout(() => {
      setCurrentIndex((prev) => (prev + 1) % notebook.length);
    }, 200);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/95 z-50 flex flex-col items-center justify-center p-6">
      <button onClick={onExit} className="absolute top-6 right-6 text-white/50 hover:text-white">
        <X size={32} />
      </button>
      
      <div className="mb-6 text-white/60 font-mono text-sm">
        Card {currentIndex + 1} of {notebook.length}
      </div>

      {/* Card Container */}
      <div 
        className="w-full max-w-sm aspect-[3/4] perspective-1000 cursor-pointer"
        onClick={() => setIsFlipped(!isFlipped)}
      >
        <div className={`relative w-full h-full transition-transform duration-500 transform-style-3d ${isFlipped ? 'rotate-y-180' : ''}`}>
          
          {/* Front */}
          <div className="absolute inset-0 bg-white rounded-3xl shadow-2xl backface-hidden flex flex-col items-center justify-center p-8 border-4 border-indigo-500">
            {currentCard.imageUrl && (
               <img src={currentCard.imageUrl} alt="" className="w-32 h-32 object-cover rounded-full mb-8 bg-indigo-50" />
            )}
            <h2 className="text-4xl font-bold text-slate-800 text-center mb-4">{currentCard.term}</h2>
            <p className="text-indigo-400 text-sm animate-pulse">Tap to flip</p>
          </div>

          {/* Back */}
          <div className="absolute inset-0 bg-indigo-600 rounded-3xl shadow-2xl backface-hidden rotate-y-180 flex flex-col items-center justify-center p-8 text-white border-4 border-white/20">
            <h3 className="text-2xl font-bold mb-4 text-center">{currentCard.nativeDefinition}</h3>
            <div className="w-full h-px bg-white/20 my-4"></div>
            {currentCard.examples[0] && (
               <div className="text-center space-y-2">
                  <p className="font-medium text-indigo-100">"{currentCard.examples[0].target}"</p>
                  <p className="text-sm text-indigo-300 italic">{currentCard.examples[0].native}</p>
               </div>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 flex gap-6">
         <button 
           onClick={nextCard}
           className="bg-white text-indigo-900 px-8 py-3 rounded-full font-bold hover:bg-indigo-50 transition shadow-lg active:scale-95"
         >
           Next Card
         </button>
      </div>
    </div>
  );
};