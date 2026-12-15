import { clsx } from "clsx";

/** How each kind of file is shown: a short label and its colours. */
const FILE_KINDS: { label: string; extensions: string[]; className: string }[] = [
  { label: "PDF", extensions: ["pdf"], className: "bg-red-50 text-red-700 ring-red-100" },
  { label: "DOC", extensions: ["doc", "docx", "rtf", "odt"], className: "bg-blue-50 text-blue-700 ring-blue-100" },
  { label: "XLS", extensions: ["xls", "xlsx", "csv", "ods"], className: "bg-emerald-50 text-emerald-700 ring-emerald-100" },
  { label: "PPT", extensions: ["ppt", "pptx", "odp"], className: "bg-orange-50 text-orange-700 ring-orange-100" },
  { label: "IMG", extensions: ["png", "jpg", "jpeg", "gif", "webp", "heic", "svg"], className: "bg-violet-50 text-violet-700 ring-violet-100" },
  { label: "ZIP", extensions: ["zip", "rar", "7z"], className: "bg-amber-50 text-amber-800 ring-amber-100" },
  { label: "TXT", extensions: ["txt", "md"], className: "bg-surface text-ink-muted ring-line" },
];

const OTHER_KIND = { label: "FILE", className: "bg-surface text-ink-muted ring-line" };

function kindOf(fileName: string) {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return FILE_KINDS.find((k) => k.extensions.includes(ext)) ?? OTHER_KIND;
}

/** The file type as a word, e.g. "PDF", for a line under the file name. */
export function fileTypeLabel(fileName: string): string {
  const { label } = kindOf(fileName);
  return label === OTHER_KIND.label ? "File" : label;
}

/**
 * A small document tile with the file type on it (PDF, DOC, IMG…), so a list
 * of names reads as a list of files at a glance.
 */
export function FileTypeIcon({ fileName, className }: { fileName: string; className?: string }) {
  const kind = kindOf(fileName);
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "relative grid h-9 w-8 shrink-0 place-items-end rounded-md pb-1 ring-1 ring-inset",
        kind.className,
        className
      )}
    >
      {/* Folded corner */}
      <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-bl-[3px] bg-white/80 ring-1 ring-inset ring-black/5" />
      <span className="w-full text-center text-[8.5px] font-bold leading-none tracking-[0.02em]">{kind.label}</span>
    </span>
  );
}
