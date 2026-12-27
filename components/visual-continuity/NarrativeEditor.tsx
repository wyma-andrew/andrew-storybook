"use client";

import { useState, type ReactNode } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { Bold, Copy, Heading, Italic, Redo2, Undo2, type LucideIcon } from "lucide-react";
import { Body, Wrap } from "@/components/ui/Layout";
import { Toolbar, ToolbarButton, toolbarSep } from "@/components/ui/Toolbar";
import { copyText } from "@/lib/copy";
import { docToNarrative, narrativeExtensions, narrativeToDoc } from "@/lib/tiptap/narrative-text";

function Tool({ icon: Icon, label, active, disabled, onClick }: { icon: LucideIcon; label: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return <ToolbarButton className={active ? "bg-hover" : ""} aria-label={label} title={label} aria-pressed={active} disabled={disabled} onClick={onClick}><Icon size={15} /></ToolbarButton>;
}

/** Reports every edit at once; the caller decides when to save. */
export function NarrativeEditor({ initialNarrative, onChange, notice }: { initialNarrative: string; onChange: (narrative: string) => void; notice?: ReactNode }) {
  const [content] = useState(() => narrativeToDoc(initialNarrative));
  const editor = useEditor({
    extensions: narrativeExtensions,
    content,
    immediatelyRender: false,
    editorProps: { attributes: { class: "tiptap-doc narrative-doc", "aria-label": "Narrative" } },
    onUpdate: ({ editor }) => onChange(docToNarrative(editor.getJSON())),
  });
  const state = useEditorState({
    editor,
    selector: ({ editor }) => editor && {
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      heading: editor.isActive("heading"),
      empty: editor.isEmpty,
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    },
  });

  return <>
    <Toolbar>
      <Tool icon={Bold} label="Bold" active={state?.bold} disabled={!editor} onClick={() => editor?.chain().focus().toggleBold().run()} />
      <Tool icon={Italic} label="Italic" active={state?.italic} disabled={!editor} onClick={() => editor?.chain().focus().toggleItalic().run()} />
      <Tool icon={Heading} label="Heading" active={state?.heading} disabled={!editor} onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()} />
      <span className={toolbarSep} />
      <Tool icon={Undo2} label="Undo" disabled={!state?.canUndo} onClick={() => editor?.chain().focus().undo().run()} />
      <Tool icon={Redo2} label="Redo" disabled={!state?.canRedo} onClick={() => editor?.chain().focus().redo().run()} />
      <Tool icon={Copy} label="Copy script" disabled={!state || state.empty} onClick={() => { if (editor) void copyText(docToNarrative(editor.getJSON()), "Script"); }} />
    </Toolbar>
    <Body>
      <Wrap>
        <div className="relative mx-auto max-w-[700px]">
          {notice}
          {state?.empty && !state.heading && <p className="pointer-events-none absolute text-base leading-[1.9] text-fg-3 md:text-[17px]">Paste the complete narrative…</p>}
          <EditorContent editor={editor} />
        </div>
      </Wrap>
    </Body>
  </>;
}
