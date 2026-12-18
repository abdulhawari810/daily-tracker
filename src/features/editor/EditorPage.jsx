import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { openPath } from "@tauri-apps/plugin-opener";
import {
  Bold,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  Italic,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  Underline,
  X,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FastForm, FastField } from "@/components/ui/FastForm";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import {
  useCreateEditorEntry,
  useDeleteEditorEntry,
  useEditorEntries,
  useEditorFile,
  useUpdateEditorEntry,
} from "./useEditorEntries";

const TOOLBAR_KEY = "daily-tracker-editor-toolbar-open";
const DISPLAY_KEY = "daily-tracker-editor-display";

const FONT_FAMILIES = [
  { value: "Georgia, 'Times New Roman', serif", label: "Serif (Georgia)" },
  { value: "system-ui, -apple-system, sans-serif", label: "Sans (Default)" },
  { value: "'Courier New', monospace", label: "Mono (Courier)" },
];

const FONT_SIZES = [14, 16, 18, 20, 22, 24];

const EMPTY_STATS = { chars: 0, charsNoSpaces: 0, words: 0, paragraphs: 0 };

function formatNumber(value) {
  return Number(value || 0).toLocaleString("id-ID");
}

function loadToolbarOpen() {
  try {
    const saved = window.localStorage.getItem(TOOLBAR_KEY);
    if (saved !== null) return saved === "1";
  } catch {
    // ignore
  }
  return typeof window !== "undefined" ? window.innerWidth >= 768 : true;
}

function loadDisplay() {
  try {
    const raw = window.localStorage.getItem(DISPLAY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Normalisasi paste untuk penulisan novel:
 * - CRLF/CR -> LF, non-breaking space & zero-width char dibersihkan
 * - Jika sumber memakai baris kosong: baris terbungkus digabung jadi 1 paragraf
 * - Jika tidak: setiap baris dianggap 1 paragraf
 */
function normalizePastedText(raw) {
  const text = raw
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[\u200b-\u200d\ufeff]/g, "");

  const hasBlankLines = /\n[ \t]*\n/.test(text);

  const parts = hasBlankLines
    ? text.split(/\n[ \t]*\n/).map((block) =>
        block
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .join(" "),
      )
    : text.split("\n");

  return parts
    .map((part) => part.replace(/[ \t]+/g, " ").trim())
    .filter((part) => part.length > 0);
}

function computeStats(editor) {
  if (!editor) return EMPTY_STATS;

  const paragraphs = [];
  editor.state.doc.descendants((node) => {
    if (node.type.name === "paragraph") {
      paragraphs.push(node.textContent);
      return false;
    }
    return true;
  });

  return {
    chars: paragraphs.reduce((sum, p) => sum + p.length, 0),
    charsNoSpaces: paragraphs.reduce(
      (sum, p) => sum + p.replace(/\s/g, "").length,
      0,
    ),
    words: paragraphs.reduce(
      (sum, p) => sum + (p.trim() ? p.trim().split(/\s+/).length : 0),
      0,
    ),
    paragraphs: paragraphs.filter((p) => p.trim()).length,
  };
}

/** Statistik dengan state sendiri agar halaman tidak rerender tiap ketikan. */
function EditorStats({ editor }) {
  const [stats, setStats] = useState(EMPTY_STATS);

  useEffect(() => {
    if (!editor) return;
    const update = () => setStats(computeStats(editor));
    update();
    editor.on("update", update);
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("update", update);
      editor.off("selectionUpdate", update);
    };
  }, [editor]);

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold tabular-nums">
      <span>{formatNumber(stats.chars)} karakter</span>
      <span className="text-muted-foreground">·</span>
      <span>{formatNumber(stats.charsNoSpaces)} tanpa spasi</span>
      <span className="text-muted-foreground">·</span>
      <span>{formatNumber(stats.words)} kata</span>
      <span className="text-muted-foreground">·</span>
      <span>{formatNumber(stats.paragraphs)} paragraf</span>
    </div>
  );
}

/** Tombol format dengan state sendiri agar halaman tidak rerender. */
function FormatButtons({ editor }) {
  const [formats, setFormats] = useState({
    bold: false,
    italic: false,
    underline: false,
  });

  useEffect(() => {
    if (!editor) return;
    const update = () =>
      setFormats({
        bold: editor.isActive("bold"),
        italic: editor.isActive("italic"),
        underline: editor.isActive("underline"),
      });
    update();
    editor.on("update", update);
    editor.on("selectionUpdate", update);
    return () => {
      editor.off("update", update);
      editor.off("selectionUpdate", update);
    };
  }, [editor]);

  return (
    <>
      <Button
        type="button"
        variant={formats.bold ? "default" : "ghost"}
        size="icon"
        className="size-8"
        onClick={() => editor?.chain().focus().toggleBold().run()}
        aria-label="Bold"
      >
        <Bold className="size-4" />
      </Button>
      <Button
        type="button"
        variant={formats.italic ? "default" : "ghost"}
        size="icon"
        className="size-8"
        onClick={() => editor?.chain().focus().toggleItalic().run()}
        aria-label="Italic"
      >
        <Italic className="size-4" />
      </Button>
      <Button
        type="button"
        variant={formats.underline ? "default" : "ghost"}
        size="icon"
        className="size-8"
        onClick={() => editor?.chain().focus().toggleUnderline().run()}
        aria-label="Underline"
      >
        <Underline className="size-4" />
      </Button>
    </>
  );
}

export default function EditorPage() {
  const toast = useToast();
  const { data: entries = [], isLoading: entriesLoading } = useEditorEntries();
  const { data: filesInfo } = useEditorFile();

  const createEntry = useCreateEditorEntry();
  const updateEntry = useUpdateEditorEntry();
  const deleteEntry = useDeleteEditorEntry();

  const [editingId, setEditingId] = useState(null);
  const [tab, setTab] = useState("write");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toolbarOpen, setToolbarOpen] = useState(loadToolbarOpen);
  const [display, setDisplay] = useState(loadDisplay);

  const editorRef = useRef(null);

  const editor = useEditor({
    extensions: [StarterKit],
    content: "",
    editorProps: {
      attributes: {
        class: "novel-editor-content",
      },
      handlePaste: (view, event) => {
        const text = event.clipboardData?.getData("text/plain");
        if (!text) return false;
        event.preventDefault();

        const paragraphs = normalizePastedText(text);
        if (paragraphs.length === 0) return true;

        editorRef.current
          ?.chain()
          .focus()
          .insertContent(
            paragraphs.map((paragraph) => ({
              type: "paragraph",
              content: [{ type: "text", text: paragraph }],
            })),
          )
          .run();
        return true;
      },
    },
  });
  editorRef.current = editor;

  const fontFamily = display.fontFamily || "Georgia, 'Times New Roman', serif";
  const fontSize = Number(display.fontSize) || 16;

  const editingEntry = entries.find((entry) => entry.id === editingId) || null;
  const draftText = editor?.getText()?.trim() || "";

  const previewParagraphs = draftText
    .split(/\n{2,}/)
    .map((part) => part.trim())
    .filter(Boolean);

  const updateDisplay = (patch) => {
    setDisplay((prev) => {
      const next = { ...prev, ...patch };
      try {
        window.localStorage.setItem(DISPLAY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleToolbar = () => {
    setToolbarOpen((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(TOOLBAR_KEY, next ? "1" : "0");
      } catch {
        // ignore
      }
      return next;
    });
  };

  const resetEditor = () => {
    editor?.commands.clearContent(true);
    setEditingId(null);
  };

  const startEdit = (entry) => {
    setEditingId(entry.id);
    editor?.commands.setContent(entry.content);
    setTab("write");
  };

  const handleSave = (values) => {
    const content = editor?.getText()?.trim() || "";
    if (!content) {
      toast.error("Isi editor masih kosong");
      return;
    }

    const file_name = (values.file_name || "").trim() || null;
    const title =
      content
        .split("\n")
        .map((line) => line.trim())
        .find(Boolean)
        ?.slice(0, 80) || "Tanpa judul";

    if (editingId) {
      updateEntry.mutate(
        { id: editingId, title, content, file_name },
        {
          onSuccess: () => {
            toast.success("Entri & file TXT diperbarui");
            resetEditor();
          },
          onError: () => toast.error("Gagal memperbarui entri"),
        },
      );
    } else {
      createEntry.mutate(
        { title, content, file_name },
        {
          onSuccess: () => {
            toast.success("File TXT baru dibuat");
            resetEditor();
          },
          onError: () => toast.error("Gagal menyimpan entri"),
        },
      );
    }
  };

  const handleCopy = async () => {
    // Dibaca langsung dari editor saat diklik (bukan state render lama).
    const text = editor?.getText()?.trim() || editingEntry?.content || "";
    if (!text) {
      toast.error("Belum ada teks untuk disalin");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Teks disalin ke clipboard");
    } catch {
      try {
        const area = document.createElement("textarea");
        area.value = text;
        document.body.appendChild(area);
        area.select();
        document.execCommand("copy");
        document.body.removeChild(area);
        toast.success("Teks disalin ke clipboard");
      } catch {
        toast.error("Gagal menyalin teks");
      }
    }
  };

  const handleExport = async () => {
    const dir = filesInfo?.dir;
    if (!dir) {
      toast.error("Lokasi folder TXT belum tersedia");
      return;
    }
    const target =
      editingEntry?.file_name != null
        ? `${dir.replace(/[\\/]+$/, "")}/${editingEntry.file_name}`
        : dir;

    try {
      await openPath(target);
      toast.success(editingEntry ? "File TXT dibuka" : "Folder TXT dibuka");
    } catch {
      await handleCopy();
      toast.info("Tidak bisa membuka file; teks disalin ke clipboard");
    }
  };

  const isSaving = createEntry.isPending || updateEntry.isPending;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 pb-16 lg:pb-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Ruang Menulis
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            Editor Novel / Teks
          </h1>
          <p className="text-xs text-muted-foreground">
            Satu entri = satu file TXT · {formatNumber(entries.length)} file
          </p>
        </div>
        <Badge variant="outline" className="self-start text-[11px] sm:self-auto">
          <FileText className="mr-1 size-3" />
          {filesInfo?.dir ? "Downloads/DailyTracker" : "memuat folder..."}
        </Badge>
      </header>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Editor */}
        <div className="space-y-3 lg:col-span-8">
          {/* Toolbar + tab sticky & collapsible */}
          <div className="sticky top-14 z-20 rounded-xl border border-border bg-card/95 shadow-sm">
            <div className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="text-xs font-semibold">Toolbar</span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={toggleToolbar}
                aria-label={
                  toolbarOpen ? "Sembunyikan toolbar" : "Tampilkan toolbar"
                }
                className="size-7 shrink-0"
              >
                {toolbarOpen ? (
                  <ChevronUp className="size-4" />
                ) : (
                  <ChevronDown className="size-4" />
                )}
              </Button>
            </div>

            {toolbarOpen && (
              <div className="flex flex-wrap items-center gap-1.5 border-t border-border px-3 py-2">
                <Select
                  value={fontFamily}
                  onValueChange={(value) => updateDisplay({ fontFamily: value })}
                >
                  <SelectTrigger className="h-8 w-[150px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FONT_FAMILIES.map((font) => (
                      <SelectItem key={font.value} value={font.value}>
                        {font.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={String(fontSize)}
                  onValueChange={(value) =>
                    updateDisplay({ fontSize: Number(value) })
                  }
                >
                  <SelectTrigger className="h-8 w-[90px] text-xs tabular-nums">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {FONT_SIZES.map((size) => (
                      <SelectItem key={size} value={String(size)}>
                        {size}px
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <span className="mx-1 h-5 w-px bg-border" />

                <FormatButtons editor={editor} />

                <div className="ml-auto flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopy}
                    className="h-8 gap-1 px-2 text-xs"
                  >
                    <Copy className="size-3.5" />
                    Copy
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleExport}
                    className="h-8 gap-1 px-2 text-xs"
                  >
                    <Download className="size-3.5" />
                    Export
                  </Button>
                </div>
              </div>
            )}

            {/* Statistik selalu tampil penuh, di atas tab Tulis/Preview */}
            <div className="border-t border-border px-3 py-2">
              <EditorStats editor={editor} />
            </div>

            <div className="border-t border-border px-3 py-2">
              <Tabs value={tab} onValueChange={setTab}>
                <TabsList className="h-8">
                  <TabsTrigger value="write" className="text-xs">
                    Tulis
                  </TabsTrigger>
                  <TabsTrigger value="preview" className="text-xs">
                    Preview File
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          <Card className="rounded-2xl border-border bg-card gap-0 py-0">
            <CardContent className="p-3">
              <FastForm onSubmitValues={handleSave} className="space-y-3">
                <FastField name="editor-file-name" label="Nama File TXT">
                  <Input
                    key={editingId || "new"}
                    id="editor-file-name"
                    name="file_name"
                    defaultValue={
                      editingEntry?.file_name?.replace(/\.txt$/i, "") || ""
                    }
                    placeholder="mis. Bab 1 - Awal (kosongkan untuk otomatis)"
                    className="h-9"
                  />
                </FastField>

                {tab === "write" ? (
                  <>
                    <div
                      className="rounded-xl border border-border bg-background px-2 py-3 sm:px-3"
                      style={{ fontFamily, fontSize }}
                    >
                      <EditorContent editor={editor} />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        Paste otomatis dirapikan per paragraf.
                      </span>
                      {editingEntry?.file_name && (
                        <Badge variant="outline" className="text-[10px]">
                          {editingEntry.file_name}
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {editingId && (
                        <Button
                          type="button"
                          variant="outline"
                          onClick={resetEditor}
                          className="flex-1 gap-1.5"
                        >
                          <X className="size-4" />
                          Batal
                        </Button>
                      )}
                      <Button
                        type="submit"
                        disabled={isSaving}
                        className="flex-1 gap-1.5"
                      >
                        {isSaving ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : editingId ? (
                          <Save className="size-4" />
                        ) : (
                          <Plus className="size-4" />
                        )}
                        {editingId ? "Simpan Perubahan" : "Simpan Jadi File TXT"}
                      </Button>
                    </div>
                  </>
                ) : (
                  <div
                    className="max-h-[60vh] overflow-y-auto rounded-xl border border-border bg-background px-3 py-3"
                    style={{ fontFamily, fontSize }}
                  >
                    <div className="mb-2 flex items-center justify-between border-b border-border pb-2 text-[11px] text-muted-foreground">
                      <span className="truncate font-mono">
                        {editingEntry?.file_name || "draft-baru.txt"}
                      </span>
                      <span className="tabular-nums">
                        {formatNumber(draftText.length)} karakter
                      </span>
                    </div>
                    {previewParagraphs.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Belum ada isi. Tulis di tab Tulis terlebih dahulu.
                      </p>
                    ) : (
                      previewParagraphs.map((paragraph, index) => (
                        <p
                          key={index}
                          className="mb-3 whitespace-pre-wrap break-words leading-relaxed last:mb-0"
                        >
                          {paragraph}
                        </p>
                      ))
                    )}
                  </div>
                )}
              </FastForm>
            </CardContent>
          </Card>
        </div>

        {/* Daftar file/entri */}
        <div className="lg:col-span-4">
          <Card className="rounded-2xl border-border bg-card gap-0 py-0">
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <FileText className="size-4" />
                  <span>File TXT</span>
                </div>
                <Badge variant="outline" className="text-[11px]">
                  {formatNumber(entries.length)} file
                </Badge>
              </div>

              {entriesLoading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Memuat entri...
                </div>
              ) : entries.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center text-xs text-muted-foreground">
                  Belum ada file. Tulis di editor lalu tekan &ldquo;Simpan Jadi
                  File TXT&rdquo;.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {entries.map((entry) => (
                    <li
                      key={entry.id}
                      className="space-y-1.5 rounded-xl border border-border bg-background p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-mono text-xs font-semibold">
                            {entry.file_name || "tanpa-nama.txt"}
                          </p>
                          <p className="truncate text-[10px] text-muted-foreground">
                            {entry.title || "Tanpa judul"}
                          </p>
                          <p className="text-[10px] tabular-nums text-muted-foreground">
                            {new Date(entry.created_at).toLocaleString("id-ID")}{" "}
                            · {formatNumber(entry.content.length)} karakter
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => startEdit(entry)}
                            aria-label="Edit entri"
                            className="size-7 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(entry)}
                            aria-label="Hapus entri"
                            className="size-7 text-muted-foreground hover:text-foreground"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                      <p className="line-clamp-3 whitespace-pre-wrap text-xs text-muted-foreground">
                        {entry.content}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Konfirmasi hapus entri */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus file TXT ini?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.file_name || "tanpa-nama.txt"}&rdquo; akan
              dihapus dari daftar dan dari folder Downloads.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!deleteTarget) return;
                deleteEntry.mutate(deleteTarget.id, {
                  onSuccess: () => {
                    toast.success("File TXT dihapus");
                    if (editingId === deleteTarget.id) resetEditor();
                  },
                  onError: () => toast.error("Gagal menghapus entri"),
                });
                setDeleteTarget(null);
              }}
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
