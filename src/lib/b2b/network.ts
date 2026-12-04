export interface B2bCategoryMeta {
  slug:
    | "manufacturers"
    | "suppliers"
    | "wholesalers"
    | "distributors"
    | "retailers"
    | "importers"
    | "exporters"
    | "private-label-manufacturers"
    | "packaging-companies"
    | "logistics-providers";
  name: string;
  description: string;
}

export const B2B_CATEGORIES: B2bCategoryMeta[] = [
  { slug: "manufacturers", name: "Manufacturers", description: "Direct factory and OEM production facilities." },
  { slug: "suppliers", name: "Suppliers", description: "Raw material, component, and finished-goods suppliers." },
  { slug: "wholesalers", name: "Wholesalers", description: "Bulk distribution and volume wholesale partners." },
  { slug: "distributors", name: "Distributors", description: "Authorized regional and international distribution networks." },
  { slug: "retailers", name: "Retailers", description: "Multi-brand and flagship retail buying organizations." },
  { slug: "importers", name: "Importers", description: "Licensed cross-border import houses and trade buyers." },
  { slug: "exporters", name: "Exporters", description: "Export-compliant trade suppliers serving global markets." },
  { slug: "private-label-manufacturers", name: "Private-Label Manufacturers", description: "White-label, ODM, and bespoke apparel/formulation factories." },
  { slug: "packaging-companies", name: "Packaging Companies", description: "Sustainable cartons, glass, rigid boxes, and fulfillment packaging." },
  { slug: "logistics-providers", name: "Logistics Providers", description: "Freight, warehousing, customs clearance, and 3PL fulfillment." },
];

export const B2B_ENQUIRY_STATUSES = [
  "new",
  "contacted",
  "negotiating",
  "quotation_sent",
  "accepted",
  "rejected",
  "completed",
] as const;

export type B2bEnquiryStatus = (typeof B2B_ENQUIRY_STATUSES)[number];

export const B2B_OPPORTUNITY_TYPES = [
  { value: "distributor", label: "Distributor Opportunities" },
  { value: "manufacturing", label: "Manufacturing Requirements" },
  { value: "wholesale", label: "Wholesale Opportunities" },
  { value: "retail", label: "Retail Partnerships" },
  { value: "private_label", label: "Private-Label Opportunities" },
  { value: "international_expansion", label: "International Expansion Partnerships" },
] as const;

export const B2B_LISTING_TIERS = [
  {
    tier: "free",
    label: "Free Business Profile",
    monthlyCents: 0,
    features: [
      "Public searchable B2B profile",
      "Wholesale enquiry inbox",
      "Standard B2B messaging",
      "Up to 3 partnership posts",
    ],
  },
  {
    tier: "featured",
    label: "Featured Business Listing",
    monthlyCents: 4900,
    features: [
      "Highlighted placement on Business Network",
      "Priority category visibility",
      "Expanded product & capability gallery",
      "Advanced enquiry export",
    ],
  },
  {
    tier: "premium_supplier",
    label: "Premium Supplier Listing",
    monthlyCents: 9900,
    features: [
      "Priority verification fast-track queue",
      "Unlimited partnership opportunities",
      "Multi-currency quote attachment tools",
      "Detailed B2B analytics insights",
    ],
  },
  {
    tier: "sponsored",
    label: "Sponsored B2B Placement",
    monthlyCents: 14900,
    features: [
      "Visible SPONSORED banner on directory results",
      "Homepage B2B showcase spotlight",
      "Campaign attribution & click analytics",
      "Managed via BRANDORA Stripe / Razorpay checkout",
    ],
  },
] as const;

export const B2B_INDUSTRIES = [
  "Apparel & Textiles",
  "Consumer Electronics",
  "Beauty & Cosmetics",
  "Packaging & Print",
  "Logistics & Supply Chain",
  "Homeware & Furniture",
  "Sporting Goods",
  "Luxury Accessories",
] as const;

export interface SampleBusinessRecord {
  id: string;
  slug: string;
  companyName: string;
  country: string;
  industry: string;
  categorySlug: B2bCategoryMeta["slug"];
  businessType: string;
  description: string;
  officialUrl: string;
  capabilities: string;
  minOrderQuantity: number;
  moqUnit: string;
  verificationStatus: "unverified" | "pending" | "verified";
  listingTier: "free" | "featured" | "premium_supplier" | "sponsored";
  isSponsored: boolean;
  products: Array<{ title: string; productType: string; moq: number; currency: string; unitPriceDollars?: number }>;
  sampleLabel: string;
}

/**
 * Illustrative fallback sample directory ONLY used when Supabase is unconfigured or empty.
 * Clearly flagged as illustrative (never represents live supplier credentials or verified claims).
 */
export const SAMPLE_B2B_DIRECTORY: SampleBusinessRecord[] = [
  {
    id: "b2b-sample-1",
    slug: "indus-textile-mills-illustrative",
    companyName: "Indus Organic Looms (Sample)",
    country: "India",
    industry: "Apparel & Textiles",
    categorySlug: "private-label-manufacturers",
    businessType: "OEM / Private-Label Mill",
    description: "Illustrative organic combed cotton and knitwear private-label apparel mill showcasing BRANDORA B2B profiles.",
    officialUrl: "https://example.com/indus-looms",
    capabilities: "Cut-and-sew knitting, natural dyeing, woven labels, custom sizing",
    minOrderQuantity: 150,
    moqUnit: "pieces",
    verificationStatus: "unverified",
    listingTier: "free",
    isSponsored: false,
    products: [
      { title: "Heavyweight Organic Cotton Tee Blank", productType: "Private-Label Apparel", moq: 150, currency: "USD", unitPriceDollars: 9.5 },
      { title: "Combed Fleece Pullover Program", productType: "Wholesale Apparel", moq: 200, currency: "USD", unitPriceDollars: 18 },
    ],
    sampleLabel: "Illustrative Sample Profile",
  },
  {
    id: "b2b-sample-2",
    slug: "kanto-precision-acoustics-illustrative",
    companyName: "Kanto Acoustic Components (Sample)",
    country: "Japan",
    industry: "Consumer Electronics",
    categorySlug: "manufacturers",
    businessType: "OEM Hardware Manufacturer",
    description: "Illustrative CNC aluminum transducer and audio sub-assembly manufacturer.",
    officialUrl: "https://example.com/kanto-acoustics",
    capabilities: "5-axis CNC machining, driver calibration, ISO acoustic testing",
    minOrderQuantity: 100,
    moqUnit: "units",
    verificationStatus: "unverified",
    listingTier: "featured",
    isSponsored: false,
    products: [
      { title: "40mm Beryllium Dynamic Audio Driver", productType: "Electronic Component", moq: 100, currency: "USD", unitPriceDollars: 24 },
    ],
    sampleLabel: "Illustrative Sample Profile",
  },
  {
    id: "b2b-sample-3",
    slug: "nordpack-sustainable-cartons-illustrative",
    companyName: "NordPack Structural Studio (Sample)",
    country: "Germany",
    industry: "Packaging & Print",
    categorySlug: "packaging-companies",
    businessType: "Custom Packaging Supplier",
    description: "Illustrative FSC-certified molded pulp and rigid luxury cosmetic box supplier.",
    officialUrl: "https://example.com/nordpack",
    capabilities: "Soy-ink offset printing, molded cellulose inserts, flat-pack assembly",
    minOrderQuantity: 500,
    moqUnit: "boxes",
    verificationStatus: "unverified",
    listingTier: "sponsored",
    isSponsored: true,
    products: [
      { title: "Molded Pulp Cosmetic Insert Tray", productType: "Eco Packaging", moq: 500, currency: "EUR", unitPriceDollars: 1.4 },
    ],
    sampleLabel: "Illustrative Sample Profile",
  },
];
