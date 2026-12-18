import { Dialog, toast, useFilePicker } from "@geckoui/geckoui";
import { useEffect, useRef, useState } from "react";
import { Button, LoadingButton } from "@/components/ui/Button";

type TranscriptImportOptions = {
  title: string;
  description: string;
  onImport: (text: string) => string | void;
};

export function showTranscriptImport(options: TranscriptImportOptions) {
  Dialog.show({
    className: "!max-w-lg",
    content: ({ dismiss }) => <TranscriptImportDialog {...options} dismiss={dismiss} />,
  });
}

function TranscriptImportDialog({ title, description, onImport, dismiss }: TranscriptImportOptions & { dismiss: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const active = useRef(false);
  const { dropzoneRef, dragging, openFilePicker, loading } = useFilePicker<HTMLButtonElement>({
    accept: ".txt,text/plain",
    onChange: (_files, newFiles) => {
      newFiles.forEach(({ preview }) => URL.revokeObjectURL(preview));
      setFile(newFiles[0] ?? null);
    },
  });

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function importFile() {
    if (!file || importing) return;
    setImporting(true);
    try {
      const raw = await file.text();
      if (!active.current) return;
      const error = onImport(raw);
      if (error) toast.error(error);
      else dismiss();
    } catch {
      if (active.current) toast.error("Could not read the transcript file.");
    } finally {
      if (active.current) setImporting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-fg-2">{description}</p>
      </div>
      <Button
        ref={dropzoneRef}
        type="button"
        variant="ghost"
        disabled={loading || importing}
        onClick={() => void openFilePicker({ multiple: false })}
        className={`!flex !h-auto w-full !flex-col !gap-1 rounded-lg !border !border-dashed !p-5 text-center ${
          dragging ? "!border-accent !bg-accent-dim" : "!border-line"
        }`}
      >
        <span className="text-sm font-medium text-fg">Drop a .txt file here</span>
        <span className="max-w-full truncate text-xs text-fg-3">{loading ? "Reading…" : file?.name ?? "or click to choose one from your device"}</span>
      </Button>
      <div className="flex justify-end gap-2">
        <Button onClick={dismiss}>Cancel</Button>
        <LoadingButton variant="primary" loading={importing} onClick={() => void importFile()} disabled={!file || loading}>Import</LoadingButton>
      </div>
    </div>
  );
}
