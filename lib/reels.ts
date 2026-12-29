import type { Keyword } from "./matcher/rules";
import type { SkuId } from "./skus";

export type ReelMeta = {
  id: "reel_1" | "reel_2" | "reel_3";
  keyword: Keyword;
  title: string;
  hook: string;
  targetSkus: SkuId[];
  targetLabel: string;
  video: string; // served from /public
  poster: string;
  sampleComments: string[];
};

export const REELS: ReelMeta[] = [
  {
    id: "reel_1",
    keyword: "ARCH",
    title: "The Wet-Footprint Test",
    hook: "Naha kar floor pe pair rakho... poora footprint dikha?",
    targetSkus: ["arch_rigid", "arch_cushion"],
    targetLabel: "Arch Support Rigid / Max Comfort Arch Cushion",
    video: "/reels/reel_1.mp4",
    poster: "/reels/reel_1.jpg",
    sampleComments: ["ARCH", "mere chapte pair hain, kaunsa insole?", "price?"],
  },
  {
    id: "reel_2",
    keyword: "HEEL",
    title: "Subah Pehla Kadam Heel Mein Chubhta Hai?",
    hook: "Subah bed se uthte hi heel mein chubhan hoti hai?",
    targetSkus: ["heel_pad_pro", "arch_rigid"],
    targetLabel: "Orthopedic Heel Pad Pro / Arch Support Rigid",
    video: "/reels/reel_2.mp4",
    poster: "/reels/reel_2.jpg",
    sampleComments: ["HEEL", "heel pain subah", "subah uthte hi edi mein dard"],
  },
  {
    id: "reel_3",
    keyword: "STAND",
    title: "8 Ghante Khade Rehne Ke Baad Pair Kyun Jalte Hain?",
    hook: "8 ghante office ya shop pe khade rehne ke baad pair jalte hain?",
    targetSkus: ["dual_gel", "dual_gel_pro", "memory_foam"],
    targetLabel: "Dual Gel / Dual Gel Pro / Memory Hi-Per Foam",
    video: "/reels/reel_3.mp4",
    poster: "/reels/reel_3.jpg",
    sampleComments: ["STAND", "8 ghante khade rehne ke baad pair dukhte hain", "link?"],
  },
];
