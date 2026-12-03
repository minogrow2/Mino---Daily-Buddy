"use client";

import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { Placeholder } from "@tiptap/extension-placeholder";

/** Converts legacy plain-text notes into basic HTML paragraphs so TipTap displays them cleanly. */
export function toEditorHtml(raw: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  if (/<(p|ul|ol|li|blockquote|h[1-6]|strong|em|u|br|div)\b/i.test(trimmed)) return raw;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return trimmed
    .split(/\n{2,}/)
    .map((para) => `<p>${para.split("\n").map(esc).join("<br>")}</p>`)
    .join("");
}

function makeExtensions(placeholder: string) {
  return [
    StarterKit.configure({
      heading: false,
      codeBlock: false,
      link: { openOnClick: false, autolink: true },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Placeholder.configure({ placeholder }),
  ];
}

function ToolBtn({
  active,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex h-8 min-w-8 items-center justify-center rounded-xl px-2 text-xs font-semibold transition ${
        active
          ? "bg-[var(--pink)] text-fg shadow-sm"
          : "text-muted hover:bg-surface-2 hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

/** Compact, light/dark-aware rich text editor for trade notes (bold, italic, underline, lists, checklist, quote). */
export function TradeNotesEditor({
  value,
  placeholder = "Write your setup reasoning, emotions, and lessons…",
  onSave,
}: {
  value: string;
  placeholder?: string;
  onSave: (html: string) => void;
}) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSaved = useRef<string>(toEditorHtml(value));
  const pendingHtml = useRef<string | null>(null);
  const saveRef = useRef(onSave);

  useEffect(() => {
    saveRef.current = onSave;
  });

  const flushNow = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    if (pendingHtml.current !== null && pendingHtml.current !== lastSaved.current) {
      const next = pendingHtml.current;
      pendingHtml.current = null;
      lastSaved.current = next;
      saveRef.current(next);
      setStatus("saved");
    }
  };

  useEffect(() => {
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (pendingHtml.current !== null && pendingHtml.current !== lastSaved.current) {
        saveRef.current(pendingHtml.current);
      }
    };
  }, []);

  const editor = useEditor({
    extensions: makeExtensions(placeholder),
    content: toEditorHtml(value),
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        class: "trade-notes-pm min-h-44 px-3.5 py-3 text-sm leading-relaxed text-fg outline-none",
        "aria-label": "Trade notes editor",
      },
    },
    onUpdate: ({ editor: ed }) => {
      const html = ed.isEmpty ? "" : ed.getHTML();
      pendingHtml.current = html;
      setStatus("saving");
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        timer.current = null;
        if (pendingHtml.current !== null && pendingHtml.current !== lastSaved.current) {
          const next = pendingHtml.current;
          pendingHtml.current = null;
          lastSaved.current = next;
          saveRef.current(next);
          setStatus("saved");
        }
      }, 650);
    },
    onBlur: () => flushNow(),
  });

  if (!editor) {
    return <div className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">Loading notes…</div>;
  }

  const c = () => editor.chain().focus();

  return (
    <div className="overflow-hidden rounded-[20px] border border-line" style={{ background: "var(--surface)" }}>
      <div className="flex flex-wrap items-center gap-1 border-b border-line px-2 py-1.5" style={{ background: "var(--surface-2)" }}>
        <ToolBtn label="Bold" active={editor.isActive("bold")} onClick={() => c().toggleBold().run()}>
          <b>B</b>
        </ToolBtn>
        <ToolBtn label="Italic" active={editor.isActive("italic")} onClick={() => c().toggleItalic().run()}>
          <i>I</i>
        </ToolBtn>
        <ToolBtn label="Underline" active={editor.isActive("underline")} onClick={() => c().toggleUnderline().run()}>
          <u>U</u>
        </ToolBtn>
        <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
        <ToolBtn label="Bullet list" active={editor.isActive("bulletList")} onClick={() => c().toggleBulletList().run()}>
          •
        </ToolBtn>
        <ToolBtn label="Numbered list" active={editor.isActive("orderedList")} onClick={() => c().toggleOrderedList().run()}>
          1.
        </ToolBtn>
        <ToolBtn label="Checklist" active={editor.isActive("taskList")} onClick={() => c().toggleTaskList().run()}>
          ☑
        </ToolBtn>
        <ToolBtn label="Quote" active={editor.isActive("blockquote")} onClick={() => c().toggleBlockquote().run()}>
          ❝
        </ToolBtn>
        {status !== "idle" && (
          <span className="ml-auto pr-1 text-[11px] font-medium text-muted">
            {status === "saving" ? "Saving…" : "Saved ✓"}
          </span>
        )}
      </div>

      <div className="trade-notes-rich">
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

/** Read-only rich-text preview using TipTap so HTML is rendered safely and matches editor styling. */
export function TradeNotesPreview({ value }: { value: string }) {
  const editor = useEditor({
    extensions: makeExtensions(""),
    content: toEditorHtml(value),
    editable: false,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "trade-notes-pm text-sm leading-relaxed text-fg outline-none",
      },
    },
  });

  useEffect(() => {
    if (!editor) return;
    const next = toEditorHtml(value);
    if (editor.getHTML() !== next) {
      editor.commands.setContent(next, { emitUpdate: false });
    }
  }, [editor, value]);

  if (!editor) return null;
  return (
    <div className="trade-notes-rich">
      <EditorContent editor={editor} />
    </div>
  );
}
