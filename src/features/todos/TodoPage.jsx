import { useMemo, useState } from "react";
import {
  CalendarIcon,
  CheckCircle2,
  Circle,
  ClipboardList,
  Clock,
  FileText,
  ListTodo,
  Loader2,
  Pencil,
  Plus,
  Search,
  Trash2,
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
import { FastInput } from "@/components/ui/fast-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import {
  useCreateTodo,
  useDeleteTodo,
  useTodos,
  useUpdateTodo,
} from "./useTodos";
import {
  clearTodoNotified,
  getTodoReminderState,
  triggerTodoNotification,
} from "./useTodoReminder";

const PRIORITIES = [
  {
    value: "low",
    label: "Low",
    badge: "border-border bg-muted text-muted-foreground",
  },
  {
    value: "medium",
    label: "Medium",
    badge: "border-foreground/30 bg-card text-foreground",
  },
  {
    value: "high",
    label: "High",
    badge: "border-foreground bg-foreground text-background",
  },
];

const FILTERS = [
  { value: "all", label: "Semua" },
  { value: "todo", label: "Aktif" },
  { value: "done", label: "Selesai" },
];

function formatDate(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function todayISODate() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function priorityOf(value) {
  return PRIORITIES.find((p) => p.value === value) ?? PRIORITIES[1];
}

function TodoFormFields({
  idPrefix = "desk",
  editingTask,
  onSubmitValues,
  onReset,
  isPending,
}) {
  const [priority, setPriority] = useState(editingTask?.priority || "medium");

  return (
    <FastForm
      key={`${idPrefix}-${editingTask?.id ?? "new"}`}
      onSubmitValues={(values, helpers) => {
        onSubmitValues(
          {
            ...values,
            priority,
          },
          helpers,
        );
      }}
      className="flex flex-col gap-3 space-y-0"
    >
      <FastField name={`${idPrefix}-todo-title`} label="Judul Tugas">
        <Input
          id={`${idPrefix}-todo-title`}
          name="title"
          type="text"
          placeholder="Apa target hari ini?"
          defaultValue={editingTask?.title || ""}
          required
        />
      </FastField>

      <FastField name={`${idPrefix}-todo-note`} label="Catatan">
        <Textarea
          id={`${idPrefix}-todo-note`}
          name="daily_note"
          rows={3}
          placeholder="Catatan harian (opsional)..."
          defaultValue={editingTask?.daily_note || ""}
        />
      </FastField>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-priority`}>Prioritas</Label>
          <Select name="priority" value={priority} onValueChange={setPriority}>
            <SelectTrigger id={`${idPrefix}-priority`} className="w-full">
              <SelectValue placeholder="Prioritas" />
            </SelectTrigger>
            <SelectContent>
              {PRIORITIES.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-due-date`}>Tenggat</Label>
          <Input
            id={`${idPrefix}-due-date`}
            name="due_date"
            type="date"
            defaultValue={editingTask?.due_date || ""}
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${idPrefix}-due-time`}>Batas Waktu</Label>
          <Input
            id={`${idPrefix}-due-time`}
            name="due_time"
            type="time"
            defaultValue={editingTask?.due_time || ""}
          />
        </div>
      </div>

      <div className="mt-1 flex items-center gap-2">
        {editingTask && (
          <Button
            type="button"
            variant="outline"
            onClick={onReset}
            className="flex-1"
          >
            Batal
          </Button>
        )}
        <Button type="submit" className="flex-1" disabled={isPending}>
          {isPending ? <Loader2 className="animate-spin" /> : <Plus />}
          {editingTask ? "Simpan" : "Tambah Tugas"}
        </Button>
      </div>
    </FastForm>
  );
}

export default function TodoPage() {
  const toast = useToast();
  const [editingTask, setEditingTask] = useState(null);
  const editingId = editingTask?.id ?? null;

  // Mobile modal & delete confirmation
  const [mobileDialogOpen, setMobileDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");

  const { data: tasks = [], isLoading, isError } = useTodos();
  const createTodo = useCreateTodo();
  const updateTodo = useUpdateTodo();
  const deleteTodo = useDeleteTodo();

  const resetForm = () => {
    setEditingTask(null);
    setMobileDialogOpen(false);
  };

  const openMobileCreate = () => {
    setEditingTask(null);
    setMobileDialogOpen(true);
  };

  const startEdit = (task) => {
    setEditingTask(task);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileDialogOpen(true);
    }
  };

  const handleSubmitValues = (values, { form }) => {
    const cleanTitle = (values.title || "").trim();
    if (!cleanTitle) return;

    const payload = {
      title: cleanTitle,
      daily_note: (values.daily_note || "").trim() || null,
      priority: values.priority || "medium",
      // Jika user hanya mengisi jam, simpan tanggal hari ini agar
      // pengingat punya acuan waktu yang jelas.
      due_date: values.due_date || (values.due_time ? todayISODate() : null),
      due_time: values.due_time || null,
    };

    if (editingId) {
      updateTodo.mutate(
        { id: editingId, ...payload },
        {
          onSuccess: () => {
            toast.success("Tugas berhasil diperbarui");
            resetForm();
          },
          onError: () => toast.error("Gagal memperbarui tugas"),
        },
      );
    } else {
      createTodo.mutate(payload, {
        onSuccess: () => {
          toast.success("Tugas baru ditambahkan");
          form.reset();
          resetForm();
        },
        onError: () => toast.error("Gagal menambahkan tugas"),
      });
    }
  };

  const toggleStatus = (task) => {
    const nextStatus = task.status === "done" ? "todo" : "done";
    updateTodo.mutate(
      {
        id: task.id,
        status: nextStatus,
      },
      {
        onSuccess: () =>
          nextStatus === "done"
            ? toast.success("Tugas ditandai selesai")
            : toast.info("Tugas dibuka kembali"),
        onError: () => toast.error("Gagal mengubah status tugas"),
      },
    );

    if (nextStatus === "done") {
      triggerTodoNotification({
        kind: "done",
        title: "Todo Selesai",
        body: `"${task.title}" telah selesai dikerjakan.`,
        refId: task.id,
      });
    }
  };

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const priorityRank = { high: 3, medium: 2, low: 1 };

    const list = tasks.filter((t) => {
      if (statusFilter === "todo" && t.status === "done") return false;
      if (statusFilter === "done" && t.status !== "done") return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) {
        return false;
      }
      if (q) {
        const matchTitle = t.title?.toLowerCase().includes(q);
        const matchNote = t.daily_note?.toLowerCase().includes(q);
        if (!matchTitle && !matchNote) return false;
      }
      return true;
    });

    if (sortBy === "priority") {
      return [...list].sort(
        (a, b) =>
          (priorityRank[b.priority] || 0) - (priorityRank[a.priority] || 0),
      );
    }
    if (sortBy === "due_date") {
      return [...list].sort((a, b) => {
        if (!a.due_date && !b.due_date) return 0;
        if (!a.due_date) return 1;
        if (!b.due_date) return -1;
        return a.due_date.localeCompare(b.due_date);
      });
    }
    return list;
  }, [tasks, searchQuery, statusFilter, priorityFilter, sortBy]);

  const activeCount = tasks.filter((t) => t.status !== "done").length;
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const hasActiveFilter =
    searchQuery.trim() !== "" ||
    statusFilter !== "all" ||
    priorityFilter !== "all";

  const clearFilters = () => {
    setSearchQuery("");
    setStatusFilter("all");
    setPriorityFilter("all");
    setSortBy("newest");
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-16 lg:pb-4">
      {/* Header */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Task Manager
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            Todo & Catatan Harian
          </h1>
          <p className="text-xs text-muted-foreground">
            {tasks.length > 0
              ? `${activeCount} aktif · ${doneCount} selesai · menampilkan ${filteredTasks.length} tugas`
              : "Tersimpan lokal di SQLite"}
          </p>
        </div>

        <Tabs
          value={statusFilter}
          onValueChange={setStatusFilter}
          className="w-full sm:w-auto"
        >
          <TabsList className="grid w-full grid-cols-3 sm:inline-flex sm:w-auto">
            {FILTERS.map((f) => (
              <TabsTrigger
                key={f.value}
                value={f.value}
                className="px-2.5 text-xs sm:px-3 sm:text-sm"
              >
                {f.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </header>

      {/* Main Split Layout: Sticky/Fixed Left Form on Desktop + Searchable List on Right */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Desktop Sticky Form Panel */}
        <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
          <Card className="rounded-2xl border-border bg-card gap-0 py-0">
            <CardContent className="p-5">
              <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ListTodo className="size-4" />
                  <span>{editingId ? "Edit Tugas" : "Tambah Tugas Baru"}</span>
                </div>
                {editingId && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={resetForm}
                    className="h-7 px-2 text-xs"
                  >
                    <X className="mr-1 size-3.5" />
                    Batal
                  </Button>
                )}
              </div>

              <TodoFormFields
                idPrefix="desktop"
                editingTask={editingTask}
                onSubmitValues={handleSubmitValues}
                onReset={resetForm}
                isPending={createTodo.isPending || updateTodo.isPending}
              />
            </CardContent>
          </Card>
        </aside>

        {/* Right Column: Search & Filter Bar + Todo Items */}
        <div className="lg:col-span-7 space-y-3">
          {/* Search & Filter Controls */}
          <div className="rounded-2xl border border-border bg-card p-3 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <FastInput
                type="text"
                placeholder="Cari judul atau catatan tugas..."
                value={searchQuery}
                onValueChange={setSearchQuery}
                className="pl-9 pr-8"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Hapus pencarian"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger className="h-8 w-full sm:w-[145px] text-xs">
                  <SelectValue placeholder="Prioritas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Prioritas</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>

              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="h-8 w-full sm:w-[155px] text-xs">
                  <SelectValue placeholder="Urutkan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Terbaru</SelectItem>
                  <SelectItem value="priority">Prioritas Tertinggi</SelectItem>
                  <SelectItem value="due_date">Tenggat Terdekat</SelectItem>
                </SelectContent>
              </Select>

              {hasActiveFilter && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="col-span-2 sm:col-span-1 sm:ml-auto h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                >
                  Reset Filter
                </Button>
              )}
            </div>
          </div>

          {isError && (
            <div className="rounded-xl border border-foreground/30 bg-muted px-4 py-3 text-sm">
              Gagal terhubung ke backend SQLite.
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed bg-card py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Memuat daftar tugas...
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
              <div className="flex size-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <ClipboardList className="size-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {hasActiveFilter
                    ? "Tidak ada tugas yang cocok"
                    : "Belum ada tugas"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {hasActiveFilter
                    ? "Coba ubah kata kunci pencarian atau reset filter."
                    : "Tambahkan target pertamamu lewat form atau tombol +."}
                </p>
              </div>
              {hasActiveFilter && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={clearFilters}
                  className="text-xs"
                >
                  Reset Pencarian & Filter
                </Button>
              )}
            </div>
          ) : (
            <ul className="flex flex-col gap-2.5">
              {filteredTasks.map((task) => {
                const isDone = task.status === "done";
                const priorityMeta = priorityOf(task.priority);
                const isBeingEdited = editingId === task.id;
                const reminderState = getTodoReminderState(task);
                const isOverdue = !isDone && reminderState?.kind === "overdue";
                return (
                  <li key={task.id}>
                    <Card
                      className={`rounded-2xl gap-0 py-0 ${
                        isBeingEdited
                          ? "border-foreground"
                          : isDone
                            ? "bg-muted/40"
                            : ""
                      }`}
                    >
                      <CardContent className="flex items-start gap-3 p-4">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => toggleStatus(task)}
                          aria-label={
                            isDone ? "Tandai belum selesai" : "Tandai selesai"
                          }
                          className="mt-0.5 size-8 shrink-0 rounded-full"
                        >
                          {isDone ? (
                            <CheckCircle2 className="size-5" />
                          ) : (
                            <Circle className="size-5 text-muted-foreground" />
                          )}
                        </Button>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`font-medium break-words ${
                                isDone
                                  ? "text-muted-foreground line-through"
                                  : ""
                              }`}
                            >
                              {task.title}
                            </span>
                            <Badge
                              variant="outline"
                              className={priorityMeta.badge}
                            >
                              {priorityMeta.label}
                            </Badge>
                            {isOverdue && (
                              <Badge variant="default" className="text-[10px]">
                                Terlambat
                              </Badge>
                            )}
                          </div>

                          {task.daily_note && (
                            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
                              <FileText className="mt-0.5 size-3.5 shrink-0" />
                              <span className="break-words">
                                {task.daily_note}
                              </span>
                            </p>
                          )}

                          {task.due_date && (
                            <p
                              className={`flex flex-wrap items-center gap-2 text-xs ${
                                isOverdue
                                  ? "font-medium text-foreground"
                                  : "text-muted-foreground"
                              }`}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                <CalendarIcon className="size-3.5" />
                                Target: {formatDate(task.due_date)}
                              </span>
                              {task.due_time && (
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="size-3.5" />
                                  {task.due_time.slice(0, 5)}
                                </span>
                              )}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => startEdit(task)}
                            aria-label="Edit tugas"
                            className="size-8 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil className="size-3.5" />
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(task)}
                            aria-label="Hapus tugas"
                            className="size-8 text-muted-foreground hover:text-foreground"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Mobile Floating Action Button (FAB) */}
      <Button
        type="button"
        onClick={openMobileCreate}
        aria-label="Tambah Tugas Baru"
        className="fixed bottom-20 right-4 z-30 h-12 gap-2 rounded-full border border-border px-4 lg:hidden"
      >
        <Plus className="size-5" />
        <span className="text-xs font-semibold">Tugas Baru</span>
      </Button>

      {/* Mobile Form Dialog Modal */}
      {mobileDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-todo-dialog-title"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:items-center lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) resetForm();
          }}
        >
          <div className="max-h-[calc(100vh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-5">
            <div className="mb-4 flex items-end justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <ListTodo className="size-4" />
                <span id="mobile-todo-dialog-title">
                  {editingId ? "Edit Tugas" : "Tambah Tugas Baru"}
                </span>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={resetForm}
                aria-label="Tutup dialog"
                className="size-8"
              >
                <X className="size-4" />
              </Button>
            </div>

            <TodoFormFields
              idPrefix="mobile"
              editingTask={editingTask}
              onSubmitValues={handleSubmitValues}
              onReset={resetForm}
              isPending={createTodo.isPending || updateTodo.isPending}
            />
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <AlertDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus tugas ini?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.title}&rdquo; akan dihapus permanen.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) {
                  deleteTodo.mutate(deleteTarget.id, {
                    onSuccess: () => toast.success("Tugas berhasil dihapus"),
                    onError: () => toast.error("Gagal menghapus tugas"),
                  });
                  if (editingId === deleteTarget.id) resetForm();
                  setDeleteTarget(null);
                }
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
