"use client";
import { useState } from "react";

export function CopyBlock({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <h3>{label}</h3>
      <div className="code-wrap">
        <pre className="code mono">{text}</pre>
        <button
          type="button"
          className="btn"
          onClick={async () => {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          aria-label={`Salin ${label}`}
        >
          {copied ? "Tersalin ✓" : "Salin"}
        </button>
      </div>
      <span className="sr-only" aria-live="polite">{copied ? `${label} tersalin` : ""}</span>
    </div>
  );
}
