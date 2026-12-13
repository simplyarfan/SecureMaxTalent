import { ImageResponse } from "next/og";

import { BrandMark } from "@/components/brand/BrandMark";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

/**
 * Home screen icon for iPhone and iPad. Link previews and Vercel's project
 * avatar also pick this up, so it carries the SecureMax mark on white.
 * iOS rounds the corners itself, so the square stays square.
 */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#ffffff",
        }}
      >
        <BrandMark size={128} />
      </div>
    ),
    { ...size }
  );
}
