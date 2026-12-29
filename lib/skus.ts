// The 6 Frido insole SKUs used by the matcher.
// Values copied from the live myfrido.com product pages (schema.org data), checked 2026-12-26.
// Prices change with promotions: re-check before the demo and update `checkedAt`.

export type SkuId =
  | "arch_rigid"
  | "arch_cushion"
  | "heel_pad_pro"
  | "dual_gel"
  | "dual_gel_pro"
  | "memory_foam";

export type SizeBand = { label: string; min: number; max: number };

export type Sku = {
  id: SkuId;
  name: string;
  price: number; // INR
  mrp?: number;
  url: string;
  image: string;
  tags: string[];
  /** Empty array means universal fit. */
  sizes: SizeBand[];
  inStock: boolean;
  checkedAt: string;
};

const CHECKED = "2026-12-26";

export const SKUS: Record<SkuId, Sku> = {
  arch_rigid: {
    id: "arch_rigid",
    name: "Frido Arch Support Insoles - Rigid",
    price: 1299,
    url: "https://myfrido.com/products/frido-arch-support-rigid-insole/",
    image:
      "https://cdn.shopify.com/s/files/1/0553/0419/2034/files/Arch_correction_Insole_rigid.jpg?v=1724683439",
    tags: ["Flat Feet", "Arch Support"],
    sizes: [
      { label: "Small", min: 3, max: 5 },
      { label: "Medium", min: 6, max: 8 },
      { label: "Large", min: 9, max: 11 },
    ],
    inStock: true,
    checkedAt: CHECKED,
  },
  arch_cushion: {
    id: "arch_cushion",
    name: "Frido Max Comfort Arch Cushion Insoles",
    price: 599,
    url: "https://myfrido.com/products/frido-max-comfort-arch-cushion-insoles/",
    image: "https://cdn.shopify.com/s/files/1/0553/0419/2034/files/MCAI_0BG.png?v=1758113507",
    tags: ["Mild Arch Pain", "Cushioning"],
    sizes: [
      { label: "Small", min: 4, max: 7 },
      { label: "Large", min: 8, max: 11 },
    ],
    inStock: true,
    checkedAt: CHECKED,
  },
  heel_pad_pro: {
    id: "heel_pad_pro",
    name: "Frido Orthopedic Heel Pad Pro Insole",
    price: 599,
    url: "https://myfrido.com/products/frido-orthopedic-heel-pad-pro-insole",
    image: "https://cdn.shopify.com/s/files/1/0553/0419/2034/files/HPP-01-beige.jpg?v=1745922369",
    tags: ["Heel Pain", "Orthopaedic"],
    sizes: [],
    inStock: true,
    checkedAt: CHECKED,
  },
  dual_gel: {
    id: "dual_gel",
    name: "Frido Dual Gel Insoles",
    price: 699,
    url: "https://myfrido.com/products/frido-dual-gel-insoles/",
    image:
      "https://cdn.shopify.com/s/files/1/0553/0419/2034/files/DualGelInsole-L1-Small-2024_badb6c9e-7b37-4454-beb3-c381f9fa7d98.jpg?v=1758534908",
    tags: ["Long Standing", "Shock Absorption"],
    sizes: [
      { label: "Small", min: 5, max: 8 },
      { label: "Regular", min: 9, max: 13 },
    ],
    inStock: true,
    checkedAt: CHECKED,
  },
  dual_gel_pro: {
    id: "dual_gel_pro",
    name: "Frido Dual Gel Pro Insoles",
    price: 799,
    url: "https://myfrido.com/products/frido-dual-gel-pro-insoles/",
    image: "https://cdn.shopify.com/s/files/1/0553/0419/2034/files/DGPI-S-V2-first.jpg?v=1727762950",
    tags: ["Running", "Sports"],
    sizes: [
      { label: "Small", min: 5, max: 8 },
      { label: "Large", min: 9, max: 13 },
    ],
    inStock: true,
    checkedAt: CHECKED,
  },
  memory_foam: {
    id: "memory_foam",
    name: "Frido Max Comfort Memory Hi-Per Foam Insole",
    price: 649,
    url: "https://myfrido.com/products/frido-max-comfort-memory-hi-per-foam-insole",
    image: "https://cdn.shopify.com/s/files/1/0553/0419/2034/files/MFI-02.jpg?v=1719343958",
    tags: ["Office Shoes", "Memory Foam"],
    sizes: [
      { label: "Small", min: 4, max: 8 },
      { label: "Large", min: 9, max: 13 },
    ],
    inStock: false, // out of stock on 2026-12-26
    checkedAt: CHECKED,
  },
};

export function formatBand(b: SizeBand) {
  return `${b.label} (${b.min}-${b.max} UK)`;
}

export function sizeChart(sku: Sku) {
  return sku.sizes.length ? sku.sizes.map(formatBand).join(", ") : "Universal heel fit";
}

/** Returns the band label for a UK size, "Universal heel fit", or null if outside the listed range. */
export function sizeBandFor(sku: Sku, uk: number | null): string | null {
  if (!sku.sizes.length) return "Universal heel fit";
  if (uk == null) return null;
  const b = sku.sizes.find((s) => uk >= s.min && uk <= s.max);
  return b ? formatBand(b) : null;
}
