import { business, siteUrl } from "./content";

// Company details in the shape the admin, invoices, receipts and emails expect
// (ported from the Advanced Medical site). Edit the values in lib/content.ts.
export const site = {
  name: business.name,
  shortName: "Tetnaz",
  url: siteUrl,
  phone: business.phoneDisplay,
  phoneHref: `tel:${business.phoneE164}`,
  whatsapp: business.whatsapp,
  email: business.email,
  address: {
    short: business.address,
    lines: ["Machagucha Building, Kweria Rd", "Nairobi, Kenya"],
  },
};
