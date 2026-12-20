import { invoke } from "@tauri-apps/api/core";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { clearAllProgress } from "./progress";

export const tgKeys = {
  all: ["telegram"],
  status: ["telegram", "status"],
  media: ["telegram", "media"],
  thumb: (messageId) => ["telegram", "thumb", messageId],
};

export function useTgStatus() {
  return useQuery({
    queryKey: tgKeys.status,
    queryFn: () => invoke("tg_status"),
    staleTime: 15_000,
    retry: false,
  });
}

export function useTgSaveConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ apiId, apiHash }) =>
      invoke("tg_save_config", { apiId, apiHash }),
    onSuccess: (status) => queryClient.setQueryData(tgKeys.status, status),
  });
}

export function useTgLoginStart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ phone }) => invoke("tg_login_start", { phone }),
    onSuccess: (status) => queryClient.setQueryData(tgKeys.status, status),
  });
}

export function useTgLoginCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ code }) => invoke("tg_login_code", { code }),
    onSuccess: (status) => queryClient.setQueryData(tgKeys.status, status),
  });
}

export function useTgLoginPassword() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ password }) => invoke("tg_login_password", { password }),
    onSuccess: (status) => queryClient.setQueryData(tgKeys.status, status),
  });
}

export function useTgLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => invoke("tg_logout"),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: tgKeys.all });
      clearAllProgress();
      // Cache video terikat ke id pesan akun ini: bersihkan agar tidak
      // tercampur bila login dengan akun lain.
      invoke("tg_clear_video_cache").catch(() => {});
    },
  });
}

export function useTgMedia(enabled) {
  return useInfiniteQuery({
    queryKey: tgKeys.media,
    queryFn: ({ pageParam }) =>
      invoke("tg_list_media", { offsetId: pageParam || null, limit: 60 }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
    enabled,
  });
}

export function useTgThumb(messageId, enabled, large = false) {
  return useQuery({
    queryKey: [...tgKeys.thumb(messageId), large ? "large" : "small"],
    queryFn: () => invoke("tg_thumbnail", { messageId, large }),
    staleTime: Infinity,
    gcTime: 30 * 60_000,
    retry: false,
    enabled,
  });
}

export function useTgStreamUrl(messageId) {
  return useQuery({
    queryKey: ["telegram", "stream", messageId],
    queryFn: () => invoke("tg_stream_url", { messageId }),
    staleTime: Infinity,
    enabled: Boolean(messageId),
  });
}
