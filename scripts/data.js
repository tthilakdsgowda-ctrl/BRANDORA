/* ==========================================================================
   BRANDORA — Illustrative Sample Platform Dataset
   All brands, products, offers, and metrics below are realistic fictional
   sample data created for UI/UX architecture and prototype demonstration.
   ========================================================================== */

window.BRANDORA_DATA = {
  categories: [
    { id: "Fashion", name: "Fashion", count: 420, desc: "Tailored outerwear, minimalist knitwear & footwear" },
    { id: "Electronics", name: "Electronics", count: 318, desc: "Precision audio, spatial hardware & personal tech" },
    { id: "Beauty", name: "Beauty", count: 274, desc: "Botanical skincare, clean fragrance & grooming" },
    { id: "Lifestyle", name: "Lifestyle", count: 195, desc: "Everyday carry, travel luggage & stationery" },
    { id: "Sports", name: "Sports", count: 210, desc: "Cycling engineering, alpine gear & training apparel" },
    { id: "Home", name: "Home", count: 288, desc: "Architectural lighting, ceramics & espresso craft" },
    { id: "Jewellery", name: "Jewellery", count: 164, desc: "Recycled gold, architectural silver & fine watches" },
    { id: "Accessories", name: "Accessories", count: 245, desc: "Leather goods, optical frames & woven belts" }
  ],

  brands: [
    {
      id: "nordic-atelier",
      name: "Nordic Atelier",
      monogram: "NA",
      accent: "#111111",
      country: "Sweden",
      category: "Fashion",
      founded: "2019",
      tagline: "Architectural Scandinavian outerwear built for all climates.",
      description: "Stockholm-based design house crafting weather-sealed wool coats, modular trench silhouettes, and organic merino essentials with traceable European mills.",
      officialUrl: "https://nordic-atelier.example.com",
      verified: true,
      isTrending: true,
      isNew: false,
      isSponsored: false,
      followers: "48.2K",
      coverBg: "linear-gradient(135deg, #161A23 0%, #27314A 100%)"
    },
    {
      id: "veloce-audio",
      name: "Veloce Audio",
      monogram: "VA",
      accent: "#315CF5",
      country: "Germany",
      category: "Electronics",
      founded: "2021",
      tagline: "Studio-reference wireless acoustics machined from anodized aluminum.",
      description: "Engineered in Munich, Veloce Audio pairs planar-magnetic transducer precision with tactile rotary hardware controls and replaceable battery modules.",
      officialUrl: "https://veloce-audio.example.com",
      verified: true,
      isTrending: true,
      isNew: false,
      isSponsored: true,
      followers: "62.9K",
      coverBg: "linear-gradient(135deg, #0B0D12 0%, #1F3B9D 100%)"
    },
    {
      id: "kanso-living",
      name: "Kanso Living",
      monogram: "KL",
      accent: "#475569",
      country: "Japan",
      category: "Home",
      founded: "2018",
      tagline: "Quiet functional objects for modern ritual and living.",
      description: "Kyoto studio uniting hand-thrown stoneware, brushed steel pour-over kettles, and glare-free desk luminaires built to age gracefully.",
      officialUrl: "https://kanso-living.example.com",
      verified: true,
      isTrending: true,
      isNew: false,
      isSponsored: false,
      followers: "39.4K",
      coverBg: "linear-gradient(135deg, #1C1F24 0%, #434B56 100%)"
    },
    {
      id: "aurelia-botanics",
      name: "Aurelia Botanics",
      monogram: "AB",
      accent: "#9E7935",
      country: "France",
      category: "Beauty",
      founded: "2022",
      tagline: "Cold-pressed cellular skincare in refillable amber glass.",
      description: "Formulated in Grasse and Paris without silicones or synthetic dyes, Aurelia Botanics delivers barrier-restoring serums backed by clinical dermatology.",
      officialUrl: "https://aurelia-botanics.example.com",
      verified: true,
      isTrending: false,
      isNew: true,
      isSponsored: true,
      followers: "27.1K",
      coverBg: "linear-gradient(135deg, #1F1B16 0%, #6B532B 100%)"
    },
    {
      id: "chronos-lab",
      name: "Chronos Lab",
      monogram: "CL",
      accent: "#1E293B",
      country: "Switzerland",
      category: "Jewellery",
      founded: "2020",
      tagline: "Minimalist mechanical horology and recycled 18k gold forms.",
      description: "Geneva independent atelier blending Swiss automatic calibres with brushed Grade-5 titanium cases and contemporary sculptural jewellery.",
      officialUrl: "https://chronos-lab.example.com",
      verified: true,
      isTrending: true,
      isNew: false,
      isSponsored: false,
      followers: "54.0K",
      coverBg: "linear-gradient(135deg, #0F172A 0%, #334155 100%)"
    },
    {
      id: "montis-gear",
      name: "Montis Gear",
      monogram: "MG",
      accent: "#2563EB",
      country: "USA",
      category: "Sports",
      founded: "2023",
      tagline: "Featherweight aerodynamic helmets and alpine endurance packs.",
      description: "Boulder-founded performance lab testing carbon-weave protection and moisture-managing merino technical layers in high-altitude environments.",
      officialUrl: "https://montis-gear.example.com",
      verified: true,
      isTrending: false,
      isNew: true,
      isSponsored: false,
      followers: "18.6K",
      coverBg: "linear-gradient(135deg, #111827 0%, #1D4ED8 100%)"
    },
    {
      id: "solenne-milan",
      name: "Solenne Milan",
      monogram: "SM",
      accent: "#7C5E34",
      country: "Italy",
      category: "Accessories",
      founded: "2024",
      tagline: "Vegetable-tanned architectural leather carry and optical frames.",
      description: "Hand-stitched in Lombardy by third-generation leather artisans, creating structured briefcases, modular cardholders, and acetate eyewear.",
      officialUrl: "https://solenne-milan.example.com",
      verified: false,
      isTrending: false,
      isNew: true,
      isSponsored: false,
      followers: "11.3K",
      coverBg: "linear-gradient(135deg, #1A1614 0%, #574330 100%)"
    },
    {
      id: "forma-carry",
      name: "Forma Carry",
      monogram: "FC",
      accent: "#315CF5",
      country: "UK",
      category: "Lifestyle",
      founded: "2022",
      tagline: "Polycarbonate cabin luggage and modular transit organizers.",
      description: "London design collective engineering silent 360-degree Japanese Hinomoto spinner wheels, recycled ballistic nylon packs, and precision travel kits.",
      officialUrl: "https://forma-carry.example.com",
      verified: true,
      isTrending: true,
      isNew: true,
      isSponsored: false,
      followers: "31.8K",
      coverBg: "linear-gradient(135deg, #0B0D12 0%, #273755 100%)"
    }
  ],

  products: [
    {
      id: "veloce-h1-anc",
      title: "Veloce H1 Reference ANC Headphones",
      brandId: "veloce-audio",
      category: "Electronics",
      price: 389,
      originalPrice: 449,
      availability: "In Stock",
      rating: 4.9,
      reviews: 342,
      isFeatured: true,
      isTrending: true,
      isNew: false,
      artType: "headphones",
      description: "CNC-milled aluminum earcups housing 40mm planar-magnetic drivers, adaptive hybrid ANC, 48-hour battery life, and lossless USB-C audio.",
      specs: ["40mm Planar Drivers", "48h Battery Life", "USB-C Lossless", "Weight: 265g"],
      offers: [
        { merchant: "Veloce Official Store", type: "Official", price: 389, shipping: "Free Express (2 days)", warranty: "3-Year Direct", url: "https://veloce-audio.example.com/h1" },
        { merchant: "AudioHaus Europe", type: "Authorized", price: 415, shipping: "Free Standard (4 days)", warranty: "2-Year Dealer", url: "https://example.com/audiohaus" },
        { merchant: "SoundSelect Global", type: "Authorized", price: 429, shipping: "$12 Priority", warranty: "2-Year Dealer", url: "https://example.com/soundselect" }
      ]
    },
    {
      id: "nordic-storm-trench",
      title: "Bergen 3-Layer Architectural Trench",
      brandId: "nordic-atelier",
      category: "Fashion",
      price: 540,
      originalPrice: null,
      availability: "In Stock",
      rating: 4.8,
      reviews: 186,
      isFeatured: true,
      isTrending: true,
      isNew: false,
      artType: "coat",
      description: "Breathable 20,000mm waterproof organic cotton-membrane shell with taped interior seams, concealed magnetic placket, and storm collar.",
      specs: ["3-Layer Organic Shell", "20,000mm Waterproof", "Recycled Lining", "Made in Portugal"],
      offers: [
        { merchant: "Nordic Atelier Official", type: "Official", price: 540, shipping: "Free Global DHL", warranty: "Lifetime Seam Repair", url: "https://nordic-atelier.example.com/bergen" },
        { merchant: "ScandiEdit Flagship", type: "Authorized", price: 565, shipping: "Free EU Shipping", warranty: "Standard Return", url: "https://example.com/scandiedit" }
      ]
    },
    {
      id: "kanso-luminaire",
      title: "Kanso Monolith Desk Luminaire",
      brandId: "kanso-living",
      category: "Home",
      price: 265,
      originalPrice: 310,
      availability: "In Stock",
      rating: 4.9,
      reviews: 214,
      isFeatured: true,
      isTrending: true,
      isNew: false,
      artType: "lamp",
      description: "Extruded matte aluminum task lamp with 97+ CRI museum-grade LED optics, stepless brass dimmer dial, and 2700K–4500K warmth calibration.",
      specs: ["97+ CRI Optics", "Stepless Brass Dimmer", "Solid Weighted Base", "USB-C PD Port"],
      offers: [
        { merchant: "Kanso Living Official", type: "Official", price: 265, shipping: "Free Tracked", warranty: "5-Year Hardware", url: "https://kanso-living.example.com/luminaire" },
        { merchant: "MoMA Design Edit (Sample)", type: "Authorized", price: 295, shipping: "$15 Flat Rate", warranty: "2-Year Dealer", url: "https://example.com/design-edit" }
      ]
    },
    {
      id: "chronos-01-ti",
      title: "Chronos Type-01 Titanium Automatic",
      brandId: "chronos-lab",
      category: "Jewellery",
      price: 1290,
      originalPrice: null,
      availability: "Limited Edition",
      rating: 5.0,
      reviews: 94,
      isFeatured: true,
      isTrending: true,
      isNew: true,
      artType: "watch",
      description: "39mm Grade-5 brushed titanium timepiece featuring a domed sapphire crystal, Swiss Sellita SW200-1 calibre, and 100m water resistance.",
      specs: ["39mm Grade-5 Titanium", "Swiss Automatic", "Sapphire Crystal", "100m Water Resistance"],
      offers: [
        { merchant: "Chronos Lab Geneva Direct", type: "Official", price: 1290, shipping: "Insured FedEx Priority", warranty: "5-Year International", url: "https://chronos-lab.example.com/type-01" }
      ]
    },
    {
      id: "aurelia-cellular-serum",
      title: "Aurelia Bio-Peptide Cellular Serum 50ml",
      brandId: "aurelia-botanics",
      category: "Beauty",
      price: 118,
      originalPrice: 140,
      availability: "In Stock",
      rating: 4.7,
      reviews: 412,
      isFeatured: false,
      isTrending: true,
      isNew: true,
      artType: "serum",
      description: "Concentrated botanical peptide and sea-fennel complex housed in UV-protective refillable amber apothecary glass.",
      specs: ["50ml Refillable Glass", "Dermatologist Tested", "Fragrance-Free", "Vegan Certified"],
      offers: [
        { merchant: "Aurelia Botanics Paris", type: "Official", price: 118, shipping: "Free Over $95", warranty: "60-Day Guarantee", url: "https://aurelia-botanics.example.com/serum" },
        { merchant: "PureGlow Apothecary", type: "Authorized", price: 132, shipping: "Free Standard", warranty: "30-Day Return", url: "https://example.com/pureglow" }
      ]
    },
    {
      id: "forma-cabin-carry",
      title: "Forma Aero-Shell Cabin Spinner 38L",
      brandId: "forma-carry",
      category: "Lifestyle",
      price: 345,
      originalPrice: null,
      availability: "In Stock",
      rating: 4.8,
      reviews: 279,
      isFeatured: true,
      isTrending: false,
      isNew: true,
      artType: "luggage",
      description: "German Makrolon polycarbonate shell paired with whisper-quiet Hinomoto wheels, TSA-approved flush locks, and compressible interior divider.",
      specs: ["38L Cabin Compliant", "Hinomoto 360° Wheels", "TSA Dual Locks", "Weight: 3.1kg"],
      offers: [
        { merchant: "Forma Carry Official", type: "Official", price: 345, shipping: "Free Next-Day UK/EU", warranty: "10-Year Shell Warranty", url: "https://forma-carry.example.com/aero" },
        { merchant: "Transit Goods", type: "Authorized", price: 360, shipping: "Free Ground", warranty: "5-Year Dealer", url: "https://example.com/transit" }
      ]
    },
    {
      id: "montis-carbon-helmet",
      title: "Montis Vento Carbon Road Helmet",
      brandId: "montis-gear",
      category: "Sports",
      price: 225,
      originalPrice: 265,
      availability: "In Stock",
      rating: 4.9,
      reviews: 128,
      isFeatured: false,
      isTrending: true,
      isNew: true,
      artType: "helmet",
      description: "Wind-tunnel sculpted cycling helmet featuring MIPS rotational impact protection, Fidlock magnetic buckle, and 220g featherweight profile.",
      specs: ["MIPS Air Node", "220g Featherweight", "Fidlock Magnetic Clasp", "21 Aero Vents"],
      offers: [
        { merchant: "Montis Gear Official", type: "Official", price: 225, shipping: "Free 2-Day US/EU", warranty: "Crash Replacement", url: "https://montis-gear.example.com/vento" }
      ]
    },
    {
      id: "solenne-structured-tote",
      title: "Solenne Via Brera Leather Folio Tote",
      brandId: "solenne-milan",
      category: "Accessories",
      price: 460,
      originalPrice: null,
      availability: "In Stock",
      rating: 4.8,
      reviews: 67,
      isFeatured: true,
      isTrending: false,
      isNew: true,
      artType: "tote",
      description: "Full-grain Tuscan vegetable-tanned calfskin tote featuring a padded 16-inch laptop compartment and solid brushed brass feet.",
      specs: ["Tuscan Calfskin", "Fits 16\" Laptop", "Brushed Brass Hardware", "Handcrafted in Milan"],
      offers: [
        { merchant: "Solenne Milan Atelier", type: "Official", price: 460, shipping: "Free DHL Express", warranty: "Artisan Care Included", url: "https://solenne-milan.example.com/tote" }
      ]
    },
    {
      id: "kanso-pour-kettle",
      title: "Kanso Precision Gooseneck Kettle",
      brandId: "kanso-living",
      category: "Home",
      price: 175,
      originalPrice: 205,
      availability: "In Stock",
      rating: 4.9,
      reviews: 310,
      isFeatured: false,
      isTrending: true,
      isNew: false,
      artType: "kettle",
      description: "PID temperature-controlled 900ml pouring kettle in matte obsidian steel with walnut handle and built-in brew stopwatch.",
      specs: ["1°C PID Precision", "900ml 304 Steel", "Walnut Handle", "1200W Fast Boil"],
      offers: [
        { merchant: "Kanso Living Official", type: "Official", price: 175, shipping: "Free Shipping", warranty: "3-Year Direct", url: "https://kanso-living.example.com/kettle" },
        { merchant: "Roast & Craft Supply", type: "Authorized", price: 189, shipping: "$8 Flat", warranty: "2-Year Dealer", url: "https://example.com/roastcraft" }
      ]
    },
    {
      id: "veloce-studio-dock",
      title: "Veloce Dock-01 Thunderbolt Audio Hub",
      brandId: "veloce-audio",
      category: "Electronics",
      price: 299,
      originalPrice: null,
      availability: "Pre-Order",
      rating: 4.8,
      reviews: 52,
      isFeatured: false,
      isTrending: false,
      isNew: true,
      artType: "speaker",
      description: "Desktop DAC/headphone amplifier and 96W Thunderbolt 4 workstation hub carved from a solid block of bead-blasted aluminum.",
      specs: ["32-bit/768kHz DAC", "96W Host Charging", "4.4mm Balanced Out", "CNC Aluminum"],
      offers: [
        { merchant: "Veloce Official Store", type: "Official", price: 299, shipping: "Ships Dec 18", warranty: "3-Year Direct", url: "https://veloce-audio.example.com/dock-01" }
      ]
    },
    {
      id: "chronos-signet-ring",
      title: "Chronos Facet 18k Recycled Gold Ring",
      brandId: "chronos-lab",
      category: "Jewellery",
      price: 680,
      originalPrice: 760,
      availability: "In Stock",
      rating: 4.9,
      reviews: 78,
      isFeatured: false,
      isTrending: true,
      isNew: false,
      artType: "ring",
      description: "Low-profile architectural signet ring cast in RJC-certified 18k recycled champagne gold with satin-brushed bevels.",
      specs: ["18k Recycled Gold", "Sizes 5–12", "Satin Chamfer Finish", "Swiss Hallmarked"],
      offers: [
        { merchant: "Chronos Lab Geneva Direct", type: "Official", price: 680, shipping: "Insured Courier", warranty: "Lifetime Polish", url: "https://chronos-lab.example.com/ring" }
      ]
    },
    {
      id: "nordic-merino-knit",
      title: "Oslo Heavyweight Merino Crewneck",
      brandId: "nordic-atelier",
      category: "Fashion",
      price: 230,
      originalPrice: 270,
      availability: "In Stock",
      rating: 4.8,
      reviews: 145,
      isFeatured: false,
      isTrending: false,
      isNew: true,
      artType: "knit",
      description: "5-gauge seamless-knit extra-fine ZQ-certified merino sweater engineered for pill-resistant structure and breathable warmth.",
      specs: ["100% ZQ Merino", "5-Gauge Seamless", "Pre-washed Fit", "Unisex Sizing"],
      offers: [
        { merchant: "Nordic Atelier Official", type: "Official", price: 230, shipping: "Free Global", warranty: "Free Size Exchange", url: "https://nordic-atelier.example.com/oslo" }
      ]
    }
  ],

  deals: [
    {
      id: "deal-1",
      productId: "veloce-h1-anc",
      brandId: "veloce-audio",
      discountLabel: "Save $60 (13% Off)",
      code: "DIRECT60",
      expires: "2026-12-22",
      verified: true,
      isSponsored: true,
      note: "Official holiday studio bundle pricing direct from Veloce Audio."
    },
    {
      id: "deal-2",
      productId: "kanso-luminaire",
      brandId: "kanso-living",
      discountLabel: "Save $45 (15% Off)",
      code: "Automatic at Store",
      expires: "2026-12-18",
      verified: true,
      isSponsored: false,
      note: "Winter workspace illumination release offer on Kanso Official."
    },
    {
      id: "deal-3",
      productId: "aurelia-cellular-serum",
      brandId: "aurelia-botanics",
      discountLabel: "Save $22 (16% Off)",
      code: "REFILL16",
      expires: "2026-12-30",
      verified: true,
      isSponsored: true,
      note: "Includes complimentary travel glass vial on official orders."
    },
    {
      id: "deal-4",
      productId: "montis-carbon-helmet",
      brandId: "montis-gear",
      discountLabel: "Save $40 (15% Off)",
      code: "ALPINE15",
      expires: "2026-12-15",
      verified: true,
      isSponsored: false,
      note: "End-of-season verified clearance across all EU & US sizes."
    },
    {
      id: "deal-5",
      productId: "kanso-pour-kettle",
      brandId: "kanso-living",
      discountLabel: "Save $30 (15% Off)",
      code: "Automatic at Store",
      expires: "2026-12-28",
      verified: true,
      isSponsored: false,
      note: "Verified official storefront seasonal markdown."
    },
    {
      id: "deal-6",
      productId: "chronos-signet-ring",
      brandId: "chronos-lab",
      discountLabel: "Save $80 (11% Off)",
      code: "GENEVA11",
      expires: "2026-12-24",
      verified: true,
      isSponsored: false,
      note: "Complimentary custom engraving + insured courier delivery."
    }
  ],

  campaigns: [
    { id: "cmp-101", brand: "Veloce Audio", name: "H1 Reference Winter Launch", placement: "Homepage Sponsored Brands", budget: "$4,500", spent: "$2,840", impressions: "312,400", clicks: "11,240", ctr: "3.60%", status: "Active", duration: "Dec 1 – Dec 31, 2026" },
    { id: "cmp-102", brand: "Aurelia Botanics", name: "Cellular Serum Category Spotlight", placement: "Category Top Banner (Beauty)", budget: "$2,200", spent: "$1,410", impressions: "168,900", clicks: "5,405", ctr: "3.20%", status: "Active", duration: "Dec 3 – Dec 24, 2026" },
    { id: "cmp-103", brand: "Forma Carry", name: "Global Cabin Luggage Discovery", placement: "Search Sponsored Card", budget: "$1,800", spent: "$1,800", impressions: "144,200", clicks: "4,180", ctr: "2.90%", status: "Completed", duration: "Nov 10 – Nov 30, 2026" }
  ],

  adminQueue: {
    brands: [
      { id: "req-b1", name: "Atelier Vesper", country: "Belgium", category: "Home", domain: "ateliervesper.example.com", submitted: "2 hours ago", status: "Pending Review" },
      { id: "req-b2", name: "Kurogane Steelworks", country: "Japan", category: "Lifestyle", domain: "kurogane.example.com", submitted: "5 hours ago", status: "Pending Review" },
      { id: "req-b3", name: "Loom & Tide", country: "Portugal", category: "Fashion", domain: "loomtide.example.com", submitted: "1 day ago", status: "Pending Review" }
    ],
    products: [
      { id: "req-p1", title: "Vesper Smoked Carafe Set", brand: "Atelier Vesper", price: "$145", offers: 1, flag: "Price check verified", status: "Pending Moderation" },
      { id: "req-p2", title: "Kurogane Titanium Pocket Pen", brand: "Kurogane Steelworks", price: "$92", offers: 2, flag: "New SKU upload", status: "Pending Moderation" }
    ],
    ads: [
      { id: "req-a1", brand: "Nordic Atelier", placement: "Homepage Sponsored Brands", budget: "$3,000", labelCheck: "SPONSORED badge auto-enforced", status: "Pending Approval" },
      { id: "req-a2", brand: "Solenne Milan", placement: "Search Sponsored Card", budget: "$1,200", labelCheck: "SPONSORED badge auto-enforced", status: "Pending Approval" }
    ],
    users: [
      { id: "u-1", name: "Clara Lindqvist", role: "Brand Admin (Nordic Atelier)", email: "clara@nordic-atelier.example.com", status: "Active" },
      { id: "u-2", name: "Julian Mercer", role: "Shopper", email: "j.mercer@example.com", status: "Active" },
      { id: "u-3", name: "Kenji Takahashi", role: "Brand Admin (Kanso Living)", email: "kenji@kanso-living.example.com", status: "Active" },
      { id: "u-4", name: "Elena Rossi", role: "Advertiser (Solenne Milan)", email: "elena@solenne-milan.example.com", status: "Pending KYC" }
    ]
  }
};
