import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../lib/api";

export function useFinanceAccounts() {
  return useQuery({
    queryKey: ["finance", "accounts"],
    queryFn: async () => {
      const { data } = await api.get("/finance/accounts");
      return data;
    },
  });
}

export function useCreateFinanceAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post("/finance/accounts", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance", "accounts"] });
    },
  });
}

export function useUpdateFinanceAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) =>
      api.patch(`/finance/accounts/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance", "accounts"] });
    },
  });
}

export function useDeleteFinanceAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/finance/accounts/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance", "accounts"] });
    },
  });
}

export function useFinanceTransactions() {
  return useQuery({
    queryKey: ["finance", "transactions"],
    queryFn: async () => {
      const { data } = await api.get("/finance/transactions");
      return data;
    },
  });
}

export function useCreateFinanceTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload) => api.post("/finance/transactions", payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance"] });
    },
  });
}

export function useUpdateFinanceTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }) =>
      api.patch(`/finance/transactions/${id}`, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance"] });
    },
  });
}

export function useDeleteFinanceTransaction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.delete(`/finance/transactions/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance"] });
    },
  });
}
