import { FileUp, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { parseFit } from "../api/client";
import { addFit } from "../db/library";
import { useT } from "../lib/i18n";
import { cn } from "../lib/utils";

interface Props {
  onUploaded?: (id: number) => void;
  compact?: boolean;
}

export function FileUpload({ onUploaded, compact = false }: Props) {
  const t = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  async function handleFiles(files: FileList | File[] | null) {
    if (!files || (files instanceof FileList ? files.length === 0 : files.length === 0)) return;
    const list = Array.from(files as ArrayLike<File>);
    setBusy(true);
    let ok = 0;
    for (const f of list) {
      try {
        const doc = await parseFit(f);
        const id = await addFit({
          name: f.name,
          uploadedAt: Date.now(),
          source: "upload",
          doc,
        });
        onUploaded?.(id);
        ok++;
      } catch (e) {
        toast.error(t("upload.toast.error", { name: f.name }), {
          description: (e as Error).message,
        });
      }
    }
    if (ok > 0) {
      toast.success(
        ok === 1 ? t("upload.toast.fileUploaded") : t("upload.toast.filesUploaded", { count: ok }),
        { description: t("upload.toast.body") },
      );
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onDrop(e: React.DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragOver(false);
    handleFiles(e.dataTransfer.files);
  }

  if (compact) {
    return (
      <label>
        <input
          ref={inputRef}
          type="file"
          accept=".fit,application/octet-stream"
          multiple
          className="sr-only"
          disabled={busy}
          onChange={(e) => handleFiles(e.target.files)}
        />
        <span
          className={cn(
            "inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90",
            busy && "opacity-60 cursor-wait",
          )}
        >
          <Upload className="h-4 w-4" />
          {busy ? t("upload.uploading") : t("upload.label")}
        </span>
      </label>
    );
  }

  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      className={cn(
        "group flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors",
        dragOver ? "border-primary bg-primary/5" : "border-border hover:border-primary/60",
        busy && "pointer-events-none opacity-60",
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".fit,application/octet-stream"
        multiple
        className="sr-only"
        disabled={busy}
        onChange={(e) => handleFiles(e.target.files)}
      />
      <FileUp className="mb-3 h-8 w-8 text-muted-foreground group-hover:text-primary transition-colors" />
      <div className="text-sm font-medium">
        {busy ? t("upload.parsing") : t("upload.dropzone")}
      </div>
      <div className="mt-1 text-xs text-muted-foreground">{t("upload.dropzoneHint")}</div>
    </label>
  );
}
