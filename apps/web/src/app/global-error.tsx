"use client";

/**
 * Last-resort error page, used when the root layout itself fails.
 * It replaces the whole document, so it carries its own minimal styles.
 */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif", background: "#fff", color: "#0b0b0f" }}>
        <main style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
          <div style={{ maxWidth: 420 }}>
            <h1 style={{ fontSize: 28, margin: "0 0 12px" }}>Something went wrong.</h1>
            <p style={{ color: "#5c5c66", margin: "0 0 24px", lineHeight: 1.6 }}>
              Please try again. If it keeps happening, come back in a few minutes.
            </p>
            <button
              type="button"
              onClick={reset}
              style={{ background: "#e31b23", color: "#fff", border: 0, borderRadius: 8, padding: "12px 20px", fontSize: 15, cursor: "pointer" }}
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
