/**
 * Resume parser service.
 * Supports PDF (via pdf-parse), DOCX (via mammoth), and plain text.
 *
 * Two entry points:
 *   - parseResume(input)         : base64-encoded string or raw plain text
 *   - parseResumeBuffer(buf, fn) : raw Buffer from a multipart file upload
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
 * Detect format from a raw Buffer using magic bytes.
 * Falls back to filename extension if magic bytes are inconclusive.
 */
function detectFormatFromBuffer(buf: Buffer, filename?: string): ResumeFormat {
    // PDF magic: %PDF- = 0x25 0x50 0x44 0x46 0x2D
    if (buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46) {
        return "pdf";
    }
    // ZIP/DOCX magic: PK = 0x50 0x4B 0x03 0x04
    if (buf[0] === 0x50 && buf[1] === 0x4B && buf[2] === 0x03 && buf[3] === 0x04) {
        return "docx";
    }
    // Fallback to filename extension
    if (filename) {
        const ext = filename.split(".").pop()?.toLowerCase();
        if (ext === "pdf") return "pdf";
        if (ext === "docx") return "docx";
    }
    return "text";
}

/**
 * Parse a resume from a raw Buffer (e.g. from a multipart file upload).
 */
export async function parseResumeBuffer(buf: Buffer, filename?: string): Promise<string> {
    const format = detectFormatFromBuffer(buf, filename);

    if (format === "pdf") {
        const result = await pdfParse(buf);
        const text = result.text.trim();
        if (!text) throw new Error("PDF parsed but no text was extracted. The PDF may be image-only.");
        return text;
    }

    if (format === "docx") {
        const result = await mammoth.extractRawText({ buffer: buf });
        const text = result.value.trim();
        if (!text) throw new Error("DOCX parsed but no text was extracted.");
        return text;
    }

    // Treat as plain text buffer
    return buf.toString("utf-8").trim();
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
