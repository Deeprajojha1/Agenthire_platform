# AgentHire

AgentHire is a full-stack hiring platform that lets recruiters publish jobs, receive resume-based applications, run a structured hiring workflow, schedule interviews, and review candidates. Candidates can browse jobs, track applications, receive notifications, and complete scheduled interviews.

The repository contains a Next.js web application, an Express API, MongoDB persistence, a LangGraph workflow, and JSON specifications that define the hiring and interview policies.

## Features

- Recruiter and candidate accounts authenticated with JWT.
- Public job browsing and resume upload applications.
- Recruiter dashboards for jobs, candidates, workflows, and analytics.
- Resume parsing, embedding, matching, and score-based shortlisting.
- Recruiter approval before interview scheduling and final review.
- Generated interview questions, coding tasks, rubrics, and a candidate interview session.
- Optional voice questions (Murf AI), recording transcription (AssemblyAI), SMTP email, and Qdrant vector storage.
- Workflow state, retries, logs, candidate notifications, and Socket.IO updates.

## Architecture

```text
client/   Next.js 15 application (recruiter, candidate, and public pages)
server/   Express API, MongoDB models, LangGraph workflow, integrations
specs/    JSON contracts for workflow, prompts, scoring, email, and interviews
```

The browser sends requests to `/api/*`. In local development, Next.js rewrites those requests to `NEXT_PUBLIC_BACKEND_URL` (by default `http://localhost:5000`).

## Hiring Workflow

The default workflow is configured in [specs/workflow/default-hiring-workflow.json](specs/workflow/default-hiring-workflow.json):

1. Parse the candidate resume.
2. Create a searchable embedding.
3. Match the candidate to the job.
4. Apply shortlisting rules.
5. Wait for recruiter approval.
6. Save the interview schedule.
7. Prepare/send the interview communication.
8. Generate interview material.
9. Wait for the candidate to complete the interview.
10. Prepare evaluation output.
11. Wait for recruiter final review.
12. Prepare/send the final communication.

Shortlisting thresholds are defined in [specs/evaluation/shortlisting-rules.json](specs/evaluation/shortlisting-rules.json). Workflow node states and retry behavior are also controlled by files in `specs/`.

## Tech Stack

| Area | Technology |
| --- | --- |
| Frontend | Next.js 15, React 19, Tailwind CSS, Redux Toolkit, React Hook Form, Zod |
| Backend | Node.js, Express, Mongoose, Socket.IO |
| Workflow | LangGraph |
| Database | MongoDB |
| Search | Qdrant, with in-memory fallback |
| AI and media (optional) | Gemini, Groq, OpenRouter, Murf AI, AssemblyAI |
| Email | SMTP through Nodemailer |
| Tests | Jest and Supertest |

## Prerequisites

- Node.js 20 or later recommended.
- MongoDB, either local or hosted.
- Optional: Qdrant at `http://localhost:6333` for persistent vector search.
- Optional API keys for AI, voice, transcription, and email integrations.

## Setup

Install the server and client dependencies separately:

```bash
cd server
npm install

cd ../client
npm install
```

Create `server/.env`:

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/agenthire
JWT_SECRET=replace-with-a-long-random-secret

CLIENT_ORIGIN=http://localhost:3000
CLIENT_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# Optional LLM providers
GEMINI_API_KEY=
GEMINI_MODEL=gemini-1.5-flash
GROQ_API_KEY=
OPENROUTER_API_KEY=

# Optional vector database
QDRANT_URL=http://localhost:6333
QDRANT_API_KEY=

# Optional text-to-speech
MURF_API_KEY=
MURF_TTS_URL=https://api.murf.ai/v1/speech/generate
MURF_VOICE_ID=en-US-natalie

# Optional audio transcription
ASSEMBLYAI_API_KEY=
ASSEMBLYAI_UPLOAD_URL=https://api.assemblyai.com/v2/upload
ASSEMBLYAI_TRANSCRIPT_URL=https://api.assemblyai.com/v2/transcript

# Optional SMTP email
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=AgentHire <no-reply@example.com>
```

Create `client/.env.local`:

```env
NEXT_PUBLIC_API_URL=/api
NEXT_PUBLIC_BACKEND_URL=http://localhost:5000
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
```

Do not commit either environment file. Use real secrets only in your local or deployment environment.

## Run Locally

Start the API in one terminal:

```bash
cd server
npm run dev
```

Start the web application in another terminal:

```bash
cd client
npm run dev
```

Open `http://localhost:3000`. Confirm that the API is available at `http://localhost:5000/health`.

## Available Scripts

| Directory | Command | Description |
| --- | --- | --- |
| `server` | `npm run dev` | Frees the configured port and starts Nodemon. |
| `server` | `npm start` | Starts the Express server. |
| `server` | `npm test` | Runs the Jest test suite. |
| `client` | `npm run dev` | Cleans development output and starts Next.js on port 3000. |
| `client` | `npm run build` | Creates a production build. |
| `client` | `npm start` | Starts the production Next.js server. |
| `client` | `npm run lint` | Runs ESLint. |

## Main Routes

### Web application

- Recruiter: `/signup`, `/login`, `/dashboard`, `/dashboard/jobs`, `/dashboard/candidates`, `/dashboard/workflows`, `/dashboard/analytics`
- Candidate: `/candidate/signup`, `/candidate/login`, `/candidate/dashboard`, `/candidate/jobs`, `/candidate/applications/[id]`, `/candidate/interviews`, `/candidate/notifications`
- Public: `/jobs/[jobId]` and `/jobs/[jobId]/apply`

### API

All paths below are served by the Express API (or through the client-side `/api` proxy).

- Health: `GET /health`
- Recruiter authentication: `POST /auth/signup`, `POST /auth/login`, `GET /auth/me`
- Candidate authentication: `POST /candidate/auth/signup`, `POST /candidate/auth/login`, `GET /candidate/auth/me`
- Jobs: `GET /jobs`, `GET /jobs/:id`, `POST /jobs`, `PUT /jobs/:id`
- Candidates: `POST /candidates/check-application`, `POST /candidates/upload`, `GET /candidates`, `GET /candidates/:id`, `PATCH /candidates/:id`
- Workflows: `GET /workflow`, `POST /workflow/start`, `POST /workflow/retry`, `POST /workflow/approve`, `POST /workflow/recruiter-review`, `GET /workflow/:id`, `DELETE /workflow/:id`, `DELETE /workflow`
- Candidate portal: `GET /candidate/dashboard`, `GET /candidate/jobs`, application, notification, and interview-session endpoints under `/candidate`
- Analytics: `GET /analytics`

Protected recruiter routes require a recruiter token; candidate-portal routes require a candidate token.

## Specifications

The `specs/` folder is part of the product behavior, not just documentation:

- `specs/workflow/` — workflow order and node states.
- `specs/evaluation/` — shortlisting and RAG retrieval rules.
- `specs/hiring/` — hiring requirements for roles.
- `specs/interview/` — question, coding, voice, and evaluation policies.
- `specs/prompts/` — AI agent prompts.
- `specs/email/` — email templates and outcomes.
- `specs/system/` — LLM, RAG, and retry policies.
- `specs/candidate/` — candidate portal behavior.

For the detailed interview lifecycle, see [specs/interview-workflow.md](specs/interview-workflow.md).

## Testing and Verification

```bash
cd server
npm test

cd ../client
npm run lint
npm run build
```

## Graceful Fallbacks

The core application can run without optional third-party integrations:

- LLM-dependent output falls back to deterministic data when no supported LLM key is configured.
- Qdrant failures use in-memory retrieval.
- Murf failures keep interview questions available as text.
- Missing AssemblyAI support leaves manual text answers available.
- Without SMTP configuration, email is prepared but cannot be delivered.

## Important Files

- `server/src/app.js` — Express application and API route mounting.
- `server/src/workflows/hiringWorkflow.js` — hiring workflow orchestration.
- `server/src/services/workflowService.js` — workflow persistence and recruiter actions.
- `server/src/services/interview/` — interview session and voice services.
- `client/app/dashboard/workflows/page.js` — recruiter workflow interface.
- `client/app/candidate/interviews/` — candidate interview UI.
- `client/next.config.mjs` — `/api` development proxy.
