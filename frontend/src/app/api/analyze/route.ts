/**
 * POST /api/analyze
 *
 * Next.js Route Handler — acts as an x402-aware proxy to the Render backend.
 *
 * Flow:
 *   1. Receive multipart/form-data from the browser (resume file + job description)
 *   2. Build the x402 client using the demo wallet mnemonic (server-side env var)
 *   3. POST to BACKEND_URL/analyze — server returns HTTP 402
 *   4. wrapFetchWithPayment() signs the payment on Algorand TestNet and retries
 *   5. Forward the ATS analysis JSON back to the browser
 *   6. Include payment metadata so the frontend can display proof of payment
 */

import { NextRequest, NextResponse } from "next/server";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { toClientAvmSigner, ExactAvmScheme } from "@x402/avm";
import {
    ed25519SigningKeyFromWrappedSecret,
    type WrappedEd25519Seed,
} from "@algorandfoundation/algokit-utils/crypto";
import { seedFromMnemonic } from "@algorandfoundation/algokit-utils/algo25";

// Wildcard network pattern — matches any algorand: network string regardless of
// whether the server sends the short or full-length genesis hash.
const ALGORAND_NETWORK_WILDCARD = "algorand:*";

// ── Build x402 client (once per cold start) ───────────────────────────────────

async function buildSecretKey(mnemonic: string): Promise<string> {
    const seed = seedFromMnemonic(mnemonic);
    const seedCopy = new Uint8Array(seed);
    const wrappedSeed: WrappedEd25519Seed = { ed25519Seed: async () => seed };
    const wrappedSecret = await ed25519SigningKeyFromWrappedSecret(wrappedSeed);
    return Buffer.concat([
        Buffer.from(seedCopy),
        Buffer.from(wrappedSecret.ed25519Pubkey),
    ]).toString("base64");
}

let cachedFetch: ReturnType<typeof wrapFetchWithPayment> | null = null;
let cachedWalletAddress: string | null = null;

async function getPaymentFetch() {
    if (cachedFetch) return { fetchWithPayment: cachedFetch, walletAddress: cachedWalletAddress };

    const mnemonic = process.env.AVM_MNEMONIC;
    if (!mnemonic) throw new Error("AVM_MNEMONIC environment variable is not set.");

    const secretKey = await buildSecretKey(mnemonic);
    const avmSigner = toClientAvmSigner(secretKey);

    const client = new x402Client();
    // Register with wildcard to match any Algorand network string the server sends
    client.register(ALGORAND_NETWORK_WILDCARD, new ExactAvmScheme(avmSigner));

    cachedFetch = wrapFetchWithPayment(fetch, client);
    cachedWalletAddress = avmSigner.address;

    return { fetchWithPayment: cachedFetch, walletAddress: cachedWalletAddress };
}

// ── Route handler ─────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
    const backendUrl = process.env.BACKEND_URL;
    if (!backendUrl) {
        return NextResponse.json({ error: "BACKEND_URL is not configured." }, { status: 500 });
    }

    // Parse the incoming multipart form from the browser
    let formData: FormData;
    try {
        formData = await req.formData();
    } catch {
        return NextResponse.json({ error: "Failed to parse form data." }, { status: 400 });
    }

    const resumeField = formData.get("resume");
    const jobDescription = formData.get("jobDescription");

    if (!resumeField) {
        return NextResponse.json({ error: "Missing 'resume' field." }, { status: 400 });
    }
    if (!jobDescription || typeof jobDescription !== "string" || jobDescription.trim() === "") {
        return NextResponse.json({ error: "Missing or empty 'jobDescription' field." }, { status: 400 });
    }

    // Build the outgoing payload for the backend
    // Resume can be a File (PDF/DOCX) or plain text string
    let resumePayload: string;
    if (resumeField instanceof File) {
        const arrayBuffer = await resumeField.arrayBuffer();
        resumePayload = Buffer.from(arrayBuffer).toString("base64");
    } else {
        resumePayload = resumeField.trim();
    }

    // Get the x402-aware fetch
    let fetchWithPayment: ReturnType<typeof wrapFetchWithPayment>;
    let walletAddress: string | null;
    try {
        ({ fetchWithPayment, walletAddress } = await getPaymentFetch());
    } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to initialize payment client.";
        return NextResponse.json({ error: msg }, { status: 500 });
    }

    // Call the backend — x402 middleware handles 402 → pay → retry transparently
    let backendResponse: Response;
    try {
        backendResponse = await fetchWithPayment(`${backendUrl}/analyze`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                resume: resumePayload,
                jobDescription: jobDescription.trim(),
            }),
        });
    } catch (err) {
        const msg = err instanceof Error ? err.message : "Network error reaching backend.";
        return NextResponse.json({ error: `Backend unreachable: ${msg}` }, { status: 502 });
    }

    if (!backendResponse.ok) {
        let errBody = "";
        try { errBody = await backendResponse.text(); } catch { /* ignore */ }
        return NextResponse.json(
            { error: `Backend returned ${backendResponse.status}: ${errBody}` },
            { status: backendResponse.status },
        );
    }

    // Parse ATS analysis from backend
    let analysis: unknown;
    try {
        analysis = await backendResponse.json();
    } catch {
        return NextResponse.json({ error: "Backend returned invalid JSON." }, { status: 502 });
    }

    // Extract payment settlement proof from response headers
    const paymentSettlement = backendResponse.headers.get("x-payment-response");

    return NextResponse.json({
        analysis,
        meta: {
            walletAddress,
            paymentSettlement: paymentSettlement ?? null,
            backendUrl,
            paidAmount: "$0.50 USDC",
            network: "Algorand TestNet",
        },
    });
}
