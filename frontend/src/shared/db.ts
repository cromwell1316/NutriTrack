import Dexie, { type Table } from "dexie";

export type MealType = "breakfast" | "snack" | "lunch" | "dinner";

export interface LocalMealEntry {
  id: string;
  diaryDate: string;
  productId: string;
  name: string;
  meal: MealType;
  amount: number;
  unit: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  synced: number; // 0 = pending, 1 = synced
}

export interface LocalProduct {
  id: string;
  name: string;
  calories: number;
  protein: number;
  fat: number;
  carbs: number;
  is_verified: boolean;
}

class NutriTrackDB extends Dexie {
  diaryEntries!: Table<LocalMealEntry, string>;
  products!: Table<LocalProduct, string>;

  constructor() {
    super("nutritrack_db");
    this.version(1).stores({
      diaryEntries: "id, diaryDate, meal, synced",
    });
    this.version(2).stores({
      diaryEntries: "id, diaryDate, meal, synced",
      products: "id, name",
    });
  }
}

export const db = new NutriTrackDB();
