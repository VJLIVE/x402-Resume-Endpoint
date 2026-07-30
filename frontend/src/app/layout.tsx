import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
    title: "AI Resume Scorer — x402 on Algorand",
    description: "Pay-per-use ATS resume analysis powered by x402, Algorand TestNet, and Groq AI",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}
