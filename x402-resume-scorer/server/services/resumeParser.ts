/**
 * Resume parser service.
 * Supports PDF (via pdf-parse), DOCX (via mammoth), and plain text.
 * Input is a base64-encoded file or a raw text string.
 */
import pdfParse from "pdf-parse";
import mammoth from "mammoth";

export type ResumeFormat = "pdf" | "docx" | "text";

/**
 * Detect file format from base64 magic bytes or assume text.
 */
function detectFormat(data: string): ResumeFormat {
    // Base64-encoded PDF starts with "JVBERi" (the %PDF- magic)
    if (data.startsWith("JVBERi")) return "pdf";
    // Base64-encoded DOCX (ZIP) starts with "UEsD"
    if (data.startsWith("UEsD")) return "docx";
    return "text";
}

/**
 * Parse a resume from base64 or plain text into a UTF-8 string.
 */
export async function parseResume(input: string): Promise<string> {
    const format = detectFormat(input);

    if (format === "text") {
        // Already plain text — trim and return
        return input.trim();
    }

    const buffer = Buffer.from(input, "base64");

    if (format === "pdf") {
        const result = await pdfParse(buffer);
        const text = result.text.trim();
        if (!text) throw new Error("PDF parsed but no text was extracted. The PDF may be image-only.");
        return text;
    }

    if (format === "docx") {
        const result = await mammoth.extractRawText({ buffer });
        const text = result.value.trim();
        if (!text) throw new Error("DOCX parsed but no text was extracted.");
        return text;
    }

    throw new Error("Unsupported resume format.");
}
