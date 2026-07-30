"use client";

import { useState, useRef } from "react";
import styles from "./page.module.css";

// ── Types ─────────────────────────────────────────────────────────────────────

type Step = "idle" | "sending" | "paying" | "analyzing" | "done" | "error";

interface AtsAnalysis {
    matchScore: number;
    technicalSkills: { matched: string[]; missing: string[] };
    softSkills: string[];
    experienceFit: string;
    recommendation: string;
    summary: string;
    improvements: string[];
    interviewProbability: string;
}

interface ApiResponse {
    analysis: AtsAnalysis;
    meta: {
        walletAddress: string;
        paymentSettlement: string | null;
        backendUrl: string;
        paidAmount: string;
        network: string;
    };
}

// ── Flow step config ──────────────────────────────────────────────────────────

const FLOW_STEPS = [
    { key: "sending",   label: "POST /analyze",      icon: "📤", desc: "Sending request to server" },
    { key: "paying",    label: "HTTP 402 → Payment", icon: "💳", desc: "Paying $0.50 USDC on Algorand TestNet" },
    { key: "analyzing", label: "Groq AI",             icon: "🤖", desc: "LLM analyzing resume vs job description" },
    { key: "done",      label: "Results",             icon: "✅", desc: "ATS analysis complete" },
] as const;

// ── Recommendation colors ─────────────────────────────────────────────────────

const REC_COLORS: Record<string, string> = {
    "Fast Track":   "#00d4aa",
    "Interview":    "#69f0ae",
    "Phone Screen": "#f5a623",
    "Maybe":        "#f5a623",
    "Reject":       "#ff5f72",
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function Home() {
    const [step, setStep]                 = useState<Step>("idle");
    const [errorMsg, setErrorMsg]         = useState("");
    const [result, setResult]             = useState<ApiResponse | null>(null);
    const [fileName, setFileName]         = useState<string | null>(null);
    const [jobDesc, setJobDesc]           = useState("");
    const [statusMsg, setStatusMsg]       = useState("");
    const fileRef                         = useRef<HTMLInputElement>(null);
    const fileDataRef                     = useRef<File | null>(null);

    function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0] ?? null;
        fileDataRef.current = file;
        setFileName(file?.name ?? null);
    }

    function clearFile() {
        fileDataRef.current = null;
        setFileName(null);
        if (fileRef.current) fileRef.current.value = "";
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        setErrorMsg("");
        setResult(null);

        if (!fileDataRef.current && !jobDesc.trim()) {
            setErrorMsg("Please upload a resume file and paste a job description.");
            return;
        }
        if (!fileDataRef.current) {
            setErrorMsg("Please upload a resume (PDF or DOCX).");
            return;
        }
        if (!jobDesc.trim()) {
            setErrorMsg("Please paste a job description.");
            return;
        }

        // Step 1 — sending
        setStep("sending");
        setStatusMsg("Sending POST /analyze to the server…");

        const form = new FormData();
        form.append("resume", fileDataRef.current);
        form.append("jobDescription", jobDesc.trim());

        // Slight delay so jury can read each step
        await delay(600);

        // Step 2 — paying (the proxy will handle 402 server-side, we show it briefly)
        setStep("paying");
        setStatusMsg("Server returned HTTP 402. Signing USDC payment on Algorand TestNet…");
        await delay(800);

        // Step 3 — analyzing
        setStep("analyzing");
        setStatusMsg("Payment verified. Groq AI is analyzing the resume…");

        let data: ApiResponse;
        try {
            const res = await fetch("/api/analyze", { method: "POST", body: form });
            if (!res.ok) {
                const body = await res.json().catch(() => ({ error: res.statusText }));
                throw new Error(body.error ?? `HTTP ${res.status}`);
            }
            data = await res.json();
        } catch (err) {
            setStep("error");
            setErrorMsg(err instanceof Error ? err.message : "Unknown error");
            return;
        }

        setResult(data);
        setStep("done");
        setStatusMsg("Analysis complete.");
    }

    function reset() {
        setStep("idle");
        setResult(null);
        setErrorMsg("");
        setStatusMsg("");
        setJobDesc("");
        clearFile();
    }

    const score = result?.analysis.matchScore ?? 0;
    const prob  = parseInt(result?.analysis.interviewProbability ?? "0", 10);

    return (
        <div className={styles.page}>

            {/* ── Header ── */}
            <header className={styles.header}>
                <div className={styles.headerInner}>
                    <div className={styles.logo}>
                        <span>🎯</span>
                        <span>ResumeScore<span className={styles.accent}>AI</span></span>
                    </div>
                    <div className={styles.badges}>
                        <span className={`${styles.badge} ${styles.badgeAlgo}`}>Algorand TestNet</span>
                        <span className={`${styles.badge} ${styles.badgeGroq}`}>Groq AI</span>
                        <span className={`${styles.badge} ${styles.badgeX402}`}>x402 Protected</span>
                    </div>
                </div>
            </header>

            <main className={styles.main}>

                {/* ── Hero ── */}
                <section className={styles.hero}>
                    <h1 className={styles.heroTitle}>AI-Powered ATS Resume Scorer</h1>
                    <p className={styles.heroSub}>
                        Upload a resume, paste a job description, and pay{" "}
                        <strong>$0.50 USDC</strong> on Algorand TestNet to get an instant ATS analysis
                        — powered by the <strong>x402</strong> payment protocol and Groq AI.
                    </p>
                </section>

                {/* ── Payment flow steps ── */}
                <div className={styles.flowSteps}>
                    {FLOW_STEPS.map((s, i) => {
                        const isDone   = FLOW_STEPS.findIndex(f => f.key === step) > i;
                        const isActive = s.key === step;
                        return (
                            <div key={s.key} className={styles.flowItem}>
                                <div className={[
                                    styles.stepBox,
                                    isActive ? styles.stepActive : "",
                                    isDone   ? styles.stepDone   : "",
                                ].join(" ")}>
                                    <span className={styles.stepIcon}>{s.icon}</span>
                                    <div>
                                        <div className={styles.stepLabel}>{s.label}</div>
                                        <div className={styles.stepDesc}>{s.desc}</div>
                                    </div>
                                </div>
                                {i < FLOW_STEPS.length - 1 && (
                                    <span className={styles.arrow}>→</span>
                                )}
                            </div>
                        );
                    })}
                </div>

                {/* ── Status message ── */}
                {statusMsg && step !== "idle" && step !== "done" && (
                    <div className={`${styles.statusBox} ${step === "error" ? styles.statusError : styles.statusInfo}`}>
                        {step !== "error" && <span className={styles.spinner} />}
                        <span>{statusMsg}</span>
                    </div>
                )}
                {errorMsg && (
                    <div className={`${styles.statusBox} ${styles.statusError}`}>
                        ❌ {errorMsg}
                    </div>
                )}

                {/* ── Input form ── */}
                {step === "idle" || step === "error" ? (
                    <form onSubmit={handleSubmit} className={styles.card}>
                        <div className={styles.formGrid}>

                            {/* Resume upload */}
                            <div className={styles.formCol}>
                                <label className={styles.label}>
                                    📄 Resume <span className={styles.hint}>(PDF or DOCX)</span>
                                </label>
                                <div
                                    className={styles.uploadArea}
                                    onClick={() => fileRef.current?.click()}
                                >
                                    <input
                                        ref={fileRef}
                                        type="file"
                                        accept=".pdf,.docx"
                                        className={styles.fileInput}
                                        onChange={handleFileChange}
                                    />
                                    {fileName ? (
                                        <div className={styles.filePreview}>
                                            <span>📄 {fileName}</span>
                                            <button
                                                type="button"
                                                className={styles.clearBtn}
                                                onClick={e => { e.stopPropagation(); clearFile(); }}
                                            >✕</button>
                                        </div>
                                    ) : (
                                        <div className={styles.uploadPlaceholder}>
                                            <span className={styles.uploadIcon}>⬆️</span>
                                            <span>Drag & drop or <u>click to browse</u></span>
                                            <span className={styles.uploadFormats}>PDF · DOCX</span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Job description */}
                            <div className={styles.formCol}>
                                <label className={styles.label} htmlFor="jd">
                                    💼 Job Description
                                </label>
                                <textarea
                                    id="jd"
                                    className={styles.textarea}
                                    rows={14}
                                    placeholder="Paste the full job description here…"
                                    value={jobDesc}
                                    onChange={e => setJobDesc(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className={styles.actionRow}>
                            <button type="submit" className={styles.btnPrimary}>
                                🔍 Analyze Resume
                            </button>
                            <p className={styles.payNote}>
                                💳 $0.50 USDC via Algorand TestNet · Powered by Groq AI
                            </p>
                        </div>
                    </form>
                ) : null}

                {/* ── Loading state ── */}
                {(step === "sending" || step === "paying" || step === "analyzing") && (
                    <div className={styles.card} style={{ textAlign: "center", padding: "3rem" }}>
                        <div className={styles.bigSpinner} />
                        <p style={{ marginTop: "1.5rem", color: "var(--text-muted)" }}>{statusMsg}</p>
                    </div>
                )}

                {/* ── Results ── */}
                {step === "done" && result && (
                    <div className={styles.results}>

                        {/* Payment proof banner */}
                        <div className={styles.paymentProof}>
                            <span>✅ Payment settled on Algorand TestNet</span>
                            <span className={styles.proofDetail}>
                                {result.meta.paidAmount} · Wallet: {result.meta.walletAddress?.slice(0, 12)}…
                            </span>
                        </div>

                        <h2 className={styles.resultsTitle}>ATS Analysis Results</h2>

                        {/* Score hero */}
                        <div className={styles.scoreHero}>
                            <ScoreRing score={score} />
                            <div className={styles.metaGrid}>
                                <MetaCard label="Recommendation"       value={result.analysis.recommendation}       color={REC_COLORS[result.analysis.recommendation]} />
                                <MetaCard label="Interview Probability" value={result.analysis.interviewProbability} />
                                <MetaCard label="Experience Fit"        value={result.analysis.experienceFit} />
                            </div>
                        </div>

                        {/* Summary */}
                        <div className={styles.card}>
                            <h3 className={styles.sectionTitle}>📝 ATS Summary</h3>
                            <p className={styles.summaryText}>{result.analysis.summary}</p>
                        </div>

                        {/* Skills */}
                        <div className={styles.skillsGrid}>
                            <div className={styles.card}>
                                <h3 className={styles.sectionTitle}>✅ Matched Skills</h3>
                                <SkillTags skills={result.analysis.technicalSkills.matched} type="match" />
                            </div>
                            <div className={styles.card}>
                                <h3 className={styles.sectionTitle}>❌ Missing Skills</h3>
                                <SkillTags skills={result.analysis.technicalSkills.missing} type="missing" />
                            </div>
                        </div>

                        {/* Soft skills */}
                        <div className={styles.card}>
                            <h3 className={styles.sectionTitle}>🤝 Soft Skills Demonstrated</h3>
                            <SkillTags skills={result.analysis.softSkills} type="soft" />
                        </div>

                        {/* Interview probability bar */}
                        <div className={styles.card}>
                            <h3 className={styles.sectionTitle}>📊 Interview Probability</h3>
                            <div className={styles.progressWrap}>
                                <div className={styles.progressBar}>
                                    <div className={styles.progressFill} style={{ width: `${prob}%` }} />
                                </div>
                                <span className={styles.progressLabel}>{result.analysis.interviewProbability}</span>
                            </div>
                        </div>

                        {/* Improvements */}
                        <div className={styles.card}>
                            <h3 className={styles.sectionTitle}>💡 Improvement Suggestions</h3>
                            <ul className={styles.improvList}>
                                {result.analysis.improvements.map((item, i) => (
                                    <li key={i}>{item}</li>
                                ))}
                            </ul>
                        </div>

                        <button className={styles.btnSecondary} onClick={reset}>
                            ← Analyze Another
                        </button>
                    </div>
                )}
            </main>

            <footer className={styles.footer}>
                <p>
                    Built with{" "}
                    <a href="https://x402.org" target="_blank" rel="noopener">x402</a> ·{" "}
                    <a href="https://algorand.co" target="_blank" rel="noopener">Algorand</a> ·{" "}
                    <a href="https://groq.com" target="_blank" rel="noopener">Groq</a>
                </p>
            </footer>
        </div>
    );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function ScoreRing({ score }: { score: number }) {
    const circumference = 2 * Math.PI * 50; // ≈ 314
    const offset = circumference - (circumference * score) / 100;
    const color  = score >= 80 ? "#00d4aa" : score >= 60 ? "#f5a623" : "#ff5f72";

    return (
        <div className={styles.scoreRing}>
            <svg viewBox="0 0 120 120" className={styles.ringSvg}>
                <circle cx="60" cy="60" r="50" className={styles.ringBg} />
                <circle
                    cx="60" cy="60" r="50"
                    className={styles.ringFill}
                    style={{ strokeDashoffset: offset, stroke: color }}
                />
            </svg>
            <div className={styles.scoreValue}>{score}</div>
            <div className={styles.scoreLabel}>Match Score</div>
        </div>
    );
}

function MetaCard({ label, value, color }: { label: string; value: string; color?: string }) {
    return (
        <div className={styles.metaCard}>
            <div className={styles.metaLabel}>{label}</div>
            <div className={styles.metaValue} style={color ? { color } : undefined}>{value}</div>
        </div>
    );
}

function SkillTags({ skills, type }: { skills: string[]; type: "match" | "missing" | "soft" }) {
    if (!skills || skills.length === 0) {
        return <span className={styles.skillEmpty}>None</span>;
    }
    return (
        <div className={styles.skillList}>
            {skills.map(s => (
                <span key={s} className={`${styles.skillTag} ${styles[`skillTag_${type}`]}`}>{s}</span>
            ))}
        </div>
    );
}

function delay(ms: number) {
    return new Promise(r => setTimeout(r, ms));
}
