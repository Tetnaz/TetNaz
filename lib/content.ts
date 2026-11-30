// All copy and business details for the site live here so they can be
// changed without touching layout code.

export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://tetnazgrafix.co.ke";

export const business = {
  name: "Tetnaz Grafix",
  tagline: "We breathe life into print",
  phoneDisplay: "+254 112 514527",
  phoneE164: "+254112514527",
  whatsapp: "254112514527",
  email: "info@tetnazgrafix.co.ke",
  address: "Machagucha Building, Kweria Rd, Nairobi",
  city: "Nairobi",
  country: "KE",
  mapQuery: "Kweria Road, Nairobi, Kenya",
  // Profiles linked from the original tetnazgrafix.co.ke site. Empty entries are hidden.
  socials: [
    { label: "Facebook", href: "https://www.facebook.com/tetnazgrafix/" },
    { label: "Instagram", href: "https://www.instagram.com/tetnaz_grafix/" },
  ],
};

export const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(business.mapQuery)}`;
export const mapEmbedUrl = `https://www.google.com/maps?q=${encodeURIComponent(business.mapQuery)}&output=embed`;

export function whatsappLink(message: string) {
  return `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(message)}`;
}

export const nav = [
  { href: "/services", label: "Services" },
  { href: "/work", label: "Our work" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

export type Service = {
  slug: string;
  title: string;
  short: string;
  intro: string;
  image: string;
  items: string[];
  offer: { title: string; body: string }[];
  faqs: { q: string; a: string }[];
};

export const services: Service[] = [
  {
    slug: "signage",
    title: "Signage",
    short: "3D lettering, lit signs, signboards, billboards and light boxes that get your business noticed.",
    intro:
      "Your sign is the first advert every customer sees. We design, fabricate and install signage that is built to stand out by day and by night, and built to last in Nairobi weather.",
    image: "/work/3d-signage.webp",
    items: ["3D & lit signs", "Signboards", "Billboards", "Light boxes", "Indoor signs & labels"],
    offer: [
      { title: "3D & illuminated letters", body: "Acrylic, stainless and aluminium lettering with LED back-lighting or face-lit options." },
      { title: "Shopfront signboards", body: "Flat, box and light-box signboards made to fit your frontage." },
      { title: "Billboards", body: "Large outdoor billboards for campaigns, elections and brand launches." },
      { title: "Indoor & wayfinding", body: "Reception signs, door signs, office branding and safety labels." },
    ],
    faqs: [
      { q: "Do you install the signs?", a: "Yes. We manufacture, install and maintain signs." },
      { q: "Can you help with county signage approvals?", a: "We can advise on sizing and the information usually requested for approvals." },
      { q: "How long does a lit 3D sign take?", a: "It depends on the size and materials. We confirm the production time with your quote, before any work starts." },
    ],
  },
  {
    slug: "large-format-printing",
    title: "Large format",
    short: "Banners, stickers, flags, window graphics, roll-ups and tear-drops for events and campaigns.",
    intro:
      "From a single roll-up banner to a full event setup, we print large format in-house on vinyl, fabric and stickers, with sharp colour that holds up indoors and out.",
    image: "/work/teardrop-flags.webp",
    items: ["Banners", "Stickers", "Flags", "Window graphics", "Roll-ups & tear-drops"],
    offer: [
      { title: "Roll-up & pull-up banners", body: "Portable display banners with carry bags, ideal for events and receptions." },
      { title: "Tear-drop & feather flags", body: "Outdoor flags with ground spikes or cross bases that catch attention from far off." },
      { title: "Vinyl banners & backdrops", body: "PVC banners, step-and-repeat backdrops and stage branding in any size." },
      { title: "Stickers & window graphics", body: "Die-cut stickers, frosted film, one-way vision and wall graphics." },
    ],
    faqs: [
      { q: "What file should I send?", a: "A PDF or high-resolution image works best. If you don't have one, our designers can prepare it." },
      { q: "Can you work to a tight deadline?", a: "Tell us your date when you ask for a quote and we'll confirm whether we can meet it." },
    ],
  },
  {
    slug: "apparel-printing",
    title: "Apparel",
    short: "T-shirts, hoodies, caps and uniforms printed or embroidered for teams, events and merch.",
    intro:
      "Branded clothing your team will actually want to wear. We print and embroider T-shirts, hoodies, caps, overalls and uniforms in small and large runs.",
    image: "/work/tshirts.webp",
    items: ["T-shirts & hoodies", "Caps", "Uniforms", "Screen, vinyl & heat transfer"],
    offer: [
      { title: "T-shirts & polos", body: "Screen, vinyl, no-cut and heat-transfer printing on quality cotton and blends." },
      { title: "Hoodies & sweatshirts", body: "Full-colour prints and embroidery for merch, schools and companies." },
      { title: "Caps & hats", body: "Embroidered and printed caps with your logo or design." },
      { title: "Uniforms & workwear", body: "Corporate shirts, overalls, reflectors and lab coats with your branding." },
    ],
    faqs: [
      { q: "Is there a minimum order?", a: "We handle small and large runs. The best printing method depends on quantity, and we'll recommend one with your quote." },
      { q: "Can I supply my own garments?", a: "Yes, we can print or embroider on garments you supply." },
    ],
  },
  {
    slug: "cups-and-bottles",
    title: "Cups & bottles",
    short: "Branded mugs, flasks, tumblers and water bottles, printed or engraved.",
    intro:
      "Drinkware is a gift people use every day. We brand mugs, flasks, tumblers and bottles with full-colour printing, UV printing and laser engraving.",
    image: "/work/branded-mugs.webp",
    items: ["Mugs", "Flasks", "Water bottles", "Engraving & UV printing"],
    offer: [
      { title: "Branded mugs", body: "Ceramic and magic mugs printed in full colour for offices, gifts and events." },
      { title: "Flasks & tumblers", body: "Stainless flasks and tumblers, laser-engraved or printed all-over." },
      { title: "Water bottles", body: "Personalised bottles with names, logos and messages." },
      { title: "Bulk corporate orders", body: "Consistent branding across hundreds of pieces for conferences and staff gifts." },
    ],
    faqs: [
      { q: "Can each bottle have a different name?", a: "Yes. Personalised names are a popular option for teams and events." },
      { q: "Is the print dishwasher safe?", a: "Sublimation and engraving are very durable. We'll recommend the best method for how the item will be used." },
    ],
  },
  {
    slug: "gifts-and-packaging",
    title: "Gifts & packaging",
    short: "Gift bags, tote bags, umbrellas and custom packaging with full branding.",
    intro:
      "Corporate gifts and packaging that carry your brand home with your customers: gift bags, tote bags, umbrellas, notebooks and custom boxes.",
    image: "/work/gift-bags.webp",
    items: ["Gift bags", "Tote bags", "Umbrellas", "Custom packaging"],
    offer: [
      { title: "Paper gift bags", body: "Branded paper bags for retail, events and corporate gifting." },
      { title: "Tote & non-woven bags", body: "Reusable bags printed with your logo, a great eco-friendly giveaway." },
      { title: "Umbrellas", body: "Golf and standard umbrellas printed on the panels." },
      { title: "Custom packaging", body: "Product boxes and gift packaging designed and printed to size." },
    ],
    faqs: [
      { q: "Can you put together full gift hampers?", a: "Yes. We can combine mugs, notebooks, pens and bags into branded gift sets." },
    ],
  },
  {
    slug: "business-printing",
    title: "Business print",
    short: "Business cards, fliers, posters, menus, notebooks and wedding cards.",
    intro:
      "Everyday print done properly. Offset and digital printing for business cards, fliers, posters, brochures, menus, notebooks and event stationery.",
    image: "/work/business-cards.webp",
    items: ["Business cards", "Fliers & posters", "Menus", "Notebooks", "Wedding cards"],
    offer: [
      { title: "Business cards", body: "Matte, gloss, spot-UV and textured cards that make a strong first impression." },
      { title: "Fliers, posters & brochures", body: "Marketing print in any quantity, from a short digital run to large offset jobs." },
      { title: "Menus", body: "Durable laminated menus for restaurants, cafés and hotels." },
      { title: "Wedding & event stationery", body: "Invitations, programmes and cards with elegant finishes." },
    ],
    faqs: [
      { q: "How fast can I get business cards?", a: "Let us know your deadline when you request a quote and we'll confirm the turnaround." },
      { q: "Do you design logos too?", a: "Yes, our designers can create or refresh your logo and brand identity." },
    ],
  },
  {
    slug: "staff-ids-and-name-tags",
    title: "Staff IDs & tags",
    short: "Staff ID cards, event name tags and lanyards.",
    intro:
      "Professional ID cards and name tags for staff, students and events, printed on PVC with your branding, photos and details.",
    image: "/work/staff-id.webp",
    items: ["Staff ID cards", "Event name tags", "Lanyards"],
    offer: [
      { title: "PVC staff ID cards", body: "Single- or double-sided cards with photos, names and staff numbers." },
      { title: "Event name tags", body: "Badges and tags for conferences, workshops and weddings." },
      { title: "Branded lanyards", body: "Printed lanyards and card holders to match your brand." },
    ],
    faqs: [
      { q: "Can you print from a staff list?", a: "Yes. Send a spreadsheet and photos and we'll prepare every card." },
    ],
  },
  {
    slug: "product-and-vehicle-branding",
    title: "Product & vehicle branding",
    short: "Product design, labels and vehicle wraps that sell on the shelf and on the road.",
    intro:
      "We design product labels and packaging that sell on the shelf, and brand vehicles that advertise your business everywhere they drive.",
    image: "/work/packaging.webp",
    items: ["Product design", "Labels", "Vehicle wraps", "Fleet branding"],
    offer: [
      { title: "Product labels", body: "Water, juice, cosmetics and food labels designed and printed on roll or sheet." },
      { title: "Packaging design", body: "Brand and packaging design for new products, ready for print." },
      { title: "Vehicle wraps", body: "Full and partial wraps for cars, vans and pickups." },
      { title: "Fleet branding", body: "Consistent branding across company fleets, boda bodas and tuk-tuks." },
    ],
    faqs: [
      { q: "Will a vehicle wrap damage the paint?", a: "Quality vinyl applied and removed correctly protects the paint underneath." },
    ],
  },
];

export function getService(slug: string) {
  return services.find((s) => s.slug === slug);
}

// Homepage slider. Combines the strongest slides: real work photos for each
// service, plus the team slide from the original tetnazgrafix.co.ke slider.
export type HeroSlide = {
  eyebrow: string;
  title: string;
  highlight: string;
  body: string;
  image: string;
  alt: string;
  tag: string;
  href: string;
  cta: string;
  whatsapp: string;
  /** "contain" shows the whole image on a branded backdrop (used for cut-outs). */
  fit?: "cover" | "contain";
  /** CSS object-position for cover images. */
  position?: string;
};

export const heroSlides: HeroSlide[] = [
  {
    eyebrow: "Design · Print · Brand · Nairobi",
    title: "We breathe life into",
    highlight: "print.",
    body: "Signage, banners, branded apparel, cups, gifts and business print. Designed, produced and installed by one team, for companies that want to be seen.",
    image: "/work/lit-3d-sign.webp",
    alt: "Illuminated 3D sign made by Tetnaz Grafix",
    tag: "Illuminated 3D lettering",
    href: "/work",
    cta: "See our work",
    whatsapp: "Hi Tetnaz Grafix, I'd like a quote.",
  },
  {
    eyebrow: "Meet the team",
    title: "Design, Print,",
    highlight: "Brand.",
    body: "We endeavor to meet and exceed all our customers' expectations. Meet the people behind every job that leaves our studio.",
    image: "/hero/team.webp",
    alt: "Two members of the Tetnaz Grafix team in branded T-shirts",
    tag: "The Tetnaz Grafix team",
    href: "/about",
    cta: "About us",
    whatsapp: "Hi Tetnaz Grafix, I'd like a quote.",
    fit: "contain",
  },
  {
    eyebrow: "Indoor & outdoor branding",
    title: "Signs that work",
    highlight: "day and night.",
    body: "3D and lit letters, shopfront signboards, billboards and light boxes, fabricated and installed by our own team.",
    image: "/work/3d-signage.webp",
    alt: "3D signage with an orange logo",
    tag: "3D signage",
    href: "/services/signage",
    cta: "Explore signage",
    whatsapp: "Hi Tetnaz Grafix, I'd like a quote for signage.",
  },
  {
    eyebrow: "Apparel",
    title: "Branded wear your team",
    highlight: "wants to wear.",
    body: "T-shirts, hoodies, caps and uniforms, screen printed, heat pressed or embroidered, from one piece to thousands.",
    image: "/work/hoodies.webp",
    alt: "Printed hoodies in red, yellow and black",
    tag: "Printed hoodies",
    href: "/services/apparel-printing",
    cta: "Explore apparel",
    whatsapp: "Hi Tetnaz Grafix, I'd like a quote for apparel printing.",
  },
  {
    eyebrow: "Cups, bottles & gifts",
    title: "Gifts people",
    highlight: "use every day.",
    body: "Printed and engraved mugs, flasks, tumblers and bottles, plus gift bags and umbrellas, all carrying your brand.",
    image: "/work/printed-cups.webp",
    alt: "Full-colour printed tumblers",
    tag: "Printed tumblers",
    href: "/services/cups-and-bottles",
    cta: "Explore drinkware",
    whatsapp: "Hi Tetnaz Grafix, I'd like a quote for branded cups and bottles.",
  },
  {
    eyebrow: "Vehicle branding",
    title: "Your brand,",
    highlight: "on every road.",
    body: "Full and partial wraps for cars, vans and pickups, plus fleet branding that advertises wherever you drive.",
    image: "/work/vehicle-branding.webp",
    alt: "Pickup truck with full vehicle branding",
    tag: "Vehicle branding",
    href: "/services/product-and-vehicle-branding",
    cta: "Explore vehicle branding",
    whatsapp: "Hi Tetnaz Grafix, I'd like a quote for vehicle branding.",
  },
];

export const workCategories = ["All", "Signage", "Apparel", "Drinkware", "Gifts", "Print"] as const;
export type WorkCategory = (typeof workCategories)[number];

export type WorkItem = {
  title: string;
  image: string;
  category: Exclude<WorkCategory, "All">;
  service: Service["slug"];
};

export const work: WorkItem[] = [
  { title: "Illuminated 3D lettering", image: "/work/lit-3d-sign.webp", category: "Signage", service: "signage" },
  { title: "Hoodies", image: "/work/hoodies.webp", category: "Apparel", service: "apparel-printing" },
  { title: "Printed tumblers", image: "/work/printed-cups.webp", category: "Drinkware", service: "cups-and-bottles" },
  { title: "3D signage", image: "/work/3d-signage.webp", category: "Signage", service: "signage" },
  { title: "Vehicle branding", image: "/work/vehicle-branding.webp", category: "Signage", service: "product-and-vehicle-branding" },
  { title: "Wedding cards", image: "/work/wedding-cards.webp", category: "Print", service: "business-printing" },
  { title: "Branded mugs", image: "/work/branded-mugs.webp", category: "Drinkware", service: "cups-and-bottles" },
  { title: "Embroidered caps", image: "/work/embroidered-cap.webp", category: "Apparel", service: "apparel-printing" },
  { title: "Corporate gift bags", image: "/work/gift-bags.webp", category: "Gifts", service: "gifts-and-packaging" },
  { title: "Campaign billboard", image: "/work/billboard.webp", category: "Signage", service: "signage" },
  { title: "Personalised bottles", image: "/work/water-bottles.webp", category: "Drinkware", service: "cups-and-bottles" },
  { title: "Restaurant menu", image: "/work/menu.webp", category: "Print", service: "business-printing" },
  { title: "Tear-drop flags", image: "/work/teardrop-flags.webp", category: "Signage", service: "large-format-printing" },
  { title: "Printed T-shirts", image: "/work/tshirts.webp", category: "Apparel", service: "apparel-printing" },
  { title: "Branded umbrellas", image: "/work/umbrella.webp", category: "Gifts", service: "gifts-and-packaging" },
  { title: "Branded notebooks", image: "/work/notebooks.webp", category: "Print", service: "business-printing" },
  { title: "Engraved flasks", image: "/work/engraved-flasks.webp", category: "Drinkware", service: "cups-and-bottles" },
  { title: "Shopfront signage", image: "/work/shopfront-signage.webp", category: "Signage", service: "signage" },
  { title: "Tote bags", image: "/work/tote-bags.webp", category: "Gifts", service: "gifts-and-packaging" },
  { title: "Product packaging", image: "/work/packaging.webp", category: "Print", service: "product-and-vehicle-branding" },
  { title: "Roll-up banners", image: "/work/rollup-banner.webp", category: "Signage", service: "large-format-printing" },
  { title: "Printed caps", image: "/work/printed-caps.webp", category: "Apparel", service: "apparel-printing" },
  { title: "Thermal flask", image: "/work/flask.webp", category: "Drinkware", service: "cups-and-bottles" },
  { title: "Water labels", image: "/work/water-labels.webp", category: "Print", service: "product-and-vehicle-branding" },
  { title: "Staff ID cards", image: "/work/staff-id.webp", category: "Print", service: "staff-ids-and-name-tags" },
  { title: "Large format printing", image: "/work/large-format.webp", category: "Signage", service: "large-format-printing" },
  { title: "Wall signage", image: "/work/wall-signage.webp", category: "Signage", service: "signage" },
  { title: "Business cards", image: "/work/business-cards.webp", category: "Print", service: "business-printing" },
  { title: "Corporate uniforms", image: "/work/uniforms.webp", category: "Apparel", service: "apparel-printing" },
];

export const clients = Array.from({ length: 17 }, (_, i) => `/clients/client-${String(i + 1).padStart(2, "0")}.webp`);

export const processSteps = [
  { step: "01", title: "Tell us what you need", body: "Send the item, quantity and deadline on WhatsApp, by phone or with the quote form." },
  { step: "02", title: "Design & proof", body: "Our designers prepare the artwork, or prepare your files for print, and send a proof to approve." },
  { step: "03", title: "Print & produce", body: "We print, engrave, embroider or fabricate in-house and check every piece for quality." },
  { step: "04", title: "Collect or install", body: "Collect your order from our Nairobi studio, or we install your signage on site." },
];

export const values = [
  { title: "Quality", body: "Your signage is your first advert. We never compromise on the quality of what we hand over." },
  { title: "Customer satisfaction", body: "Our success is measured by yours. We aim to meet and exceed every expectation." },
  { title: "Ethical business", body: "Honesty and integrity in every relationship with our customers and our team." },
  { title: "Safety & reliability", body: "Built into how we make, install and maintain signs." },
];

export const generalFaqs = [
  { q: "How do I get a quote?", a: "Use the quote form, or send us the item, quantity and deadline on WhatsApp, by phone or by email." },
  { q: "Do you design, or do I need artwork?", a: "Either works. Send print-ready files, or our in-house designers will create the artwork and send a proof for approval." },
  { q: "Can you install signage?", a: "Yes. Manufacturing, installation and maintenance of signs are part of what we do." },
];

export const quoteStatuses = ["new", "contacted", "quoted", "won", "lost"] as const;
export type QuoteStatus = (typeof quoteStatuses)[number];
