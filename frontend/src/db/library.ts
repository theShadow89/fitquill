import Dexie, { type Table } from "dexie";
import type { FitDocument } from "../types/fit";

export type FitSource = "upload" | "edited" | "merged";

export interface StoredFit {
  id?: number;
  name: string;
  uploadedAt: number;
  source: FitSource;
  parentId?: number;
  notes?: string;
  doc: FitDocument;
}

export class FitLibraryDB extends Dexie {
  files!: Table<StoredFit, number>;

  constructor() {
    super("fit-quill");
    this.version(1).stores({
      files: "++id, name, uploadedAt, source, parentId",
    });
  }
}

export const db = new FitLibraryDB();

export async function addFit(entry: Omit<StoredFit, "id">): Promise<number> {
  return db.files.add(entry);
}

export async function getFit(id: number): Promise<StoredFit | undefined> {
  return db.files.get(id);
}

export async function listFits(): Promise<StoredFit[]> {
  return db.files.orderBy("uploadedAt").reverse().toArray();
}

export async function deleteFit(id: number): Promise<void> {
  await db.files.delete(id);
}

export async function updateFitDoc(id: number, doc: FitDocument): Promise<void> {
  await db.files.update(id, { doc });
}

export async function renameFit(id: number, name: string): Promise<void> {
  await db.files.update(id, { name });
}
