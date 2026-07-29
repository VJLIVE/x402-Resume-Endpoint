/**
 * POST /analyze route handler.
 * This handler only executes after x402 payment middleware has verified payment.
 *
 * Request body:
 *   { "resume": "<base64 or plain text>", "jobDescription": "..." }
 *
 * Response:
 *   AtsAnalysis JSON object
 */
import { Hono } from "hono";
import { parseResume } from "../services/resumeParser.js";
import { analyzeWithGroq } from "../services/groq.js";

const analyzeRoute = new Hono();

analyzeRoute.post("/analyze", async (c) => {
    let body: { resume?: string; jobDescription?: string };

    try {
        body = await c.req.json();
    } catch {
        return c.json({ error: "Request body must be valid JSON." }, 400);
    }

    const { resume, jobDescription } = body;

    if (!resume || typeof resume !== "string" || resume.trim() === "") {
        return c.json({ error: "Missing or empty 'resume' field." }, 400);
    }

    if (!jobDescription || typeof jobDescription !== "string" || jobDescription.trim() === "") {
        return c.json({ error: "Missing or empty 'jobDescription' field." }, 400);
    }

    // Parse the resume into plain text (PDF / DOCX / text)
    let resumeText: string;
    try {
        resumeText = await parseResume(resume);
    } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to parse resume.";
        return c.json({ error: `Resume parsing failed: ${message}` }, 422);
    }

    if (resumeText.length < 50) {
        return c.json({ error: "Resume text is too short to analyze. Please provide a more detailed resume." }, 422);
    }

    // Run ATS analysis via Groq
    let analysis;
    try {
        analysis = await analyzeWithGroq(resumeText, jobDescription);
    } catch (err) {
        const message = err instanceof Error ? err.message : "Groq analysis failed.";
        console.error("[/analyze] Groq error:", message);
        return c.json({ error: `AI analysis failed: ${message}` }, 500);
    }

    return c.json(analysis, 200);
});

export { analyzeRoute };
