import { useEffect, useState } from "react";
import { Calendar, Camera, ChevronLeft, ChevronRight, LogOut, Plus, QrCode, Search, Trash2, User, WifiOff } from "lucide-react";
import { Html5Qrcode } from "html5-qrcode";
import { DatePicker } from "./shared/DatePicker";
import { Select } from "./shared/Select";
import { db, type LocalMealEntry, type MealType } from "./shared/db";
import {
  addMealEntryApi,
  authApi,
  createProductApi,
  deleteMealEntryApi,
  getDiaryApi,
  getNoteApi,
  getProfileApi,
  lookupBarcodeApi,
  scanFoodApi,
  searchProductsApi,
  upsertNoteApi,
  upsertProfileApi,
  type ProductDTO,
  type ProfileDTO,
  type ScanResultDTO,
} from "./shared/api";

type Tab = "diary" | "search" | "scan" | "profile";

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Завтрак",
  snack: "Перекус",
  lunch: "Обед",
  dinner: "Ужин",
};

const FALLBACK_PRODUCTS: ProductDTO[] = [
  { id: "00000000-0000-0000-0000-000000000001", name: "Кофе чёрный", macros_per_100: { calories: 1, protein: 0.1, fat: 0, carbs: 0 }, is_verified: true },
  { id: "00000000-0000-0000-0000-000000000002", name: "Овсянка на воде", macros_per_100: { calories: 88, protein: 3.0, fat: 1.7, carbs: 15.0 }, is_verified: true },
  { id: "00000000-0000-0000-0000-000000000003", name: "Куриная грудка", macros_per_100: { calories: 165, protein: 31.0, fat: 3.6, carbs: 0 }, is_verified: true },
  { id: "00000000-0000-0000-0000-000000000004", name: "Пельмени отварные", macros_per_100: { calories: 248, protein: 11.2, fat: 11.8, carbs: 24.0 }, is_verified: true },
  { id: "00000000-0000-0000-0000-000000000005", name: "Гречка отварная", macros_per_100: { calories: 110, protein: 4.2, fat: 1.1, carbs: 21.3 }, is_verified: true },
];

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function shiftDate(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function formatDateLabel(iso: string): string {
  const today = todayIso();
  if (iso === today) return "Сегодня";
  if (iso === shiftDate(today, -1)) return "Вчера";
  if (iso === shiftDate(today, 1)) return "Завтра";
  return new Date(`${iso}T00:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "short" });
}

export function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("nutritrack_token"));
  const [guestMode, setGuestMode] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");

  const [tab, setTab] = useState<Tab>("diary");
  const [diaryDate, setDiaryDate] = useState(todayIso);
  const [selectedMeal, setSelectedMeal] = useState<MealType>("breakfast");
  const [selectedCategory, setSelectedCategory] = useState<string>("Все");
  const [portionAmount, setPortionAmount] = useState<number>(100);
  const [showNewProduct, setShowNewProduct] = useState(false);
  const [newProd, setNewProd] = useState({ name: "", calories: 0, protein: 0, fat: 0, carbs: 0 });
  const [searchQuery, setSearchQuery] = useState("");
  const [products, setProducts] = useState<ProductDTO[]>(FALLBACK_PRODUCTS);
  const [entries, setEntries] = useState<LocalMealEntry[]>([]);
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [scanResult, setScanResult] = useState<ScanResultDTO | null>(null);
  const [scanPreview, setScanPreview] = useState<string | null>(null);
  const [scanLoading, setScanLoading] = useState(false);
  const [barcodeInput, setBarcodeInput] = useState("");
  const [barcodeActive, setBarcodeActive] = useState(false);
  const [barcodeError, setBarcodeError] = useState("");
  const [noteText, setNoteText] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem("nutritrack_gemini_key") ?? "");
  const [weightHistory, setWeightHistory] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem("nutritrack_weight_history");
      return saved ? (JSON.parse(saved) as number[]) : [75];
    } catch {
      return [75];
    }
  });

  const [profile, setProfile] = useState<ProfileDTO>({
    gender: "male",
    birth_date: "2000-01-01",
    height_cm: 175,
    current_weight_kg: 75,
    target_weight_kg: 70,
    activity_level: "moderate",
    goal: "maintain",
  });
  const [profileSaved, setProfileSaved] = useState(false);

  const target = profile.daily_target ?? { calories: 2200, protein: 110, fat: 73, carbs: 275 };

  useEffect(() => {
    db.diaryEntries.where("diaryDate").equals(diaryDate).toArray().then(setEntries);
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [diaryDate]);

  useEffect(() => {
    if (!token || !isOnline) return;
    (async () => {
      const pending = await db.diaryEntries.where("synced").equals(0).toArray();
      for (const item of pending) {
        try {
          await addMealEntryApi({
            diary_date: item.diaryDate,
            product_id: item.productId,
            meal_type: item.meal,
            amount: item.amount,
            unit: item.unit,
            idempotency_key: item.id,
          });
          await db.diaryEntries.update(item.id, { synced: 1 });
        } catch {
          // повторим при следующей синхронизации
        }
      }
      try {
        const remote = await getDiaryApi(diaryDate);
        const mapped: LocalMealEntry[] = remote.entries.map((e) => ({
          id: e.id,
          diaryDate,
          productId: e.product_id,
          name: e.product_name,
          meal: e.meal_type,
          amount: e.amount,
          unit: e.unit,
          calories: e.macros.calories,
          protein: e.macros.protein,
          fat: e.macros.fat,
          carbs: e.macros.carbs,
          synced: 1,
        }));
        await db.diaryEntries.where("diaryDate").equals(diaryDate).and((x) => x.synced === 1).delete();
        if (mapped.length > 0) await db.diaryEntries.bulkPut(mapped);
        const fresh = await db.diaryEntries.where("diaryDate").equals(diaryDate).toArray();
        setEntries(fresh);
      } catch {
        // оставляем локальные данные из IndexedDB
      }
    })();
  }, [token, isOnline, diaryDate]);

  useEffect(() => {
    if (!token || !isOnline) return;
    getProfileApi()
      .then((p) => {
        if (p) setProfile(p);
        else setTab("profile");
      })
      .catch(() => {});
  }, [token, isOnline]);

  useEffect(() => {
    if (!token || !isOnline) return;
    getNoteApi(diaryDate).then(setNoteText).catch(() => {});
  }, [token, isOnline, diaryDate]);

  useEffect(() => {
    if (tab !== "search") return;
    if (!token || !isOnline) {
      db.products.toArray().then((cached) => {
        if (cached.length > 0) {
          setProducts(
            cached.map((c) => ({
              id: c.id,
              name: c.name,
              macros_per_100: { calories: c.calories, protein: c.protein, fat: c.fat, carbs: c.carbs },
              is_verified: c.is_verified,
            }))
          );
        }
      });
      return;
    }
    searchProductsApi(searchQuery)
      .then((res) => {
        if (res.length > 0) {
          setProducts(res);
          db.products
            .bulkPut(
              res.map((p) => ({
                id: p.id,
                name: p.name,
                calories: p.macros_per_100.calories,
                protein: p.macros_per_100.protein,
                fat: p.macros_per_100.fat,
                carbs: p.macros_per_100.carbs,
                is_verified: p.is_verified,
              }))
            )
            .catch(() => {});
        }
      })
      .catch(() => setProducts(FALLBACK_PRODUCTS));
  }, [searchQuery, tab, token, isOnline]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    try {
      const t = await authApi(authMode, email, password);
      setToken(t);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Ошибка");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("nutritrack_token");
    setToken(null);
    setGuestMode(false);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaved(false);
    if (token && isOnline) {
      const updated = await upsertProfileApi(profile);
      setProfile(updated);
      setWeightHistory((prev) => {
        const next = [...prev, profile.current_weight_kg].slice(-14);
        localStorage.setItem("nutritrack_weight_history", JSON.stringify(next));
        return next;
      });
      setProfileSaved(true);
      setTab("diary");
    }
  };

  const totals = entries.reduce(
    (acc, item) => ({
      calories: Math.round(acc.calories + item.calories),
      protein: Math.round((acc.protein + item.protein) * 10) / 10,
      fat: Math.round((acc.fat + item.fat) * 10) / 10,
      carbs: Math.round((acc.carbs + item.carbs) * 10) / 10,
    }),
    { calories: 0, protein: 0, fat: 0, carbs: 0 }
  );

  const remaining = Math.max(target.calories - totals.calories, 0);

  const addProduct = async (p: ProductDTO, amount = 100) => {
    const factor = amount / 100;
    const entry: LocalMealEntry = {
      id: crypto.randomUUID(),
      diaryDate,
      productId: p.id,
      name: p.name,
      meal: selectedMeal,
      amount,
      unit: "г",
      calories: Math.round(p.macros_per_100.calories * factor),
      protein: Math.round(p.macros_per_100.protein * factor * 10) / 10,
      fat: Math.round(p.macros_per_100.fat * factor * 10) / 10,
      carbs: Math.round(p.macros_per_100.carbs * factor * 10) / 10,
      synced: 0,
    };

    await db.diaryEntries.add(entry);
    setEntries((prev) => [...prev, entry]);
    setTab("diary");

    if (isOnline && token) {
      try {
        await addMealEntryApi({
          diary_date: diaryDate,
          product_id: p.id,
          meal_type: selectedMeal,
          amount,
          unit: "г",
          idempotency_key: entry.id,
        });
        await db.diaryEntries.update(entry.id, { synced: 1 });
      } catch {
        // Остаётся в IndexedDB с synced: 0
      }
    }
  };

  const removeEntry = async (id: string) => {
    await db.diaryEntries.delete(id);
    setEntries((prev) => prev.filter((e) => e.id !== id));
    if (isOnline && token) {
      deleteMealEntryApi(id, diaryDate).catch(() => {});
    }
  };

  const handleScanFile = async (file: File | undefined) => {
    if (!file) return;
    setScanPreview(URL.createObjectURL(file));
    setScanLoading(true);
    setScanResult(null);
    try {
      const res = await scanFoodApi(file);
      setScanResult(res);
    } catch {
      setScanResult({ name: "Блюдо (ручной ввод)", calories: 0, protein: 0, fat: 0, carbs: 0, is_fallback: true });
    } finally {
      setScanLoading(false);
    }
  };

  if (!token && !guestMode) {
    return (
      <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center bg-[#0d0b14] px-6 text-zinc-100">
        <h1 className="text-2xl font-bold">NutriTrack</h1>
        <p className="mt-1 text-sm text-zinc-400">
          {authMode === "register" ? "Создайте аккаунт" : "Войдите в аккаунт"}
        </p>

        <form onSubmit={handleAuth} className="mt-6 space-y-4">
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            className="w-full rounded-xl bg-[#191624] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-violet-500"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Пароль (от 6 символов)"
            className="w-full rounded-xl bg-[#191624] px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-violet-500"
          />
          {authError && <p className="text-xs text-rose-400">{authError}</p>}
          <button type="submit" className="w-full rounded-xl bg-violet-600 py-3 text-sm font-medium text-white">
            {authMode === "register" ? "Зарегистрироваться" : "Войти"}
          </button>
        </form>

        <button
          type="button"
          onClick={() => setAuthMode(authMode === "register" ? "login" : "register")}
          className="mt-4 text-xs text-violet-400"
        >
          {authMode === "register" ? "Уже есть аккаунт? Войти" : "Нет аккаунта? Зарегистрироваться"}
        </button>

        <button
          type="button"
          onClick={() => setGuestMode(true)}
          className="mt-6 text-xs text-zinc-500 underline"
        >
          Продолжить оффлайн без аккаунта
        </button>
      </div>
    );
  }

  const handleBarcodeLookup = async (code: string) => {
    if (!code.trim()) return;
    setScanLoading(true);
    setBarcodeError("");
    setScanResult(null);
    try {
      const res = await lookupBarcodeApi(code);
      setScanResult(res);
    } catch (err) {
      setBarcodeError(err instanceof Error ? err.message : "Ошибка поиска штрих-кода");
    } finally {
      setScanLoading(false);
    }
  };

  useEffect(() => {
    if (!barcodeActive) return;
    const scanner = new Html5Qrcode("barcode-reader");
    scanner
      .start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 120 } },
        (decodedText) => {
          setBarcodeActive(false);
          void handleBarcodeLookup(decodedText);
        },
        () => {}
      )
      .catch(() => {
        setBarcodeError("Камера недоступна — введите штрих-код вручную");
        setBarcodeActive(false);
      });
    return () => {
      if (scanner.isScanning) {
        scanner.stop().catch(() => {});
      }
    };
  }, [barcodeActive]);

  const filteredProducts = products.filter((p) => {
    const matchQuery = p.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
    const matchCat = selectedCategory === "Все" || (p.category ?? "Другое") === selectedCategory;
    return matchQuery && matchCat;
  });

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col bg-[#0d0b14] text-zinc-100 md:max-w-5xl md:px-6">
      <header className="flex items-center justify-between px-4 py-4 md:border-b md:border-zinc-800/80 md:px-0">
        <div className="flex items-center gap-6">
          <h1 className="text-xl font-bold">
            {tab === "diary" && "Дневник"}
            {tab === "search" && "Поиск"}
            {tab === "scan" && "Скан еды"}
            {tab === "profile" && "Учётная запись"}
          </h1>
          <nav className="hidden items-center gap-2 md:flex">
            {(
              [
                ["diary", "Дневник"],
                ["search", "Поиск"],
                ["scan", "Скан еды"],
                ["profile", "Профиль"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`rounded-lg px-3 py-1.5 text-sm transition ${
                  tab === key ? "bg-violet-600 text-white" : "text-zinc-400 hover:bg-[#191624] hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-4">
          {tab === "diary" && (
            <div className="flex items-center gap-2 text-sm text-zinc-400">
              <button type="button" onClick={() => setDiaryDate((d) => shiftDate(d, -1))} className="hover:text-white">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="flex min-w-[84px] items-center justify-center gap-1">
                <Calendar className="h-4 w-4" />
                {formatDateLabel(diaryDate)}
              </span>
              <button type="button" onClick={() => setDiaryDate((d) => shiftDate(d, 1))} className="hover:text-white">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
          <button type="button" onClick={handleLogout} title="Выйти" className="text-zinc-400 hover:text-rose-400">
            <LogOut className="h-5 w-5" />
          </button>
        </div>
      </header>

      {!isOnline && (
        <div className="mx-4 mb-3 flex items-center gap-2 rounded-xl bg-amber-500/15 px-3 py-2 text-xs text-amber-300">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Оффлайн-режим: записи сохраняются локально</span>
        </div>
      )}

      <main className="flex-1 space-y-4 px-4 pb-24 md:px-0 md:py-6">
        {tab === "diary" && (
          <div className="space-y-4 md:grid md:grid-cols-12 md:items-start md:gap-6 md:space-y-0">
            <section className="rounded-2xl bg-[#191624] p-5 md:col-span-5">
              <div className="flex items-center justify-between text-center">
                <div>
                  <p className="text-lg font-semibold">{target.calories}</p>
                  <p className="text-xs text-zinc-400">норма</p>
                </div>
                <div className="flex h-24 w-24 flex-col items-center justify-center rounded-full border-4 border-violet-500/60">
                  <span className="text-2xl font-bold">{totals.calories}</span>
                  <span className="text-xs text-zinc-400">ккал</span>
                </div>
                <div>
                  <p className="text-lg font-semibold">{remaining}</p>
                  <p className="text-xs text-zinc-400">осталось</p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-3 text-center text-xs">
                {[
                  ["Белки", totals.protein, target.protein, "bg-emerald-500"],
                  ["Жиры", totals.fat, target.fat, "bg-amber-500"],
                  ["Углеводы", totals.carbs, target.carbs, "bg-sky-500"],
                ].map(([label, val, max, color]) => {
                  const pct = Math.min(100, Math.round((Number(val) / Math.max(Number(max), 1)) * 100));
                  return (
                    <div key={String(label)}>
                      <p className="text-zinc-400">{label}</p>
                      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                        <div className={`h-full ${color}`} style={{ width: `${pct}%` }} />
                      </div>
                      <p className="mt-1 font-medium">
                        {val} / {max} г
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="space-y-3 md:col-span-7 md:grid md:grid-cols-2 md:gap-4 md:space-y-0">
              {(Object.keys(MEAL_LABELS) as MealType[]).map((meal) => {
                const mealEntries = entries.filter((e) => e.meal === meal);
                const mealKcal = mealEntries.reduce((s, e) => s + e.calories, 0);
                return (
                  <div key={meal} className="rounded-2xl bg-[#191624] p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{MEAL_LABELS[meal]}</p>
                        <p className="text-xs text-zinc-400">{mealKcal} ккал</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMeal(meal);
                          setTab("search");
                        }}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-600/20 text-violet-400"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    {mealEntries.length > 0 && (
                      <ul className="mt-3 space-y-2 border-t border-zinc-800 pt-2">
                        {mealEntries.map((item) => (
                          <li key={item.id} className="flex items-center justify-between text-sm">
                            <span>
                              {item.name}{" "}
                              <span className="text-xs text-zinc-400">({item.amount} {item.unit})</span>
                            </span>
                            <div className="flex items-center gap-2">
                              <span className="text-xs text-zinc-300">{item.calories} ккал</span>
                              <button
                                type="button"
                                onClick={() => void removeEntry(item.id)}
                                className="text-zinc-500 hover:text-rose-400"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </section>

            <section className="rounded-2xl bg-[#191624] p-5 md:col-span-12">
              <div className="flex items-center justify-between">
                <p className="font-medium">Заметка за день</p>
                <button
                  type="button"
                  onClick={async () => {
                    if (token && isOnline) await upsertNoteApi(diaryDate, noteText);
                    setNoteSaved(true);
                    setTimeout(() => setNoteSaved(false), 2000);
                  }}
                  className={`rounded-lg px-3 py-1 text-xs font-medium transition ${
                    noteSaved
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-violet-600/20 text-violet-300 hover:bg-violet-600/30"
                  }`}
                >
                  {noteSaved ? "Сохранено" : "Сохранить"}
                </button>
              </div>
              <textarea
                rows={2}
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder="Самочувствие, вода, тренировка..."
                className="mt-3 w-full resize-none rounded-xl border border-zinc-800/80 bg-[#13101c] p-3.5 text-sm text-zinc-100 outline-none transition placeholder:text-zinc-500 focus:border-violet-500/50"
              />
            </section>
          </div>
        )}

        {tab === "search" && (
          <section className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl border border-violet-500/40 bg-[#191624] px-3 py-2.5">
              <Search className="h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск еды (например, кофе)"
                className="w-full bg-transparent text-sm outline-none placeholder:text-zinc-500"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {["Все", "Молочка", "Мясо и рыба", "Крупы", "Овощи", "Фрукты", "Напитки", "Выпечка и сладости", "Орехи и соусы"].map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`rounded-full px-3 py-1 text-xs transition ${
                      selectedCategory === cat
                        ? "bg-violet-600 text-white"
                        : "bg-[#191624] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
              <span>
                В приём: <span className="text-violet-400">{MEAL_LABELS[selectedMeal]}</span>
              </span>
              <div className="flex items-center gap-2">
                <span>Порция (г):</span>
                <input
                  type="number"
                  min={1}
                  value={portionAmount}
                  onChange={(e) => setPortionAmount(Math.max(1, Number(e.target.value)))}
                  className="w-20 rounded-lg bg-[#191624] px-2 py-1 text-right text-white outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNewProduct((v) => !v)}
                  className="rounded-lg border border-violet-500/40 px-2.5 py-1 text-violet-300 hover:bg-violet-600/20"
                >
                  {showNewProduct ? "Отмена" : "+ Свой продукт"}
                </button>
              </div>
            </div>

            {showNewProduct && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newProd.name.trim()) return;
                  if (token && isOnline) {
                    const created = await createProductApi(newProd);
                    setProducts((prev) => [created, ...prev]);
                  } else {
                    setProducts((prev) => [
                      {
                        id: crypto.randomUUID(),
                        name: newProd.name.trim(),
                        macros_per_100: {
                          calories: newProd.calories,
                          protein: newProd.protein,
                          fat: newProd.fat,
                          carbs: newProd.carbs,
                        },
                        is_verified: false,
                      },
                      ...prev,
                    ]);
                  }
                  setNewProd({ name: "", calories: 0, protein: 0, fat: 0, carbs: 0 });
                  setShowNewProduct(false);
                }}
                className="space-y-3 rounded-xl bg-[#191624] p-4 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-zinc-300">Новый продукт (на 100 г)</span>
                  <label className="cursor-pointer rounded-lg border border-violet-500/40 px-2.5 py-1 text-violet-300 hover:bg-violet-600/20">
                    Скан этикетки (OCR)
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        try {
                          const ocr = await scanFoodApi(file);
                          setNewProd({
                            name: ocr.name,
                            calories: ocr.calories,
                            protein: ocr.protein,
                            fat: ocr.fat,
                            carbs: ocr.carbs,
                          });
                        } catch {
                          // fallback: оставляем ручной ввод
                        }
                      }}
                    />
                  </label>
                </div>
                <input
                  type="text"
                  required
                  value={newProd.name}
                  onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                  placeholder="Название продукта (на 100 г)"
                  className="w-full rounded-lg bg-[#0d0b14] px-3 py-2 text-sm text-white outline-none"
                />
                <div className="grid grid-cols-4 gap-2">
                  {(
                    [
                      ["calories", "Ккал"],
                      ["protein", "Белки"],
                      ["fat", "Жиры"],
                      ["carbs", "Углев."],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="space-y-1 text-zinc-400">
                      <span>{label}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={newProd[field]}
                        onChange={(e) => setNewProd({ ...newProd, [field]: Number(e.target.value) })}
                        className="w-full rounded-lg bg-[#0d0b14] px-2 py-1.5 text-white outline-none"
                      />
                    </label>
                  ))}
                </div>
                <button type="submit" className="w-full rounded-lg bg-violet-600 py-2 font-medium text-white">
                  Сохранить продукт
                </button>
              </form>
            )}

            <div className="space-y-2">
              {filteredProducts.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl bg-[#191624] p-3.5">
                  <div>
                    <p className="text-sm font-medium">{p.name}</p>
                    <p className="text-xs text-zinc-400">
                      {p.macros_per_100.calories} ккал · Б {p.macros_per_100.protein} · Ж {p.macros_per_100.fat} · У {p.macros_per_100.carbs}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void addProduct(p, portionAmount)}
                    className="rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-medium text-white"
                  >
                    + {portionAmount} г
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "scan" && (
          <section className="space-y-4 rounded-2xl bg-[#191624] p-5 text-center">
            <Camera className="mx-auto h-12 w-12 text-violet-400" />
            <p className="text-sm text-zinc-300">
              Загрузите фото блюда — бэкенд оценит КБЖУ через VLM API (с защитой Circuit Breaker).
            </p>
            <label className="inline-block cursor-pointer rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white">
              {scanLoading ? "Распознавание..." : "Выбрать фото"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleScanFile(e.target.files?.[0])}
              />
            </label>
            <div className="border-t border-zinc-800 pt-4">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setBarcodeActive((v) => !v)}
                  className="flex items-center gap-1.5 rounded-xl border border-violet-500/40 px-4 py-2 text-xs font-medium text-violet-300 hover:bg-violet-600/20"
                >
                  <QrCode className="h-4 w-4" />
                  {barcodeActive ? "Остановить камеру" : "Сканировать штрих-код"}
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleBarcodeLookup(barcodeInput);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    value={barcodeInput}
                    onChange={(e) => setBarcodeInput(e.target.value)}
                    placeholder="Штрих-код (напр. 4607025392408)"
                    className="w-48 rounded-xl bg-[#0d0b14] px-3 py-2 text-xs text-zinc-100 outline-none"
                  />
                  <button type="submit" className="rounded-xl bg-zinc-800 px-3 py-2 text-xs text-zinc-200 hover:bg-zinc-700">
                    Найти
                  </button>
                </form>
              </div>
              {barcodeActive && <div id="barcode-reader" className="mx-auto mt-3 max-w-xs overflow-hidden rounded-xl" />}
              {barcodeError && <p className="mt-2 text-xs text-rose-400">{barcodeError}</p>}
            </div>
            {scanPreview && (
              <img src={scanPreview} alt="Предпросмотр блюда" className="mx-auto max-h-48 rounded-xl object-cover" />
            )}
            {scanResult && (
              <div className="mt-4 space-y-3 rounded-xl bg-[#0d0b14] p-4 text-left text-sm">
                <p className="font-medium">{scanResult.name}</p>
                <p className="text-xs text-zinc-400">
                  {scanResult.calories} ккал · Б {scanResult.protein} · Ж {scanResult.fat} · У {scanResult.carbs}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void addProduct(
                      {
                        id: crypto.randomUUID(),
                        name: scanResult.name,
                        macros_per_100: {
                          calories: scanResult.calories,
                          protein: scanResult.protein,
                          fat: scanResult.fat,
                          carbs: scanResult.carbs,
                        },
                        is_verified: false,
                      },
                      100
                    )
                  }
                  className="w-full rounded-lg bg-violet-600 py-2 text-xs font-medium text-white"
                >
                  Добавить в {MEAL_LABELS[selectedMeal]} (100 г)
                </button>
              </div>
            )}
          </section>
        )}

        {tab === "profile" && (
          <div className="mx-auto max-w-2xl space-y-4">
            <form onSubmit={handleSaveProfile} className="space-y-3 rounded-2xl bg-[#191624] p-5 text-sm">
              <h2 className="mb-2 text-base font-semibold">Личные данные и цель</h2>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Пол</span>
                <Select
                  value={profile.gender}
                  options={[
                    { value: "male", label: "Мужской" },
                    { value: "female", label: "Женский" },
                  ]}
                  onChange={(gender) => setProfile({ ...profile, gender })}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Дата рождения</span>
                <DatePicker
                  value={profile.birth_date}
                  onChange={(birth_date) => setProfile({ ...profile, birth_date })}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Рост (см)</span>
                <input
                  type="number"
                  value={profile.height_cm}
                  onChange={(e) => setProfile({ ...profile, height_cm: Number(e.target.value) })}
                  className="w-24 rounded-lg bg-[#0d0b14] px-3 py-1.5 text-right"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Текущий вес (кг)</span>
                <input
                  type="number"
                  value={profile.current_weight_kg}
                  onChange={(e) => setProfile({ ...profile, current_weight_kg: Number(e.target.value) })}
                  className="w-24 rounded-lg bg-[#0d0b14] px-3 py-1.5 text-right"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Целевой вес (кг)</span>
                <input
                  type="number"
                  value={profile.target_weight_kg}
                  onChange={(e) => setProfile({ ...profile, target_weight_kg: Number(e.target.value) })}
                  className="w-24 rounded-lg bg-[#0d0b14] px-3 py-1.5 text-right"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Активность</span>
                <Select
                  value={profile.activity_level}
                  options={[
                    { value: "sedentary", label: "Минимальная" },
                    { value: "light", label: "Лёгкая" },
                    { value: "moderate", label: "Средняя" },
                    { value: "active", label: "Высокая" },
                    { value: "very_active", label: "Очень высокая" },
                  ]}
                  onChange={(activity_level) => setProfile({ ...profile, activity_level })}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Цель</span>
                <Select
                  value={profile.goal}
                  options={[
                    { value: "lose", label: "Похудеть" },
                    { value: "maintain", label: "Поддержать" },
                    { value: "gain", label: "Набрать" },
                  ]}
                  onChange={(goal) => setProfile({ ...profile, goal })}
                />
              </div>
              <button type="submit" className="mt-2 w-full rounded-xl bg-violet-600 py-2.5 font-medium text-white">
                Сохранить и рассчитать норму
              </button>
              {profileSaved && <p className="text-center text-xs text-emerald-400">Профиль сохранён, норма обновлена</p>}
            </form>

            <section className="space-y-3 rounded-2xl bg-[#191624] p-5 text-sm">
              <h2 className="text-base font-semibold">Дневная норма и прогресс</h2>
              <div className="flex justify-between text-xs text-zinc-400">
                <span>Дневная норма КБЖУ</span>
                <span className="font-semibold text-zinc-200">
                  {target.calories} ккал (Б {target.protein} · Ж {target.fat} · У {target.carbs})
                </span>
              </div>
              <div className="flex justify-between text-xs text-zinc-400">
                <span>До целевого веса</span>
                <span className="font-semibold text-violet-300">
                  {Math.abs(Math.round((profile.current_weight_kg - profile.target_weight_kg) * 10) / 10)} кг
                </span>
              </div>
              {weightHistory.length > 0 && (() => {
                const ema: number[] = [weightHistory[0]];
                for (let i = 1; i < weightHistory.length; i++) {
                  ema.push(Math.round((0.2 * weightHistory[i] + 0.8 * ema[i - 1]) * 100) / 100);
                }
                const min = Math.min(...ema, profile.target_weight_kg) - 1;
                const max = Math.max(...ema, profile.target_weight_kg) + 1;
                const span = Math.max(max - min, 1);
                const pts = ema
                  .map((w, i) => {
                    const x = ema.length === 1 ? 100 : (i / (ema.length - 1)) * 200;
                    const y = 44 - ((w - min) / span) * 36;
                    return `${x},${y}`;
                  })
                  .join(" ");
                return (
                  <div className="pt-2">
                    <div className="mb-1 flex justify-between text-[11px] text-zinc-500">
                      <span>Тренд веса (EMA)</span>
                      <span>{ema[ema.length - 1]} кг</span>
                    </div>
                    <svg viewBox="0 0 200 48" className="h-12 w-full overflow-visible rounded-lg bg-[#0d0b14] p-1">
                      <polyline fill="none" stroke="#8b5cf6" strokeWidth="2" strokeLinecap="round" points={pts} />
                    </svg>
                  </div>
                );
              })()}
            </section>

            <section className="space-y-3 rounded-2xl bg-[#191624] p-5 text-sm">
              <h2 className="text-base font-semibold">Интеграции и данные</h2>
              <label className="block space-y-1 text-xs text-zinc-400">
                <span>Gemini API Key (BYOK для скана еды и OCR)</span>
                <input
                  type="password"
                  value={geminiKey}
                  onChange={(e) => {
                    setGeminiKey(e.target.value);
                    localStorage.setItem("nutritrack_gemini_key", e.target.value);
                  }}
                  placeholder="AIza..."
                  className="w-full rounded-lg bg-[#0d0b14] px-3 py-2 text-zinc-200 outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([JSON.stringify({ diaryDate, target, entries, noteText }, null, 2)], {
                    type: "application/json",
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `nutritrack-${diaryDate}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="w-full rounded-xl border border-zinc-700 py-2 text-xs text-zinc-300 hover:bg-zinc-800"
              >
                Экспортировать дневник (JSON)
              </button>
            </section>
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 left-1/2 flex w-full max-w-md -translate-x-1/2 items-center justify-around border-t border-zinc-800 bg-[#13101c] py-3 md:hidden">
        <button
          type="button"
          onClick={() => setTab("diary")}
          className={`flex flex-col items-center ${tab === "diary" ? "text-violet-400" : "text-zinc-400"}`}
        >
          <Calendar className="h-5 w-5" />
          <span className="mt-1 text-[10px]">Дневник</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("search")}
          className={`flex flex-col items-center ${tab === "search" ? "text-violet-400" : "text-zinc-400"}`}
        >
          <Search className="h-5 w-5" />
          <span className="mt-1 text-[10px]">Поиск</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("scan")}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-violet-600 text-white shadow-lg"
        >
          <Camera className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => setTab("profile")}
          className={`flex flex-col items-center ${tab === "profile" ? "text-violet-400" : "text-zinc-400"}`}
        >
          <User className="h-5 w-5" />
          <span className="mt-1 text-[10px]">Профиль</span>
        </button>
      </nav>
    </div>
  );
}
