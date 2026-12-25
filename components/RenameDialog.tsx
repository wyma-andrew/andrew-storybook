"use client";

import { useState } from "react";
import { Dialog, Input } from "@geckoui/geckoui";
import { Button, LoadingButton } from "@/components/ui/Button";

type RenameOptions = {
  heading: string;
  currentTitle: string;
  placeholder: string;
  maxLength?: number;
  /** Resolve `false` to keep the dialog open. */
  onSave: (next: string) => Promise<boolean | void>;
};

function RenameForm({ heading, currentTitle, placeholder, maxLength, onSave, dismiss }: RenameOptions & { dismiss: () => void }) {
  const [title, setTitle] = useState(currentTitle);
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    const trimmed = title.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      if ((await onSave(trimmed)) !== false) dismiss();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <h2 className="mb-4 text-[16px] font-semibold">{heading}</h2>
      <Input autoFocus value={title} maxLength={maxLength} onChange={(e) => setTitle(e.target.value)} placeholder={placeholder} />
      <div className="mt-4 flex justify-end gap-2.5">
        <Button variant="secondary" onClick={dismiss}>
          Cancel
        </Button>
        <LoadingButton variant="primary" loading={saving} disabled={!title.trim()} onClick={handleSubmit}>
          Save
        </LoadingButton>
      </div>
    </div>
  );
}

export function showRenameDialog(options: RenameOptions) {
  Dialog.show({
    className: "max-w-[420px] w-full",
    content: ({ dismiss }) => <RenameForm {...options} dismiss={dismiss} />,
  });
}
