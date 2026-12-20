import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  Loader2,
  Pencil,
  Plus,
  Search,
  Smartphone,
  Trash2,
  Wallet,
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import {
  ACCOUNT_TYPES,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  INDONESIAN_BANKS,
  formatIDR,
} from "@/lib/indonesiaBanks";
import {
  useCreateFinanceAccount,
  useCreateFinanceTransaction,
  useDeleteFinanceAccount,
  useDeleteFinanceTransaction,
  useFinanceAccounts,
  useFinanceTransactions,
  useUpdateFinanceAccount,
  useUpdateFinanceTransaction,
} from "./useFinance";

function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDigits(raw) {
  return String(raw ?? "").replace(/\D/g, "");
}

function formatThousandsID(digits) {
  const clean = parseDigits(digits);
  if (!clean) return "";
  return Number(clean).toLocaleString("id-ID");
}

function IdCurrencyInput({
  id,
  name,
  defaultValue = "",
  placeholder = "50.000",
  required = false,
  allowZero = false,
}) {
  const [display, setDisplay] = useState(() => formatThousandsID(defaultValue));

  const handleChange = (e) => {
    const rawDigits = parseDigits(e.target.value);
    if (!rawDigits) {
      setDisplay("");
      return;
    }
    const normalized = String(Number(rawDigits));
    setDisplay(Number(normalized).toLocaleString("id-ID"));
  };

  return (
    <div className="relative flex items-center">
      <span className="pointer-events-none absolute left-3 text-xs font-semibold text-muted-foreground">
        Rp
      </span>
      <Input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder={allowZero ? "0" : placeholder}
        value={display}
        onChange={handleChange}
        required={required}
        className="pl-8 tabular-nums"
      />
    </div>
  );
}

function TransactionFormFields({
  idPrefix = "desk",
  editingTx,
  accounts,
  onSubmitValues,
  onReset,
  isPending,
}) {
  const [txType, setTxType] = useState(editingTx?.tx_type || "expense");
  const [accountId, setAccountId] = useState(
    editingTx?.account_id || accounts[0]?.id || "",
  );
  const [targetAccountId, setTargetAccountId] = useState(
    editingTx?.target_account_id || accounts[1]?.id || "",
  );
  const [category, setCategory] = useState(
    editingTx?.category ||
      (editingTx?.tx_type === "income"
        ? INCOME_CATEGORIES[0]
        : EXPENSE_CATEGORIES[0]),
  );

  useEffect(() => {
    if (accounts.length > 0 && !accountId) {
      setAccountId(accounts[0].id);
    }
    if (accounts.length > 1 && !targetAccountId) {
      setTargetAccountId(accounts[1].id);
    }
  }, [accounts, accountId, targetAccountId]);

  const handleTxTypeChange = (nextType) => {
    setTxType(nextType);
    if (nextType === "income") {
      setCategory(INCOME_CATEGORIES[0]);
    } else if (nextType === "expense") {
      setCategory(EXPENSE_CATEGORIES[0]);
    } else {
      setCategory("Transfer Antar Rekening");
    }
  };

  const categoriesForType =
    txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div>
      {/* Type Selector */}
      <div className="mb-3 grid grid-cols-3 gap-1 rounded-xl border border-border bg-muted p-1">
        {[
          { value: "expense", label: "Keluar" },
          { value: "income", label: "Masuk" },
          { value: "transfer", label: "Transfer" },
        ].map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => handleTxTypeChange(item.value)}
            className={`rounded-lg py-1.5 text-xs font-medium ${
              txType === item.value
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <FastForm
        key={`${idPrefix}-tx-${editingTx?.id ?? "new"}`}
        onSubmitValues={(values, helpers) => {
          onSubmitValues(
            {
              ...values,
              tx_type: txType,
              account_id: accountId,
              target_account_id: txType === "transfer" ? targetAccountId : null,
              category:
                txType === "transfer" ? "Transfer Antar Rekening" : category,
            },
            helpers,
          );
        }}
        className="flex flex-col gap-3 space-y-0"
      >
        <FastField name={`${idPrefix}-tx-title`} label="Keterangan Transaksi">
          <Input
            id={`${idPrefix}-tx-title`}
            name="title"
            placeholder={
              txType === "transfer"
                ? "Contoh: Top Up GoPay dari BCA"
                : "Contoh: Makan siang / Pembayaran klien"
            }
            defaultValue={editingTx?.title || ""}
            required
          />
        </FastField>

        <div className="grid grid-cols-2 gap-2.5">
          <FastField name={`${idPrefix}-tx-amount`} label="Nominal (Rp)">
            <IdCurrencyInput
              id={`${idPrefix}-tx-amount`}
              name="amount"
              placeholder="50.000"
              defaultValue={
                editingTx ? String(Math.round(Number(editingTx.amount))) : ""
              }
              required
            />
          </FastField>
          <FastField name={`${idPrefix}-tx-date`} label="Tanggal">
            <Input
              id={`${idPrefix}-tx-date`}
              name="tx_date"
              type="date"
              defaultValue={editingTx?.tx_date || todayISO()}
              required
            />
          </FastField>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-tx-account`}>
            {txType === "transfer"
              ? "Dari Rekening / Dompet"
              : "Rekening / Dompet"}
          </Label>
          <Select value={accountId} onValueChange={setAccountId}>
            <SelectTrigger id={`${idPrefix}-tx-account`} className="w-full">
              <SelectValue placeholder="Pilih rekening" />
            </SelectTrigger>
            <SelectContent>
              {accounts.map((acc) => (
                <SelectItem key={acc.id} value={acc.id}>
                  {acc.name} ({acc.institution})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {txType === "transfer" ? (
          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-tx-target`}>Ke Rekening / Dompet</Label>
            <Select value={targetAccountId} onValueChange={setTargetAccountId}>
              <SelectTrigger id={`${idPrefix}-tx-target`} className="w-full">
                <SelectValue placeholder="Pilih rekening tujuan" />
              </SelectTrigger>
              <SelectContent>
                {accounts
                  .filter((a) => a.id !== accountId)
                  .map((acc) => (
                    <SelectItem key={acc.id} value={acc.id}>
                      {acc.name} ({acc.institution})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        ) : (
          <div className="space-y-1.5">
            <Label htmlFor={`${idPrefix}-tx-cat`}>Kategori</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger id={`${idPrefix}-tx-cat`} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {categoriesForType.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <FastField name={`${idPrefix}-tx-note`} label="Catatan (Opsional)">
          <Input
            id={`${idPrefix}-tx-note`}
            name="note"
            placeholder="No. referensi / detail tambahan"
            defaultValue={editingTx?.note || ""}
          />
        </FastField>

        <div className="mt-1 flex items-center gap-2">
          {editingTx && (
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
            {editingTx ? "Simpan" : "Simpan Transaksi"}
          </Button>
        </div>
      </FastForm>
    </div>
  );
}

function AccountFormFields({
  idPrefix = "desk",
  editingAcc,
  onSubmitValues,
  onReset,
  isPending,
}) {
  const [presetBank, setPresetBank] = useState("BCA");
  const [accNameDefault, setAccNameDefault] = useState(
    editingAcc?.name ?? "Tabungan Utama BCA",
  );
  const [institutionDefault, setInstitutionDefault] = useState(
    editingAcc?.institution ?? "Bank Central Asia (BCA)",
  );
  const [accountType, setAccountType] = useState(
    editingAcc?.account_type || "bank",
  );
  const [presetVersion, setPresetVersion] = useState(0);

  const handleBankPresetChange = (code) => {
    setPresetBank(code);
    const found = INDONESIAN_BANKS.find((b) => b.code === code);
    if (found) {
      setInstitutionDefault(found.name);
      setAccountType(found.type);
      if (!editingAcc) {
        setAccNameDefault(
          found.type === "cash" ? "Dompet Tunai" : `Akun ${found.code}`,
        );
      }
      setPresetVersion((v) => v + 1);
    }
  };

  return (
    <FastForm
      key={`${idPrefix}-acc-${editingAcc?.id ?? "new"}-${presetVersion}`}
      onSubmitValues={(values, helpers) => {
        onSubmitValues(
          {
            ...values,
            account_type: accountType,
          },
          helpers,
        );
      }}
      className="flex flex-col gap-3 space-y-0"
    >
      {!editingAcc && (
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-bank-preset`}>
            Pilih Bank / E-Wallet Indonesia
          </Label>
          <Select value={presetBank} onValueChange={handleBankPresetChange}>
            <SelectTrigger id={`${idPrefix}-bank-preset`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {INDONESIAN_BANKS.map((b) => (
                <SelectItem key={b.code} value={b.code}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}

      <FastField name={`${idPrefix}-acc-name`} label="Label Akun / Dompet">
        <Input
          id={`${idPrefix}-acc-name`}
          name="name"
          placeholder="Contoh: Tabungan Utama BCA / GoPay Harian"
          defaultValue={accNameDefault}
          required
        />
      </FastField>

      <div className="grid grid-cols-2 gap-2.5">
        <FastField name={`${idPrefix}-acc-inst`} label="Institusi">
          <Input
            id={`${idPrefix}-acc-inst`}
            name="institution"
            defaultValue={institutionDefault}
            required
          />
        </FastField>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-acc-type`}>Jenis</Label>
          <Select value={accountType} onValueChange={setAccountType}>
            <SelectTrigger id={`${idPrefix}-acc-type`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {ACCOUNT_TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <FastField name={`${idPrefix}-acc-num`} label="No. Rekening / HP">
          <Input
            id={`${idPrefix}-acc-num`}
            name="account_number"
            placeholder="Opsional (4 digit akhir)"
            defaultValue={editingAcc?.account_number || ""}
          />
        </FastField>
        <FastField name={`${idPrefix}-acc-bal`} label="Saldo (Rp)">
          <IdCurrencyInput
            id={`${idPrefix}-acc-bal`}
            name="balance"
            allowZero
            defaultValue={
              editingAcc
                ? String(Math.round(Number(editingAcc.balance ?? 0)))
                : "0"
            }
          />
        </FastField>
      </div>

      <div className="mt-1 flex items-center gap-2">
        {editingAcc && (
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
          {editingAcc ? "Simpan" : "Tambah Akun"}
        </Button>
      </div>
    </FastForm>
  );
}

export default function FinancePage() {
  const toast = useToast();
  const { data: accounts = [], isLoading: accLoading } = useFinanceAccounts();
  const { data: transactions = [], isLoading: txLoading } =
    useFinanceTransactions();

  const createAccount = useCreateFinanceAccount();
  const updateAccount = useUpdateFinanceAccount();
  const deleteAccount = useDeleteFinanceAccount();

  const createTx = useCreateFinanceTransaction();
  const updateTx = useUpdateFinanceTransaction();
  const deleteTx = useDeleteFinanceTransaction();

  // Active sub-tab & Mobile Dialog + Delete confirmations
  const [activeTab, setActiveTab] = useState("transactions");
  const [mobileTxDialogOpen, setMobileTxDialogOpen] = useState(false);
  const [mobileAccDialogOpen, setMobileAccDialogOpen] = useState(false);
  const [deleteTxTarget, setDeleteTxTarget] = useState(null);
  const [deleteAccTarget, setDeleteAccTarget] = useState(null);

  // Editing Targets
  const [editingTx, setEditingTx] = useState(null);
  const editingTxId = editingTx?.id ?? null;

  const [editingAcc, setEditingAcc] = useState(null);
  const editingAccId = editingAcc?.id ?? null;

  // Transaction Search & Filter
  const [txSearch, setTxSearch] = useState("");
  const [filterAccount, setFilterAccount] = useState("all");
  const [filterType, setFilterType] = useState("all");

  // Account Search & Filter
  const [accSearch, setAccSearch] = useState("");
  const [filterAccType, setFilterAccType] = useState("all");

  const resetAccForm = () => {
    setEditingAcc(null);
    setMobileAccDialogOpen(false);
  };

  const openMobileCreateAccount = () => {
    setEditingAcc(null);
    setMobileAccDialogOpen(true);
  };

  const startEditAccount = (acc) => {
    setEditingAcc(acc);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileAccDialogOpen(true);
    }
  };

  const handleAccountSubmitValues = (values, { form }) => {
    const cleanName = (values.name || "").trim();
    const cleanInst = (values.institution || "").trim();
    if (!cleanName || !cleanInst) return;

    const payload = {
      name: cleanName,
      institution: cleanInst,
      account_type: values.account_type || "bank",
      account_number: (values.account_number || "").trim() || null,
      balance: Number(parseDigits(values.balance) || 0),
    };

    if (editingAccId) {
      updateAccount.mutate(
        { id: editingAccId, ...payload },
        {
          onSuccess: () => {
            toast.success("Rekening berhasil diperbarui");
            resetAccForm();
          },
          onError: () => toast.error("Gagal memperbarui rekening"),
        },
      );
    } else {
      createAccount.mutate(payload, {
        onSuccess: () => {
          toast.success("Rekening baru ditambahkan");
          form.reset();
          resetAccForm();
        },
        onError: () => toast.error("Gagal menambahkan rekening"),
      });
    }
  };

  const resetTxForm = () => {
    setEditingTx(null);
    setMobileTxDialogOpen(false);
  };

  const openMobileCreateTx = () => {
    setEditingTx(null);
    setMobileTxDialogOpen(true);
  };

  const startEditTx = (tx) => {
    setEditingTx(tx);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileTxDialogOpen(true);
    }
  };

  const handleTxSubmitValues = (values, { form }) => {
    const cleanTitle = (values.title || "").trim();
    const numericAmount = Math.round(Number(parseDigits(values.amount)));
    const accountId = values.account_id;
    const targetAccountId = values.target_account_id;
    const txType = values.tx_type || "expense";

    if (!cleanTitle || !accountId || numericAmount <= 0) return;
    if (
      txType === "transfer" &&
      (!targetAccountId || targetAccountId === accountId)
    ) {
      return;
    }

    const payload = {
      account_id: accountId,
      target_account_id: txType === "transfer" ? targetAccountId : null,
      tx_type: txType,
      category:
        txType === "transfer"
          ? "Transfer Antar Rekening"
          : values.category || EXPENSE_CATEGORIES[0],
      title: cleanTitle,
      amount: numericAmount,
      tx_date: values.tx_date || todayISO(),
      note: (values.note || "").trim() || null,
    };

    if (editingTxId) {
      updateTx.mutate(
        { id: editingTxId, ...payload },
        {
          onSuccess: () => {
            toast.success("Transaksi berhasil diperbarui");
            resetTxForm();
          },
          onError: () => toast.error("Gagal memperbarui transaksi"),
        },
      );
    } else {
      createTx.mutate(payload, {
        onSuccess: () => {
          toast.success("Transaksi baru ditambahkan");
          form.reset();
          resetTxForm();
        },
        onError: () => toast.error("Gagal menambahkan transaksi"),
      });
    }
  };

  const totalBalance = accounts.reduce(
    (sum, a) => sum + Number(a.balance || 0),
    0,
  );
  const monthPrefix = todayISO().slice(0, 7);
  const monthIncome = transactions
    .filter((t) => t.tx_type === "income" && t.tx_date.startsWith(monthPrefix))
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  const monthExpense = transactions
    .filter((t) => t.tx_type === "expense" && t.tx_date.startsWith(monthPrefix))
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const expenseByCategory = useMemo(() => {
    const map = {};
    transactions
      .filter((t) => t.tx_type === "expense" && t.tx_date.startsWith(monthPrefix))
      .forEach((t) => {
        const cat = t.category || "Lainnya";
        map[cat] = (map[cat] || 0) + Number(t.amount || 0);
      });
    return Object.entries(map)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [transactions, monthPrefix]);

  const cashflowMax = Math.max(monthIncome, monthExpense, 1);
  const incomePct = Math.round((monthIncome / cashflowMax) * 100);
  const expensePct = Math.round((monthExpense / cashflowMax) * 100);

  const accountMap = useMemo(
    () => Object.fromEntries(accounts.map((a) => [a.id, a])),
    [accounts],
  );

  const filteredTx = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((t) => {
      if (filterType !== "all" && t.tx_type !== filterType) return false;
      if (
        filterAccount !== "all" &&
        t.account_id !== filterAccount &&
        t.target_account_id !== filterAccount
      ) {
        return false;
      }
      if (q) {
        const matchTitle = t.title?.toLowerCase().includes(q);
        const matchCat = t.category?.toLowerCase().includes(q);
        const matchNote = t.note?.toLowerCase().includes(q);
        if (!matchTitle && !matchCat && !matchNote) return false;
      }
      return true;
    });
  }, [transactions, txSearch, filterType, filterAccount]);

  const filteredAccounts = useMemo(() => {
    const q = accSearch.trim().toLowerCase();
    return accounts.filter((a) => {
      if (filterAccType !== "all" && a.account_type !== filterAccType) {
        return false;
      }
      if (q) {
        const matchName = a.name?.toLowerCase().includes(q);
        const matchInst = a.institution?.toLowerCase().includes(q);
        const matchNum = a.account_number?.toLowerCase().includes(q);
        if (!matchName && !matchInst && !matchNum) return false;
      }
      return true;
    });
  }, [accounts, accSearch, filterAccType]);

  const hasTxFilter =
    txSearch.trim() !== "" || filterType !== "all" || filterAccount !== "all";
  const hasAccFilter = accSearch.trim() !== "" || filterAccType !== "all";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 pb-16 lg:pb-4">
      <header className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-widest text-muted-foreground">
            Manajemen Keuangan IDR
          </p>
          <h1 className="text-2xl font-bold tracking-tight">
            Finance & Multi-Dompet
          </h1>
        </div>
        <p className="text-xs text-muted-foreground">
          Rekening Bank Indonesia, Bank Digital, E-Wallet & Tunai
        </p>
      </header>

      {/* Bento Summary Row */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-foreground p-4 text-background">
          <span className="text-[11px] uppercase tracking-wider opacity-70">
            Total Saldo Semua Akun
          </span>
          <div className="tabular-nums mt-1 text-2xl font-bold tracking-tight">
            {formatIDR(totalBalance)}
          </div>
          <p className="mt-1 text-[11px] opacity-70">
            {accounts.length} dompet / rekening aktif
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
            <ArrowDownLeft className="size-3.5" />
            Pemasukan Bulan Ini
          </div>
          <div className="tabular-nums mt-1 text-2xl font-bold tracking-tight">
            {formatIDR(monthIncome)}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Periode {monthPrefix}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
            <ArrowUpRight className="size-3.5" />
            Pengeluaran Bulan Ini
          </div>
          <div className="tabular-nums mt-1 text-2xl font-bold tracking-tight">
            {formatIDR(monthExpense)}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Selisih: {formatIDR(monthIncome - monthExpense)}
          </p>
        </div>
      </div>

      {/* Ringkasan Arus Kas & Kategori Pengeluaran Bulan Ini */}
      {(monthIncome > 0 || monthExpense > 0) && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">
                Perbandingan Arus Kas ({monthPrefix})
              </span>
              <Badge variant="outline" className="text-[10px] tabular-nums">
                {monthIncome >= monthExpense ? "Surplus" : "Defisit"}
              </Badge>
            </div>
            <div className="space-y-2.5 text-xs">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Pemasukan</span>
                  <span className="tabular-nums font-semibold">
                    {formatIDR(monthIncome)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-foreground transition-all"
                    style={{ width: `${incomePct}%` }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Pengeluaran</span>
                  <span className="tabular-nums font-semibold">
                    {formatIDR(monthExpense)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full bg-foreground/50 transition-all"
                    style={{ width: `${expensePct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">
                Pengeluaran per Kategori ({monthPrefix})
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {expenseByCategory.length} kategori
              </span>
            </div>
            {expenseByCategory.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2">
                Belum ada pengeluaran tercatat bulan ini.
              </p>
            ) : (
              <div className="space-y-2 text-xs">
                {expenseByCategory.slice(0, 4).map((item) => {
                  const pct =
                    monthExpense > 0
                      ? Math.round((item.amount / monthExpense) * 100)
                      : 0;
                  return (
                    <div key={item.category} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-muted-foreground">
                          {item.category}
                        </span>
                        <span className="tabular-nums font-medium shrink-0">
                          {formatIDR(item.amount)} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full bg-foreground transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-Tabs: Transaksi vs Kelola Rekening/Dompet */}
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="w-full"
      >
        <TabsList className="grid w-full grid-cols-2 sm:max-w-md">
          <TabsTrigger value="transactions" className="text-xs sm:text-sm">
            Transaksi Harian
          </TabsTrigger>
          <TabsTrigger value="accounts" className="text-xs sm:text-sm">
            Rekening & Dompet ({accounts.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: TRANSAKSI */}
        <TabsContent value="transactions" className="mt-4">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Desktop Sticky Form Transaksi */}
            <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
              <Card className="rounded-2xl border-border bg-card gap-0 py-0">
                <CardContent className="p-5">
                  <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
                    <span className="text-sm font-semibold">
                      {editingTxId ? "Edit Transaksi" : "Catat Transaksi"}
                    </span>
                    {editingTxId && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={resetTxForm}
                        className="h-7 px-2 text-xs"
                      >
                        <X className="size-3.5 mr-1" />
                        Batal
                      </Button>
                    )}
                  </div>

                  <TransactionFormFields
                    idPrefix="desktop"
                    editingTx={editingTx}
                    accounts={accounts}
                    onSubmitValues={handleTxSubmitValues}
                    onReset={resetTxForm}
                    isPending={createTx.isPending || updateTx.isPending}
                  />
                </CardContent>
              </Card>
            </aside>

            {/* Riwayat Transaksi */}
            <div className="lg:col-span-7 space-y-3">
              {/* Search & Filter Transaksi */}
              <div className="rounded-2xl border border-border bg-card p-3 space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <FastInput
                    type="text"
                    placeholder="Cari transaksi, kategori, atau catatan..."
                    value={txSearch}
                    onValueChange={setTxSearch}
                    className="pl-9 pr-8"
                  />
                  {txSearch && (
                    <button
                      type="button"
                      onClick={() => setTxSearch("")}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <Select value={filterType} onValueChange={setFilterType}>
                    <SelectTrigger className="h-8 w-full sm:w-[140px] text-xs">
                      <SelectValue placeholder="Semua Tipe" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Tipe</SelectItem>
                      <SelectItem value="expense">Pengeluaran</SelectItem>
                      <SelectItem value="income">Pemasukan</SelectItem>
                      <SelectItem value="transfer">Transfer</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={filterAccount}
                    onValueChange={setFilterAccount}
                  >
                    <SelectTrigger className="h-8 w-full sm:w-[175px] text-xs">
                      <SelectValue placeholder="Semua Akun" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Akun</SelectItem>
                      {accounts.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {hasTxFilter && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setTxSearch("");
                        setFilterType("all");
                        setFilterAccount("all");
                      }}
                      className="col-span-2 sm:col-span-1 sm:ml-auto h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      Reset Filter
                    </Button>
                  )}
                </div>
              </div>

              {txLoading ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl border border-dashed bg-card py-12 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" />
                  Memuat riwayat transaksi...
                </div>
              ) : filteredTx.length === 0 ? (
                <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
                  <div className="space-y-1">
                    <p className="text-sm font-medium">
                      {hasTxFilter
                        ? "Tidak ada transaksi yang cocok"
                        : "Belum ada transaksi"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {hasTxFilter
                        ? "Coba ubah kata kunci pencarian atau reset filter."
                        : "Catat pemasukan, pengeluaran, atau transfer antar bank lewat form atau tombol +."}
                    </p>
                  </div>
                  {hasTxFilter && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setTxSearch("");
                        setFilterType("all");
                        setFilterAccount("all");
                      }}
                      className="text-xs"
                    >
                      Reset Pencarian & Filter
                    </Button>
                  )}
                </div>
              ) : (
                <ul className="space-y-2">
                  {filteredTx.map((tx) => {
                    const src = accountMap[tx.account_id];
                    const dst = tx.target_account_id
                      ? accountMap[tx.target_account_id]
                      : null;

                    const Icon =
                      tx.tx_type === "income"
                        ? ArrowDownLeft
                        : tx.tx_type === "transfer"
                          ? ArrowLeftRight
                          : ArrowUpRight;

                    const sign =
                      tx.tx_type === "income"
                        ? "+"
                        : tx.tx_type === "expense"
                          ? "-"
                          : "";

                    return (
                      <li key={tx.id}>
                        <Card
                          className={`rounded-2xl gap-0 py-0 ${
                            editingTxId === tx.id ? "border-foreground" : ""
                          }`}
                        >
                          <CardContent className="flex items-center justify-between gap-2.5 p-3.5">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
                                <Icon className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">
                                  {tx.title}
                                </p>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {tx.tx_date} ·{" "}
                                  {tx.tx_type === "transfer"
                                    ? `${src?.name || "Akun"} → ${dst?.name || "Tujuan"}`
                                    : `${src?.name || "Akun"} · ${tx.category}`}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span
                                className={`tabular-nums text-xs sm:text-sm font-bold ${
                                  tx.tx_type === "income"
                                    ? "underline decoration-1 underline-offset-4"
                                    : ""
                                }`}
                              >
                                {sign}
                                {formatIDR(tx.amount)}
                              </span>

                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => startEditTx(tx)}
                                aria-label="Edit transaksi"
                                className="size-7 text-muted-foreground hover:text-foreground"
                              >
                                <Pencil className="size-3.5" />
                              </Button>

                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setDeleteTxTarget(tx)}
                                aria-label="Hapus transaksi"
                                className="size-7 text-muted-foreground hover:text-foreground"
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
        </TabsContent>

        {/* TAB 2: MULTI-DOMPET / REKENING BANK INDONESIA */}
        <TabsContent value="accounts" className="mt-4">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            {/* Desktop Sticky Form Rekening */}
            <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-20">
              <Card className="rounded-2xl border-border bg-card gap-0 py-0">
                <CardContent className="p-5">
                  <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
                    <span className="text-sm font-semibold">
                      {editingAccId
                        ? "Edit Rekening / Dompet"
                        : "Tambah Rekening / E-Wallet"}
                    </span>
                    {editingAccId && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={resetAccForm}
                        className="h-7 px-2 text-xs"
                      >
                        <X className="size-3.5 mr-1" />
                        Batal
                      </Button>
                    )}
                  </div>

                  <AccountFormFields
                    idPrefix="desktop"
                    editingAcc={editingAcc}
                    onSubmitValues={handleAccountSubmitValues}
                    onReset={resetAccForm}
                    isPending={
                      createAccount.isPending || updateAccount.isPending
                    }
                  />
                </CardContent>
              </Card>
            </aside>

            {/* Daftar Rekening Bento */}
            <div className="lg:col-span-7 space-y-3">
              {/* Search & Filter Rekening */}
              <div className="rounded-2xl border border-border bg-card p-3 space-y-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <FastInput
                    type="text"
                    placeholder="Cari nama rekening, bank, atau e-wallet..."
                    value={accSearch}
                    onValueChange={setAccSearch}
                    className="pl-9 pr-8"
                  />
                  {accSearch && (
                    <button
                      type="button"
                      onClick={() => setAccSearch("")}
                      aria-label="Hapus pencarian"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      <X className="size-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select
                    value={filterAccType}
                    onValueChange={setFilterAccType}
                  >
                    <SelectTrigger className="h-8 w-full sm:w-[175px] text-xs">
                      <SelectValue placeholder="Semua Jenis Akun" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Semua Jenis Akun</SelectItem>
                      {ACCOUNT_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value}>
                          {t.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {hasAccFilter && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setAccSearch("");
                        setFilterAccType("all");
                      }}
                      className="ml-auto h-8 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                    >
                      Reset Filter
                    </Button>
                  )}
                </div>
              </div>

              {accLoading ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  Memuat daftar rekening...
                </div>
              ) : filteredAccounts.length === 0 ? (
                <div className="rounded-2xl border border-dashed bg-card px-6 py-12 text-center">
                  <p className="text-sm font-medium">
                    Tidak ada rekening / dompet yang cocok
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Ubah kata kunci pencarian atau tambah rekening baru.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {filteredAccounts.map((acc) => {
                    const AccIcon =
                      acc.account_type === "ewallet"
                        ? Smartphone
                        : acc.account_type === "cash"
                          ? Wallet
                          : Building2;

                    return (
                      <Card
                        key={acc.id}
                        className={`rounded-2xl gap-0 py-0 ${
                          editingAccId === acc.id ? "border-foreground" : ""
                        }`}
                      >
                        <CardContent className="flex flex-col justify-between p-4 h-full">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-muted">
                                <AccIcon className="size-4" />
                              </div>
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-semibold">
                                  {acc.name}
                                </h3>
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {acc.institution}
                                  {acc.account_number
                                    ? ` · ${acc.account_number}`
                                    : ""}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => startEditAccount(acc)}
                                className="size-7 text-muted-foreground hover:text-foreground"
                              >
                                <Pencil className="size-3.5" />
                              </Button>
                              {acc.id !== "acc-cash-default" && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => setDeleteAccTarget(acc)}
                                  className="size-7 text-muted-foreground hover:text-foreground"
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              )}
                            </div>
                          </div>

                          <div className="mt-4 flex items-end justify-between border-t border-border pt-3">
                            <div>
                              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                                Saldo Saat Ini
                              </span>
                              <div className="tabular-nums text-lg font-bold">
                                {formatIDR(acc.balance)}
                              </div>
                            </div>
                            <Badge
                              variant="outline"
                              className="text-[10px] uppercase"
                            >
                              {acc.account_type.replace("_", " ")}
                            </Badge>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* Mobile Floating Action Button (FAB) */}
      <Button
        type="button"
        onClick={
          activeTab === "transactions"
            ? openMobileCreateTx
            : openMobileCreateAccount
        }
        aria-label={
          activeTab === "transactions"
            ? "Catat Transaksi Baru"
            : "Tambah Rekening Baru"
        }
        className="fixed bottom-20 right-4 z-30 h-12 gap-2 rounded-full border border-border px-4 lg:hidden"
      >
        <Plus className="size-5" />
        <span className="text-xs font-semibold">
          {activeTab === "transactions" ? "Transaksi Baru" : "Rekening Baru"}
        </span>
      </Button>

      {/* Mobile Transaction Form Dialog */}
      {mobileTxDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-tx-dialog-title"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 p-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:items-center lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) resetTxForm();
          }}
        >
          <div className="max-h-[calc(100vh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-5">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
              <span
                id="mobile-tx-dialog-title"
                className="text-sm font-semibold"
              >
                {editingTxId ? "Edit Transaksi" : "Catat Transaksi"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={resetTxForm}
                aria-label="Tutup dialog"
                className="size-8"
              >
                <X className="size-4" />
              </Button>
            </div>

            <TransactionFormFields
              idPrefix="mobile"
              editingTx={editingTx}
              accounts={accounts}
              onSubmitValues={handleTxSubmitValues}
              onReset={resetTxForm}
              isPending={createTx.isPending || updateTx.isPending}
            />
          </div>
        </div>
      )}

      {/* Mobile Account Form Dialog */}
      {mobileAccDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-acc-dialog-title"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/75 p-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:items-center lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) resetAccForm();
          }}
        >
          <div className="max-h-[calc(100vh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-5">
            <div className="mb-3 flex items-center justify-between border-b border-border pb-3">
              <span
                id="mobile-acc-dialog-title"
                className="text-sm font-semibold"
              >
                {editingAccId
                  ? "Edit Rekening / Dompet"
                  : "Tambah Rekening / E-Wallet"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={resetAccForm}
                aria-label="Tutup dialog"
                className="size-8"
              >
                <X className="size-4" />
              </Button>
            </div>

            <AccountFormFields
              idPrefix="mobile"
              editingAcc={editingAcc}
              onSubmitValues={handleAccountSubmitValues}
              onReset={resetAccForm}
              isPending={createAccount.isPending || updateAccount.isPending}
            />
          </div>
        </div>
      )}

      {/* Delete Transaction Confirmation Dialog */}
      <AlertDialog
        open={Boolean(deleteTxTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTxTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus transaksi ini?</AlertDialogTitle>
            <AlertDialogDescription>
              &ldquo;{deleteTxTarget?.title}&rdquo; akan dihapus dan saldo
              rekening terkait otomatis disesuaikan kembali.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteTxTarget) {
                  deleteTx.mutate(deleteTxTarget.id, {
                    onSuccess: () => toast.success("Transaksi berhasil dihapus"),
                    onError: () => toast.error("Gagal menghapus transaksi"),
                  });
                  if (editingTxId === deleteTxTarget.id) resetTxForm();
                  setDeleteTxTarget(null);
                }
              }}
            >
              Hapus
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Account Confirmation Dialog */}
      <AlertDialog
        open={Boolean(deleteAccTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteAccTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Hapus akun {deleteAccTarget?.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Akun akan dihapus dari daftar dompet aktif.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Batal</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (deleteAccTarget) {
                  deleteAccount.mutate(deleteAccTarget.id, {
                    onSuccess: () => toast.success("Rekening berhasil dihapus"),
                    onError: () => toast.error("Gagal menghapus rekening"),
                  });
                  if (editingAccId === deleteAccTarget.id) resetAccForm();
                  setDeleteAccTarget(null);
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
