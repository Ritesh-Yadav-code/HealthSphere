# HealthSphere — Multilingual Voice-First Healthcare Companion

HealthSphere is an intelligent, voice-first healthcare web application designed to break language and accessibility barriers in modern healthcare. Built with React 19, TypeScript, Vite, Tailwind CSS, Supabase, and Google Gemini, HealthSphere enables patients and caregivers to interact naturally via speech or text in **Telugu (తెలుగు)**, **Hindi (हिंदी)**, and **English**.

---

## 🌟 Key Features

1. **Unified AI Assistant (Text & Voice)**:
   - One unified clinical intelligence pipeline (`src/services/unifiedAssistantService.ts`) shared between text chat and continuous voice conversation.
   - Shared multi-turn memory: ask in text and follow up via speech with full contextual awareness.
   - Multi-turn conversational slot-filling for booking doctor appointments and managing active medications.

2. **Hands-Free Conversational Voice Loop**:
   - Continuous conversation cycle: **Activate Once → Listen → Voice Activity Detection (VAD) → Process → Respond Aloud → Listen Again**.
   - Language lock enforcement that politely guides users speaking unexpected languages, with instantaneous voice language switching (`"Switch to Hindi"`, `"తెలుగులో మాట్లాడు"`).
   - Zero-latency clinical red-flag detector (`src/utils/emergencyDetector.ts`) that intercepts life-threatening symptoms (e.g. acute chest pain, respiratory distress) and prompts emergency hotlines (108 / 112).

3. **Three Interaction Modes**:
   - **Manual Mode**: Traditional text and click interactions. Microphone is released, and floating widget is hidden.
   - **Hybrid Mode**: Push-to-talk speech with instant form pre-filling and manual editing.
   - **Voice Mode**: Autonomous hands-free continuous conversational loop.

4. **Interactive 3D Anatomy Explorer**:
   - Interactive 3D human body model with organ inspection and symptom correlation, layered seamlessly under global voice controls (`z-[150]`).

5. **Doctor Discovery & Appointment Booking**:
   - Search specialists by department and symptoms, select appointment time slots, and execute bookings with confirmation cards.

6. **Medication & Health Records Management**:
   - Track dosage schedules, log taken medications, and upload health reports.

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- Node.js (v20+ recommended)
- npm or pnpm

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Setup (Optional)
HealthSphere is engineered to **build and run out-of-the-box in demo mode without requiring API keys**. To enable live cloud database sync and Gemini reasoning:

```bash
cp .env.example .env
```

Configure your credentials in `.env`:
- `VITE_GEMINI_API_KEY`: Google Gemini API key (for clinical Q&A and speech transcription).
- `VITE_SUPABASE_URL`: Supabase project URL.
- `VITE_SUPABASE_ANON_KEY`: Supabase public anon key.

### 3. Run Development Server
```bash
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

### 4. Build for Production
```bash
npm run build
```

---

## 🐳 Running with Docker

HealthSphere includes production-ready Docker configurations served through Nginx with SPA routing support.

### 1. Build and Run Container
```bash
docker compose up --build
```

### 2. Access the Application
Open your browser and navigate to:
```
http://localhost:3000
```

### 3. Container Details
- **Port Mapping**: `3000:80` (Host port `3000` mapped to container Nginx port `80`).
- **SPA Routing**: Nginx is configured with `try_files $uri $uri/ /index.html;` to ensure direct URL navigation and page refreshes on nested routes work cleanly without 404 errors.
- **Security & Caching**: Pre-configured with gzip compression, security headers (`X-Frame-Options`, `X-Content-Type-Options`), and static asset caching.

---

## 🛡️ Missing Credentials & Graceful Degradation

HealthSphere is designed for robust evaluation:
- When **no Gemini API key** is configured, the application does not crash. AI features display a clear notification: `"AI service not configured. Please set VITE_GEMINI_API_KEY in your environment to enable AI medical reasoning."`
- When **no Supabase credentials** are configured, the landing page, 3D anatomy explorer, and application shell render without freezing.
- Real operations require explicit credentials; synthetic data is used for safe evaluation.

---

## 🧪 Testing & Verification

Run the test suites:

- **TypeScript Typecheck**:
  ```bash
  npx tsc -b
  ```
- **Production Build Verification**:
  ```bash
  npm run build
  ```
- **Automated Hackathon Evaluation Suite**:
  ```bash
  node scratch/test_hackathon_eval_suite.cjs
  ```

---

## 📁 Project Architecture & Originality

HealthSphere features extensive original engineering across several core areas:
- `src/services/unifiedAssistantService.ts`: Central unified reasoning engine managing multi-turn slot filling, fuzzy doctor and time matching, and conversational state transitions.
- `src/context/UnifiedAssistantContext.tsx`: React context orchestrating the unified assistant state machine, audio recording, speech synthesis, and modal flows.
- `src/components/voice/`: Native UI widgets including `GlobalVoiceWidget.tsx`, `VoiceOnboardingModal.tsx`, and `AssistantHeaderControls.tsx`.
- `src/utils/emergencyDetector.ts`: Multi-lingual regex rules detecting acute clinical emergencies with contextual negation handling.
- `src/utils/languageValidator.ts`: Script-level and linguistic detector enforcing selected language compliance while handling explicit switch commands.
- `src/pages/dashboard/`: Interactive clinical dashboards including `DoctorFinder.tsx`, `Medication.tsx`, `BodyExplorer.tsx`, `AiAssistant.tsx`, and `Settings.tsx`.

---

## 📄 License
MIT License. Developed for the Scaler × Wispr Flow Hackathon.
