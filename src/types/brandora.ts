export type CategoryId =
  | "Fashion"
  | "Electronics"
  | "Beauty"
  | "Lifestyle"
  | "Sports"
  | "Home"
  | "Jewellery"
  | "Accessories";

export type ProductArtType =
  | "headphones"
  | "coat"
  | "lamp"
  | "watch"
  | "serum"
  | "luggage"
  | "helmet"
  | "tote"
  | "kettle"
  | "speaker"
  | "ring"
  | "knit";

export interface CategoryInfo {
  id: CategoryId;
  name: string;
  slug: string;
  sampleCount: number;
  description: string;
}

export interface Brand {
  id: string;
  slug: string;
  name: string;
  monogram: string;
  accent: string;
  country: string;
  category: CategoryId;
  founded: string;
  tagline: string;
  description: string;
  officialUrl: string;
  sampleVerified: boolean;
  isTrending: boolean;
  isNew: boolean;
  isEmerging: boolean;
  isFeatured: boolean;
  engagementScore: number;
  completenessScore: number;
  isSponsored: boolean;
  followers: string;
  coverGradient: string;
  social: {
    instagram: string;
    x: string;
    linkedin: string;
  };
}

export interface ProductOffer {
  merchant: string;
  type: "Official Store" | "Authorized Retailer";
  variantSku: string;
  variantLabel: string;
  price: number;
  currency: "USD";
  availability: "In Stock" | "Limited Edition" | "Pre-Order" | "Out of Stock";
  shipping: string;
  warranty: string;
  lastUpdatedAt: string;
  url: string;
}

export interface Product {
  id: string;
  slug: string;
  title: string;
  brandId: string;
  category: CategoryId;
  price: number;
  originalPrice: number | null;
  currency: "USD";
  officialStoreUrl: string;
  availability: "In Stock" | "Limited Edition" | "Pre-Order";
  rating: number;
  reviewCount: number;
  popularityScore: number;
  createdAt: string;
  isFeatured: boolean;
  isTrending: boolean;
  isNew: boolean;
  artType: ProductArtType;
  description: string;
  specs: string[];
  offers: ProductOffer[];
}

export interface SampleDeal {
  id: string;
  productId: string;
  brandId: string;
  label: string;
  code: string;
  expiresAt: string;
  isSponsored: boolean;
  note: string;
}

export interface AdCampaign {
  id: string;
  brandName: string;
  name: string;
  placement:
    | "Homepage Sponsored Brands"
    | "Category Spotlight"
    | "Search Sponsored Card";
  budgetUsd: number;
  spentUsd: number;
  impressions: number;
  clicks: number;
  status: "Active" | "Pending Review" | "Completed";
  duration: string;
}
