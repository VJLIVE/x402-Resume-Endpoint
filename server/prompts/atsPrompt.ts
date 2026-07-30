/**
 * ATS (Applicant Tracking System) recruiter prompt.
 * Instructs Groq to return structured JSON analysis only — no markdown, no prose.
 */
export function buildAtsPrompt(resumeText: string, jobDescription: string): string {
    return `You are a senior ATS (Applicant Tracking System) analyst and technical recruiter with 15 years of experience.

Analyze the resume against the job description below and return ONLY a valid JSON object — no markdown fences, no explanation, no prose.

RESUME:
${resumeText}

JOB DESCRIPTION:
${jobDescription}

Return exactly this JSON structure (fill every field):
{
  "matchScore": <integer 0-100>,
  "technicalSkills": {
    "matched": [<list of technical skills found in both resume and JD>],
    "missing": [<list of technical skills in JD but absent from resume>]
  },
  "softSkills": [<soft skills demonstrated in resume relevant to JD>],
  "experienceFit": "<None | Weak | Moderate | Strong | Excellent>",
  "recommendation": "<Reject | Maybe | Phone Screen | Interview | Fast Track>",
  "summary": "<2-3 sentence ATS summary of overall fit>",
  "improvements": [<actionable bullet suggestions to improve the resume for this role>],
  "interviewProbability": "<percentage string e.g. '72%'>"
}

Scoring guidelines:
- matchScore: weight technical skills 50%, experience 30%, education/projects 20%
- Be specific in matched/missing lists — use exact technology names from the JD
- improvements must be concrete (e.g. "Add Kubernetes experience section", not "improve skills")
- Return ONLY the JSON object, nothing else.`;
}
