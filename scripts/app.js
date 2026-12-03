/* ==========================================================================
   BRANDORA — Interactive 16-Page Platform & Component Engine
   ========================================================================== */

(function () {
  const DATA = window.BRANDORA_DATA;

  const state = {
    page: "home",
    viewport: "desktop", // desktop | tablet | mobile
    selectedBrandId: "veloce-audio",
    selectedProductId: "veloce-h1-anc",
    selectedCategory: "Fashion",
    productGalleryIdx: 0,
    searchQuery: "",
    brandFilters: { q: "", country: "All", category: "All", verifiedOnly: false },
    productFilters: { q: "", category: "All", price: "All", brand: "All", sort: "featured" },
    searchFilters: { category: "All", sort: "relevance", verifiedOnly: false },
    pricingAnnual: false,
    authTab: "login", // login | customer | brand | recovery
    custTab: "profile",
    brandDashTab: "analytics",
    adDashTab: "analytics",
    adminTab: "overview",
    savedProducts: ["veloce-h1-anc", "kanso-luminaire"],
    favBrands: ["nordic-atelier", "kanso-living"],
    recentlyViewed: ["veloce-h1-anc", "nordic-storm-trench", "chronos-01-ti"],
    campaigns: [...DATA.campaigns],
    adminBrands: [...DATA.adminQueue.brands],
    adminProducts: [...DATA.adminQueue.products],
    adminAds: [...DATA.adminQueue.ads],
    aiOpen: false,
    aiMessages: [
      { role: "assistant", text: "Hello — I’m the BRANDORA Discovery Assistant. Tell me what you’re looking for (e.g. \"minimalist ANC headphones\", \"Scandinavian coat\", or \"gifts under $300\") and I’ll compare verified brand options." }
    ]
  };

  /* ------------------------------------------------------------------------
     Studio-Lit Minimalist Vector Product Art (Fast-loading, 100% crisp)
     ------------------------------------------------------------------------ */
  function productArtSVG(artType, variant = 0) {
    const tint = variant === 1 ? "#315CF5" : variant === 2 ? "#C9A45C" : "#111111";
    const bgAccent = variant === 1 ? "#EEF2FF" : variant === 2 ? "#FAF6EE" : "#E5E7EB";
    const arts = {
      headphones: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="132" rx="52" ry="8" fill="#111111" fill-opacity="0.08"/>
        <path d="M54 84C54 53 74 30 100 30C126 30 146 53 146 84" stroke="${tint}" stroke-width="10" stroke-linecap="round"/>
        <path d="M62 76C62 52 79 36 100 36C121 36 138 52 138 76" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="2" stroke-linecap="round"/>
        <rect x="40" y="76" width="22" height="44" rx="11" fill="${tint}"/>
        <rect x="138" y="76" width="22" height="44" rx="11" fill="${tint}"/>
        <rect x="57" y="81" width="9" height="34" rx="4.5" fill="#9CA3AF"/>
        <rect x="134" y="81" width="9" height="34" rx="4.5" fill="#9CA3AF"/>
        <circle cx="51" cy="98" r="3" fill="#C9A45C"/>
        <circle cx="149" cy="98" r="3" fill="#C9A45C"/>
      </svg>`,
      coat: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="135" rx="46" ry="7" fill="#111111" fill-opacity="0.08"/>
        <path d="M74 26L100 34L126 26L146 54L135 126H65L54 54L74 26Z" fill="${tint}"/>
        <path d="M84 26L100 54L116 26" stroke="#FFFFFF" stroke-opacity="0.45" stroke-width="2.5"/>
        <line x1="100" y1="54" x2="100" y2="126" stroke="#FFFFFF" stroke-opacity="0.25" stroke-width="2"/>
        <rect x="74" y="74" width="52" height="7" rx="2" fill="#C9A45C" fill-opacity="0.85"/>
      </svg>`,
      lamp: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="133" rx="48" ry="7" fill="#111111" fill-opacity="0.08"/>
        <path d="M58 58H142L126 110H74L58 58Z" fill="#C9A45C" fill-opacity="0.14"/>
        <rect x="95" y="48" width="10" height="78" rx="3" fill="${tint}"/>
        <rect x="66" y="122" width="68" height="10" rx="5" fill="${tint}"/>
        <rect x="52" y="34" width="96" height="16" rx="8" fill="${tint}"/>
        <rect x="64" y="48" width="72" height="3" rx="1.5" fill="#C9A45C"/>
        <circle cx="118" cy="122" r="4" fill="#C9A45C"/>
      </svg>`,
      watch: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="134" rx="34" ry="6" fill="#111111" fill-opacity="0.08"/>
        <rect x="82" y="18" width="36" height="114" rx="6" fill="#334155"/>
        <circle cx="100" cy="75" r="36" fill="${tint}" stroke="#CBD5E1" stroke-width="4"/>
        <circle cx="100" cy="75" r="28" fill="#0B0D12"/>
        <line x1="100" y1="75" x2="100" y2="56" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="100" y1="75" x2="115" y2="82" stroke="#C9A45C" stroke-width="2" stroke-linecap="round"/>
        <circle cx="100" cy="75" r="3" fill="#FFFFFF"/>
        <rect x="136" y="70" width="6" height="10" rx="2" fill="#94A3B8"/>
      </svg>`,
      serum: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="133" rx="36" ry="6" fill="#111111" fill-opacity="0.08"/>
        <rect x="74" y="54" width="52" height="76" rx="10" fill="#78350F"/>
        <rect x="78" y="58" width="12" height="68" rx="6" fill="#FFFFFF" fill-opacity="0.14"/>
        <rect x="88" y="34" width="24" height="20" rx="3" fill="${tint}"/>
        <rect x="93" y="20" width="14" height="16" rx="7" fill="#C9A45C"/>
        <rect x="80" y="74" width="40" height="36" rx="4" fill="#FAF6EE"/>
        <line x1="87" y1="88" x2="113" y2="88" stroke="#111111" stroke-width="2.5"/>
        <line x1="91" y1="96" x2="109" y2="96" stroke="#C9A45C" stroke-width="2"/>
      </svg>`,
      luggage: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="136" rx="42" ry="6" fill="#111111" fill-opacity="0.08"/>
        <path d="M84 36V22C84 19.8 85.8 18 88 18H112C114.2 18 116 19.8 116 22V36" stroke="#6B7280" stroke-width="4"/>
        <rect x="66" y="36" width="68" height="90" rx="12" fill="${tint}"/>
        <line x1="82" y1="48" x2="82" y2="114" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="3" stroke-linecap="round"/>
        <line x1="100" y1="48" x2="100" y2="114" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="3" stroke-linecap="round"/>
        <line x1="118" y1="48" x2="118" y2="114" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="3" stroke-linecap="round"/>
        <circle cx="78" cy="130" r="5" fill="#111111"/>
        <circle cx="122" cy="130" r="5" fill="#111111"/>
      </svg>`,
      helmet: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="128" rx="54" ry="8" fill="#111111" fill-opacity="0.08"/>
        <path d="M46 96C46 58 72 34 106 34C138 34 158 58 156 96L142 106H58L46 96Z" fill="${tint}"/>
        <path d="M68 62H128" stroke="#FFFFFF" stroke-opacity="0.4" stroke-width="6" stroke-linecap="round"/>
        <path d="M76 78H120" stroke="#315CF5" stroke-width="5" stroke-linecap="round"/>
        <path d="M84 106L94 124H112L108 106" stroke="#6B7280" stroke-width="3"/>
      </svg>`,
      tote: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="134" rx="48" ry="6" fill="#111111" fill-opacity="0.08"/>
        <path d="M78 52V36C78 24 122 24 122 36V52" stroke="#7C5E34" stroke-width="5" stroke-linecap="round"/>
        <path d="M58 52H142L134 126H66L58 52Z" fill="${tint}"/>
        <rect x="86" y="72" width="28" height="4" rx="2" fill="#C9A45C"/>
      </svg>`,
      kettle: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="134" rx="50" ry="6" fill="#111111" fill-opacity="0.08"/>
        <path d="M132 106C148 106 152 64 162 46" stroke="${tint}" stroke-width="6" stroke-linecap="round"/>
        <path d="M74 52H128L134 120H68L74 52Z" fill="${tint}"/>
        <path d="M68 62H50C44 62 42 74 44 96L68 100" stroke="#9E7935" stroke-width="6" stroke-linecap="round"/>
        <rect x="64" y="122" width="76" height="8" rx="4" fill="#374151"/>
        <circle cx="101" cy="46" r="5" fill="#C9A45C"/>
      </svg>`,
      speaker: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="128" rx="56" ry="8" fill="#111111" fill-opacity="0.08"/>
        <rect x="44" y="64" width="112" height="54" rx="12" fill="${tint}"/>
        <circle cx="130" cy="91" r="13" fill="#1F2937" stroke="#C9A45C" stroke-width="2.5"/>
        <rect x="58" y="84" width="44" height="14" rx="7" fill="${bgAccent}" fill-opacity="0.25"/>
        <circle cx="66" cy="91" r="3" fill="#315CF5"/>
      </svg>`,
      ring: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="126" rx="38" ry="6" fill="#111111" fill-opacity="0.08"/>
        <circle cx="100" cy="76" r="36" stroke="#C9A45C" stroke-width="14"/>
        <circle cx="100" cy="76" r="36" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="3"/>
        <rect x="82" y="34" width="36" height="14" rx="4" fill="#D4B26E"/>
      </svg>`,
      knit: `<svg viewBox="0 0 200 150" fill="none" xmlns="http://www.w3.org/2000/svg">
        <ellipse cx="100" cy="133" rx="48" ry="6" fill="#111111" fill-opacity="0.08"/>
        <path d="M68 32C82 40 118 40 132 32L158 58L142 74L130 62V124H70V62L58 74L42 58L68 32Z" fill="${tint}"/>
        <path d="M80 34C92 44 108 44 120 34" stroke="#FFFFFF" stroke-opacity="0.35" stroke-width="3"/>
      </svg>`
    };
    return arts[artType] || arts.headphones;
  }

  /* ------------------------------------------------------------------------
     Helpers & State Actions
     ------------------------------------------------------------------------ */
  function getBrand(id) {
    return DATA.brands.find((b) => b.id === id) || DATA.brands[0];
  }
  function getProduct(id) {
    return DATA.products.find((p) => p.id === id) || DATA.products[0];
  }
  function fmtPrice(n) {
    return "$" + Number(n).toLocaleString("en-US");
  }
  function toast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(window.__t);
    window.__t = setTimeout(() => el.classList.remove("show"), 2200);
  }
  window.toast = toast;

  window.BRANDORA_NAV = function (page, opts = {}) {
    state.page = page;
    if (opts.brandId) state.selectedBrandId = opts.brandId;
    if (opts.productId) {
      state.selectedProductId = opts.productId;
      state.productGalleryIdx = 0;
      if (!state.recentlyViewed.includes(opts.productId)) {
        state.recentlyViewed.unshift(opts.productId);
      }
    }
    if (opts.category) {
      state.selectedCategory = opts.category;
      state.productFilters.category = opts.category;
    }
    if (opts.query !== undefined) {
      state.searchQuery = opts.query;
    }
    const drawer = document.getElementById("mobileDrawer");
    if (drawer) drawer.classList.remove("open");
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  window.BRANDORA_SET_VIEWPORT = function (vp) {
    state.viewport = vp;
    render();
  };

  window.BRANDORA_TOGGLE_SAVE = function (productId, e) {
    if (e) e.stopPropagation();
    const idx = state.savedProducts.indexOf(productId);
    if (idx > -1) {
      state.savedProducts.splice(idx, 1);
      toast("Removed from saved products");
    } else {
      state.savedProducts.push(productId);
      toast("Saved to your wishlist");
    }
    render();
  };

  window.BRANDORA_TOGGLE_FAV_BRAND = function (brandId, e) {
    if (e) e.stopPropagation();
    const idx = state.favBrands.indexOf(brandId);
    if (idx > -1) {
      state.favBrands.splice(idx, 1);
      toast("Removed from favourite brands");
    } else {
      state.favBrands.push(brandId);
      toast("Brand added to favourites");
    }
    render();
  };

  window.BRANDORA_HERO_SEARCH = function (inputId) {
    const val = (document.getElementById(inputId)?.value || "").trim();
    state.searchQuery = val;
    window.BRANDORA_NAV("search", { query: val });
  };

  window.BRANDORA_TOGGLE_AI = function () {
    state.aiOpen = !state.aiOpen;
    const d = document.getElementById("aiDrawer");
    if (d) d.classList.toggle("open", state.aiOpen);
  };

  window.BRANDORA_SEND_AI = function (preset) {
    const input = document.getElementById("aiInput");
    const q = (preset || (input ? input.value : "")).trim();
    if (!q) return;
    if (input) input.value = "";
    state.aiMessages.push({ role: "user", text: q });
    const lq = q.toLowerCase();
    const matches = DATA.products.filter(
      (p) =>
        p.title.toLowerCase().includes(lq) ||
        p.category.toLowerCase().includes(lq) ||
        p.description.toLowerCase().includes(lq) ||
        (lq.includes("300") && p.price <= 300) ||
        (lq.includes("headphone") && p.artType === "headphones") ||
        (lq.includes("coat") && p.artType === "coat")
    ).slice(0, 2);
    const rec = matches.length
      ? matches.map((m) => `• ${m.title} (${fmtPrice(m.price)}) — ${getBrand(m.brandId).name}`).join("\n")
      : `• Veloce H1 Reference ANC (${fmtPrice(389)})\n• Kanso Monolith Desk Luminaire (${fmtPrice(265)})`;
    state.aiMessages.push({
      role: "assistant",
      text: `Top verified matches for "${q}":\n${rec}\n\nAll results are ranked organically without paid placement bias.`
    });
    renderAI();
    if (focusId) {
      const inp = document.getElementById(focusId);
      if (inp) {
        inp.focus();
        const len = inp.value.length;
        inp.setSelectionRange(len, len);
      }
    }
  };

  function renderAI() {
    const box = document.getElementById("aiBody");
    if (!box) return;
    box.innerHTML = state.aiMessages
      .map(
        (m) => `
      <div style="margin-bottom:10px; display:flex; justify-content:${m.role === "user" ? "flex-end" : "flex-start"};">
        <div style="max-width:85%; padding:10px 13px; border-radius:12px; font-size:13px; white-space:pre-line; background:${
          m.role === "user" ? "#315CF5" : "#F5F6F8"
        }; color:${m.role === "user" ? "#FFFFFF" : "#111111"}; border:${m.role === "user" ? "none" : "1px solid #E2E5EB"};">
          ${m.text}
        </div>
      </div>`
      )
      .join("");
    box.scrollTop = box.scrollHeight;
  }

  /* ------------------------------------------------------------------------
     Reusable UI Components
     ------------------------------------------------------------------------ */
  function BrandCard(brand, showSponsoredLabel = false) {
    const isFav = state.favBrands.includes(brand.id);
    return `
      <div class="brand-card" onclick="BRANDORA_NAV('brand-profile', { brandId: '${brand.id}' })">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
          <div style="display:flex; gap:12px; align-items:center;">
            <div class="brand-logo-box" style="color:${brand.accent};">${brand.monogram}</div>
            <div>
              <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                <strong style="font-family:var(--font-heading); font-size:16px;">${brand.name}</strong>
                ${brand.verified ? `<span class="badge badge-verified" title="Verified sample brand">✓ Verified</span>` : ""}
              </div>
              <div style="font-size:12px; color:var(--text-secondary);">${brand.country} · ${brand.category}</div>
            </div>
          </div>
          ${showSponsoredLabel && brand.isSponsored ? `<span class="badge badge-sponsored">SPONSORED</span>` : ""}
        </div>
        <p style="margin:0; font-size:13.5px; color:var(--text-secondary); line-height:1.5;">${brand.tagline}</p>
        <div style="display:flex; justify-content:space-between; align-items:center; padding-top:10px; border-top:1px solid var(--border-subtle); font-size:12px;">
          <span style="color:var(--text-secondary);">${brand.followers} followers</span>
          <div style="display:flex; gap:8px; align-items:center;">
            <button type="button" class="btn btn-sm btn-ghost" onclick="BRANDORA_TOGGLE_FAV_BRAND('${brand.id}', event)">${isFav ? "★ Saved" : "☆ Follow"}</button>
            <span style="color:#315CF5; font-weight:500;">View Brand →</span>
          </div>
        </div>
      </div>`;
  }

  function ProductCard(p) {
    const brand = getBrand(p.brandId);
    const saved = state.savedProducts.includes(p.id);
    const hasSavings = p.originalPrice && p.originalPrice > p.price;
    return `
      <div class="product-card">
        <div class="product-thumb" onclick="BRANDORA_NAV('product-details', { productId: '${p.id}' })">
          ${productArtSVG(p.artType)}
          <button type="button" class="product-save ${saved ? "saved" : ""}" onclick="BRANDORA_TOGGLE_SAVE('${p.id}', event)" aria-label="Save product">
            ${saved ? "♥" : "♡"}
          </button>
          ${hasSavings ? `<span class="badge badge-deal" style="position:absolute; top:12px; left:12px;">Save ${fmtPrice(p.originalPrice - p.price)}</span>` : ""}
        </div>
        <div class="product-body">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <span style="font-size:12px; font-weight:500; color:#315CF5; cursor:pointer;" onclick="BRANDORA_NAV('brand-profile', { brandId: '${brand.id}' })">${brand.name}</span>
            <span style="font-size:11.5px; color:var(--text-secondary);">★ ${p.rating} (${p.reviews})</span>
          </div>
          <h4 style="font-size:15px; font-weight:600; line-height:1.35; cursor:pointer;" onclick="BRANDORA_NAV('product-details', { productId: '${p.id}' })">${p.title}</h4>
          <div style="display:flex; align-items:baseline; gap:8px; margin-top:auto; padding-top:8px;">
            <strong style="font-family:var(--font-heading); font-size:17px;">${fmtPrice(p.price)}</strong>
            ${hasSavings ? `<span style="font-size:13px; color:var(--text-tertiary); text-decoration:line-through;">${fmtPrice(p.originalPrice)}</span>` : ""}
            <span style="margin-left:auto; font-size:11.5px; color:var(--text-secondary);">${p.offers.length > 1 ? `${p.offers.length} offers` : "Official Direct"}</span>
          </div>
        </div>
      </div>`;
  }

  /* ------------------------------------------------------------------------
     16 Page Renderers
     ------------------------------------------------------------------------ */
  function pageHome() {
    const trendingBrands = DATA.brands.filter((b) => b.isTrending).slice(0, 4);
    const featuredProducts = DATA.products.filter((p) => p.isFeatured).slice(0, 4);
    const newBrands = DATA.brands.filter((b) => b.isNew).slice(0, 3);
    const sponsoredBrands = DATA.brands.filter((b) => b.isSponsored);
    const trendingDeals = DATA.deals.slice(0, 3);

    return `
      <!-- Hero Section (5-Second Clarity) -->
      <section class="section" style="padding-top:68px; padding-bottom:68px; background:radial-gradient(850px 380px at 85% -10%, rgba(49,92,245,0.08), transparent 65%), radial-gradient(540px 280px at 10% 105%, rgba(201,164,92,0.08), transparent 65%); border-bottom:1px solid var(--border-subtle);">
        <div class="container">
          <div style="max-width:780px;">
            <div style="display:inline-flex; align-items:center; gap:8px; padding:5px 12px; border-radius:9999px; background:#FAF6EE; border:1px solid rgba(201,164,92,0.4); font-size:12px; font-weight:600; color:#9E7935; margin-bottom:20px;">
              <span>✦</span> Global Brand Discovery &amp; Direct Shopping Platform
            </div>
            <h1 style="font-size:clamp(34px, 5vw, 56px); font-weight:700; letter-spacing:-0.03em; line-height:1.08; margin-bottom:18px;">
              Discover. Compare.<br/>Connect. <span style="color:#315CF5;">Shop.</span>
            </h1>
            <p style="font-size:18px; color:var(--text-secondary); line-height:1.6; max-width:640px; margin:0 0 28px 0;">
              Explore authentic global brands, compare verified product offers side-by-side, and visit official brand websites — all from one trusted destination.
            </p>
            <!-- Large Search Bar -->
            <div class="hero-search" style="margin-bottom:20px;">
              <span style="color:var(--text-secondary); font-size:18px;">⌕</span>
              <input id="homeSearchInput" type="text" placeholder="Search brands, products, or categories (e.g. Veloce, Headphones, Sweden)..." onkeydown="if(event.key==='Enter') BRANDORA_HERO_SEARCH('homeSearchInput')" />
              <button type="button" class="btn btn-primary" onclick="BRANDORA_HERO_SEARCH('homeSearchInput')">Search Platform</button>
            </div>
            <div style="display:flex; gap:18px; flex-wrap:wrap; font-size:13px; color:var(--text-secondary);">
              <span>✓ Direct Official Store Links</span>
              <span>✓ Unbiased Organic Search</span>
              <span>✓ Transparent Offer Comparison</span>
            </div>
          </div>
        </div>
      </section>

      <!-- Popular Categories -->
      <section class="section-sm">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Explore by Sector</div>
              <h2 class="sec-title">Popular Categories</h2>
            </div>
            <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('categories')">All 8 Categories →</button>
          </div>
          <div class="grid-4">
            ${DATA.categories
              .map(
                (c) => `
              <div class="card card-hover" style="cursor:pointer; padding:18px;" onclick="BRANDORA_NAV('explore-products', { category: '${c.id}' })">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                  <strong style="font-family:var(--font-heading); font-size:16px;">${c.name}</strong>
                  <span style="font-size:12px; color:#315CF5; font-weight:600;">${c.count}</span>
                </div>
                <div style="font-size:12.5px; color:var(--text-secondary);">${c.desc}</div>
              </div>`
              )
              .join("")}
          </div>
        </div>
      </section>

      <!-- Trending Brands -->
      <section class="section section-muted">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Global Momentum</div>
              <h2 class="sec-title">Trending Brands</h2>
              <p class="sec-sub">Organically ranked by shopper discovery interest and brand engagement.</p>
            </div>
            <button class="btn btn-outline btn-sm" onclick="BRANDORA_NAV('explore-brands')">Explore All Brands →</button>
          </div>
          <div class="grid-2">${trendingBrands.map((b) => BrandCard(b, false)).join("")}</div>
        </div>
      </section>

      <!-- Featured Products -->
      <section class="section">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Curated Selection</div>
              <h2 class="sec-title">Featured Products</h2>
              <p class="sec-sub">Inspect specifications, compare verified retailers, and connect straight to official stores.</p>
            </div>
            <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('explore-products')">Browse All Products →</button>
          </div>
          <div class="grid-4">${featuredProducts.map((p) => ProductCard(p)).join("")}</div>
        </div>
      </section>

      <!-- New Brand Discovery -->
      <section class="section-sm section-muted">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Fresh Arrivals</div>
              <h2 class="sec-title">New Brand Discovery</h2>
              <p class="sec-sub">Independent houses and emerging studios newly onboarded to BRANDORA.</p>
            </div>
            <button class="btn btn-outline btn-sm" onclick="BRANDORA_NAV('trending')">View Trending &amp; New →</button>
          </div>
          <div class="grid-3">${newBrands.map((b) => BrandCard(b, false)).join("")}</div>
        </div>
      </section>

      <!-- Sponsored Brands (Explicitly Marked) -->
      <section class="section-sm">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow eyebrow-gold">Paid Partner Placements</div>
              <h2 class="sec-title">Sponsored Brands</h2>
              <p class="sec-sub">Every paid promotion on BRANDORA is clearly labeled <strong>SPONSORED</strong> and separated from organic search.</p>
            </div>
            <button class="btn btn-ghost btn-sm" onclick="BRANDORA_NAV('advertise')">How Ads Work →</button>
          </div>
          <div class="grid-2">${sponsoredBrands.map((b) => BrandCard(b, true)).join("")}</div>
        </div>
      </section>

      <!-- Trending Deals -->
      <section class="section-sm section-muted">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Verified Savings</div>
              <h2 class="sec-title">Trending Deals &amp; Offers</h2>
            </div>
            <button class="btn btn-outline btn-sm" onclick="BRANDORA_NAV('deals')">All Deals &amp; Offers →</button>
          </div>
          <div class="grid-3">
            ${trendingDeals
              .map((d) => {
                const p = getProduct(d.productId);
                const b = getBrand(d.brandId);
                return `
              <div class="card card-hover" style="display:flex; flex-direction:column; gap:10px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span class="badge badge-deal">${d.discountLabel}</span>
                  ${d.isSponsored ? `<span class="badge badge-sponsored">SPONSORED</span>` : `<span class="badge badge-verified">Verified</span>`}
                </div>
                <strong style="font-family:var(--font-heading); font-size:16px; cursor:pointer;" onclick="BRANDORA_NAV('product-details', { productId: '${p.id}' })">${p.title}</strong>
                <div style="font-size:13px; color:var(--text-secondary);">${b.name} · ${d.note}</div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:10px; border-top:1px solid var(--border-subtle); font-size:12px;">
                  <span style="color:var(--text-secondary);">Expires ${d.expires}</span>
                  <button class="btn btn-primary btn-sm" onclick="BRANDORA_NAV('product-details', { productId: '${p.id}' })">View Offer</button>
                </div>
              </div>`;
              })
              .join("")}
          </div>
        </div>
      </section>

      <!-- AI Shopping Assistant Banner -->
      <section class="section-sm">
        <div class="container">
          <div class="card" style="background:#0B0D12; color:#FFFFFF; border-color:#2A3040; padding:34px; display:flex; align-items:center; justify-content:space-between; gap:24px; flex-wrap:wrap;">
            <div style="max-width:600px;">
              <div class="eyebrow eyebrow-gold">Intelligent Discovery</div>
              <h2 style="color:#FFFFFF; font-size:26px; margin-bottom:8px;">Meet the BRANDORA AI Shopping Assistant</h2>
              <p style="margin:0; color:#9CA3AF; font-size:15px;">Ask for product comparisons, regional availability, or gift curation across verified brands — with zero hidden ad bias.</p>
            </div>
            <div style="display:flex; gap:12px; flex-wrap:wrap;">
              <button class="btn btn-gold" onclick="BRANDORA_TOGGLE_AI()">Open AI Assistant</button>
              <button class="btn btn-secondary" style="background:#1A1E28; color:#FFFFFF; border-color:#2A3040;" onclick="BRANDORA_TOGGLE_AI(); BRANDORA_SEND_AI('Compare products under $300')">Try: "Gifts under $300"</button>
            </div>
          </div>
        </div>
      </section>

      <!-- Advertise With Us & Newsletter -->
      <section class="section-sm">
        <div class="container">
          <div class="grid-2">
            <div class="card" style="background:#F5F6F8;">
              <div class="eyebrow">For Global Brands &amp; Businesses</div>
              <h3 style="font-size:22px; margin-bottom:10px;">Advertise &amp; Grow on BRANDORA</h3>
              <p style="font-size:14px; color:var(--text-secondary); margin:0 0 20px 0;">Showcase your flagship products to high-intent discovery audiences, manage placements, and track direct store referrals.</p>
              <div style="display:flex; gap:10px; flex-wrap:wrap;">
                <button class="btn btn-primary" onclick="BRANDORA_NAV('advertise')">Advertise With Us</button>
                <button class="btn btn-outline" onclick="BRANDORA_NAV('pricing')">View Pricing Plans</button>
              </div>
            </div>
            <div class="card">
              <div class="eyebrow eyebrow-gold">Weekly Editorial Dispatch</div>
              <h3 style="font-size:22px; margin-bottom:10px;">Subscribe to Brandora Edit</h3>
              <p style="font-size:14px; color:var(--text-secondary); margin:0 0 18px 0;">New independent brand launches, verified seasonal offers, and curated design picks — once a week.</p>
              <div style="display:flex; gap:10px;">
                <input id="newsletterEmail" class="input" type="email" placeholder="you@company.com" />
                <button class="btn btn-dark" onclick="const v=document.getElementById('newsletterEmail').value; toast(v ? 'Subscribed ' + v : 'Please enter an email address');">Subscribe</button>
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function pageExploreBrands() {
    const f = state.brandFilters;
    const countries = ["All", ...new Set(DATA.brands.map((b) => b.country))];
    const cats = ["All", ...DATA.categories.map((c) => c.id)];
    const list = DATA.brands.filter((b) => {
      if (f.q && !(b.name + b.tagline + b.country + b.category).toLowerCase().includes(f.q.toLowerCase())) return false;
      if (f.country !== "All" && b.country !== f.country) return false;
      if (f.category !== "All" && b.category !== f.category) return false;
      if (f.verifiedOnly && !b.verified) return false;
      return true;
    });

    return `
      <section class="section">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Global Directory</div>
              <h1 class="sec-title">Explore Brands</h1>
              <p class="sec-sub">Browse verified global labels and independent studios across ${countries.length - 1} countries. (Illustrative sample directory)</p>
            </div>
            <span class="badge badge-neutral">${list.length} brands shown</span>
          </div>

          <!-- Filter Bar -->
          <div class="card" style="background:#F5F6F8; margin-bottom:28px; display:grid; grid-template-columns:1.4fr 1fr 1fr auto; gap:12px; align-items:center;">
            <input id="brandFilterInput" class="input" type="text" placeholder="Search brands by name or keyword..." value="${f.q}" oninput="window._updateBrandFilter('q', this.value, 'brandFilterInput')" />
            <select class="select" onchange="window._updateBrandFilter('country', this.value)">
              ${countries.map((c) => `<option value="${c}" ${f.country === c ? "selected" : ""}>Country: ${c}</option>`).join("")}
            </select>
            <select class="select" onchange="window._updateBrandFilter('category', this.value)">
              ${cats.map((c) => `<option value="${c}" ${f.category === c ? "selected" : ""}>Category: ${c}</option>`).join("")}
            </select>
            <label style="display:flex; align-items:center; gap:8px; font-size:13px; font-weight:500; cursor:pointer; padding:0 6px; white-space:nowrap;">
              <input type="checkbox" ${f.verifiedOnly ? "checked" : ""} onchange="window._updateBrandFilter('verifiedOnly', this.checked)" />
              Verified Only
            </label>
          </div>

          <div class="grid-3">
            ${list.length ? list.map((b) => BrandCard(b, false)).join("") : `<div class="card" style="grid-column:1/-1; text-align:center; padding:48px;">No sample brands match your filters.</div>`}
          </div>
        </div>
      </section>
    `;
  }

  function pageBrandProfile() {
    const b = getBrand(state.selectedBrandId);
    const items = DATA.products.filter((p) => p.brandId === b.id);
    const isFav = state.favBrands.includes(b.id);
    return `
      <section class="section-sm">
        <div class="container">
          <div style="margin-bottom:16px; font-size:13px; color:var(--text-secondary);">
            <span style="cursor:pointer; color:#315CF5;" onclick="BRANDORA_NAV('explore-brands')">← Back to Explore Brands</span>
          </div>
          <!-- Brand Cover Banner -->
          <div style="border-radius:20px; overflow:hidden; border:1px solid var(--border-default); background:#FFFFFF; margin-bottom:32px;">
            <div style="height:210px; background:${b.coverBg}; padding:28px; display:flex; align-items:flex-end; justify-content:space-between; color:#FFFFFF;">
              <span style="font-size:11px; letter-spacing:0.12em; text-transform:uppercase; color:rgba(255,255,255,0.72);">Established ${b.founded} · ${b.country}</span>
              ${b.isSponsored ? `<span class="badge badge-sponsored">SPONSORED PARTNER</span>` : ""}
            </div>
            <div style="padding:0 28px 28px;">
              <div style="display:flex; justify-content:space-between; align-items:flex-end; flex-wrap:wrap; gap:16px; margin-bottom:18px;">
                <div style="display:flex; align-items:flex-end; gap:18px; margin-top:-36px;">
                  <div class="brand-logo-box" style="width:82px; height:82px; font-size:26px; border:4px solid #FFFFFF; box-shadow:var(--shadow-md); color:${b.accent};">${b.monogram}</div>
                  <div style="padding-top:42px;">
                    <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                      <h1 style="font-size:28px;">${b.name}</h1>
                      ${b.verified ? `<span class="badge badge-verified">✓ Verified Profile (Sample)</span>` : `<span class="badge badge-neutral">Standard Listing</span>`}
                    </div>
                    <div style="font-size:13.5px; color:var(--text-secondary);">${b.category} · Origin: ${b.country} · ${b.followers} followers</div>
                  </div>
                </div>
                <div style="display:flex; gap:10px; flex-wrap:wrap;">
                  <button class="btn btn-secondary" onclick="BRANDORA_TOGGLE_FAV_BRAND('${b.id}')">${isFav ? "★ Following Brand" : "☆ Follow Brand"}</button>
                  <a class="btn btn-primary" href="${b.officialUrl}" target="_blank" rel="noopener noreferrer">Visit Official Website ↗</a>
                </div>
              </div>
              <p style="font-size:15px; color:var(--text-secondary); max-width:780px; margin:0 0 16px 0;">${b.description}</p>
              <div style="display:flex; gap:14px; flex-wrap:wrap; align-items:center; font-size:13px; color:var(--text-secondary);">
                <span>Website: <a href="${b.officialUrl}" target="_blank" rel="noopener noreferrer" style="color:#315CF5; font-weight:500;">${b.officialUrl.replace("https://", "")} ↗</a></span>
                <span style="display:inline-flex; gap:8px; align-items:center;">Social:
                  <a href="https://instagram.com" target="_blank" rel="noopener noreferrer" class="badge badge-neutral">Instagram ↗</a>
                  <a href="https://x.com" target="_blank" rel="noopener noreferrer" class="badge badge-neutral">X ↗</a>
                  <a href="https://linkedin.com" target="_blank" rel="noopener noreferrer" class="badge badge-neutral">LinkedIn ↗</a>
                </span>
              </div>
            </div>
          </div>

          <div class="sec-head">
            <div>
              <div class="eyebrow">Official Catalog</div>
              <h2 class="sec-title">Product Collection (${items.length})</h2>
            </div>
          </div>
          <div class="grid-3">${items.map((p) => ProductCard(p)).join("")}</div>
        </div>
      </section>
    `;
  }

  function pageExploreProducts() {
    const f = state.productFilters;
    const cats = ["All", ...DATA.categories.map((c) => c.id)];
    let list = DATA.products.filter((p) => {
      if (f.q && !(p.title + p.description + p.category + getBrand(p.brandId).name).toLowerCase().includes(f.q.toLowerCase())) return false;
      if (f.category !== "All" && p.category !== f.category) return false;
      if (f.brand !== "All" && p.brandId !== f.brand) return false;
      if (f.price === "under250" && p.price >= 250) return false;
      if (f.price === "250to500" && (p.price < 250 || p.price > 500)) return false;
      if (f.price === "over500" && p.price <= 500) return false;
      return true;
    });
    if (f.sort === "price-asc") list = [...list].sort((a, b) => a.price - b.price);
    if (f.sort === "price-desc") list = [...list].sort((a, b) => b.price - a.price);
    if (f.sort === "rating") list = [...list].sort((a, b) => b.rating - a.rating);

    return `
      <section class="section">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Product Exploration</div>
              <h1 class="sec-title">Explore Products</h1>
              <p class="sec-sub">Filter across verified categories, price ranges, and sample global brands.</p>
            </div>
            <span class="badge badge-neutral">${list.length} products</span>
          </div>

          <div class="card" style="background:#F5F6F8; margin-bottom:28px; display:grid; grid-template-columns:1.3fr 1fr 1fr 1fr 1fr; gap:10px;">
            <input id="prodFilterInput" class="input" type="text" placeholder="Search products..." value="${f.q}" oninput="window._updateProdFilter('q', this.value, 'prodFilterInput')" />
            <select class="select" onchange="window._updateProdFilter('category', this.value)">
              ${cats.map((c) => `<option value="${c}" ${f.category === c ? "selected" : ""}>Category: ${c}</option>`).join("")}
            </select>
            <select class="select" onchange="window._updateProdFilter('price', this.value)">
              <option value="All" ${f.price === "All" ? "selected" : ""}>Price: Any</option>
              <option value="under250" ${f.price === "under250" ? "selected" : ""}>Under $250</option>
              <option value="250to500" ${f.price === "250to500" ? "selected" : ""}>$250 – $500</option>
              <option value="over500" ${f.price === "over500" ? "selected" : ""}>$500+</option>
            </select>
            <select class="select" onchange="window._updateProdFilter('brand', this.value)">
              <option value="All">Brand: All</option>
              ${DATA.brands.map((b) => `<option value="${b.id}" ${f.brand === b.id ? "selected" : ""}>${b.name}</option>`).join("")}
            </select>
            <select class="select" onchange="window._updateProdFilter('sort', this.value)">
              <option value="featured" ${f.sort === "featured" ? "selected" : ""}>Sort: Featured</option>
              <option value="price-asc" ${f.sort === "price-asc" ? "selected" : ""}>Price: Low → High</option>
              <option value="price-desc" ${f.sort === "price-desc" ? "selected" : ""}>Price: High → Low</option>
              <option value="rating" ${f.sort === "rating" ? "selected" : ""}>Highest Rated</option>
            </select>
          </div>

          <div class="grid-4">
            ${list.length ? list.map((p) => ProductCard(p)).join("") : `<div class="card" style="grid-column:1/-1; text-align:center; padding:48px;">No products match your criteria.</div>`}
          </div>
        </div>
      </section>
    `;
  }

  function pageProductDetails() {
    const p = getProduct(state.selectedProductId);
    const b = getBrand(p.brandId);
    const saved = state.savedProducts.includes(p.id);
    const hasSavings = p.originalPrice && p.originalPrice > p.price;
    const officialOffer = p.offers[0] || { url: b.officialUrl, merchant: b.name + " Official" };

    return `
      <section class="section-sm">
        <div class="container">
          <div style="margin-bottom:18px; font-size:13px; color:var(--text-secondary);">
            <span style="cursor:pointer; color:#315CF5;" onclick="BRANDORA_NAV('explore-products')">Products</span> /
            <span style="cursor:pointer; color:#315CF5;" onclick="BRANDORA_NAV('explore-products', { category: '${p.category}' })">${p.category}</span> /
            <span>${p.title}</span>
          </div>

          <div class="grid-2" style="gap:36px; align-items:start;">
            <!-- Multi-angle Product Gallery -->
            <div>
              <div style="background:#F5F6F8; border:1px solid var(--border-default); border-radius:20px; aspect-ratio:4/3; display:flex; align-items:center; justify-content:center; padding:32px; margin-bottom:14px;">
                <div style="width:78%;">${productArtSVG(p.artType, state.productGalleryIdx)}</div>
              </div>
              <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:12px;">
                ${["Obsidian Finish", "Cobalt Edition", "Champagne Detail"]
                  .map(
                    (lbl, idx) => `
                  <button type="button" onclick="window._setGallery(${idx})" style="background:#F5F6F8; border:2px solid ${
                      state.productGalleryIdx === idx ? "#315CF5" : "#E2E5EB"
                    }; border-radius:12px; padding:12px; cursor:pointer; display:flex; flex-direction:column; align-items:center; gap:6px;">
                    <div style="width:54px; height:42px;">${productArtSVG(p.artType, idx)}</div>
                    <span style="font-size:11.5px; font-weight:500; color:#111111;">${lbl}</span>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>

            <!-- Product Info & Official CTA -->
            <div>
              <div style="display:flex; align-items:center; gap:10px; margin-bottom:10px;">
                <span style="font-weight:600; color:#315CF5; cursor:pointer;" onclick="BRANDORA_NAV('brand-profile', { brandId: '${b.id}' })">${b.name}</span>
                ${b.verified ? `<span class="badge badge-verified">✓ Verified Brand</span>` : ""}
                <span class="badge ${p.availability === "In Stock" ? "badge-deal" : "badge-gold"}">${p.availability}</span>
              </div>
              <h1 style="font-size:32px; line-height:1.18; margin-bottom:12px;">${p.title}</h1>
              <div style="display:flex; align-items:baseline; gap:12px; margin-bottom:18px;">
                <span style="font-family:var(--font-heading); font-size:30px; font-weight:700;">${fmtPrice(p.price)}</span>
                ${hasSavings ? `<span style="font-size:16px; color:var(--text-tertiary); text-decoration:line-through;">${fmtPrice(p.originalPrice)}</span>` : ""}
                <span style="font-size:13px; color:var(--text-secondary);">★ ${p.rating} (${p.reviews} reviews)</span>
              </div>
              <p style="font-size:15px; color:var(--text-secondary); line-height:1.65; margin:0 0 20px 0;">${p.description}</p>

              <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:24px;">
                ${p.specs.map((s) => `<span class="badge badge-neutral">${s}</span>`).join("")}
              </div>

              <div style="display:flex; gap:12px; flex-wrap:wrap; margin-bottom:28px;">
                <a class="btn btn-primary btn-lg" href="${officialOffer.url}" target="_blank" rel="noopener noreferrer">Visit Official Store ↗</a>
                <button class="btn btn-secondary btn-lg" onclick="BRANDORA_TOGGLE_SAVE('${p.id}')">${saved ? "♥ Saved to Wishlist" : "♡ Save Product"}</button>
              </div>

              <!-- Compare Offers Where Reliable Data Exists -->
              <div class="card" style="padding:0; overflow:hidden;">
                <div style="padding:14px 18px; background:#F5F6F8; border-bottom:1px solid var(--border-default); display:flex; justify-content:space-between; align-items:center;">
                  <strong style="font-family:var(--font-heading); font-size:15px;">Compare Verified Offers (${p.offers.length})</strong>
                  <span style="font-size:11.5px; color:var(--text-secondary);">Direct &amp; Authorized Sources Only</span>
                </div>
                ${
                  p.offers.length > 1
                    ? `<table class="data-table">
                        <thead><tr><th>Merchant</th><th>Type</th><th>Price</th><th>Shipping &amp; Warranty</th><th></th></tr></thead>
                        <tbody>
                          ${p.offers
                            .map(
                              (o) => `
                            <tr>
                              <td><strong>${o.merchant}</strong></td>
                              <td><span class="badge ${o.type === "Official" ? "badge-verified" : "badge-neutral"}">${o.type}</span></td>
                              <td><strong>${fmtPrice(o.price)}</strong></td>
                              <td style="font-size:12px; color:var(--text-secondary);">${o.shipping}<br/>${o.warranty}</td>
                              <td><a href="${o.url}" target="_blank" rel="noopener noreferrer" class="btn btn-sm ${o.type === "Official" ? "btn-primary" : "btn-outline"}">Visit ↗</a></td>
                            </tr>`
                            )
                            .join("")}
                        </tbody>
                      </table>`
                    : `<div style="padding:18px; font-size:13.5px; color:var(--text-secondary);">
                        Only one verified direct source is available for this item (<strong>${officialOffer.merchant}</strong> at <strong>${fmtPrice(p.price)}</strong>). BRANDORA never fabricates third-party comparison rows where reliable pricing data does not exist.
                      </div>`
                }
              </div>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function pageCategories() {
    const activeCat = state.selectedCategory || "Fashion";
    const catBrands = DATA.brands.filter((b) => b.category === activeCat);
    const catProducts = DATA.products.filter((p) => p.category === activeCat);
    return `
      <section class="section">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">8 Global Categories</div>
              <h1 class="sec-title">Categories</h1>
              <p class="sec-sub">Browse verified brands and curated collections across every core category.</p>
            </div>
          </div>
          <div class="grid-4" style="margin-bottom:36px;">
            ${DATA.categories
              .map(
                (c) => `
              <button type="button" class="card card-hover" style="text-align:left; cursor:pointer; border-width:2px; border-color:${
                  activeCat === c.id ? "#315CF5" : "var(--border-default)"
                }; background:${activeCat === c.id ? "#EEF2FF" : "#FFFFFF"};" onclick="BRANDORA_NAV('categories', { category: '${c.id}' })">
                <strong style="font-family:var(--font-heading); font-size:16px; display:block; margin-bottom:4px;">${c.name}</strong>
                <span style="font-size:12.5px; color:var(--text-secondary);">${c.count} items · ${c.desc}</span>
              </button>`
              )
              .join("")}
          </div>

          <h2 class="sec-title" style="margin-bottom:20px;">${activeCat} — Brands &amp; Products</h2>
          <div class="grid-2" style="margin-bottom:28px;">
            ${catBrands.map((b) => BrandCard(b, false)).join("")}
          </div>
          <div class="grid-4">
            ${catProducts.map((p) => ProductCard(p)).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function pageTrending() {
    return `
      <section class="section">
        <div class="container">
          <div class="eyebrow">Live Pulse</div>
          <h1 class="sec-title" style="margin-bottom:8px;">Trending on BRANDORA</h1>
          <p class="sec-sub" style="margin-bottom:36px;">Most-explored brands, popular products, new arrivals, and active categories.</p>

          <h2 style="font-size:22px; margin-bottom:16px;">Trending Brands</h2>
          <div class="grid-2" style="margin-bottom:40px;">${DATA.brands.filter((b) => b.isTrending).map((b) => BrandCard(b, false)).join("")}</div>

          <h2 style="font-size:22px; margin-bottom:16px;">Popular Products</h2>
          <div class="grid-4" style="margin-bottom:40px;">${DATA.products.filter((p) => p.isTrending).slice(0, 4).map((p) => ProductCard(p)).join("")}</div>

          <h2 style="font-size:22px; margin-bottom:16px;">New Arrivals</h2>
          <div class="grid-4" style="margin-bottom:40px;">${DATA.products.filter((p) => p.isNew).slice(0, 4).map((p) => ProductCard(p)).join("")}</div>

          <h2 style="font-size:22px; margin-bottom:16px;">Popular Categories</h2>
          <div class="grid-4">
            ${DATA.categories.slice(0, 4).map((c) => `
              <div class="card card-hover" style="cursor:pointer;" onclick="BRANDORA_NAV('categories', { category: '${c.id}' })">
                <strong>${c.name}</strong>
                <div style="font-size:13px; color:var(--text-secondary); margin-top:4px;">${c.count} curated listings →</div>
              </div>`).join("")}
          </div>
        </div>
      </section>
    `;
  }

  function pageDeals() {
    return `
      <section class="section">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Verified Savings</div>
              <h1 class="sec-title">Deals &amp; Offers</h1>
              <p class="sec-sub">Time-bound discounts verified directly against official brand storefronts. Paid promotions are explicitly labeled <strong>SPONSORED</strong>.</p>
            </div>
          </div>
          <div class="grid-3">
            ${DATA.deals
              .map((d) => {
                const p = getProduct(d.productId);
                const b = getBrand(d.brandId);
                return `
              <div class="card card-hover" style="display:flex; flex-direction:column; gap:12px;">
                <div style="display:flex; justify-content:space-between; align-items:center;">
                  <span class="badge badge-deal">${d.discountLabel}</span>
                  ${d.isSponsored ? `<span class="badge badge-sponsored">SPONSORED</span>` : `<span class="badge badge-verified">✓ Verified Offer</span>`}
                </div>
                <div style="background:#F5F6F8; border-radius:12px; height:120px; display:flex; align-items:center; justify-content:center; cursor:pointer;" onclick="BRANDORA_NAV('product-details', { productId: '${p.id}' })">
                  <div style="width:120px;">${productArtSVG(p.artType)}</div>
                </div>
                <div>
                  <div style="font-size:12px; color:#315CF5; font-weight:500;">${b.name}</div>
                  <h3 style="font-size:16px; margin-top:2px; cursor:pointer;" onclick="BRANDORA_NAV('product-details', { productId: '${p.id}' })">${p.title}</h3>
                </div>
                <div style="display:flex; align-items:baseline; gap:8px;">
                  <strong style="font-size:18px;">${fmtPrice(p.price)}</strong>
                  <span style="font-size:13px; color:var(--text-tertiary); text-decoration:line-through;">${fmtPrice(p.originalPrice)}</span>
                </div>
                <p style="margin:0; font-size:13px; color:var(--text-secondary);">${d.note}</p>
                <div style="background:#F5F6F8; padding:8px 12px; border-radius:8px; font-size:12px; display:flex; justify-content:space-between;">
                  <span>Code: <strong>${d.code}</strong></span>
                  <span style="color:#B45309; font-weight:600;">Expires ${d.expires}</span>
                </div>
                <a href="${b.officialUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="margin-top:auto;">Claim at Official Store ↗</a>
              </div>`;
              })
              .join("")}
          </div>
        </div>
      </section>
    `;
  }

  function pageSearch() {
    const q = (state.searchQuery || "").trim().toLowerCase();
    const sf = state.searchFilters;
    const countries = ["All", ...new Set(DATA.brands.map((b) => b.country))];
    const organicBrands = DATA.brands.filter((b) => {
      if (sf.verifiedOnly && !b.verified) return false;
      if (sf.category !== "All" && b.category !== sf.category) return false;
      if (sf.country && sf.country !== "All" && b.country !== sf.country) return false;
      if (!q) return true;
      return (b.name + b.tagline + b.country + b.category).toLowerCase().includes(q);
    });
    let organicProducts = DATA.products.filter((p) => {
      if (sf.category !== "All" && p.category !== sf.category) return false;
      if (sf.price === "under250" && p.price >= 250) return false;
      if (sf.price === "250to500" && (p.price < 250 || p.price > 500)) return false;
      if (sf.price === "over500" && p.price <= 500) return false;
      if (!q) return true;
      return (p.title + p.description + p.category + getBrand(p.brandId).name).toLowerCase().includes(q);
    });
    if (sf.sort === "price-asc") organicProducts = [...organicProducts].sort((a, b) => a.price - b.price);
    if (sf.sort === "price-desc") organicProducts = [...organicProducts].sort((a, b) => b.price - a.price);

    const sponsoredSpot = DATA.brands.find((b) => b.isSponsored);

    return `
      <section class="section">
        <div class="container">
          <div class="eyebrow">Transparent Discovery Search</div>
          <h1 class="sec-title" style="margin-bottom:18px;">Search Results ${state.searchQuery ? `for “${state.searchQuery}”` : ""}</h1>

          <div class="hero-search" style="max-width:100%; margin-bottom:20px;">
            <span style="color:var(--text-secondary);">⌕</span>
            <input id="pageSearchInput" type="text" value="${state.searchQuery}" placeholder="Search brands, products, countries, or categories..." onkeydown="if(event.key==='Enter') BRANDORA_HERO_SEARCH('pageSearchInput')" />
            <button class="btn btn-primary" onclick="BRANDORA_HERO_SEARCH('pageSearchInput')">Search</button>
          </div>

          <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center; margin-bottom:24px;">
            <select class="select" style="width:auto;" onchange="window._updateSearchFilter('category', this.value)">
              <option value="All">Category: All</option>
              ${DATA.categories.map((c) => `<option value="${c.id}" ${sf.category === c.id ? "selected" : ""}>${c.name}</option>`).join("")}
            </select>
            <select class="select" style="width:auto;" onchange="window._updateSearchFilter('country', this.value)">
              ${countries.map((c) => `<option value="${c}" ${(sf.country || "All") === c ? "selected" : ""}>Country: ${c}</option>`).join("")}
            </select>
            <select class="select" style="width:auto;" onchange="window._updateSearchFilter('price', this.value)">
              <option value="All" ${(sf.price || "All") === "All" ? "selected" : ""}>Price: Any</option>
              <option value="under250" ${sf.price === "under250" ? "selected" : ""}>Under $250</option>
              <option value="250to500" ${sf.price === "250to500" ? "selected" : ""}>$250 – $500</option>
              <option value="over500" ${sf.price === "over500" ? "selected" : ""}>$500+</option>
            </select>
            <select class="select" style="width:auto;" onchange="window._updateSearchFilter('sort', this.value)">
              <option value="relevance" ${sf.sort === "relevance" ? "selected" : ""}>Sort: Organic Relevance</option>
              <option value="price-asc" ${sf.sort === "price-asc" ? "selected" : ""}>Price: Low → High</option>
              <option value="price-desc" ${sf.sort === "price-desc" ? "selected" : ""}>Price: High → Low</option>
            </select>
            <label style="font-size:13px; font-weight:500; display:flex; align-items:center; gap:6px;">
              <input type="checkbox" ${sf.verifiedOnly ? "checked" : ""} onchange="window._updateSearchFilter('verifiedOnly', this.checked)" /> Verified Brands Only
            </label>
          </div>

          <!-- Strict Advertisement Rule Separation Banner -->
          ${
            sponsoredSpot
              ? `<div class="card" style="background:#FAF6EE; border-color:rgba(201,164,92,0.45); margin-bottom:28px; display:flex; justify-content:space-between; align-items:center; gap:16px; flex-wrap:wrap;">
                  <div>
                    <div style="display:flex; align-items:center; gap:8px; margin-bottom:4px;">
                      <span class="badge badge-sponsored">SPONSORED</span>
                      <span style="font-size:12px; color:#9E7935; font-weight:600;">Paid Partner Placement — Separate from Organic Results</span>
                    </div>
                    <strong style="font-size:16px;">${sponsoredSpot.name}</strong> · <span style="font-size:13.5px; color:var(--text-secondary);">${sponsoredSpot.tagline}</span>
                  </div>
                  <button class="btn btn-outline btn-sm" onclick="BRANDORA_NAV('brand-profile', { brandId: '${sponsoredSpot.id}' })">Explore Partner →</button>
                </div>`
              : ""
          }

          <h2 style="font-size:20px; margin-bottom:14px;">Organic Brand Results (${organicBrands.length})</h2>
          <div class="grid-3" style="margin-bottom:34px;">
            ${organicBrands.length ? organicBrands.map((b) => BrandCard(b, false)).join("") : `<div class="card">No matching brands found.</div>`}
          </div>

          <h2 style="font-size:20px; margin-bottom:14px;">Organic Product Results (${organicProducts.length})</h2>
          <div class="grid-4">
            ${organicProducts.length ? organicProducts.map((p) => ProductCard(p)).join("") : `<div class="card">No matching products found.</div>`}
          </div>
        </div>
      </section>
    `;
  }

  function pageAdvertise() {
    return `
      <section class="section">
        <div class="container">
          <div style="background:#0B0D12; color:#FFFFFF; border-radius:20px; padding:44px; margin-bottom:40px; display:grid; grid-template-columns:1.2fr 0.8fr; gap:32px; align-items:center;">
            <div>
              <div class="eyebrow eyebrow-gold">BRANDORA Partner Advertising</div>
              <h1 style="color:#FFFFFF; font-size:38px; line-height:1.12; margin-bottom:14px;">Reach high-intent global shoppers without compromising trust.</h1>
              <p style="color:#9CA3AF; font-size:16px; margin:0 0 24px 0;">Promote flagship launches across transparent, clearly badged <strong>SPONSORED</strong> slots while keeping organic discovery pure.</p>
              <div style="display:flex; gap:12px; flex-wrap:wrap;">
                <button class="btn btn-primary btn-lg" onclick="BRANDORA_NAV('dashboard-ads')">Open Advertising Console</button>
                <button class="btn btn-gold btn-lg" onclick="BRANDORA_NAV('pricing')">Compare Ad Packages</button>
              </div>
            </div>
            <div class="card" style="background:#161A23; border-color:#2A3040; color:#FFFFFF;">
              <div style="font-size:12px; color:#D4B26E; font-weight:600; margin-bottom:12px;">ILLUSTRATIVE BENCHMARKS</div>
              <div style="display:grid; gap:12px; font-size:14px;">
                <div style="display:flex; justify-content:space-between; border-bottom:1px solid #2A3040; padding-bottom:8px;"><span>Avg. Official Store CTR</span><strong>3.4%</strong></div>
                <div style="display:flex; justify-content:space-between; border-bottom:1px solid #2A3040; padding-bottom:8px;"><span>Global Discovery Markets</span><strong>48 Countries</strong></div>
                <div style="display:flex; justify-content:space-between;"><span>Ad Integrity Policy</span><strong>100% Badged</strong></div>
              </div>
            </div>
          </div>

          <h2 class="sec-title" style="margin-bottom:18px;">Why Advertise on BRANDORA</h2>
          <div class="grid-4" style="margin-bottom:40px;">
            <div class="card"><strong style="display:block; margin-bottom:6px;">High-Intent Audiences</strong><span style="font-size:13.5px; color:var(--text-secondary);">Reach shoppers actively comparing products and brands across 8 global verticals.</span></div>
            <div class="card"><strong style="display:block; margin-bottom:6px;">Direct Store Routing</strong><span style="font-size:13.5px; color:var(--text-secondary);">Every click directs customers straight to your official brand storefront—you own the relationship.</span></div>
            <div class="card"><strong style="display:block; margin-bottom:6px;">SPONSORED Integrity</strong><span style="font-size:13.5px; color:var(--text-secondary);">Clear SPONSORED labeling builds shopper trust without distorting organic ranking.</span></div>
            <div class="card"><strong style="display:block; margin-bottom:6px;">Transparent Telemetry</strong><span style="font-size:13.5px; color:var(--text-secondary);">Monitor impressions, clicks, CTR, and spend in real time from the Advertising Console.</span></div>
          </div>

          <h2 class="sec-title" style="margin-bottom:20px;">Campaign Formats &amp; Pricing</h2>
          <div class="grid-3" style="margin-bottom:44px;">
            <div class="card">
              <span class="badge badge-sponsored" style="margin-bottom:12px;">SPONSORED</span>
              <h3 style="font-size:18px; margin-bottom:8px;">Homepage Sponsored Brands</h3>
              <p style="font-size:14px; color:var(--text-secondary);">Prime discovery shelf visibility for global brand launches. Includes brand logo, tagline, and direct profile link.</p>
              <div style="font-family:var(--font-heading); font-size:22px; font-weight:700; margin-top:14px;">From $1,200 / mo</div>
            </div>
            <div class="card">
              <span class="badge badge-sponsored" style="margin-bottom:12px;">SPONSORED</span>
              <h3 style="font-size:18px; margin-bottom:8px;">Category Spotlight</h3>
              <p style="font-size:14px; color:var(--text-secondary);">Featured placement at the top of Fashion, Electronics, Beauty, Home, or Jewellery category pages.</p>
              <div style="font-family:var(--font-heading); font-size:22px; font-weight:700; margin-top:14px;">From $650 / mo</div>
            </div>
            <div class="card">
              <span class="badge badge-sponsored" style="margin-bottom:12px;">SPONSORED</span>
              <h3 style="font-size:18px; margin-bottom:8px;">Search Sponsored Card</h3>
              <p style="font-size:14px; color:var(--text-secondary);">Isolated sponsored banner above organic search results matched to high-intent shopper queries.</p>
              <div style="font-family:var(--font-heading); font-size:22px; font-weight:700; margin-top:14px;">From $0.45 CPC</div>
            </div>
          </div>

          <!-- Advertiser Registration Form -->
          <div class="card" style="max-width:720px; margin:0 auto;">
            <div class="eyebrow">Get Started</div>
            <h2 style="font-size:24px; margin-bottom:16px;">Advertising Registration</h2>
            <div class="grid-2" style="gap:14px; margin-bottom:14px;">
              <div><label style="font-size:12.5px; font-weight:500;">Brand Name</label><input class="input" placeholder="e.g. Nordic Atelier" /></div>
              <div><label style="font-size:12.5px; font-weight:500;">Official Website</label><input class="input" placeholder="https://yourbrand.com" /></div>
              <div><label style="font-size:12.5px; font-weight:500;">Work Email</label><input class="input" type="email" placeholder="marketing@yourbrand.com" /></div>
              <div><label style="font-size:12.5px; font-weight:500;">Estimated Monthly Budget</label><select class="select"><option>$500 – $1,500</option><option>$1,500 – $5,000</option><option>$5,000+</option></select></div>
            </div>
            <button class="btn btn-primary btn-lg" onclick="toast('Advertiser application submitted for review')">Submit Advertiser Request</button>
          </div>
        </div>
      </section>
    `;
  }

  function pagePricing() {
    const ann = state.pricingAnnual;
    const plans = [
      { name: "Free Listing", price: "$0", sub: "For independent & emerging brands", features: ["Official brand profile page", "Up to 10 product listings", "Direct official store link", "Standard organic indexing"], cta: "Start Free", style: "btn-outline" },
      { name: "Premium Listing", price: ann ? "$63" : "$79", sub: "Per month · Verified brand toolkit", features: ["Verified badge eligibility review", "Unlimited product catalog", "Offer comparison feed sync", "Brand analytics dashboard"], cta: "Choose Premium", style: "btn-primary", popular: true },
      { name: "Featured Placement", price: ann ? "$199" : "$249", sub: "Per month · Editorial spotlight", features: ["Everything in Premium", "Priority category discovery shelf", "Verified deals & promo badges", "Dedicated onboarding support"], cta: "Go Featured", style: "btn-dark" },
      { name: "Advertising Packages", price: "From $500", sub: "Self-serve or managed campaigns", features: ["Homepage Sponsored Brands", "Category & Search Sponsored Cards", "Real-time CPC/CPM analytics", "Strict SPONSORED compliance"], cta: "Build Campaign", style: "btn-gold", nav: "dashboard-ads" }
    ];
    return `
      <section class="section">
        <div class="container">
          <div style="text-align:center; max-width:640px; margin:0 auto 36px;">
            <div class="eyebrow">Transparent Plans</div>
            <h1 class="sec-title">Simple Pricing for Global Brands</h1>
            <p class="sec-sub">Start free, upgrade for verified discovery analytics, or launch transparent sponsored campaigns.</p>
            <div style="display:inline-flex; gap:8px; margin-top:18px; background:#F5F6F8; padding:5px; border-radius:9999px; border:1px solid var(--border-default);">
              <button class="btn btn-sm ${!ann ? "btn-dark" : "btn-ghost"}" style="border-radius:9999px;" onclick="window._setPricingAnnual(false)">Monthly</button>
              <button class="btn btn-sm ${ann ? "btn-dark" : "btn-ghost"}" style="border-radius:9999px;" onclick="window._setPricingAnnual(true)">Annual (Save 20%)</button>
            </div>
          </div>

          <div class="grid-4">
            ${plans
              .map(
                (pl) => `
              <div class="card" style="display:flex; flex-direction:column; border-color:${pl.popular ? "#315CF5" : "var(--border-default)"}; border-width:${pl.popular ? "2px" : "1px"};">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                  <strong style="font-family:var(--font-heading); font-size:17px;">${pl.name}</strong>
                  ${pl.popular ? `<span class="badge badge-verified">Popular</span>` : ""}
                </div>
                <div style="font-family:var(--font-heading); font-size:32px; font-weight:700; margin-bottom:4px;">${pl.price}</div>
                <div style="font-size:12.5px; color:var(--text-secondary); margin-bottom:18px;">${pl.sub}</div>
                <ul style="list-style:none; padding:0; margin:0 0 22px 0; display:grid; gap:9px; font-size:13.5px; color:var(--text-secondary);">
                  ${pl.features.map((ft) => `<li>✓ ${ft}</li>`).join("")}
                </ul>
                <button class="btn ${pl.style}" style="margin-top:auto;" onclick="BRANDORA_NAV('${pl.nav || "auth"}')">${pl.cta}</button>
              </div>`
              )
              .join("")}
          </div>

          <div class="data-table-wrap" style="margin-top:36px;">
            <table class="data-table">
              <thead><tr><th>Capability</th><th>Free Listing</th><th>Premium Listing</th><th>Featured Placement</th><th>Advertising</th></tr></thead>
              <tbody>
                <tr><td>Official Brand Profile &amp; Link</td><td>✓</td><td>✓</td><td>✓</td><td>✓</td></tr>
                <tr><td>Product Catalog Cap</td><td>Up to 10</td><td>Unlimited</td><td>Unlimited</td><td>Unlimited</td></tr>
                <tr><td>Verified Badge Eligibility</td><td>—</td><td>✓</td><td>✓</td><td>Optional</td></tr>
                <tr><td>Offer Comparison Feed Sync</td><td>—</td><td>✓</td><td>✓</td><td>—</td></tr>
                <tr><td>Editorial &amp; Category Spotlight</td><td>—</td><td>—</td><td>✓</td><td>✓ (SPONSORED)</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    `;
  }

  function pageAuth() {
    const t = state.authTab;
    return `
      <section class="section">
        <div class="container" style="max-width:520px;">
          <div class="card" style="padding:32px;">
            <div style="text-align:center; margin-bottom:24px;">
              <img src="logos/brandora-monogram.svg" width="44" height="44" alt="BRANDORA" style="margin-bottom:10px;" />
              <h1 style="font-size:24px;">Welcome to BRANDORA</h1>
              <p style="font-size:13.5px; color:var(--text-secondary); margin:6px 0 0;">Access your shopper wishlist, brand console, or ad campaigns.</p>
            </div>
            <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:4px; background:#F5F6F8; padding:4px; border-radius:10px; margin-bottom:22px;">
              ${[
                ["login", "Login"],
                ["customer", "Shopper"],
                ["brand", "Brand"],
                ["recovery", "Reset"]
              ]
                .map(
                  ([k, lbl]) => `<button type="button" class="btn btn-sm ${t === k ? "btn-dark" : "btn-ghost"}" style="padding:7px 4px; font-size:12px;" onclick="window._setAuthTab('${k}')">${lbl}</button>`
                )
                .join("")}
            </div>

            ${
              t === "login"
                ? `<div style="display:grid; gap:14px;">
                    <div><label style="font-size:12.5px; font-weight:500;">Email</label><input class="input" type="email" placeholder="name@example.com" /></div>
                    <div><label style="font-size:12.5px; font-weight:500;">Password</label><input class="input" type="password" placeholder="••••••••" /></div>
                    <button class="btn btn-primary btn-lg" onclick="toast('Signed in to BRANDORA'); BRANDORA_NAV('dashboard-customer')">Sign In</button>
                    <button class="btn btn-ghost btn-sm" onclick="window._setAuthTab('recovery')">Forgot password?</button>
                  </div>`
                : t === "customer"
                ? `<div style="display:grid; gap:14px;">
                    <div><label style="font-size:12.5px; font-weight:500;">Full Name</label><input class="input" placeholder="Julian Mercer" /></div>
                    <div><label style="font-size:12.5px; font-weight:500;">Email</label><input class="input" type="email" placeholder="julian@example.com" /></div>
                    <div><label style="font-size:12.5px; font-weight:500;">Create Password</label><input class="input" type="password" placeholder="Minimum 8 characters" /></div>
                    <button class="btn btn-primary btn-lg" onclick="toast('Customer account created'); BRANDORA_NAV('dashboard-customer')">Create Shopper Account</button>
                  </div>`
                : t === "brand"
                ? `<div style="display:grid; gap:14px;">
                    <div><label style="font-size:12.5px; font-weight:500;">Official Brand Name</label><input class="input" placeholder="e.g. Atelier Vesper" /></div>
                    <div><label style="font-size:12.5px; font-weight:500;">Official Store URL</label><input class="input" placeholder="https://yourbrand.com" /></div>
                    <div><label style="font-size:12.5px; font-weight:500;">Business Email</label><input class="input" type="email" placeholder="founder@yourbrand.com" /></div>
                    <button class="btn btn-primary btn-lg" onclick="toast('Brand registration submitted'); BRANDORA_NAV('dashboard-brand')">Register Your Brand</button>
                  </div>`
                : `<div style="display:grid; gap:14px;">
                    <p style="font-size:13.5px; color:var(--text-secondary); margin:0;">Enter your email address and we’ll send a password recovery link.</p>
                    <div><label style="font-size:12.5px; font-weight:500;">Account Email</label><input class="input" type="email" placeholder="name@example.com" /></div>
                    <button class="btn btn-dark btn-lg" onclick="toast('Recovery email dispatched')">Send Reset Link</button>
                  </div>`
            }
          </div>
        </div>
      </section>
    `;
  }

  function pageCustomerDashboard() {
    const tab = state.custTab;
    const favs = DATA.brands.filter((b) => state.favBrands.includes(b.id));
    const saved = DATA.products.filter((p) => state.savedProducts.includes(p.id));
    const recent = state.recentlyViewed.map((id) => getProduct(id));

    return `
      <section class="section-sm">
        <div class="container">
          <div class="eyebrow">Shopper Account</div>
          <h1 class="sec-title" style="margin-bottom:24px;">Customer Dashboard</h1>
          <div class="dash-layout">
            <aside class="dash-sidebar">
              ${[
                ["profile", "Profile & Preferences", ""],
                ["favs", "Favourite Brands", favs.length],
                ["saved", "Saved Products", saved.length],
                ["recent", "Recently Viewed", recent.length]
              ]
                .map(
                  ([k, lbl, cnt]) => `<button class="dash-nav-btn ${tab === k ? "active" : ""}" onclick="window._setDash('custTab','${k}')"><span>${lbl}</span>${cnt !== "" ? `<span class="badge badge-neutral">${cnt}</span>` : ""}</button>`
                )
                .join("")}
            </aside>
            <div>
              ${
                tab === "profile"
                  ? `<div class="card">
                      <h2 style="font-size:20px; margin-bottom:16px;">Profile Settings</h2>
                      <div class="grid-2" style="gap:14px; margin-bottom:16px;">
                        <div><label style="font-size:12.5px; font-weight:500;">Full Name</label><input class="input" value="Julian Mercer" /></div>
                        <div><label style="font-size:12.5px; font-weight:500;">Email</label><input class="input" value="j.mercer@example.com" /></div>
                        <div><label style="font-size:12.5px; font-weight:500;">Preferred Currency</label><select class="select"><option>USD ($)</option><option>EUR (€)</option><option>GBP (£)</option></select></div>
                        <div><label style="font-size:12.5px; font-weight:500;">Region</label><select class="select"><option>Global / United States</option><option>European Union</option><option>United Kingdom</option></select></div>
                      </div>
                      <button class="btn btn-primary" onclick="toast('Profile updated')">Save Changes</button>
                    </div>`
                  : tab === "favs"
                  ? `<div class="grid-2">${favs.length ? favs.map((b) => BrandCard(b, false)).join("") : `<div class="card">No favourite brands yet.</div>`}</div>`
                  : tab === "saved"
                  ? `<div class="grid-3">${saved.length ? saved.map((p) => ProductCard(p)).join("") : `<div class="card">No saved products yet.</div>`}</div>`
                  : `<div class="grid-3">${recent.map((p) => ProductCard(p)).join("")}</div>`
              }
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function pageBrandDashboard() {
    const t = state.brandDashTab;
    const brand = getBrand("nordic-atelier");
    const brandProducts = DATA.products.filter((p) => p.brandId === brand.id);

    return `
      <section class="section-sm">
        <div class="container">
          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:24px; flex-wrap:wrap; gap:12px;">
            <div>
              <div class="eyebrow">Brand Partner Portal</div>
              <h1 class="sec-title">Brand Dashboard — ${brand.name}</h1>
            </div>
            <span class="badge badge-gold">Premium Listing · Active</span>
          </div>

          <div class="dash-layout">
            <aside class="dash-sidebar">
              ${[
                ["analytics", "Analytics Overview"],
                ["profile", "Brand Profile Management"],
                ["uploads", "Product Uploads"],
                ["links", "Official Website Links"],
                ["ads", "Advertising Purchases"],
                ["sub", "Subscription Management"]
              ]
                .map(([k, lbl]) => `<button class="dash-nav-btn ${t === k ? "active" : ""}" onclick="window._setDash('brandDashTab','${k}')">${lbl}</button>`)
                .join("")}
            </aside>

            <div>
              ${
                t === "analytics"
                  ? `<div class="grid-3" style="margin-bottom:24px;">
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Brand Profile Views (30d)</div><div style="font-family:var(--font-heading); font-size:28px; font-weight:700;">124,800</div><div style="font-size:12px; color:#10B981;">↑ 14.2%</div></div>
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Official Store Clicks</div><div style="font-family:var(--font-heading); font-size:28px; font-weight:700; color:#315CF5;">19,420</div><div style="font-size:12px; color:#10B981;">15.5% outbound CTR</div></div>
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Saved by Shoppers</div><div style="font-family:var(--font-heading); font-size:28px; font-weight:700;">4,890</div><div style="font-size:12px; color:#C9A45C;">Top 10% Fashion</div></div>
                    </div>
                    <div class="card">
                      <h3 style="margin-bottom:14px;">30-Day Official Store Referral Trend</h3>
                      <svg viewBox="0 0 600 130" style="width:100%; height:130px;">
                        <polyline fill="none" stroke="#315CF5" stroke-width="3" points="10,105 90,92 170,84 250,90 330,62 410,50 490,34 590,22"/>
                        <line x1="10" y1="115" x2="590" y2="115" stroke="#E2E5EB" stroke-width="1"/>
                      </svg>
                    </div>`
                  : t === "profile"
                  ? `<div class="card">
                      <h3 style="margin-bottom:16px;">Brand Profile Management</h3>
                      <div style="display:grid; gap:14px;">
                        <div><label style="font-size:12.5px; font-weight:500;">Brand Name</label><input class="input" value="${brand.name}" /></div>
                        <div><label style="font-size:12.5px; font-weight:500;">Tagline</label><input class="input" value="${brand.tagline}" /></div>
                        <div><label style="font-size:12.5px; font-weight:500;">Description</label><textarea class="textarea" rows="3">${brand.description}</textarea></div>
                        <button class="btn btn-primary" style="width:fit-content;" onclick="toast('Brand profile saved')">Save Profile</button>
                      </div>
                    </div>`
                  : t === "uploads"
                  ? `<div class="card" style="margin-bottom:20px;">
                      <h3 style="margin-bottom:14px;">Upload New Product</h3>
                      <div class="grid-2" style="gap:12px; margin-bottom:14px;">
                        <input id="newProdTitle" class="input" placeholder="Product Title (e.g. Stockholm Wool Coat)" />
                        <input id="newProdPrice" class="input" type="number" placeholder="Price USD (e.g. 420)" />
                      </div>
                      <button class="btn btn-primary" onclick="window._addSampleProduct()">Publish Product Listing</button>
                    </div>
                    <div class="data-table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Status</th></tr></thead><tbody>${brandProducts.map((p) => `<tr><td><strong>${p.title}</strong></td><td>${p.category}</td><td>${fmtPrice(p.price)}</td><td><span class="badge badge-deal">${p.availability}</span></td></tr>`).join("")}</tbody></table></div>`
                  : t === "links"
                  ? `<div class="card"><h3 style="margin-bottom:14px;">Official Website &amp; UTM Links</h3><div style="display:grid; gap:12px;"><div><label style="font-size:12.5px;">Primary Storefront URL</label><input class="input" value="${brand.officialUrl}" /></div><div><label style="font-size:12.5px;">Offer Feed Endpoint (JSON/CSV)</label><input class="input" value="${brand.officialUrl}/feeds/brandora.json" /></div><button class="btn btn-primary" style="width:fit-content;" onclick="toast('Website links verified')">Verify &amp; Save Links</button></div></div>`
                  : t === "ads"
                  ? `<div class="card"><h3 style="margin-bottom:10px;">Advertising Purchases</h3><p style="font-size:14px; color:var(--text-secondary); margin:0 0 16px;">Manage your brand’s sponsored slots directly in the Advertising Console.</p><button class="btn btn-primary" onclick="BRANDORA_NAV('dashboard-ads')">Open Advertising Dashboard →</button></div>`
                  : `<div class="card"><h3 style="margin-bottom:10px;">Subscription Management</h3><p style="font-size:14px; color:var(--text-secondary);">Current Plan: <strong>Premium Listing ($79/mo)</strong> · Next billing date: Jan 1, 2027.</p><button class="btn btn-outline" onclick="BRANDORA_NAV('pricing')">Change Plan</button></div>`
              }
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function pageAdDashboard() {
    const t = state.adDashTab;
    return `
      <section class="section-sm">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow eyebrow-gold">Self-Serve Ad Console</div>
              <h1 class="sec-title">Advertising Dashboard</h1>
            </div>
            <button class="btn btn-primary" onclick="window._setDash('adDashTab','create')">+ Create Campaign</button>
          </div>

          <div class="dash-layout">
            <aside class="dash-sidebar">
              <button class="dash-nav-btn ${t === "analytics" ? "active" : ""}" onclick="window._setDash('adDashTab','analytics')">Campaign Analytics</button>
              <button class="dash-nav-btn ${t === "create" ? "active" : ""}" onclick="window._setDash('adDashTab','create')">Create Campaign</button>
              <button class="dash-nav-btn ${t === "billing" ? "active" : ""}" onclick="window._setDash('adDashTab','billing')">Billing &amp; Payment</button>
            </aside>
            <div>
              ${
                t === "analytics"
                  ? `<div class="grid-3" style="margin-bottom:22px;">
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Total Impressions</div><div style="font-family:var(--font-heading); font-size:26px; font-weight:700;">625,500</div></div>
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Verified Clicks</div><div style="font-family:var(--font-heading); font-size:26px; font-weight:700; color:#315CF5;">20,825</div></div>
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Blended CTR</div><div style="font-family:var(--font-heading); font-size:26px; font-weight:700;">3.33%</div></div>
                    </div>
                    <div class="data-table-wrap">
                      <table class="data-table">
                        <thead><tr><th>Campaign</th><th>Placement (SPONSORED)</th><th>Budget / Spent</th><th>Clicks (CTR)</th><th>Status</th></tr></thead>
                        <tbody>
                          ${state.campaigns
                            .map(
                              (c) => `
                            <tr>
                              <td><strong>${c.name}</strong><div style="font-size:12px; color:var(--text-secondary);">${c.brand} · ${c.duration}</div></td>
                              <td>${c.placement}</td>
                              <td>${c.budget} / ${c.spent}</td>
                              <td>${c.clicks} (${c.ctr})</td>
                              <td><span class="badge ${c.status === "Active" ? "badge-deal" : "badge-neutral"}">${c.status}</span></td>
                            </tr>`
                            )
                            .join("")}
                        </tbody>
                      </table>
                    </div>`
                  : t === "create"
                  ? `<div class="card">
                      <h2 style="font-size:20px; margin-bottom:16px;">Create Sponsored Campaign</h2>
                      <div style="background:#FAF6EE; border:1px solid rgba(201,164,92,0.4); border-radius:10px; padding:12px 14px; font-size:13px; margin-bottom:18px;">
                        Policy Notice: All created placements automatically display a <strong>SPONSORED</strong> badge and never alter organic search rankings.
                      </div>
                      <div class="grid-2" style="gap:14px; margin-bottom:16px;">
                        <div><label style="font-size:12.5px; font-weight:500;">Campaign Name</label><input id="cmpName" class="input" placeholder="e.g. Spring Collection Launch" /></div>
                        <div><label style="font-size:12.5px; font-weight:500;">Choose Placement</label><select id="cmpPlacement" class="select"><option>Homepage Sponsored Brands</option><option>Category Top Banner</option><option>Search Sponsored Card</option></select></div>
                        <div><label style="font-size:12.5px; font-weight:500;">Set Total Budget (USD)</label><input id="cmpBudget" class="input" type="number" value="1500" /></div>
                        <div><label style="font-size:12.5px; font-weight:500;">Select Duration</label><select id="cmpDuration" class="select"><option>14 Days</option><option>30 Days</option><option>60 Days</option></select></div>
                      </div>
                      <div style="background:#F5F6F8; padding:14px; border-radius:12px; margin-bottom:16px; font-size:13.5px; display:flex; justify-content:space-between; flex-wrap:wrap; gap:10px;">
                        <span>Payment Method: <strong>Visa •••• 4242</strong></span>
                        <span>Estimated Reach: <strong>110,000 – 150,000 Impressions</strong></span>
                      </div>
                      <button class="btn btn-primary btn-lg" onclick="window._launchCampaign()">Launch &amp; Submit for Approval</button>
                    </div>`
                  : `<div class="card"><h3 style="margin-bottom:12px;">Payment Methods &amp; Invoices</h3><p style="font-size:14px; color:var(--text-secondary);">Primary Card: Visa Corporate ending in 4242 · Auto-billing enabled.</p><button class="btn btn-outline" onclick="toast('Invoice PDF downloaded')">Download December Statement</button></div>`
              }
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function pageAdminDashboard() {
    const t = state.adminTab;
    return `
      <section class="section-sm">
        <div class="container">
          <div class="sec-head">
            <div>
              <div class="eyebrow">Platform Governance</div>
              <h1 class="sec-title">Admin Dashboard</h1>
            </div>
            <span class="badge badge-verified">Operations &amp; Moderation</span>
          </div>

          <div class="dash-layout">
            <aside class="dash-sidebar">
              ${[
                ["overview", "Revenue & Reports", ""],
                ["brands", "Brand Approvals", state.adminBrands.length],
                ["products", "Product Moderation", state.adminProducts.length],
                ["ads", "Ad Approvals", state.adminAds.length],
                ["users", "User Management", DATA.adminQueue.users.length],
                ["payments", "Payments Ledger", ""]
              ]
                .map(([k, lbl, cnt]) => `<button class="dash-nav-btn ${t === k ? "active" : ""}" onclick="window._setDash('adminTab','${k}')"><span>${lbl}</span>${cnt !== "" ? `<span class="badge badge-neutral">${cnt}</span>` : ""}</button>`)
                .join("")}
            </aside>
            <div>
              ${
                t === "overview"
                  ? `<div class="grid-4" style="margin-bottom:22px;">
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Monthly Revenue</div><div style="font-family:var(--font-heading); font-size:24px; font-weight:700;">$148,920</div><div style="font-size:12px; color:#10B981;">↑ 22.1% MoM</div></div>
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Subscriptions MRR</div><div style="font-family:var(--font-heading); font-size:24px; font-weight:700;">$64,300</div></div>
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Ad Placements Revenue</div><div style="font-family:var(--font-heading); font-size:24px; font-weight:700; color:#315CF5;">$84,620</div></div>
                      <div class="card"><div style="font-size:12px; color:var(--text-secondary);">Pending Queue</div><div style="font-family:var(--font-heading); font-size:24px; font-weight:700;">${state.adminBrands.length + state.adminProducts.length + state.adminAds.length}</div></div>
                    </div>
                    <div class="card">
                      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px;">
                        <h3>Monthly Revenue &amp; Compliance Reports</h3>
                        <button class="btn btn-outline btn-sm" onclick="toast('CSV Audit Report exported')">Export Audit CSV</button>
                      </div>
                      <svg viewBox="0 0 600 120" style="width:100%; height:120px;">
                        <rect x="30" y="65" width="44" height="45" rx="6" fill="#E2E5EB"/>
                        <rect x="120" y="52" width="44" height="58" rx="6" fill="#CBD0D9"/>
                        <rect x="210" y="45" width="44" height="65" rx="6" fill="#93C5FD"/>
                        <rect x="300" y="34" width="44" height="76" rx="6" fill="#60A5FA"/>
                        <rect x="390" y="24" width="44" height="86" rx="6" fill="#315CF5"/>
                        <rect x="480" y="14" width="44" height="96" rx="6" fill="#C9A45C"/>
                      </svg>
                    </div>`
                  : t === "brands"
                  ? `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Brand</th><th>Country / Category</th><th>Official Domain</th><th>Action</th></tr></thead><tbody>
                      ${
                        state.adminBrands.length
                          ? state.adminBrands
                              .map(
                                (b) => `<tr><td><strong>${b.name}</strong><div style="font-size:11.5px; color:var(--text-secondary);">${b.submitted}</div></td><td>${b.country} · ${b.category}</td><td>${b.domain}</td><td style="display:flex; gap:8px;"><button class="btn btn-sm btn-primary" onclick="window._adminAction('brands','${b.id}','Approved')">Approve</button><button class="btn btn-sm btn-outline" onclick="window._adminAction('brands','${b.id}','Rejected')">Reject</button></td></tr>`
                              )
                              .join("")
                          : `<tr><td colspan="4" style="text-align:center; padding:28px;">All pending brand applications processed.</td></tr>`
                      }
                    </tbody></table></div>`
                  : t === "products"
                  ? `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Brand</th><th>Price</th><th>Action</th></tr></thead><tbody>
                      ${
                        state.adminProducts.length
                          ? state.adminProducts
                              .map(
                                (p) => `<tr><td><strong>${p.title}</strong></td><td>${p.brand}</td><td>${p.price}</td><td style="display:flex; gap:8px;"><button class="btn btn-sm btn-primary" onclick="window._adminAction('products','${p.id}','Published')">Publish</button><button class="btn btn-sm btn-outline" onclick="window._adminAction('products','${p.id}','Flagged')">Flag</button></td></tr>`
                              )
                              .join("")
                          : `<tr><td colspan="4" style="text-align:center; padding:28px;">Product moderation queue clear.</td></tr>`
                      }
                    </tbody></table></div>`
                  : t === "ads"
                  ? `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Brand</th><th>Placement</th><th>Budget</th><th>Integrity</th><th>Action</th></tr></thead><tbody>
                      ${
                        state.adminAds.length
                          ? state.adminAds
                              .map(
                                (a) => `<tr><td><strong>${a.brand}</strong></td><td>${a.placement}</td><td>${a.budget}</td><td><span class="badge badge-sponsored">SPONSORED</span></td><td style="display:flex; gap:8px;"><button class="btn btn-sm btn-primary" onclick="window._adminAction('ads','${a.id}','Approved')">Approve Ad</button><button class="btn btn-sm btn-outline" onclick="window._adminAction('ads','${a.id}','Rejected')">Decline</button></td></tr>`
                              )
                              .join("")
                          : `<tr><td colspan="5" style="text-align:center; padding:28px;">Ad approval queue clear.</td></tr>`
                      }
                    </tbody></table></div>`
                  : t === "users"
                  ? `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Status</th></tr></thead><tbody>
                      ${DATA.adminQueue.users.map((u) => `<tr><td><strong>${u.name}</strong></td><td>${u.role}</td><td>${u.email}</td><td><span class="badge ${u.status === "Active" ? "badge-deal" : "badge-gold"}">${u.status}</span></td></tr>`).join("")}
                    </tbody></table></div>`
                  : `<div class="data-table-wrap"><table class="data-table"><thead><tr><th>Transaction ID</th><th>Entity</th><th>Type</th><th>Amount</th><th>Status</th></tr></thead><tbody>
                      <tr><td>TX-9481</td><td>Veloce Audio</td><td>Ad Campaign</td><td>$4,500</td><td><span class="badge badge-deal">Paid</span></td></tr>
                      <tr><td>TX-9480</td><td>Nordic Atelier</td><td>Premium Subscription</td><td>$79</td><td><span class="badge badge-deal">Paid</span></td></tr>
                      <tr><td>TX-9479</td><td>Aurelia Botanics</td><td>Ad Campaign</td><td>$2,200</td><td><span class="badge badge-deal">Paid</span></td></tr>
                    </tbody></table></div>`
              }
            </div>
          </div>
        </div>
      </section>
    `;
  }

  function pageComponents() {
    return `
      <section class="section">
        <div class="container">
          <div class="eyebrow">Design System &amp; Developer Handoff</div>
          <h1 class="sec-title" style="margin-bottom:8px;">BRANDORA Component Library</h1>
          <p class="sec-sub" style="margin-bottom:32px;">Manrope headings · Inter body · Inter Medium buttons · Established Brandora palette for Next.js, Tailwind CSS &amp; Supabase.</p>

          <div class="grid-2" style="margin-bottom:24px;">
            <div class="card">
              <div class="eyebrow">Colour System</div>
              <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:10px; margin-top:12px;">
                ${[
                  ["White", "#FFFFFF", "#111111"],
                  ["Black", "#111111", "#FFFFFF"],
                  ["Light Grey", "#F5F6F8", "#111111"],
                  ["Electric Blue", "#315CF5", "#FFFFFF"],
                  ["Gold", "#C9A45C", "#111111"],
                  ["Secondary", "#6B7280", "#FFFFFF"]
                ]
                  .map(
                    ([n, hex, fg]) => `<div style="background:${hex}; color:${fg}; border:1px solid #E2E5EB; border-radius:10px; padding:12px; font-size:12px;"><strong>${n}</strong><div style="font-family:var(--font-mono); opacity:0.85;">${hex}</div></div>`
                  )
                  .join("")}
              </div>
            </div>
            <div class="card">
              <div class="eyebrow">Typography System</div>
              <div style="margin-top:12px; display:grid; gap:10px;">
                <div><span style="font-size:11px; color:var(--text-secondary);">HEADINGS · MANROPE 700</span><div style="font-family:var(--font-heading); font-size:26px; font-weight:700; letter-spacing:-0.025em;">Discover Global Brands</div></div>
                <div><span style="font-size:11px; color:var(--text-secondary);">BODY · INTER 400</span><div style="font-size:14px; color:var(--text-secondary);">Compare verified prices and visit official brand websites directly.</div></div>
                <div><span style="font-size:11px; color:var(--text-secondary);">BUTTONS · INTER MEDIUM 500</span><div style="margin-top:4px;"><button class="btn btn-primary btn-sm">Visit Official Store ↗</button></div></div>
              </div>
            </div>
          </div>

          <div class="grid-2" style="margin-bottom:24px;">
            <div class="card">
              <div class="eyebrow">Buttons (Inter Medium)</div>
              <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:12px;">
                <button class="btn btn-primary">Primary Blue</button>
                <button class="btn btn-dark">Obsidian Dark</button>
                <button class="btn btn-secondary">Light Mist</button>
                <button class="btn btn-outline">Outline</button>
                <button class="btn btn-gold">Premium Gold</button>
              </div>
            </div>
            <div class="card">
              <div class="eyebrow">Trust &amp; Ad Integrity Badges</div>
              <div style="display:flex; gap:10px; flex-wrap:wrap; margin-top:14px;">
                <span class="badge badge-verified">✓ Verified Brand</span>
                <span class="badge badge-gold">★ Premium Partner</span>
                <span class="badge badge-sponsored">SPONSORED</span>
                <span class="badge badge-deal">Save 15%</span>
                <span class="badge badge-neutral">Official Direct</span>
              </div>
            </div>
          </div>

          <div class="grid-2" style="align-items:start;">
            <div>${BrandCard(DATA.brands[1], true)}</div>
            <div style="max-width:340px;">${ProductCard(DATA.products[0])}</div>
          </div>
        </div>
      </section>
    `;
  }

  /* ------------------------------------------------------------------------
     State Updaters
     ------------------------------------------------------------------------ */
  window._updateBrandFilter = function (k, v, focusId) {
    state.brandFilters[k] = v;
    render(focusId);
  };
  window._updateProdFilter = function (k, v, focusId) {
    state.productFilters[k] = v;
    render(focusId);
  };
  window._updateSearchFilter = function (k, v) {
    state.searchFilters[k] = v;
    render();
  };
  window._setGallery = function (idx) {
    state.productGalleryIdx = idx;
    render();
  };
  window._setPricingAnnual = function (val) {
    state.pricingAnnual = val;
    render();
  };
  window._setAuthTab = function (tab) {
    state.authTab = tab;
    render();
  };
  window._setDash = function (key, val) {
    state[key] = val;
    render();
  };
  window._addSampleProduct = function () {
    const title = (document.getElementById("newProdTitle")?.value || "").trim();
    const price = Number(document.getElementById("newProdPrice")?.value || 290);
    if (!title) return toast("Enter a product title");
    DATA.products.unshift({
      id: "prod-" + Date.now(),
      title,
      brandId: "nordic-atelier",
      category: "Fashion",
      price: price || 290,
      originalPrice: null,
      availability: "In Stock",
      rating: 5.0,
      reviews: 1,
      isFeatured: false,
      isTrending: false,
      isNew: true,
      artType: "coat",
      description: "Newly uploaded sample product from Brand Dashboard.",
      specs: ["Official Direct", "New Listing"],
      offers: [{ merchant: "Nordic Atelier Official", type: "Official", price: price || 290, shipping: "Free Global", warranty: "Direct", url: "https://nordic-atelier.example.com" }]
    });
    toast("Published: " + title);
    render();
  };
  window._launchCampaign = function () {
    const name = (document.getElementById("cmpName")?.value || "Seasonal Discovery Push").trim();
    const placement = document.getElementById("cmpPlacement")?.value || "Homepage Sponsored Brands";
    const budget = "$" + Number(document.getElementById("cmpBudget")?.value || 1500).toLocaleString();
    const duration = document.getElementById("cmpDuration")?.value || "30 Days";
    state.campaigns.unshift({
      id: "cmp-" + Date.now(),
      brand: "Nordic Atelier",
      name,
      placement,
      budget,
      spent: "$0",
      impressions: "0",
      clicks: "0",
      ctr: "0.00%",
      status: "Pending Approval",
      duration
    });
    state.adDashTab = "analytics";
    toast("Campaign submitted with SPONSORED compliance");
    render();
  };
  window._adminAction = function (bucket, id, label) {
    const map = { brands: "adminBrands", products: "adminProducts", ads: "adminAds" };
    state[map[bucket]] = state[map[bucket]].filter((x) => x.id !== id);
    toast("Item " + label);
    render();
  };

  /* ------------------------------------------------------------------------
     Shell & Master Render
     ------------------------------------------------------------------------ */
  const PAGE_LIST = [
    ["home", "1. Homepage"],
    ["explore-brands", "2. Explore Brands"],
    ["brand-profile", "3. Brand Profile"],
    ["explore-products", "4. Explore Products"],
    ["product-details", "5. Product Details"],
    ["categories", "6. Categories"],
    ["trending", "7. Trending"],
    ["deals", "8. Deals & Offers"],
    ["search", "9. Search Results"],
    ["advertise", "10. Advertise With Us"],
    ["pricing", "11. Pricing"],
    ["auth", "12. Login & Registration"],
    ["dashboard-customer", "13. Customer Dashboard"],
    ["dashboard-brand", "14. Brand Dashboard"],
    ["dashboard-ads", "15. Advertising Dashboard"],
    ["dashboard-admin", "16. Admin Dashboard"],
    ["components", "★ Component Library"]
  ];

  function render(focusId) {
    const root = document.getElementById("app");
    const stageClass =
      state.viewport === "tablet"
        ? "viewport-stage sim-tablet"
        : state.viewport === "mobile"
        ? "viewport-stage sim-mobile"
        : "viewport-stage";

    const pages = {
      home: pageHome,
      "explore-brands": pageExploreBrands,
      "brand-profile": pageBrandProfile,
      "explore-products": pageExploreProducts,
      "product-details": pageProductDetails,
      categories: pageCategories,
      trending: pageTrending,
      deals: pageDeals,
      search: pageSearch,
      advertise: pageAdvertise,
      pricing: pagePricing,
      auth: pageAuth,
      "dashboard-customer": pageCustomerDashboard,
      "dashboard-brand": pageBrandDashboard,
      "dashboard-ads": pageAdDashboard,
      "dashboard-admin": pageAdminDashboard,
      components: pageComponents
    };

    const viewHtml = (pages[state.page] || pageHome)();

    root.innerHTML = `
      <!-- Designer Review & 16-Page Jump Bar -->
      <div class="studio-bar">
        <div class="studio-bar-left">
          <span style="color:#C9A45C; font-weight:600; letter-spacing:0.06em;">BRANDORA UI ARCHITECTURE</span>
          <select class="studio-select" aria-label="Jump to page" onchange="BRANDORA_NAV(this.value)">
            ${PAGE_LIST.map(([k, lbl]) => `<option value="${k}" ${state.page === k ? "selected" : ""}>${lbl}</option>`).join("")}
          </select>
          <button class="studio-chip ${state.page === "components" ? "active" : ""}" onclick="BRANDORA_NAV('components')">Component Library</button>
        </div>
        <div class="studio-bar-right">
          <span style="color:#9CA3AF;">Viewport:</span>
          <button class="studio-chip ${state.viewport === "desktop" ? "active" : ""}" onclick="BRANDORA_SET_VIEWPORT('desktop')">Desktop</button>
          <button class="studio-chip ${state.viewport === "tablet" ? "active" : ""}" onclick="BRANDORA_SET_VIEWPORT('tablet')">Tablet</button>
          <button class="studio-chip ${state.viewport === "mobile" ? "active" : ""}" onclick="BRANDORA_SET_VIEWPORT('mobile')">Mobile</button>
        </div>
      </div>

      <div class="${stageClass}">
        <!-- Global Navigation Header -->
        <header class="site-header">
          <div class="container header-inner">
            <div class="header-left">
              <a href="javascript:void(0)" onclick="BRANDORA_NAV('home')" aria-label="BRANDORA Home" style="display:flex; align-items:center;">
                <img src="logos/brandora-primary-light.svg" alt="BRANDORA" style="height:34px; width:auto;" />
              </a>
              <nav class="nav-menu">
                <button class="nav-item ${state.page === "explore-brands" ? "active" : ""}" onclick="BRANDORA_NAV('explore-brands')">Explore Brands</button>
                <button class="nav-item ${state.page === "explore-products" ? "active" : ""}" onclick="BRANDORA_NAV('explore-products')">Products</button>
                <button class="nav-item ${state.page === "categories" ? "active" : ""}" onclick="BRANDORA_NAV('categories')">Categories</button>
                <button class="nav-item ${state.page === "trending" ? "active" : ""}" onclick="BRANDORA_NAV('trending')">Trending</button>
                <button class="nav-item ${state.page === "deals" ? "active" : ""}" onclick="BRANDORA_NAV('deals')">Deals</button>
                <button class="nav-item ${state.page === "advertise" ? "active" : ""}" onclick="BRANDORA_NAV('advertise')">Advertise</button>
              </nav>
            </div>
            <div class="header-actions">
              <button class="icon-btn" onclick="BRANDORA_NAV('search')" title="Search">⌕</button>
              <button class="icon-btn" onclick="BRANDORA_NAV('dashboard-customer')" title="Saved &amp; Customer Dashboard">
                ♡<span class="badge-count">${state.savedProducts.length}</span>
              </button>
              <div class="header-desktop-only" style="display:flex; gap:8px; align-items:center;">
                <select class="select" style="height:38px; width:auto; font-size:13px;" aria-label="Switch Role Dashboard" onchange="if(this.value) BRANDORA_NAV(this.value)">
                  <option value="">Dashboards ▾</option>
                  <option value="dashboard-customer">Customer Dashboard</option>
                  <option value="dashboard-brand">Brand Dashboard</option>
                  <option value="dashboard-ads">Advertising Dashboard</option>
                  <option value="dashboard-admin">Admin Dashboard</option>
                </select>
                <button class="btn btn-primary btn-sm" onclick="BRANDORA_NAV('auth')">Sign In</button>
              </div>
              <button class="icon-btn mobile-menu-btn" onclick="document.getElementById('mobileDrawer').classList.toggle('open')" aria-label="Menu">☰</button>
            </div>
          </div>

          <!-- Responsive Mobile Drawer -->
          <div id="mobileDrawer" class="mobile-drawer">
            <div class="mobile-nav-grid">
              <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('explore-brands')">Explore Brands</button>
              <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('explore-products')">Products</button>
              <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('categories')">Categories</button>
              <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('trending')">Trending</button>
              <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('deals')">Deals &amp; Offers</button>
              <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('advertise')">Advertise</button>
              <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('pricing')">Pricing</button>
              <button class="btn btn-secondary btn-sm" onclick="BRANDORA_NAV('dashboard-brand')">Brand Console</button>
            </div>
            <div style="display:flex; gap:8px;">
              <button class="btn btn-primary" style="flex:1;" onclick="BRANDORA_NAV('auth')">Sign In / Register</button>
              <button class="btn btn-outline" onclick="BRANDORA_NAV('dashboard-admin')">Admin</button>
            </div>
          </div>
        </header>

        <!-- Main Page Content -->
        <main class="fade-up">${viewHtml}</main>

        <!-- Footer -->
        <footer class="site-footer">
          <div class="container">
            <div class="footer-grid">
              <div>
                <img src="logos/brandora-primary-dark.svg" alt="BRANDORA" style="height:30px; margin-bottom:14px;" />
                <p style="font-size:13.5px; color:#9CA3AF; margin:0 0 12px 0; max-width:290px;">Discover. Compare. Connect. Shop. Global brand discovery and direct official store connection.</p>
                <span style="font-size:11.5px; color:#6B7280;">Sample prototype data · No real-world brand partnerships implied.</span>
              </div>
              <div>
                <strong style="font-size:13px; display:block; margin-bottom:10px;">Discovery</strong>
                <a class="footer-link" onclick="BRANDORA_NAV('explore-brands')">Explore Brands</a>
                <a class="footer-link" onclick="BRANDORA_NAV('explore-products')">Explore Products</a>
                <a class="footer-link" onclick="BRANDORA_NAV('categories')">Categories</a>
                <a class="footer-link" onclick="BRANDORA_NAV('trending')">Trending</a>
                <a class="footer-link" onclick="BRANDORA_NAV('deals')">Deals &amp; Offers</a>
              </div>
              <div>
                <strong style="font-size:13px; display:block; margin-bottom:10px;">For Businesses</strong>
                <a class="footer-link" onclick="BRANDORA_NAV('advertise')">Advertise With Us</a>
                <a class="footer-link" onclick="BRANDORA_NAV('pricing')">Pricing Plans</a>
                <a class="footer-link" onclick="BRANDORA_NAV('dashboard-brand')">Brand Dashboard</a>
                <a class="footer-link" onclick="BRANDORA_NAV('dashboard-ads')">Advertising Console</a>
              </div>
              <div>
                <strong style="font-size:13px; display:block; margin-bottom:10px;">Account &amp; Ops</strong>
                <a class="footer-link" onclick="BRANDORA_NAV('auth')">Login &amp; Register</a>
                <a class="footer-link" onclick="BRANDORA_NAV('dashboard-customer')">Customer Dashboard</a>
                <a class="footer-link" onclick="BRANDORA_NAV('dashboard-admin')">Admin Dashboard</a>
              </div>
              <div>
                <strong style="font-size:13px; display:block; margin-bottom:10px;">Design System</strong>
                <a class="footer-link" onclick="BRANDORA_NAV('components')">Component Library</a>
                <a class="footer-link" href="brand-book.html">Phase 1 Brand Book</a>
              </div>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; padding-top:24px; font-size:12px; color:#6B7280; flex-wrap:wrap; gap:10px;">
              <span>© 2026 BRANDORA · Global Brand Discovery Infrastructure</span>
              <span>All paid placements clearly marked SPONSORED · Organic search remains independent</span>
            </div>
          </div>
        </footer>
      </div>
    `;
    renderAI();
    if (focusId) {
      const inp = document.getElementById(focusId);
      if (inp) {
        inp.focus();
        const len = inp.value.length;
        inp.setSelectionRange(len, len);
      }
    }
  }

  document.addEventListener("DOMContentLoaded", render);
})();
