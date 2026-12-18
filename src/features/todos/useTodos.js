import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

export function useTodos() {
  return useQuery({
    queryKey: ["todos"],
    queryFn: async () => {
      const { data } = await api.get("/todos");
      return data;
    },
  });
}

export function useCreateTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post("/todos", payload),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ["todos"],
      });
    },
  });
}

export function useUpdateTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) => api.patch(`/todos/${id}`, payload),
    onMutate: async ({ id, ...payload }) => {
      await qc.cancelQueries({ queryKey: ["todos"] });
      const previous = qc.getQueryData(["todos"]);
      qc.setQueryData(["todos"], (old = []) =>
        old.map((task) => (task.id === id ? { ...task, ...payload } : task)),
      );
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) {
        qc.setQueryData(["todos"], context.previous);
      }
    },
    onSettled: () => {
      qc.invalidateQueries({
        queryKey: ["todos"],
      });
    },
  });
}

export function useDeleteTodo() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/todos/${id}`),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ["todos"] });
      const previous = qc.getQueryData(["todos"]);
      qc.setQueryData(["todos"], (old = []) =>
        old.filter((task) => task.id !== id),
      );
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) {
        qc.setQueryData(["todos"], context.previous);
      }
    },
    onSettled: () => {
      qc.invalidateQueries({
        queryKey: ["todos"],
      });
    },
  });
}
