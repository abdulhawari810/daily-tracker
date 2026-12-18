export const INDONESIAN_BANKS = [
  { code: "BCA", name: "Bank Central Asia (BCA)", type: "bank" },
  { code: "BRI", name: "Bank Rakyat Indonesia (BRI)", type: "bank" },
  { code: "MANDIRI", name: "Bank Mandiri", type: "bank" },
  { code: "BNI", name: "Bank Negara Indonesia (BNI)", type: "bank" },
  { code: "BSI", name: "Bank Syariah Indonesia (BSI)", type: "bank" },
  { code: "BTN", name: "Bank Tabungan Negara (BTN)", type: "bank" },
  { code: "CIMB", name: "CIMB Niaga", type: "bank" },
  { code: "PERMATA", name: "Bank Permata", type: "bank" },
  { code: "DANAMON", name: "Bank Danamon", type: "bank" },
  { code: "BJB", name: "Bank BJB", type: "bank" },
  { code: "JAGO", name: "Bank Jago", type: "digital_bank" },
  { code: "SEABANK", name: "SeaBank Indonesia", type: "digital_bank" },
  { code: "BLU", name: "blu by BCA Digital", type: "digital_bank" },
  { code: "JENIUS", name: "Jenius (Bank BTPN)", type: "digital_bank" },
  { code: "NEO", name: "Bank Neo Commerce (BNC)", type: "digital_bank" },
  { code: "ALLO", name: "Allo Bank", type: "digital_bank" },
  { code: "GOPAY", name: "GoPay", type: "ewallet" },
  { code: "OVO", name: "OVO", type: "ewallet" },
  { code: "DANA", name: "DANA", type: "ewallet" },
  { code: "SHOPEEPAY", name: "ShopeePay", type: "ewallet" },
  { code: "LINKAJA", name: "LinkAja", type: "ewallet" },
  { code: "CASH", name: "Tunai (IDR)", type: "cash" },
];

export const ACCOUNT_TYPES = [
  { value: "bank", label: "Bank Konvensional" },
  { value: "digital_bank", label: "Bank Digital" },
  { value: "ewallet", label: "E-Wallet" },
  { value: "cash", label: "Tunai / Cash" },
];

export const EXPENSE_CATEGORIES = [
  "Makan & Minum",
  "Transportasi & BBM",
  "Tagihan & Utilitas",
  "Belanja Harian",
  "Kesehatan",
  "Hiburan & Langganan",
  "Pendidikan & Kerja",
  "Keluarga & Sosial",
  "Lainnya",
];

export const INCOME_CATEGORIES = [
  "Gaji / Upah",
  "Freelance / Proyek",
  "Bisnis / Penjualan",
  "Bonus / THR",
  "Investasi / Dividen",
  "Lainnya",
];

export function formatIDR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatCompactIDR(amount) {
  const num = Number(amount || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}jt`;
  }
  if (abs >= 1_000) {
    return `${sign}Rp ${(abs / 1_000).toFixed(0)}rb`;
  }
  return formatIDR(num);
}
