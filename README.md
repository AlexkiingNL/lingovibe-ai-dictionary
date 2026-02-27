<div align="center">
  <h1>LingoVibe AI 🌎✨</h1>
  <p><strong>A mobile-first, AI-powered language learning companion built with React and Google Gemini.</strong></p>
</div>

## 📖 Overview

LingoVibe is not just another dictionary. It is a multimodal language learning tool that helps you master new vocabulary through natural conversation, dynamic visual context, and AI-generated stories. Designed with a mobile-first approach, it makes learning intuitive and engaging.

**Key Features:**
* **The Vibe Check:** Get casual, "chatty" explanations of words to understand their actual conversational usage.
* **Multimodal Generation:** Out-of-the-box support for AI-generated contextual images and native-sounding Text-to-Speech (TTS).
* **AI Storytime:** Weave your saved notebook words into cohesive, fun mini-stories to reinforce contextual memory.
* **Interactive Flashcards:** Built-in 3D flip cards for quick study sessions.

## 🛠 Tech Stack

* **Frontend:** React 19, Vite, Tailwind CSS, Lucide React
* **AI Integration:** Google GenAI SDK (`@google/genai`)
* **Architecture:** Client-side application with robust local storage management.

## 🚀 Getting Started

Follow these instructions to get a copy of the project up and running on your local machine for development and testing purposes.

### Prerequisites

* **Node.js**: Ensure you have Node.js installed (v18+ recommended).
* **API Key**: You will need a valid Google Gemini API Key. Get one from [Google AI Studio](https://aistudio.google.com/app/apikey).

### Installation

1. **Clone the repository**
   ```bash
   git clone [https://github.com/AlexkiingNL/lingovibe-ai-dictionary.git](https://github.com/AlexkiingNL/lingovibe-ai-dictionary.git)
   cd lingovibe-ai-dictionary
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure Environment Variables**
   Create a local environment file based on the provided example:
   ```bash
   cp .env.example .env.local
   ```
   Open `.env.local` and insert your Gemini API Key:
   ```env
   GEMINI_API_KEY=your_actual_api_key_here
   ```

4. **Start the development server**
   ```bash
   npm run dev
   ```
   Navigate to `http://localhost:3000` in your browser to see the application running.

## 🤝 Contributing
Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](https://github.com/AlexkiingNL/lingovibe-ai-dictionary/issues).

## 📄 License
This project is open-sourced under the [MIT License](LICENSE).
