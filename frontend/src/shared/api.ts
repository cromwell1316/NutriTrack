import type { MealType } from "./db";

const API_BASE = "/api/v1";

function getToken(): string | null {
  return localStorage.getItem("nutritrack_token");
}

function authHeaders(extra?: Record<string, string>): HeadersInit {
  const token = getToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

export interface ProductDTO {
  id: string;
  name: string;
  macros_per_100: {
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
  };
  is_verified: boolean;
  category?: string;
  tags?: string[];
}

export interface ProfileDTO {
  user_id?: string;
  gender: "male" | "female";
  birth_date: string;
  height_cm: number;
  current_weight_kg: number;
  target_weight_kg: number;
  activity_level: "sedentary" | "light" | "moderate" | "active" | "very_active";
  goal: "lose" | "maintain" | "gain";
  daily_target?: {
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
  };
}

export interface ScanResultDTO {
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  is_fallback: boolean;
}

export async function authApi(mode: "login" | "register", email: string, password: string): Promise<string> {
  const res = await fetch(`${API_BASE}/auth/${mode}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || "Ошибка авторизации");
  }
  const data = (await res.json()) as { access_token: string };
  localStorage.setItem("nutritrack_token", data.access_token);
  return data.access_token;
}

export async function getProfileApi(): Promise<ProfileDTO | null> {
  const res = await fetch(`${API_BASE}/profile`, { headers: authHeaders() });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("Ошибка загрузки профиля");
  return res.json();
}

export async function upsertProfileApi(payload: ProfileDTO): Promise<ProfileDTO> {
  const res = await fetch(`${API_BASE}/profile`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Ошибка сохранения профиля");
  return res.json();
}

export async function searchProductsApi(query: string): Promise<ProductDTO[]> {
  const res = await fetch(`${API_BASE}/products?q=${encodeURIComponent(query)}`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Ошибка поиска продуктов");
  return res.json();
}

export async function createProductApi(payload: {
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
}): Promise<ProductDTO> {
  const res = await fetch(`${API_BASE}/products`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Ошибка создания продукта");
  return res.json();
}

export interface DiaryEntryDTO {
  id: string;
  product_id: string;
  product_name: string;
  meal_type: MealType;
  amount: number;
  unit: string;
  macros: {
    calories: number;
    protein: number;
    fat: number;
    carbs: number;
  };
}

export interface DailyDiaryDTO {
  diary_date: string;
  entries: DiaryEntryDTO[];
}

export async function getDiaryApi(diaryDate: string): Promise<DailyDiaryDTO> {
  const res = await fetch(`${API_BASE}/diary/${diaryDate}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Ошибка загрузки дневника");
  return res.json();
}

export async function deleteMealEntryApi(entryId: string, diaryDate: string): Promise<void> {
  const res = await fetch(`${API_BASE}/diary/entries/${entryId}?diary_date=${diaryDate}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok && res.status !== 404) throw new Error("Ошибка удаления записи");
}

export async function addMealEntryApi(payload: {
  diary_date: string;
  product_id: string;
  meal_type: MealType;
  amount: number;
  unit: string;
  idempotency_key: string;
}): Promise<void> {
  const res = await fetch(`${API_BASE}/diary/entries`, {
    method: "POST",
    headers: authHeaders({
      "Content-Type": "application/json",
      "Idempotency-Key": payload.idempotency_key,
    }),
    body: JSON.stringify({
      diary_date: payload.diary_date,
      product_id: payload.product_id,
      meal_type: payload.meal_type,
      amount: payload.amount,
      unit: payload.unit,
    }),
  });
  if (!res.ok) throw new Error("Ошибка синхронизации записи");
}

export async function scanFoodApi(file: File): Promise<ScanResultDTO> {
  const form = new FormData();
  form.append("file", file);
  const byokKey = localStorage.getItem("nutritrack_gemini_key");
  const res = await fetch(`${API_BASE}/scan`, {
    method: "POST",
    headers: authHeaders(byokKey ? { "X-Gemini-Api-Key": byokKey } : undefined),
    body: form,
  });
  if (!res.ok) throw new Error("Ошибка сканирования фото");
  return res.json();
}

export async function lookupBarcodeApi(barcode: string): Promise<ScanResultDTO> {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode.trim())}.json`
  );
  if (!res.ok) throw new Error("Продукт не найден");
  const data = (await res.json()) as {
    status?: number;
    product?: {
      product_name?: string;
      nutriments?: Record<string, number | undefined>;
    };
  };
  if (data.status !== 1 || !data.product) {
    throw new Error("Штрих-код не найден в Open Food Facts");
  }
  const n = data.product.nutriments ?? {};
  return {
    name: data.product.product_name || `Товар ${barcode}`,
    calories: Math.round(Number(n["energy-kcal_100g"] ?? 0)),
    protein: Math.round(Number(n.proteins_100g ?? 0) * 10) / 10,
    fat: Math.round(Number(n.fat_100g ?? 0) * 10) / 10,
    carbs: Math.round(Number(n.carbohydrates_100g ?? 0) * 10) / 10,
    is_fallback: false,
  };
}

export async function getNoteApi(noteDate: string): Promise<string> {
  const res = await fetch(`${API_BASE}/notes/${noteDate}`, { headers: authHeaders() });
  if (!res.ok) return "";
  const data = (await res.json()) as { content: string };
  return data.content;
}

export async function upsertNoteApi(noteDate: string, content: string): Promise<void> {
  await fetch(`${API_BASE}/notes/${noteDate}`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ content }),
  });
}
