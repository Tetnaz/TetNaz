import type { PricingConfig } from "./pricing";

// Starter products for the online store. They are added once, SWITCHED OFF, with
// SAMPLE prices: set real prices in Admin → Store and switch each one on.

type Seed = { slug: string; name: string; summary: string; description: string; image: string; category: string; turnaround: string; config: PricingConfig };

export const DEFAULT_PRODUCTS: Seed[] = [
  {
    slug: "book-printing",
    name: "Book printing",
    summary: "Novels, manuals, school books and journals. Choose size, pages, paper, cover and binding for an instant price.",
    description:
      "Upload your print-ready PDF (or send it on WhatsApp after ordering). We print the inside pages, add your cover and bind every copy. Need help with layout or the cover design? Mention it in the order notes.",
    image: "/work/notebooks.webp",
    category: "Books & stationery",
    turnaround: "5–7 working days after artwork approval",
    config: {
      base: 0,
      options: [
        {
          key: "size",
          label: "Book size",
          type: "select",
          choices: [
            { label: "A5 (148 × 210 mm)", pageMultiplier: 1 },
            { label: "B5 (176 × 250 mm)", pageMultiplier: 1.4 },
            { label: "A4 (210 × 297 mm)", pageMultiplier: 2 },
          ],
        },
        { key: "pages", label: "Number of pages", type: "number", role: "pages", min: 8, max: 800, step: 2, default: 100, help: "Count both sides: one sheet = 2 pages." },
        {
          key: "interior",
          label: "Inside pages",
          type: "select",
          choices: [
            { label: "Black & white", perPage: 2 },
            { label: "Full colour", perPage: 10 },
          ],
        },
        {
          key: "paper",
          label: "Paper",
          type: "select",
          choices: [
            { label: "80gsm bond", perPage: 0 },
            { label: "100gsm bond", perPage: 0.5 },
            { label: "115gsm gloss art paper", perPage: 1.5 },
          ],
        },
        {
          key: "cover",
          label: "Cover",
          type: "select",
          choices: [
            { label: "Softcover, 300gsm gloss laminated", price: 80 },
            { label: "Softcover, 300gsm matte laminated", price: 90 },
            { label: "Hardcover (case bound)", price: 450 },
          ],
        },
        {
          key: "binding",
          label: "Binding",
          type: "select",
          choices: [
            { label: "Perfect bound (glued spine)", price: 60 },
            { label: "Saddle stitched (stapled, up to 64 pages)", price: 20 },
            { label: "Spiral bound", price: 80 },
          ],
        },
      ],
      minQty: 1,
      maxQty: 2000,
      qtyStep: 1,
      qtyPresets: [1, 10, 50, 100, 500],
      tiers: [
        { min: 50, discount: 5 },
        { min: 100, discount: 10 },
        { min: 500, discount: 15 },
      ],
      unitLabel: "copies",
    },
  },
  {
    slug: "business-cards",
    name: "Business cards",
    summary: "Sharp, sturdy cards that make a strong first impression.",
    description: "Standard 85 × 55 mm cards. Upload your design, or ask us to design one for you in the order notes.",
    image: "/work/business-cards.webp",
    category: "Business print",
    turnaround: "2–3 working days",
    config: {
      base: 5,
      options: [
        {
          key: "sides",
          label: "Printed sides",
          type: "select",
          choices: [
            { label: "One side", price: 0 },
            { label: "Both sides", price: 2 },
          ],
        },
        {
          key: "paper",
          label: "Card",
          type: "select",
          choices: [
            { label: "300gsm matte", price: 0 },
            { label: "350gsm matte laminated", price: 2 },
            { label: "350gsm with spot UV", price: 5 },
          ],
        },
      ],
      minQty: 100,
      maxQty: 10000,
      qtyStep: 100,
      qtyPresets: [100, 200, 500, 1000],
      tiers: [
        { min: 500, discount: 10 },
        { min: 1000, discount: 20 },
      ],
      unitLabel: "cards",
    },
  },
  {
    slug: "flyers",
    name: "Flyers & posters",
    summary: "Promote events, menus and offers with full-colour flyers.",
    description: "Full-colour flyers and posters on quality paper. Upload a print-ready PDF or image.",
    image: "/work/menu.webp",
    category: "Business print",
    turnaround: "2–3 working days",
    config: {
      base: 0,
      options: [
        {
          key: "size",
          label: "Size",
          type: "select",
          choices: [
            { label: "A6", price: 6 },
            { label: "A5", price: 10 },
            { label: "A4", price: 18 },
            { label: "A3 poster", price: 40 },
          ],
        },
        {
          key: "sides",
          label: "Printed sides",
          type: "select",
          choices: [
            { label: "One side", price: 0 },
            { label: "Both sides", price: 5 },
          ],
        },
        {
          key: "paper",
          label: "Paper",
          type: "select",
          choices: [
            { label: "130gsm gloss", price: 0 },
            { label: "170gsm gloss", price: 3 },
          ],
        },
      ],
      minQty: 50,
      maxQty: 20000,
      qtyStep: 50,
      qtyPresets: [50, 100, 500, 1000],
      tiers: [
        { min: 500, discount: 15 },
        { min: 1000, discount: 25 },
      ],
      unitLabel: "flyers",
    },
  },
  {
    slug: "roll-up-banner",
    name: "Roll-up banner",
    summary: "Portable pull-up banner with stand and carry bag.",
    description: "Printed on durable banner material and fitted to an aluminium roll-up stand with a carry bag.",
    image: "/work/rollup-banner.webp",
    category: "Large format",
    turnaround: "2 working days",
    config: {
      base: 0,
      options: [
        {
          key: "size",
          label: "Size",
          type: "select",
          choices: [
            { label: "85 × 200 cm", price: 6500 },
            { label: "100 × 200 cm", price: 7500 },
            { label: "120 × 200 cm", price: 9000 },
          ],
        },
        {
          key: "stand",
          label: "Stand",
          type: "select",
          choices: [
            { label: "Standard stand", price: 0 },
            { label: "Premium wide-base stand", price: 2500 },
          ],
        },
      ],
      minQty: 1,
      maxQty: 100,
      qtyStep: 1,
      qtyPresets: [1, 2, 5],
      tiers: [{ min: 5, discount: 5 }],
      unitLabel: "banners",
    },
  },
  {
    slug: "large-format-banner",
    name: "Banners & stickers (per m²)",
    summary: "Vinyl banners, stickers and window graphics in any size.",
    description: "Enter the width and height in metres. Banners come hemmed with eyelets unless you say otherwise.",
    image: "/work/large-format.webp",
    category: "Large format",
    turnaround: "1–3 working days",
    config: {
      base: 0,
      options: [
        { key: "width", label: "Width", type: "number", role: "width", min: 0.3, max: 10, step: 0.1, default: 2, unit: "m" },
        { key: "height", label: "Height", type: "number", role: "height", min: 0.3, max: 5, step: 0.1, default: 1, unit: "m" },
        {
          key: "material",
          label: "Material",
          type: "select",
          choices: [
            { label: "PVC vinyl banner", perSqm: 700 },
            { label: "Self-adhesive sticker", perSqm: 900 },
            { label: "One-way vision (window)", perSqm: 1200 },
          ],
        },
        {
          key: "finish",
          label: "Finishing",
          type: "select",
          choices: [
            { label: "Hemmed with eyelets", price: 200 },
            { label: "Cut to size, no finishing", price: 0 },
          ],
        },
      ],
      minQty: 1,
      maxQty: 200,
      qtyStep: 1,
      qtyPresets: [1, 2, 5],
      tiers: [],
      unitLabel: "pieces",
    },
  },
  {
    slug: "t-shirt-printing",
    name: "Branded T-shirts",
    summary: "Your logo or design printed on quality cotton T-shirts.",
    description: "Price includes the T-shirt. Tell us the sizes (S–XXL) and colours in the order notes.",
    image: "/work/tshirts.webp",
    category: "Apparel",
    turnaround: "3–5 working days",
    config: {
      base: 650,
      options: [
        {
          key: "print",
          label: "Print",
          type: "select",
          choices: [
            { label: "Front only", price: 250 },
            { label: "Front and back", price: 450 },
          ],
        },
        {
          key: "method",
          label: "Method",
          type: "select",
          choices: [
            { label: "Heat transfer (full colour)", price: 0 },
            { label: "Screen print (best for 20+)", price: -50 },
          ],
        },
      ],
      minQty: 1,
      maxQty: 2000,
      qtyStep: 1,
      qtyPresets: [1, 10, 20, 50],
      tiers: [
        { min: 20, discount: 10 },
        { min: 100, discount: 15 },
      ],
      unitLabel: "T-shirts",
    },
  },
];
