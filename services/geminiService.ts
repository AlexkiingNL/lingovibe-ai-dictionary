import { GoogleGenAI, Modality } from "@google/genai";
import { Language, WordData, ExampleSentence } from "../types";

// Initialize Gemini Client
// NOTE: API KEY is assumed to be in process.env.API_KEY
const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

// --- Audio State Management ---
const audioCache = new Map<string, AudioBuffer>();
// Track in-flight requests to prevent duplicate API calls (e.g. prefetch + user click)
const pendingAudioRequests = new Map<string, Promise<AudioBuffer | null>>();
let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!sharedAudioContext) {
    // latencyHint: 'interactive' tells the browser to prioritize low latency
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    sharedAudioContext = new AudioContextClass({ latencyHint: 'interactive' });
  }
  return sharedAudioContext;
}

/**
 * Wakes up the AudioContext. 
 * call this on user interaction (e.g. Search button) to ensure 
 * the context is 'running' by the time we want to play audio.
 */
export const warmUpAudioContext = () => {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') {
    ctx.resume().catch(e => console.error("Audio warmup failed", e));
  }
};

/**
 * lookupWord
 * Fetches definition, examples, and chatty explanation in JSON format.
 * Supports bidirectional translation: Input can be in Native or Target language.
 */
export const lookupWord = async (
  input: string,
  nativeLang: Language,
  targetLang: Language
): Promise<Omit<WordData, 'id' | 'imageUrl' | 'createdAt'>> => {
  
  const prompt = `
    Act as a smart, bidirectional AI dictionary and language tutor.
    
    Context:
    - User Native Language: ${nativeLang}
    - Target Language (Learning): ${targetLang}
    - User Input: "${input}"

    Task:
    1. Detect the language of the User Input.
    2. Determine the 'term' (The Target Language Headword):
       - If Input is in ${nativeLang}: Translate it to ${targetLang}. Prioritize authentic, local, and idiomatic expressions over literal translations.
       - If Input is in ${targetLang}: Use the input as the 'term' (correct spelling/capitalization if needed).
    3. Determine 'nativeDefinition':
       - If Input was ${nativeLang}: Use the original input meaning or a clear definition in ${nativeLang}.
       - If Input was ${targetLang}: Translate the meaning to ${nativeLang}.
    4. Generate Content:
       - Phonetic guide for the 'term' (${targetLang}).
       - 2 Examples in ${targetLang} with ${nativeLang} translations.
       - A 'chattyExplanation' in ${nativeLang}. Tone: Fun, casual, friend-like (not textbook). Explain the vibe, cultural context, slang usage, or differences from similar words.

    Output Requirement:
    Return ONLY a valid JSON object. Do not wrap in markdown code blocks. The JSON must have this exact structure:
    {
      "term": "string (The target language word/phrase)",
      "nativeDefinition": "string (Definition in native language)",
      "phonetic": "string (Phonetic guide)",
      "examples": [
        { "target": "string", "native": "string" },
        { "target": "string", "native": "string" }
      ],
      "chattyExplanation": "string (in Native Language)"
    }
  `;

  // Note: Removing strict responseSchema to prevent timeouts on complex mixed-language tasks.
  // We rely on the strong prompt instruction for JSON.
  const response = await ai.models.generateContent({
    model: "gemini-3-pro-preview",
    contents: prompt,
    config: {
      responseMimeType: "application/json", 
    }
  });

  const text = response.text;
  if (!text) throw new Error("No response from AI");
  
  // Sanitize potential markdown wrapping if the model ignores instruction
  const jsonStr = text.replace(/^```json\s*|\s*```$/g, '').trim();
  
  try {
    return JSON.parse(jsonStr);
  } catch (e) {
    console.error("Failed to parse JSON from AI", jsonStr);
    throw new Error("AI response was not valid JSON");
  }
};

/**
 * generateWordImage
 * Generates a visual representation of the word using a high-quality model.
 */
export const generateWordImage = async (term: string, targetLang: Language): Promise<string | undefined> => {
  try {
    // Using gemini-3-pro-image-preview for high quality visuals
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-image-preview", 
      contents: {
        parts: [{
          text: `A simple, bright, artistic, vector-style illustration representing the concept of "${term}" in the context of ${targetLang} culture. Minimalist, colorful, high contrast.`
        }]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1",
          imageSize: "1K"
        }
      }
    });

    // Iterate to find image part
    for (const candidate of response.candidates || []) {
      for (const part of candidate.content.parts) {
        if (part.inlineData && part.inlineData.mimeType.startsWith('image/')) {
          return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        }
      }
    }
    return undefined;
  } catch (e) {
    console.error("Image generation failed", e);
    return undefined; // Fail gracefully without image
  }
};

/**
 * generateSpeech
 * Uses Gemini TTS to generate audio for the given text.
 * Implements caching and request deduplication to prevent redundant API calls.
 */
export const generateSpeech = async (text: string, targetLang: Language): Promise<AudioBuffer | null> => {
  // 1. Check Cache (Instant return)
  if (audioCache.has(text)) {
    return audioCache.get(text) || null;
  }

  // 2. Check for existing in-flight request (Deduplication)
  // This handles the case where prefetch is running and user clicks button immediately
  if (pendingAudioRequests.has(text)) {
    return pendingAudioRequests.get(text) || null;
  }

  // 3. Create a new request promise
  const task = async (): Promise<AudioBuffer | null> => {
    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text: text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Puck' },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        console.error("No audio data in response");
        return null;
      }

      // Decode Raw PCM
      const ctx = getAudioContext();
      const audioBuffer = await decodeAudioData(
        decode(base64Audio),
        ctx,
        24000, // Gemini TTS standard sample rate
        1      // Mono
      );
      
      // Update Cache
      audioCache.set(text, audioBuffer);
      return audioBuffer;

    } catch (e) {
      console.error("TTS generation failed", e);
      return null;
    }
  };

  // Store the promise so subsequent calls wait for this one
  const promise = task();
  pendingAudioRequests.set(text, promise);

  try {
    return await promise;
  } finally {
    // Clean up pending request
    pendingAudioRequests.delete(text);
  }
};

/**
 * generateStory
 * Creates a short story using a list of words.
 */
export const generateStory = async (words: string[], nativeLang: Language, targetLang: Language): Promise<string> => {
  const prompt = `
    Write a short, funny, and coherent story (max 150 words) in ${targetLang} using the following words: ${words.join(', ')}.
    After the story, provide a brief translation in ${nativeLang}.
    Highlight the used words by wrapping them in **asterisks** in the ${targetLang} version.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-pro-preview",
    contents: prompt,
  });

  return response.text || "Could not generate story.";
};

/**
 * chatAboutWord
 * Conversational interface for follow-up questions.
 */
export const chatAboutWord = async (
  history: { role: 'user' | 'model'; text: string }[],
  currentWord: WordData,
  nativeLang: Language,
  targetLang: Language
): Promise<string> => {
  const context = `
    You are a helpful language tutor. 
    The user is learning ${targetLang} and speaks ${nativeLang}.
    The current word being discussed is "${currentWord.term}" which means "${currentWord.nativeDefinition}".
    Examples: ${currentWord.examples.map(e => e.target).join('; ')}.
    Explanation: ${currentWord.chattyExplanation}.
    
    Answer the user's follow-up question specifically about this word. Be concise and friendly.
  `;
  
  const chat = ai.chats.create({
    model: "gemini-3-pro-preview",
    config: { systemInstruction: context }
  });

  const lastMsg = history[history.length - 1].text;
  const response = await chat.sendMessage({ message: lastMsg });
  
  return response.text || "I didn't catch that.";
};


// --- Audio Helpers ---

function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * decodeAudioData
 * Manually converts raw PCM data into an AudioBuffer.
 * Gemini API returns raw PCM (Int16) without headers (WAV/MP3), 
 * so ctx.decodeAudioData will fail. We must construct the buffer manually.
 */
async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1
): Promise<AudioBuffer> {
  // Create a view of the data as 16-bit integers
  const dataInt16 = new Int16Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
  
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      // Convert Int16 (-32768 to 32767) to Float32 (-1.0 to 1.0)
      // We interleave if multiple channels, but Gemini TTS is usually mono
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }

  return buffer;
}

/**
 * playAudioBuffer
 * Resumes context and plays the buffer.
 */
export const playAudioBuffer = async (buffer: AudioBuffer) => {
  const ctx = getAudioContext();
  
  // Critical: Browsers often suspend context until user interaction
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(ctx.destination);
  source.start(0);
};