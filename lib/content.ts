// All copy and business details for the site live here so the client
// (or a CMS later) can change them without touching layout code.

export const business = {
  name: "Tetnaz Grafix",
  tagline: "We breathe life into print",
  phoneDisplay: "+254 112 514 527",
  phoneE164: "+254112514527",
  whatsapp: "254112514527",
  email: "info@tetnazgrafix.co.ke",
  address: "Machagucha Building, Kweria Rd, Nairobi",
  mapUrl: "https://www.google.com/maps/search/?api=1&query=Kweria+Road+Nairobi",
  socials: {
    facebook: "https://www.facebook.com/",
    instagram: "https://www.instagram.com/",
    x: "https://x.com/",
  },
};

export function whatsappLink(message: string) {
  return `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(message)}`;
}

export const nav = [
  { href: "#services", label: "Services" },
  { href: "#work", label: "Our work" },
  { href: "#process", label: "How it works" },
  { href: "#about", label: "About" },
  { href: "#contact", label: "Contact" },
];

export type Service = {
  title: string;
  image: string;
  items: string[];
};

export const services: Service[] = [
  {
    title: "Signage",
    image: "/work/3d-signage.webp",
    items: ["3D & lit signs", "Signboards", "Billboards", "Light boxes", "Indoor signs & labels"],
  },
  {
    title: "Large format",
    image: "/work/teardrop-flags.webp",
    items: ["Banners", "Stickers", "Flags", "Window graphics", "Roll-ups & tear-drops"],
  },
  {
    title: "Apparel",
    image: "/work/tshirts.webp",
    items: ["T-shirts & hoodies", "Caps", "Uniforms", "Screen, vinyl & heat transfer"],
  },
  {
    title: "Cups & bottles",
    image: "/work/branded-mugs.webp",
    items: ["Mugs", "Flasks", "Water bottles", "Engraving & UV printing"],
  },
  {
    title: "Gifts & packaging",
    image: "/work/gift-bags.webp",
    items: ["Gift bags", "Tote bags", "Umbrellas", "Custom packaging"],
  },
  {
    title: "Business print",
    image: "/work/business-cards.webp",
    items: ["Business cards", "Fliers & posters", "Menus", "Notebooks", "Wedding cards"],
  },
  {
    title: "Staff IDs & tags",
    image: "/work/staff-id.webp",
    items: ["Staff ID cards", "Event name tags", "Lanyards"],
  },
  {
    title: "Product & vehicle branding",
    image: "/work/packaging.webp",
    items: ["Product design", "Labels", "Vehicle wraps", "Fleet branding"],
  },
];

export const workCategories = ["All", "Signage", "Apparel", "Drinkware", "Gifts", "Print"] as const;
export type WorkCategory = (typeof workCategories)[number];

export type WorkItem = { title: string; image: string; category: Exclude<WorkCategory, "All"> };

export const work: WorkItem[] = [
  { title: "Illuminated 3D lettering", image: "/work/lit-3d-sign.webp", category: "Signage" },
  { title: "Hoodies", image: "/work/hoodies.webp", category: "Apparel" },
  { title: "Printed tumblers", image: "/work/printed-cups.webp", category: "Drinkware" },
  { title: "3D signage", image: "/work/3d-signage.webp", category: "Signage" },
  { title: "Vehicle branding", image: "/work/vehicle-branding.webp", category: "Signage" },
  { title: "Wedding cards", image: "/work/wedding-cards.webp", category: "Print" },
  { title: "Branded mugs", image: "/work/branded-mugs.webp", category: "Drinkware" },
  { title: "Embroidered caps", image: "/work/embroidered-cap.webp", category: "Apparel" },
  { title: "Corporate gift bags", image: "/work/gift-bags.webp", category: "Gifts" },
  { title: "Campaign billboard", image: "/work/billboard.webp", category: "Signage" },
  { title: "Personalised bottles", image: "/work/water-bottles.webp", category: "Drinkware" },
  { title: "Restaurant menu", image: "/work/menu.webp", category: "Print" },
  { title: "Tear-drop flags", image: "/work/teardrop-flags.webp", category: "Signage" },
  { title: "Printed T-shirts", image: "/work/tshirts.webp", category: "Apparel" },
  { title: "Branded umbrellas", image: "/work/umbrella.webp", category: "Gifts" },
  { title: "Branded notebooks", image: "/work/notebooks.webp", category: "Print" },
  { title: "Engraved flasks", image: "/work/engraved-flasks.webp", category: "Drinkware" },
  { title: "Shopfront signage", image: "/work/shopfront-signage.webp", category: "Signage" },
  { title: "Tote bags", image: "/work/tote-bags.webp", category: "Gifts" },
  { title: "Product packaging", image: "/work/packaging.webp", category: "Print" },
  { title: "Roll-up banners", image: "/work/rollup-banner.webp", category: "Signage" },
  { title: "Printed caps", image: "/work/printed-caps.webp", category: "Apparel" },
  { title: "Thermal flask", image: "/work/flask.webp", category: "Drinkware" },
  { title: "Water labels", image: "/work/water-labels.webp", category: "Print" },
];

export const clients = Array.from({ length: 17 }, (_, i) => `/clients/client-${String(i + 1).padStart(2, "0")}.webp`);

export const process = [
  { step: "01", title: "Tell us what you need", body: "Send the item, quantity and deadline on WhatsApp, by phone or with the quote form." },
  { step: "02", title: "Design & proof", body: "Our designers prepare the artwork, or prepare your files for print, and send a proof to approve." },
  { step: "03", title: "Print & produce", body: "We print, engrave, embroider or fabricate in-house and check every piece for quality." },
  { step: "04", title: "Deliver or install", body: "Collect from our Nairobi studio, or we deliver and install signage on site." },
];

export const values = [
  { title: "Quality", body: "Your signage is your first advert. We never compromise on the quality of what we hand over." },
  { title: "Customer satisfaction", body: "Our success is measured by yours. We aim to meet and exceed every expectation." },
  { title: "On time", body: "We deliver on schedule, from a box of business cards to a full branding rollout." },
  { title: "Safety & reliability", body: "Built into how we make, install and maintain signs." },
];
