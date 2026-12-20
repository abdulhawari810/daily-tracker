import { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  MapPin,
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
  useCreateSchedule,
  useDeleteSchedule,
  useSchedules,
  useUpdateSchedule,
} from "./useSchedules";

const CATEGORIES = [
  { value: "event", label: "Event" },
  { value: "meeting", label: "Meeting" },
  { value: "work", label: "Kerja / Proyek" },
  { value: "personal", label: "Pribadi" },
  { value: "reminder", label: "Pengingat" },
];

const STATUS_TABS = [
  { value: "upcoming", label: "Mendatang" },
  { value: "today", label: "Hari Ini" },
  { value: "past", label: "Selesai" },
  { value: "all", label: "Semua" },
];

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateID(value) {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("id-ID", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function ScheduleFormFields({
  idPrefix = "desk",
  editingItem,
  onSubmitValues,
  onReset,
  isPending,
}) {
  const [category, setCategory] = useState(editingItem?.category || "event");
  const [isAllDay, setIsAllDay] = useState(Boolean(editingItem?.is_all_day));

  return (
    <FastForm
      key={`${idPrefix}-${editingItem?.id ?? "new"}`}
      onSubmitValues={(values, helpers) => {
        onSubmitValues(
          {
            ...values,
            category,
            is_all_day: isAllDay,
          },
          helpers,
        );
      }}
      className="flex flex-col gap-3 space-y-0"
    >
      <FastField name={`${idPrefix}-sched-title`} label="Nama Acara / Jadwal">
        <Input
          id={`${idPrefix}-sched-title`}
          name="title"
          placeholder="Contoh: Sprint Review / Kumpul Keluarga"
          defaultValue={editingItem?.title || ""}
          required
        />
      </FastField>

      <div className="grid grid-cols-2 gap-2.5">
        <FastField name={`${idPrefix}-sched-date`} label="Tanggal">
          <Input
            id={`${idPrefix}-sched-date`}
            name="event_date"
            type="date"
            defaultValue={editingItem?.event_date || todayISO()}
            required
          />
        </FastField>

        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-sched-cat`}>Kategori</Label>
          <Select name="category" value={category} onValueChange={setCategory}>
            <SelectTrigger id={`${idPrefix}-sched-cat`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CATEGORIES.map((c) => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
        <input
          type="checkbox"
          name="is_all_day"
          checked={isAllDay}
          onChange={(e) => setIsAllDay(e.target.checked)}
          className="size-4 rounded border-border accent-foreground"
        />
        Acara seharian (All day)
      </label>

      {!isAllDay && (
        <div className="grid grid-cols-2 gap-2.5">
          <FastField name={`${idPrefix}-sched-start`} label="Jam Mulai">
            <Input
              id={`${idPrefix}-sched-start`}
              name="start_time"
              type="time"
              defaultValue={editingItem ? editingItem.start_time || "" : "09:00"}
            />
          </FastField>
          <FastField name={`${idPrefix}-sched-end`} label="Jam Selesai">
            <Input
              id={`${idPrefix}-sched-end`}
              name="end_time"
              type="time"
              defaultValue={editingItem ? editingItem.end_time || "" : "10:00"}
            />
          </FastField>
        </div>
      )}

      <FastField name={`${idPrefix}-sched-loc`} label="Lokasi / Link (Opsional)">
        <Input
          id={`${idPrefix}-sched-loc`}
          name="location"
          placeholder="Contoh: Google Meet / Bandung"
          defaultValue={editingItem?.location || ""}
        />
      </FastField>

      <FastField name={`${idPrefix}-sched-desc`} label="Catatan (Opsional)">
        <Textarea
          id={`${idPrefix}-sched-desc`}
          name="description"
          rows={2}
          placeholder="Detail persiapan atau agenda..."
          defaultValue={editingItem?.description || ""}
        />
      </FastField>

      <div className="mt-1 flex items-center gap-2">
        {editingItem && (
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
          {editingItem ? "Simpan" : "Simpan Jadwal"}
        </Button>
      </div>
    </FastForm>
  );
}

export default function SchedulePage() {
  const toast = useToast();
  const [editingItem, setEditingItem] = useState(null);
  const editingId = editingItem?.id ?? null;

  // Mobile modal & delete confirmation
  const [mobileDialogOpen, setMobileDialogOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Search & Filter
  const [tab, setTab] = useState("upcoming");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState("nearest");

  const { data: schedules = [], isLoading, isError } = useSchedules();
  const createSchedule = useCreateSchedule();
  const updateSchedule = useUpdateSchedule();
  const deleteSchedule = useDeleteSchedule();

  const today = todayISO();

  const resetForm = () => {
    setEditingItem(null);
    setMobileDialogOpen(false);
  };

  const openMobileCreate = () => {
    setEditingItem(null);
    setMobileDialogOpen(true);
  };

  const startEdit = (item) => {
    setEditingItem(item);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileDialogOpen(true);
    }
  };

  const handleSubmitValues = (values, { form }) => {
    const cleanTitle = (values.title || "").trim();
    const eventDate = values.event_date;
    if (!cleanTitle || !eventDate) return;

    const isAllDay = Boolean(values.is_all_day);
    const payload = {
      title: cleanTitle,
      description: (values.description || "").trim() || null,
      category: values.category || "event",
      location: (values.location || "").trim() || null,
      event_date: eventDate,
      start_time: isAllDay ? null : values.start_time || null,
      end_time: isAllDay ? null : values.end_time || null,
      is_all_day: isAllDay,
    };

    if (editingId) {
      updateSchedule.mutate(
        { id: editingId, ...payload },
        {
          onSuccess: () => {
            toast.success("Jadwal berhasil diperbarui");
            resetForm();
          },
          onError: () => toast.error("Gagal memperbarui jadwal"),
        },
      );
    } else {
      createSchedule.mutate(payload, {
        onSuccess: () => {
          toast.success("Jadwal baru ditambahkan");
          form.reset();
          resetForm();
        },
        onError: () => toast.error("Gagal menambahkan jadwal"),
      });
    }
  };

  const toggleCompleted = (item) => {
    updateSchedule.mutate(
      {
        id: item.id,
        is_completed: !item.is_completed,
      },
      {
        onSuccess: () =>
          item.is_completed
            ? toast.info("Jadwal dibuka kembali")
            : toast.success("Jadwal ditandai selesai"),
        onError: () => toast.error("Gagal mengubah status jadwal"),
      },
    );
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = schedules.filter((s) => {
      if (tab === "today" && s.event_date !== today) return false;
      if (tab === "upcoming" && (s.event_date < today || Boolean(s.is_completed))) {
        return false;
      }
      if (tab === "past" && s.event_date >= today && !s.is_completed) {
        return false;
      }
      if (categoryFilter !== "all" && s.category !== categoryFilter) {
        return false;
      }
      if (q) {
        const matchTitle = s.title?.toLowerCase().includes(q);
        const matchLoc = s.location?.toLowerCase().includes(q);
        const matchDesc = s.description?.toLowerCase().includes(q);
        if (!matchTitle && !matchLoc && !matchDesc) return false;
      }
      return true;
    });

    if (sortBy === "latest") {
      return [...list].sort((a, b) => b.event_date.localeCompare(a.event_date));
    }
    return [...list].sort((a, b) => {
      const cmp = a.event_date.localeCompare(b.event_date);
      if (cmp !== 0) return cmp;
      return (a.start_time || "99:99").localeCompare(b.start_time || "99:99");
    });
  }, [schedules, tab, today, categoryFilter, searchQuery, sortBy]);

  const hasActiveFilter =
    searchQuery.trim() !== "" || categoryFilter !== "all" || tab !== "upcoming";

  const clearFilters = () => {
    setSearchQuery("");
    setCategoryFilter("all");
    setTab("upcoming");
    setSortBy("nearest");
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 pb-16 lg:pb-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Agenda & Kegiatan
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            Schedule & Event
          </h1>
          <p className="text-xs text-muted-foreground">
            {schedules.length > 0
              ? `${schedules.length} total jadwal · menampilkan ${filtered.length} agenda`
              : "Tersimpan di SQLite lokal"}
          </p>
        </div>

        <Tabs value={tab} onValueChange={setTab} className="w-full sm:w-auto">
          <TabsList className="grid w-full grid-cols-4 sm:inline-flex sm:w-auto">
            {STATUS_TABS.map((item) => (
              <TabsTrigger
                key={item.value}
                value={item.value}
                className="px-2 text-xs sm:px-3 sm:text-sm"
              >
                {item.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Desktop Sticky Form Panel */}
        <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
          <Card className="rounded-2xl border-border bg-card gap-0 py-0">
            <CardContent className="p-5">
              <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <CalendarDays className="size-4" />
                  <span>
                    {editingId ? "Edit Jadwal" : "Tambah Schedule / Event"}
                  </span>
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

              <ScheduleFormFields
                idPrefix="desktop"
                editingItem={editingItem}
                onSubmitValues={handleSubmitValues}
                onReset={resetForm}
                isPending={createSchedule.isPending || updateSchedule.isPending}
              />
            </CardContent>
          </Card>
        </aside>

        {/* Right Column: Search & Filter + Schedule List */}
        <div className="lg:col-span-7 space-y-3">
          <div className="rounded-2xl border border-border bg-card p-3 space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <FastInput
                type="text"
                placeholder="Cari acara, lokasi, atau catatan..."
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
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-8 w-full sm:w-[155px] text-xs">
                  <SelectValue placeholder="Semua Kategori" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Semua Kategori</SelectItem>
                  {CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={sortBy} onValueChange={setSortBy}>
                <SelectTrigger className="h-8 w-full sm:w-[155px] text-xs">
                  <SelectValue placeholder="Urutkan" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nearest">Tanggal Terdekat</SelectItem>
                  <SelectItem value="latest">Tanggal Terjauh</SelectItem>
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
              Gagal memuat data jadwal dari database.
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed bg-card py-12 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Memuat jadwal...
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  {searchQuery || categoryFilter !== "all"
                    ? "Tidak ada jadwal yang cocok"
                    : "Tidak ada jadwal di tab ini"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {searchQuery || categoryFilter !== "all"
                    ? "Coba ubah kata kunci pencarian atau filter kategori."
                    : "Buat event atau jadwal baru lewat form atau tombol +."}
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
            <ul className="space-y-2.5">
              {filtered.map((item) => {
                const isDone = Boolean(item.is_completed);
                const isBeingEdited = editingId === item.id;
                return (
                  <li key={item.id}>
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
                          onClick={() => toggleCompleted(item)}
                          aria-label="Tandai selesai"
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
                              className={`font-semibold break-words ${
                                isDone
                                  ? "text-muted-foreground line-through"
                                  : ""
                              }`}
                            >
                              {item.title}
                            </span>
                            <Badge
                              variant="outline"
                              className="text-[10px] uppercase"
                            >
                              {item.category}
                            </Badge>
                            {item.event_date === today && (
                              <Badge className="text-[10px]">Hari Ini</Badge>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="size-3.5" />
                              {formatDateID(item.event_date)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3.5" />
                              {item.is_all_day
                                ? "Seharian"
                                : item.start_time
                                  ? `${item.start_time}${item.end_time ? ` - ${item.end_time}` : ""}`
                                  : "Waktu fleksibel"}
                            </span>
                            {item.location && (
                              <span className="inline-flex items-center gap-1 break-all">
                                <MapPin className="size-3.5 shrink-0" />
                                {item.location}
                              </span>
                            )}
                          </div>

                          {item.description && (
                            <p className="text-sm text-muted-foreground break-words">
                              {item.description}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => startEdit(item)}
                            aria-label="Edit jadwal"
                            className="size-8 text-muted-foreground hover:text-foreground"
                          >
                            <Pencil className="size-3.5" />
                          </Button>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => setDeleteTarget(item)}
                            aria-label="Hapus jadwal"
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
        aria-label="Tambah Jadwal Baru"
        className="fixed bottom-20 right-4 z-30 h-12 gap-2 rounded-full border border-border px-4 lg:hidden"
      >
        <Plus className="size-5" />
        <span className="text-xs font-semibold">Jadwal Baru</span>
      </Button>

      {/* Mobile Form Dialog Modal */}
      {mobileDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-schedule-dialog-title"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 p-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:items-center lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) resetForm();
          }}
        >
          <div className="max-h-[calc(100vh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-5">
            <div className="mb-4 flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <CalendarDays className="size-4" />
                <span id="mobile-schedule-dialog-title">
                  {editingId ? "Edit Jadwal" : "Tambah Schedule / Event"}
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

            <ScheduleFormFields
              idPrefix="mobile"
              editingItem={editingItem}
              onSubmitValues={handleSubmitValues}
              onReset={resetForm}
              isPending={createSchedule.isPending || updateSchedule.isPending}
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
            <AlertDialogTitle>Hapus jadwal ini?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTarget?.title}&rdquo; akan dihapus dari daftar
              jadwal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTarget) {
                  deleteSchedule.mutate(deleteTarget.id, {
                    onSuccess: () => toast.success("Jadwal berhasil dihapus"),
                    onError: () => toast.error("Gagal menghapus jadwal"),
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
