import { ImageResponse } from "next/og";

import { BrandMark } from "@/components/brand/BrandMark";

export const size = {
  width: 32,
  height: 32,
};
export const contentType = "image/png";

/** Browser tab icon: the SecureMax mark. */
export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <BrandMark size={28} />
      </div>
    ),
    { ...size }
  );
}
