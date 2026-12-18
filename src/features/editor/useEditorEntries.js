import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

const ENTRIES_KEY = ["editor-entries"];
const FILE_KEY = ["editor-file"];

function invalidateAll(qc) {
  qc.invalidateQueries({ queryKey: ENTRIES_KEY });
  qc.invalidateQueries({ queryKey: FILE_KEY });
}

export function useEditorEntries() {
  return useQuery({
    queryKey: ENTRIES_KEY,
    queryFn: async () => {
      const { data } = await api.get("/editor");
      return data;
    },
  });
}

export function useEditorFile() {
  return useQuery({
    queryKey: FILE_KEY,
    queryFn: async () => {
      const { data } = await api.get("/editor/file");
      return data;
    },
  });
}

export function useCreateEditorEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post("/editor", payload),
    onSuccess: () => invalidateAll(qc),
  });
}

export function useUpdateEditorEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/editor/${id}`, payload),
    onSuccess: () => invalidateAll(qc),
  });
}

export function useDeleteEditorEntry() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/editor/${id}`),
    onSuccess: () => invalidateAll(qc),
  });
}
