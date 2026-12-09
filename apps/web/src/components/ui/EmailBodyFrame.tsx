"use client";

import { useCallback, useRef, useState } from "react";

// Links open in a new tab; plain bodies get the app's type styles
const FRAME_HEAD =
  '<base target="_blank"><style>body{margin:12px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.6;color:#3a3a42}</style>';

interface EmailBodyFrameProps {
  html: string;
  title?: string;
  /** Height used until the email has loaded and been measured. */
  initialHeight?: number;
}

/**
 * Shows stored email HTML in a sandboxed frame. Scripts, forms and popups are
 * blocked, so an email body can never run code inside the HR app. The frame
 * grows to fit the email once it has loaded.
 */
export function EmailBodyFrame({ html, title = "Email content", initialHeight = 320 }: EmailBodyFrameProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(initialHeight);

  const handleLoad = useCallback(() => {
    // allow-same-origin (without allow-scripts) lets us read the height only
    const doc = frameRef.current?.contentDocument;
    if (doc?.body) {
      // Measure the content, not the frame, so short emails get a short frame
      setHeight(Math.max(80, doc.body.scrollHeight + 24));
    }
  }, []);

  return (
    <iframe
      ref={frameRef}
      title={title}
      srcDoc={`${FRAME_HEAD}${html}`}
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      onLoad={handleLoad}
      className="w-full rounded-lg border border-gray-200 bg-white"
      style={{ height }}
    />
  );
}
