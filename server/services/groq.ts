/**
 * Groq service — sends resume + job description to Groq and returns structured ATS JSON.
 */
import Groq from "groq-sdk";
import { buildAtsPrompt } from "../prompts/atsPrompt.js";

export interface AtsAnalysis {
    matchScore: number;
    technicalSkills: {
        matched: string[];
        missing: string[];
    };
    softSkills: string[];
    experienceFit: string;
    recommendation: string;
    summary: string;
    improvements: string[];
    interviewProbability: string;
}

let groqClient: Groq | null = null;

function getGroqClient(): Groq {
    if (!groqClient) {
        const apiKey = process.env.GROQ_API_KEY;
        if (!apiKey) throw new Error("GROQ_API_KEY environment variable is not set.");
        groqClient = new Groq({ apiKey });
    }
    return groqClient;
}

/**
 * Run ATS analysis via Groq.
 * Uses llama-3.3-70b-versatile for high-quality structured output.
 */
export async function analyzeWithGroq(
    resumeText: string,
    jobDescription: string,
): Promise<AtsAnalysis> {
    const client = getGroqClient();
    const prompt = buildAtsPrompt(resumeText, jobDescription);

    const completion = await client.chat.completions.create({
        model: "llama-3.3-70b-versatile",
        messages: [
            {
                role: "system",
                content:
                    "You are a precise ATS analysis engine. Return ONLY valid JSON with no markdown, no commentary, no extra whitespace outside the JSON.",
            },
            {
                role: "user",
                content: prompt,
            },
        ],
        temperature: 0.1, // Low temperature for consistent, deterministic output
        max_tokens: 2048,
        response_format: { type: "json_object" },
    });

    const raw = completion.choices[0]?.message?.content;
    if (!raw) throw new Error("Groq returned an empty response.");

    let parsed: AtsAnalysis;
    try {
        parsed = JSON.parse(raw) as AtsAnalysis;
    } catch {
        throw new Error(`Groq response was not valid JSON: ${raw.slice(0, 200)}`);
    }

    // Validate required fields
    const required: (keyof AtsAnalysis)[] = [
        "matchScore",
        "technicalSkills",
        "softSkills",
        "experienceFit",
        "recommendation",
        "summary",
        "improvements",
        "interviewProbability",
    ];
    for (const field of required) {
        if (parsed[field] === undefined) {
            throw new Error(`Groq response is missing required field: ${field}`);
        }
    }

    return parsed;
}
