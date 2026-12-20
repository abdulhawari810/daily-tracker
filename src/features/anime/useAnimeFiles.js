import { invoke } from "@tauri-apps/api/core";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import { api } from "@/lib/api";

// Metadata anime_files disimpan di SQLite lokal (bukan di Telegram).
export const animeKeys = {
  all: ["anime-files"],
  list: ["anime-files", "list"],
};

export function useAnimeFiles() {
  return useQuery({
    queryKey: animeKeys.list,
    queryFn: async () => (await api.get("/anime")).data,
  });
}

export function useUpdateAnimeFile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...dto }) => {
      await api.patch(`/anime/${id}`, dto);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: animeKeys.all }),
  });
}

export function useDeleteAnimeFile() {
  const queryClient = useQueryClient();
  return useMutation({
    // Hanya hapus metadata lokal; file di Saved Messages tetap aman.
    mutationFn: async (id) => {
      await api.delete(`/anime/${id}`);
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: animeKeys.all }),
  });
}

export function useParseAnimeFilename() {
  return useMutation({
    mutationFn: async (fileName) =>
      (await api.post("/anime/parse", { fileName })).data,
  });
}

const isLibraryKind = (item) =>
  item.kind === "video" ||
  item.kind === "photo" ||
  (item.kind === "document" && item.mimeType?.startsWith("image/"));

const libraryType = (item) =>
  item.kind === "photo" || item.mimeType?.startsWith("image/")
    ? "image"
    : "video";

/**
 * Baca Saved Messages lewat sesi MTProto yang sudah login, lalu daftarkan
 * file lama ke library lokal. File di Telegram tidak diubah sama sekali.
 */
export function useImportFromTelegram() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ source = "saved" } = {}) => {
      let offsetId = null;
      let imported = 0;
      let existing = 0;
      let failed = 0;

      for (;;) {
        const page = await invoke("tg_list_media", {
          offsetId,
          limit: 100,
          source,
        });

        for (const item of page.items) {
          if (!isLibraryKind(item)) continue;
          try {
            const res = await api.post("/anime", {
              source,
              telegramMessageId: item.messageId,
              fileNameAsli: item.fileName || item.title || `#${item.messageId}`,
              fileSize: item.size,
              fileType: libraryType(item),
              uploadedAt: new Date(item.date * 1000).toISOString(),
            });
            if (res.status === 201) imported += 1;
            else existing += 1;
          } catch {
            failed += 1;
          }
        }

        if (!page.nextOffset) break;
        offsetId = page.nextOffset;
      }

      return { imported, existing, failed };
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: animeKeys.all }),
  });
}
