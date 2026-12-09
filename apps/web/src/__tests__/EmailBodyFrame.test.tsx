import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import { EmailBodyFrame } from "@/components/ui/EmailBodyFrame";

describe("EmailBodyFrame", () => {
  it("renders stored email HTML in a frame that cannot run scripts", () => {
    const { container } = render(<EmailBodyFrame html="<p>Hello</p><script>alert(1)</script>" title="Offer" />);
    const frame = container.querySelector("iframe");
    expect(frame).not.toBeNull();
    const sandbox = frame!.getAttribute("sandbox") ?? "";
    // Scripts, forms and top-level navigation stay blocked
    expect(sandbox).not.toContain("allow-scripts");
    expect(sandbox).not.toContain("allow-forms");
    expect(sandbox).not.toContain("allow-top-navigation");
    expect(frame!.getAttribute("title")).toBe("Offer");
    // Links open in a new tab instead of inside the frame
    expect(frame!.getAttribute("srcdoc")).toContain('<base target="_blank">');
  });
});
