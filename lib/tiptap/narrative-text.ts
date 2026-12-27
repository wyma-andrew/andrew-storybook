import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Slice } from "@tiptap/pm/model";
import StarterKit from "@tiptap/starter-kit";

type TextNode = { type: string; text?: string; marks?: { type: string }[] };
type Block = { type: string; attrs?: { level: number }; content?: TextNode[] };

const HEADING = "## ";
const EMPHASIS_RE = /(\*{3}[^*]+\*{3}|\*{2}[^*]+\*{2}|\*[^*]+\*)/;
const MARKS = [[], ["italic"], ["bold"], ["bold", "italic"]];

function inline(line: string): TextNode[] {
  return line.split(EMPHASIS_RE).filter(Boolean).map((part) => {
    if (!EMPHASIS_RE.test(part)) return { type: "text", text: part };
    const stars = part.search(/[^*]/);
    return { type: "text", text: part.slice(stars, -stars), marks: MARKS[stars].map((type) => ({ type })) };
  });
}

/** Opens a narrative stored as plain text, one block per line, with Markdown for bold, italic and headings. */
export function narrativeToDoc(narrative: string): { type: "doc"; content: Block[] } {
  return {
    type: "doc",
    content: narrative.split(/\r?\n/).map((line) => line.startsWith(HEADING)
      ? { type: "heading", attrs: { level: 2 }, content: inline(line.slice(HEADING.length)) }
      : { type: "paragraph", content: inline(line) }),
  };
}

export function docToNarrative(doc: unknown): string {
  return ((doc as { content?: Block[] }).content ?? [])
    .map((block) => (block.type === "heading" ? HEADING : "") + (block.content ?? []).map(({ type, text = "", marks = [] }) => {
      if (type === "hardBreak") return "\n";
      const stars = "*".repeat(marks.reduce((count, mark) => count + (mark.type === "bold" ? 2 : 1), 0));
      return stars + text + stars;
    }).join(""))
    .join("\n");
}

// The default text paste drops blank lines.
const NarrativePaste = Extension.create({
  name: "narrativePaste",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handlePaste(view, event) {
            const text = event.clipboardData?.getData("text/plain") ?? "";
            const fromEditor = event.clipboardData?.getData("text/html").includes("data-pm-slice");
            if (fromEditor || !/[\r\n]/.test(text)) return false;
            const { content } = view.state.schema.nodeFromJSON(narrativeToDoc(text));
            view.dispatch(view.state.tr.replaceSelection(new Slice(content, 1, 1)).scrollIntoView());
            return true;
          },
        },
      }),
    ];
  },
});

// Formatting that narrativeToDoc cannot reopen is off. The trailing node is off because it
// would add a line, and so mark the narrative as changed, when the editor is only focused.
export const narrativeExtensions = [
  StarterKit.configure({
    heading: { levels: [2] },
    blockquote: false,
    bulletList: false,
    code: false,
    codeBlock: false,
    horizontalRule: false,
    link: false,
    listItem: false,
    listKeymap: false,
    orderedList: false,
    strike: false,
    trailingNode: false,
    underline: false,
  }),
  NarrativePaste,
];
