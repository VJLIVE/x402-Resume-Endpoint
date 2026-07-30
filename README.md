# x402 on Algorand

Learn and implement the **x402 payment protocol** for monetizing APIs on Algorand.

This repository focuses on **API monetization** — one powerful use case of x402. Build protected APIs that charge per request using blockchain-verified payments. No payment processor setup needed.

**x402 version:** 2.11.0  
**Network:** Algorand TestNet

## Getting Started

**New to x402?** Start with **x402-basic-tutorial/** — a step-by-step walkthrough following the [Algorand Developer Portal tutorial](https://dev.algorand.co/resources/x402-on-algorand/). You'll build both client and server code.

**Want to see patterns?** Browse **x402-examples/** — five client implementations (fetch, axios, custom, advanced, MCP) plus reference servers.

**Prerequisites:** Algorand TestNet account with ALGO and USDC.

## Payment Flow

![x402 Payment Flow](assets/x402-flow.jpeg)

## Learn More

- **[x402 Protocol](https://x402.org/)** — Specification and design
- **[@x402 on npm](https://www.npmjs.com/search?q=%40x402)** — Client and server libraries

The x402 protocol transforms any API into a paid service without changing your code. Payments are transparent, trustless, and verified on-chain.

# AI Resume-to-Role Match Scorer

An AI-powered ATS (Applicant Tracking System) endpoint protected by the [x402 payment protocol](https://x402.org) on Algorand TestNet.

Every call to `POST /analyze` costs **$0.01 USDC** on Algorand TestNet. The server only runs the Groq AI analysis after on-chain payment is verified.

## Overview

```
Frontend / CLI Client
       ↓
POST /analyze
       ↓
x402 Middleware  ──→  HTTP 402 Payment Required (no payment)
       ↓
Algorand TestNet (USDC payment settles on-chain)
       ↓
Payment Verified by Facilitator
       ↓
Resume Parser  (PDF / DOCX / plain text)
       ↓
Groq LLM  (llama-3.3-70b-versatile)
       ↓
ATS Analysis JSON  →  HTTP 200
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| API server | Hono + `@hono/node-server` |
| Payment protocol | x402 (`@x402/hono`) |
| Payment network | Algorand TestNet (USDC) |
| AI inference | Groq SDK (`llama-3.3-70b-versatile`) |
| Resume parsing | `pdf-parse` (PDF), `mammoth` (DOCX), raw text |
| Language | TypeScript (ESM) |

## Project Structure

```
x402-resume-scorer/
├── server/
│   ├── index.ts               # Hono app + x402 middleware (entry point)
│   ├── routes/
│   │   └── analyze.ts         # POST /analyze handler
│   ├── services/
│   │   ├── groq.ts            # Groq SDK integration
│   │   └── resumeParser.ts    # PDF / DOCX / text parser
│   ├── prompts/
│   │   └── atsPrompt.ts       # ATS recruiter system prompt
│   ├── .env.template
│   ├── package.json
│   └── tsconfig.json
├── client/
│   ├── index.ts               # CLI client with x402 auto-payment
│   ├── .env.template
│   └── package.json
├── frontend/
│   ├── index.html             # Browser UI
│   ├── style.css
│   └── app.js
└── README.md
```

## Environment Variables

### Server (`server/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `AVM_ADDRESS` | ✅ | Your Algorand TestNet wallet address (receives payments) |
| `FACILITATOR_URL` | ✅ | x402 facilitator URL (default: `https://facilitator.goplausible.xyz`) |
| `GROQ_API_KEY` | ✅ | Groq API key — get one free at [console.groq.com](https://console.groq.com) |
| `PORT` | optional | Server port (default: `3000`) |

### Client (`client/.env`)

| Variable | Required | Description |
|----------|----------|-------------|
| `AVM_MNEMONIC` | ✅ | 25-word Algorand mnemonic for the paying wallet |
| `SERVER_URL` | optional | Server base URL (default: `http://localhost:3000`) |

## Running Locally

### Prerequisites

- Node.js LTS or newer
- pnpm (`npm install -g pnpm`)
- Algorand TestNet account with ALGO and USDC
- Groq API key

### 1. Start the server

```bash
cd x402-resume-scorer/server
cp .env.template .env
# fill in AVM_ADDRESS, GROQ_API_KEY in .env
pnpm install
pnpm start
```

Server starts at `http://localhost:3000`.

### 2. Run the CLI client (automated payment)

```bash
cd x402-resume-scorer/client
cp .env.template .env
# fill in AVM_MNEMONIC in .env
pnpm install
pnpm start
```

The client:
1. POSTs `/analyze` → receives HTTP 402
2. Signs and submits USDC payment on Algorand TestNet automatically
3. Retries with payment proof
4. Prints the full ATS analysis JSON

### 3. Open the browser UI

Open `frontend/index.html` in any browser.  
Point the "Server URL" field to `http://localhost:3000`.

> **Note:** The browser UI demonstrates the 402 flow visually. Automated payment requires the CLI client or integrating `@x402/fetch` in a bundled browser app.

## API Reference

### `POST /analyze`

Protected by x402. Requires $0.01 USDC payment on Algorand TestNet.

**Request body:**
```json
{
  "resume": "<base64-encoded PDF/DOCX or plain text string>",
  "jobDescription": "Full job description text..."
}
```

**Success response (200):**
```json
{
  "matchScore": 87,
  "technicalSkills": {
    "matched": ["TypeScript", "React", "Node.js", "PostgreSQL"],
    "missing": ["Kubernetes", "GraphQL"]
  },
  "softSkills": ["Leadership", "Communication", "Mentoring"],
  "experienceFit": "Strong",
  "recommendation": "Interview",
  "summary": "Candidate shows strong full-stack alignment with 5 years of relevant experience.",
  "improvements": [
    "Add Kubernetes orchestration projects or certification",
    "Include GraphQL API examples in portfolio"
  ],
  "interviewProbability": "82%"
}
```

**No-payment response (402):**
```json
{
  "x402Version": 1,
  "accepts": [{ "scheme": "exact", "price": "$0.01", "network": "algorand:...", ... }],
  ...
}
```

### `GET /health`

Free health check.

```json
{ "status": "healthy", "service": "x402-resume-scorer", "pricePerAnalysis": "$0.01" }
```

## Deployment

The server has no hardcoded localhost values. Set environment variables on your platform:

### Railway / Render

1. Create a new service pointing to `x402-resume-scorer/server`
2. Set `AVM_ADDRESS`, `GROQ_API_KEY`, `FACILITATOR_URL`, `PORT`
3. Set start command: `pnpm start`

Update `SERVER_URL` in the client `.env` to your deployed URL.

## How x402 Works Here

The x402 integration is **unchanged** from the official tutorial. Only the business logic behind the payment wall is different:

- Tutorial: `GET /weather` → returns mock weather JSON
- This project: `POST /analyze` → parses resume + calls Groq → returns ATS JSON

The middleware, Algorand payment verification, and facilitator interaction are identical.

## Learn More

- [x402 Protocol](https://x402.org)
- [x402 on Algorand Tutorial](https://dev.algorand.co/resources/x402-on-algorand/)
- [Groq Console](https://console.groq.com)
- [Algorand Developer Portal](https://dev.algorand.co)
