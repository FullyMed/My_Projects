import categoriesJson from "../data/categories.json";
import productsUrl from "../data/products.json?url";
import { showBootError } from "./boot-error";

// products.json is over 1.5 MB, so it isn't bundled as JavaScript: Vite copies it to a hashed
// assets/products-*.json file and the app fetches it. The browser parses JSON much faster than
// the same data as a JS module, and the file is cached separately from the app code. The
// top-level await keeps PRODUCTS a plain array for every module that imports it.
async function loadProducts(): Promise<Product[]> {
  const response = await fetch(productsUrl);
  if (!response.ok) {
    throw new Error(`Couldn't load products.json (HTTP ${response.status})`);
  }
  return response.json();
}

// One quick retry covers a dropped connection; after that, show a message instead of a spinner
// that never ends. Throwing keeps the rest of the app from starting without products.
const productsJson = await loadProducts()
  .catch(async () => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return loadProducts();
  })
  .catch((error: unknown) => {
    showBootError();
    throw error;
  });

export type Store = {
  id: string;
  nameEn: string;
  nameZh: string;
  /** Short names for the header pill on phones. */
  shortEn: string;
  shortZh: string;
};

export const STORE_LIST: Store[] = [
  { 
    id: "px_wufeng_01", 
    nameEn: "PX Mart Wufeng (Taichung)", 
    nameZh: "全聯福利中心 霧峰門市（台中）",
    shortEn: "Wufeng",
    shortZh: "霧峰",
  },
  { 
    id: "demo_taipei_01", 
    nameEn: "Taipei (demo store)",
    nameZh: "台北（示意門市）",
    shortEn: "Taipei demo",
    shortZh: "台北示意",
  },
  { 
    id: "demo_kaohsiung_01", 
    nameEn: "Kaohsiung (demo store)",
    nameZh: "高雄（示意門市）",
    shortEn: "Kaohsiung demo",
    shortZh: "高雄示意",
  },
];

export type ProductLocation = {
  aisle: string;
  shelf: string;
  section_en: string;
  section_zh: string;
};

export type Product = {
  id: string;
  product_name_en: string;
  product_name_zh: string;
  brand: string;
  category_en: string;
  category_zh: string;
  sub_category_en: string;
  sub_category_zh: string;
  locationsByStore: Record<string, ProductLocation>;
  image_url: string;
  keywords: string[];
};

export const SYNONYMS: Record<string, string[]> = {
  "tissue": ["toilet paper", "napkin", "facial tissue", "衛生紙", "面紙", "紙巾"],
  "衛生紙": ["面紙", "紙巾", "tissue", "toilet paper"],
  "milk tea": ["latte", "tea with milk", "奶茶", "鮮奶茶"],
  "奶茶": ["鮮奶茶", "milk tea"],
  "soda": ["coke", "soft drink", "carbonated", "汽水", "可樂"],
  "汽水": ["可樂", "soda", "coke"],
  "noodles": ["ramen", "pasta", "instant noodles", "麵", "泡麵", "拉麵"],
  "麵": ["泡麵", "拉麵", "noodles"],
  "snacks": ["chips", "cookies", "crackers", "零食", "餅乾"],
  "零食": ["餅乾", "snacks"],
  "fruit": ["banana", "apple", "strawberry", "水果"],
  "水果": ["fruit"]
};

export type SubCategory = {
  en: string;
  zh: string;
}

export type Category = {
  id: string;
  en: string;
  zh: string;
  icon: string;
  subCategories: SubCategory[];
}

export const CATEGORIES: Category[] = categoriesJson as Category[];
export const PRODUCTS: Product[] = productsJson;

export function isInCategory(product: Product, category: Category): boolean {
  return product.category_en === category.en || product.category_zh === category.zh;
}

export function isInSubCategory(product: Product, subCategoryName: string): boolean {
  return product.sub_category_en === subCategoryName || product.sub_category_zh === subCategoryName;
}

export function countProducts(category: Category, subCategory?: SubCategory): number {
  return PRODUCTS.filter(
    (p) => isInCategory(p, category) && (!subCategory || isInSubCategory(p, subCategory.en))
  ).length;
}
