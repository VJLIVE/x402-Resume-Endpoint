/**
 * x402 Resume Scorer — CLI Client
 *
 * Demonstrates the full x402 payment flow:
 *   1. POST /analyze (no payment header)
 *   2. Server returns HTTP 402 Payment Required
 *   3. wrapFetchWithPayment() handles payment automatically on Algorand TestNet
 *   4. Client retries with payment proof
 *   5. Server verifies → returns ATS analysis JSON
 *
 * Usage:
 *   Set AVM_MNEMONIC and SERVER_URL in .env, then:
 *     pnpm start
 */
import { config } from "dotenv";
import { x402Client, wrapFetchWithPayment, x402HTTPClient } from "@x402/fetch";
import { toClientAvmSigner, ExactAvmScheme, ALGORAND_TESTNET_CAIP2 } from "@x402/avm";
import {
    ed25519SigningKeyFromWrappedSecret,
    type WrappedEd25519Seed,
} from "@algorandfoundation/algokit-utils/crypto";
import { seedFromMnemonic } from "@algorandfoundation/algokit-utils/algo25";

config();

// ── Sample resume and job description for demonstration ───────────────────────

const SAMPLE_RESUME = `
Jane Smith
jane.smith@email.com | github.com/janesmith | linkedin.com/in/janesmith

SUMMARY
Full-stack software engineer with 5 years of experience building scalable web applications.
Strong background in TypeScript, React, and Node.js. Passionate about clean architecture
and developer experience.

EXPERIENCE
Senior Software Engineer — Acme Corp (2021–Present)
- Led migration of monolith to microservices using Node.js and Docker
- Built real-time dashboard with React and WebSockets serving 50k daily users
- Mentored 3 junior engineers and conducted weekly code reviews
- Implemented CI/CD pipelines using GitHub Actions

Software Engineer — StartupXYZ (2019–2021)
- Developed RESTful APIs with Express.js and PostgreSQL
- Integrated third-party payment APIs (Stripe, PayPal)
- Reduced page load time by 40% through performance optimizations

SKILLS
Languages: TypeScript, JavaScript, Python, SQL
Frontend: React, Next.js, Tailwind CSS, HTML5
Backend: Node.js, Express, REST APIs, GraphQL
Infrastructure: Docker, AWS (EC2, S3, Lambda), GitHub Actions
Databases: PostgreSQL, MongoDB, Redis

EDUCATION
B.Sc. Computer Science — State University (2019)

PROJECTS
- Open-source TypeScript utility library (1.2k GitHub stars)
- Personal finance tracker built with Next.js and Plaid API
`.trim();

const SAMPLE_JD = `
Senior Full Stack Engineer — TechCorp

We are looking for a Senior Full Stack Engineer to join our platform team.

Requirements:
- 4+ years of professional software engineering experience
- Strong proficiency in TypeScript and React
- Experience with Node.js and building RESTful or GraphQL APIs
- Familiarity with cloud platforms (AWS or GCP)
- Experience with containerization (Docker, Kubernetes)
- Strong communication and teamwork skills
- Experience with PostgreSQL or similar relational databases
- CI/CD pipeline experience

Nice to have:
- Kubernetes orchestration experience
- Experience with real-time systems (WebSockets, SSE)
- Open source contributions

Responsibilities:
- Design and build scalable backend services
- Collaborate with product and design teams
- Participate in architecture decisions
- Mentor junior team members
`.trim();

// ── x402 client setup (mirrors x402-basic-tutorial/client/index.ts) ───────────

async function getSecretKeyFromMnemonic(mnemonic: string): Promise<string> {
    const seed = seedFromMnemonic(mnemonic);
    const seedCopy = new Uint8Array(seed);
    // WrappedEd25519Seed API changed in algokit-utils beta:
    //   old: { unwrapEd25519Seed, wrapEd25519Seed }
    //   new: { ed25519Seed, wrap? }
    const wrappedSeed: WrappedEd25519Seed = {
        ed25519Seed: async () => seed,
    };
    const wrappedSecret = await ed25519SigningKeyFromWrappedSecret(wrappedSeed);
    return Buffer.concat([
        Buffer.from(seedCopy),
        Buffer.from(wrappedSecret.ed25519Pubkey),
    ]).toString("base64");
}

async function main(): Promise<void> {
    const mnemonic = process.env.AVM_MNEMONIC;
    if (!mnemonic) {
        throw new Error("Missing AVM_MNEMONIC in .env");
    }

    const serverUrl = process.env.SERVER_URL ?? "http://localhost:3000";
    const analyzeUrl = `${serverUrl}/analyze`;

    console.log("🔑  Setting up Algorand signer...");
    const secretKey = await getSecretKeyFromMnemonic(mnemonic);
    const avmSigner = toClientAvmSigner(secretKey);

    // Build x402 client — same pattern as the basic tutorial
    const client = new x402Client();
    client.register(ALGORAND_TESTNET_CAIP2, new ExactAvmScheme(avmSigner));

    console.log(`💳  Wallet address : ${avmSigner.address}`);
    console.log(`🎯  Endpoint       : ${analyzeUrl}`);
    console.log(`\n📄  Sending resume for ATS analysis...`);
    console.log(`    (First request will receive HTTP 402; payment is automatic)\n`);

    // wrapFetchWithPayment transparently handles the 402 → pay → retry cycle
    const fetchWithPayment = wrapFetchWithPayment(fetch, client);

    const response = await fetchWithPayment(analyzeUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            resume: SAMPLE_RESUME,
            jobDescription: SAMPLE_JD,
        }),
    });

    if (!response.ok) {
        const err = await response.text();
        console.error(`❌ Request failed [${response.status}]:`, err);
        process.exit(1);
    }

    // Print payment settlement proof
    const paymentResponse = new x402HTTPClient(client).getPaymentSettleResponse(
        (name) => response.headers.get(name),
    );
    console.log("💳  Payment settled:", JSON.stringify(paymentResponse, null, 2));

    // Print the ATS analysis
    const analysis = await response.json();
    console.log("\n✅  ATS Analysis Result:");
    console.log("─".repeat(50));
    console.log(`  Match Score          : ${analysis.matchScore}/100`);
    console.log(`  Interview Probability: ${analysis.interviewProbability}`);
    console.log(`  Experience Fit       : ${analysis.experienceFit}`);
    console.log(`  Recommendation       : ${analysis.recommendation}`);
    console.log(`\n  Matched Skills  : ${analysis.technicalSkills?.matched?.join(", ") || "none"}`);
    console.log(`  Missing Skills  : ${analysis.technicalSkills?.missing?.join(", ") || "none"}`);
    console.log(`  Soft Skills     : ${analysis.softSkills?.join(", ") || "none"}`);
    console.log(`\n  Summary:\n  ${analysis.summary}`);
    console.log(`\n  Improvements:`);
    (analysis.improvements as string[])?.forEach((item, i) => {
        console.log(`    ${i + 1}. ${item}`);
    });
    console.log("─".repeat(50));
    console.log("\n📦  Full JSON response:");
    console.log(JSON.stringify(analysis, null, 2));
}

main().catch((err: Error) => {
    console.error("Error:", err.message);
    process.exit(1);
});
