/**
 * POST /analyze route handler.
 * This handler only executes after x402 payment middleware has verified payment.
 *
 * Accepts two content types:
 *
 * 1. multipart/form-data  (Postman file upload)
 *    Fields:
 *      - resume         : File (PDF or DOCX) OR text field (plain text)
 *      - jobDescription : text field
 *
 * 2. application/json  (programmatic / CLI clients)
 *    Body:
 *      { "resume": "<base64-encoded PDF/DOCX or plain text>", "jobDescription": "..." }
 *
 * Response:
 *   AtsAnalysis JSON object
 */
import { Hono } from "hono";
import { parseResumeBuffer, parseResume } from "../services/resumeParser.js";
import { analyzeWithGroq } from "../services/groq.js";

const analyzeRoute = new Hono();

analyzeRoute.post("/analyze", async (c) => {
    const contentType = c.req.header("content-type") ?? "";

    let resumeInput: string | Buffer;
    let resumeFilename: string | undefined;
    let jobDescription: string | undefined;

    // ── multipart/form-data ──────────────────────────────────────────────────
    if (contentType.includes("multipart/form-data")) {
        let formData: FormData;
        try {
            formData = await c.req.formData();
        } catch {
            return c.json({ error: "Failed to parse multipart form data." }, 400);
        }

        const resumeField = formData.get("resume");
        const jdField = formData.get("jobDescription");

        if (!resumeField) {
            return c.json({ error: "Missing 'resume' field in form data." }, 400);
        }
        if (!jdField || typeof jdField !== "string" || jdField.trim() === "") {
            return c.json({ error: "Missing or empty 'jobDescription' field in form data." }, 400);
        }

        jobDescription = jdField.trim();

        if (resumeField instanceof File) {
            // File upload — read raw bytes and pass buffer directly to parser
            const arrayBuffer = await resumeField.arrayBuffer();
            resumeInput = Buffer.from(arrayBuffer);
            resumeFilename = resumeField.name;
        } else {
            // Plain text field
            resumeInput = resumeField.trim();
        }

    // ── application/json ─────────────────────────────────────────────────────
    } else {
        let body: { resume?: string; jobDescription?: string };
        try {
            body = await c.req.json();
        } catch {
            return c.json({ error: "Request body must be valid JSON." }, 400);
        }

        const { resume, jobDescription: jd } = body;

        if (!resume || typeof resume !== "string" || resume.trim() === "") {
            return c.json({ error: "Missing or empty 'resume' field." }, 400);
        }
        if (!jd || typeof jd !== "string" || jd.trim() === "") {
            return c.json({ error: "Missing or empty 'jobDescription' field." }, 400);
        }

        resumeInput = resume;
        jobDescription = jd;
    }

    // ── Parse resume to plain text ────────────────────────────────────────────
    let resumeText: string;
    try {
        if (Buffer.isBuffer(resumeInput)) {
            resumeText = await parseResumeBuffer(resumeInput, resumeFilename);
        } else {
            resumeText = await parseResume(resumeInput);
        }
    } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to parse resume.";
        return c.json({ error: `Resume parsing failed: ${message}` }, 422);
    }

    if (resumeText.length < 50) {
        return c.json(
            { error: "Resume text is too short to analyze. Please provide a more detailed resume." },
            422,
        );
    }

    // ── Run ATS analysis via Groq ─────────────────────────────────────────────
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
