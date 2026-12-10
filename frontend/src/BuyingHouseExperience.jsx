import { useEffect, useId, useMemo, useState } from "react";
import { api } from "./api";
import { useResource } from "./useResource";
import { CONSTRUCTIONS, formatGsm, formatMinimumOrder, formatPrice, formatWidth, PUBLIC_FABRIC_ERRORS } from "./fabrics";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Banknote,
  Check, CircleDollarSign, Globe2, MapPin, Search, ShoppingBag,
  ShieldCheck, Sparkles, Star, Users, X
} from "lucide-react";
import "./BuyingHouseExperience.css";

const PHOTO = "https://images.unsplash.com/";
const FALLBACK_IMAGE = "https://images.unsplash.com/photo-1631112230741-446762ee05ac?auto=format&fit=crop&w=900&q=80";

function applyImageFallback(event) {
  const image = event.currentTarget;
  if (image.getAttribute("data-fallback-applied") === "true") return;
  image.setAttribute("data-fallback-applied", "true");
  if (image.tagName.toLowerCase() === "image") image.setAttribute("href", FALLBACK_IMAGE);
  else image.src = FALLBACK_IMAGE;
}

const garmentSilhouettes = {
  jacket: {
    path: "M77 31 58 37Q52 39 47 45L21 76Q17 81 22 86L34 96Q40 101 45 95L56 81V215Q56 226 67 226H153Q164 226 164 215V81L175 95Q180 101 186 96L198 86Q203 81 199 76L173 45Q168 39 162 37L143 31Q136 27 127 18H93Q84 27 77 31Z",
  },
  shirt: {
    path: "M80 34 59 40Q53 42 48 47L24 69Q18 75 23 81L36 93Q42 98 47 92L58 80 61 208Q61 218 71 218H149Q159 218 159 208L162 80 173 92Q178 98 184 93L197 81Q202 75 196 69L172 47Q167 42 161 40L140 34Q133 30 124 23H96Q87 30 80 34Z",
  },
  hoodie: {
    path: "M78 41 57 48Q51 50 46 56L21 84Q16 90 22 96L34 107Q40 112 46 106L57 93 60 215Q60 226 71 226H149Q160 226 160 215L163 93 174 106Q180 112 186 107L198 96Q204 90 199 84L174 56Q169 50 163 48L142 41Q136 30 132 22Q126 11 110 11Q94 11 88 22Q84 30 78 41Z",
  },
  pants: {
    path: "M61 24H159Q164 24 163 31L156 112Q156 118 158 127L175 228Q176 234 169 234H128Q122 234 121 227L110 148 99 227Q98 234 92 234H51Q44 234 45 228L62 127Q64 118 64 112L57 31Q56 24 61 24Z",
  },
  coat: {
    path: "M77 27 57 35Q50 38 45 45L21 78Q17 83 22 88L35 99Q41 104 46 98L57 83 59 216Q59 228 71 228H149Q161 228 161 216L163 83 174 98Q179 104 185 99L198 88Q203 83 199 78L175 45Q170 38 163 35L143 27Q135 22 126 15H94Q85 22 77 27Z",
  },
  sweater: {
    path: "M78 32 56 40Q50 42 45 49L20 80Q16 85 22 91L35 102Q41 107 46 101L57 87 59 214Q59 225 70 225H150Q161 225 161 214L163 87 174 101Q179 107 185 102L198 91Q204 85 200 80L175 49Q170 42 164 40L142 32Q134 27 125 19H95Q86 27 78 32Z",
  },
  skirt: {
    path: "M70 27H150Q156 27 155 34L151 72Q151 79 155 89L180 220Q182 229 173 229H47Q38 229 40 220L65 89Q69 79 69 72L65 34Q64 27 70 27Z",
  },
  dress: {
    path: "M83 27H137Q143 27 144 34L151 67Q153 77 162 85L181 103Q186 108 187 116L207 219Q209 229 199 229H21Q11 229 13 219L33 116Q34 108 39 103L58 85Q67 77 69 67L76 34Q77 27 83 27Z",
  },
};

function GarmentCutout({ garment, fabric, mini = false }) {
  const generatedId = useId().replace(/:/g, "");
  const key = garment.toLowerCase();
  const shapeName = key.includes("pant") || key.includes("jogger") ? "pants"
    : key.includes("skirt") ? "skirt"
      : key.includes("dress") ? "dress"
        : key.includes("hood") || key.includes("sweat") ? "hoodie"
          : key.includes("coat") || key.includes("trench") ? "coat"
            : key.includes("sweater") || key.includes("vest") ? "sweater"
              : key.includes("shirt") || key.includes("polo") || key.includes("t-shirt") ? "shirt" : "jacket";
  const silhouette = garmentSilhouettes[shapeName];
  const clipId = `garment-clip-${generatedId}`;

  return (
    <svg className={`bh-cutout${mini ? " mini" : ""}`} viewBox="0 0 220 250" role="img" aria-label={`Full ${fabric.name} photo in a ${garment} cutout`}>
      <defs>
        <clipPath id={clipId} clipPathUnits="userSpaceOnUse"><path d={silhouette.path} /></clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <image href={fabric.image} onError={applyImageFallback} x="0" y="0" width="220" height="250" preserveAspectRatio="xMidYMid slice" />
      </g>
    </svg>
  );
}



const garmentOptions = ["Shirt", "T-shirt", "Pants", "Jacket", "Dress"];
const FACTORY_ERRORS = { 404: "This factory is not available. It may be missing or unpublished." };
const textileSlides = [
  ["photo-1551232864-3f0890e580d9", "Everyday essentials", "Cotton jersey"],
  ["photo-1542272604-787c3835535d", "Denim, reimagined", "Washed indigo"],
  ["photo-1529139574466-a303027c1d8b", "Seasonal layers", "Woven + knit"],
  ["photo-1576566588028-4147f3842f27", "The next collection", "Made to brief"],
  ["photo-1551488831-00ddcb6c6bd3", "Soft structure", "Textile direction"]
];

function BrandMark({ light = false }) {
  return <div className={`bh-brand${light ? " is-light" : ""}`}><span className="bh-brand-glyph">T</span><span>TEXTECH<span className="bh-brand-soft"> / SOURCING</span></span></div>;
}

function HouseArtwork({ house, compact = false }) {
  return (
    <div className={`house-art house-art-${house.colors}${compact ? " compact" : ""}`}>
      <img src={house.image} alt={`${house.name} editorial textile concept`} loading="lazy" onError={applyImageFallback} />
      <div className="house-art-shade" />
      <span className="house-art-initials">{house.short.split(" ").map((part) => part[0]).join("")}</span>
      <span className="house-art-caption">SOURCING HOUSE · CONCEPT PROFILE</span>
    </div>
  );
}

function BuyingHouseExperience({ onExit, apiBase, user }) {
  const selectionStorageKey = `textech-demo-buying-house:${user?.user_id || "guest"}`;
  const [view, setView] = useState("directory");
  const [buyingHouses, setBuyingHouses] = useState([]);
  const [buyingHousesLoading, setBuyingHousesLoading] = useState(true);
  const [buyingHousesError, setBuyingHousesError] = useState("");
  const [additionalFactories, setAdditionalFactories] = useState([]);
  const [factoriesLoadingMore, setFactoriesLoadingMore] = useState(false);
  const [fabricsLoadingMore, setFabricsLoadingMore] = useState(false);
  const [selectedHouseId, setSelectedHouseId] = useState(() => localStorage.getItem(selectionStorageKey) || "");
  const [activeHouseId, setActiveHouseId] = useState("");
  const [activeFactoryId, setActiveFactoryId] = useState("");
  const [query, setQuery] = useState("");
  const [fabricQuery, setFabricQuery] = useState("");
  const [fabricCategory, setFabricCategory] = useState("");
  const [fabricConstruction, setFabricConstruction] = useState("");
  const [selectedFabric, setSelectedFabric] = useState(null);
  const [selectedGarment, setSelectedGarment] = useState("");
  const [cartItems, setCartItems] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState("International card");
  const [currency, setCurrency] = useState("USD");
  const [notice, setNotice] = useState("");

  const factoryParams = new URLSearchParams({ page: 1, page_size: 48 });
  const factoryResource = useResource(`/api/factories?${factoryParams}`, null, FACTORY_ERRORS);
  const factoryPage = factoryResource.data;
  // Real factories are keyed by their database id; later pages may repeat a record if data changes between requests.
  const factories = [...(factoryPage?.items || []), ...additionalFactories]
    .filter((factory, index, list) => list.findIndex((item) => item.id === factory.id) === index);
  const factoryTotal = factoryPage?.total || 0;
  const directoryLoading = buyingHousesLoading;
  const directoryError = buyingHousesError;

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${apiBase}/api/buying-houses`, { signal: controller.signal, credentials: "include" })
      .then(async (houseResponse) => {
        if (!houseResponse.ok) throw new Error("Buying house directory unavailable");
        const houses = await houseResponse.json();
        if (!Array.isArray(houses)) throw new Error("Invalid buying house response");
        setBuyingHouses(houses);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setBuyingHousesError("Buying house profiles could not be loaded. Check that the backend is running, then refresh.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBuyingHousesLoading(false);
      });
    return () => controller.abort();
  }, [apiBase]);

  const isBuyingHouseAccount = user?.account_type === "buying_house";
  const normalizedOrganization = (user?.organization || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const matchedHouse = buyingHouses.find((house) => {
    const identifiers = [house.organization, house.name, house.short].filter(Boolean);
    return identifiers.some((identifier) => identifier.toLowerCase().replace(/[^a-z0-9]/g, "") === normalizedOrganization);
  });
  const accountHouse = isBuyingHouseAccount && buyingHouses.length
    ? (matchedHouse || { ...buyingHouses[0], id: `account-${user.user_id}`, name: user.organization, short: user.organization, factories: [], is_sample_network: true })
    : null;
  const selectedHouse = buyingHouses.find((house) => house.id === selectedHouseId);
  const activeHouse = activeHouseId === accountHouse?.id ? accountHouse : buyingHouses.find((house) => house.id === activeHouseId);
  const isOwnHouseProfile = !isBuyingHouseAccount || activeHouse?.id === accountHouse?.id;
  const activeFactory = factories.find((factory) => factory.id === activeFactoryId);

  const fabricParams = new URLSearchParams({ page: 1, page_size: 48 });
  if (fabricQuery.trim()) fabricParams.set("q", fabricQuery.trim());
  if (fabricCategory) fabricParams.set("category", fabricCategory);
  if (fabricConstruction) fabricParams.set("construction", fabricConstruction);
  const factoryFabricsPath = activeFactory?.slug && ["factories", "factory"].includes(view)
    ? `/api/factories/${encodeURIComponent(activeFactory.slug)}/fabrics?${fabricParams}`
    : null;
  const fabricsResource = useResource(factoryFabricsPath, null, FACTORY_ERRORS);
  const fabricItems = fabricsResource.data?.items || [];
  const fabricTotal = fabricsResource.data?.total || 0;
  const selectedFabricResource = useResource(selectedFabric?.id ? `/api/fabrics/${encodeURIComponent(selectedFabric.id)}` : null, null, PUBLIC_FABRIC_ERRORS);
  const fabricDetails = selectedFabricResource.error ? null : selectedFabricResource.data || selectedFabric;

  const factoryProfileResource = useResource(view === "factory-profile" && activeFactory?.slug
    ? `/api/factories/${encodeURIComponent(activeFactory.slug)}` : null, null, FACTORY_ERRORS);
  const factoryProfile = factoryProfileResource.error || factoryProfileResource.loading
    ? null : factoryProfileResource.data || activeFactory;

  const shownHouses = useMemo(() => buyingHouses.filter((house) =>
    (!isBuyingHouseAccount || house.id !== accountHouse?.id) &&
    `${house.name} ${house.specialty} ${house.location}`.toLowerCase().includes(query.toLowerCase())
  ), [buyingHouses, query, isBuyingHouseAccount, accountHouse?.id]);
  const shownFactories = factories;
  const shownFabrics = fabricItems.map((fabric) => ({
    ...fabric,
    image: fabric.images?.[0] || FALLBACK_IMAGE,
    type: [fabric.construction, fabric.category].filter(Boolean).join(" · "),
    garments: garmentOptions,
  }));
  // Fabric categories are free text set per fabric, so build the filter from the fabrics themselves
  // (a factory's fabric_categories summary may use different words).
  const fabricCategoryOptions = [...new Set([...fabricItems.map((fabric) => fabric.category), fabricCategory].filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));

  function openFactory(factory) {
    setActiveFactoryId(factory.id);
    setFabricQuery("");
    setFabricCategory("");
    setFabricConstruction("");
    setSelectedFabric(null);
    setSelectedGarment("");
    setView("factory-profile");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function selectHouse(house) {
    if (isBuyingHouseAccount) return;
    setSelectedHouseId(house.id);
    localStorage.setItem(selectionStorageKey, house.id);
    setNotice(`${house.name} is selected for this buyer profile. The sample selection is saved on this device.`);
  }

  function showProfile(house) {
    setActiveHouseId(house.id);
    setView("house");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function startFactoryView(house) {
    if (isBuyingHouseAccount) house = accountHouse;
    if (!house) return;
    setActiveHouseId(house.id);
    setActiveFactoryId("");
    setSelectedFabric(null);
    setSelectedGarment("");
    setNotice("");
    setView("factories");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openPayment() {
    setView("checkout");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function addToCart() {
    if (!isBuyingHouseAccount || !selectedFabric || !selectedGarment) return;
    const item = {
      id: `${selectedFabric.id}-${selectedGarment}`,
      fabricId: selectedFabric.id,
      fabricName: selectedFabric.name,
      fabricReference: selectedFabric.reference,
      fabricImage: fabricDetails?.images?.[0] || selectedFabric.images?.[0] || "",
      factoryId: activeFactory?.id || selectedFabric.factory?.id || "",
      factorySlug: activeFactory?.slug || selectedFabric.factory?.slug || "",
      factoryName: activeFactory?.name || selectedFabric.factory?.name || "Published supplier",
      garment: selectedGarment,
    };
    setCartItems((items) => items.some((existing) => existing.id === item.id) ? items : [...items, item]);
    setNotice(`${selectedFabric.name} as ${selectedGarment} added to your sourcing cart.`);
  }

  function setPage(next) {
    setNotice("");
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function loadMoreFactories() {
    if (factoriesLoadingMore || factories.length >= factoryTotal) return;
    setFactoriesLoadingMore(true);
    try {
      const nextPage = (factoryPage?.page || 1) + 1 + Math.floor(additionalFactories.length / 48);
      const result = await api(`/api/factories?${new URLSearchParams({ page: nextPage, page_size: 48 })}`, { errors: FACTORY_ERRORS });
      setAdditionalFactories((items) => [...items, ...(result.items || [])]);
    } catch {
      setNotice("More suppliers could not be loaded. Try again.");
    } finally {
      setFactoriesLoadingMore(false);
    }
  }

  async function loadMoreFabrics() {
    if (!activeFactory?.slug || fabricsLoadingMore || shownFabrics.length >= fabricTotal) return;
    setFabricsLoadingMore(true);
    try {
      const nextPage = (fabricsResource.data?.page || 1) + 1;
      const params = new URLSearchParams({ page: nextPage, page_size: 48 });
      if (fabricQuery.trim()) params.set("q", fabricQuery.trim());
      if (fabricCategory) params.set("category", fabricCategory);
      if (fabricConstruction) params.set("construction", fabricConstruction);
      const result = await api(`/api/factories/${encodeURIComponent(activeFactory.slug)}/fabrics?${params}`, { errors: FACTORY_ERRORS });
      fabricsResource.setData({ ...fabricsResource.data, ...result, items: [...(fabricsResource.data?.items || []), ...(result.items || [])] });
    } catch (error) {
      setNotice(error.message || "More fabrics could not be loaded. Try again.");
    } finally {
      setFabricsLoadingMore(false);
    }
  }

  function openMarketplace() {
    setActiveHouseId("");
    setActiveFactoryId("");
    setSelectedFabric(null);
    setSelectedGarment("");
    setPage("factories");
  }

  function reviewCartItem(item) {
    setActiveFactoryId(item.factoryId);
    // The checkout re-checks the fabric with /api/fabrics/{id}; a 404 means it was unpublished since it was added.
    setSelectedFabric({
      id: item.fabricId, name: item.fabricName, reference: item.fabricReference,
      image: item.fabricImage || FALLBACK_IMAGE, garments: garmentOptions,
      factory: { id: item.factoryId, name: item.factoryName, slug: item.factorySlug },
    });
    setSelectedGarment(item.garment);
    setPage("checkout");
  }

  return (
    <div className="bh-app">
      <header className="bh-topbar">
        <div className="bh-topbar-inner">
          <button type="button" className="bh-brand-button" onClick={() => setPage("directory")} aria-label="TexTech buying house directory"><BrandMark /></button>
          <nav className="bh-nav" aria-label="Buying house demo navigation">
            <button type="button" className={view === "directory" || view === "house" ? "active" : ""} onClick={() => setPage("directory")}>{isBuyingHouseAccount ? "Platform showcase" : "Buying houses"}</button>
            <button type="button" className={view === "factories" || view === "factory" ? "active" : ""} onClick={() => isBuyingHouseAccount ? openMarketplace() : selectedHouse ? startFactoryView(selectedHouse) : setPage("directory")}>{isBuyingHouseAccount ? "TexTech marketplace" : "Fabric & factories"}</button>
            {isBuyingHouseAccount && <button type="button" className={view === "cart" ? "active" : ""} onClick={() => setPage("cart")}><ShoppingBag size={14} /> Cart{cartItems.length ? ` (${cartItems.length})` : ""}</button>}
          </nav>
          <div className="bh-topbar-actions">
            {selectedHouse && !isBuyingHouseAccount && <span className="bh-selected-pill"><Check size={13} /> {selectedHouse.short}</span>}
            {user && <span className="bh-account-pill">{user.account_type === "buying_house" ? "BUYING HOUSE" : "BUYER"} · {user.organization}</span>}
            <button className="bh-exit" type="button" onClick={onExit}>{user ? "Log out" : "Exit demo"} <X size={15} /></button>
          </div>
        </div>
      </header>

      <main>
        {view === "directory" && (
          <>
            {isBuyingHouseAccount ? (
              <section className="bh-hero bh-account-hero">
                <div className="bh-hero-copy">
                  <span className="bh-kicker"><span /> YOUR BUYING HOUSE WORKSPACE</span>
                  <h1>{user.organization}<br /><em>your sourcing desk, your next move.</em></h1>
                  <p>Browse published suppliers, preview fabrics, and prepare a local sourcing shortlist for your team.</p>
                  <div className="bh-hero-actions">
                    <button type="button" className="bh-button bh-button-dark" onClick={openMarketplace}>Browse published suppliers <ArrowRight size={16} /></button>
                    <span className="bh-demo-note"><Sparkles size={14} /> Buying-house partner links are not available yet</span>
                  </div>
                  <div className="bh-hero-stats">
                    <div><strong>{factoryTotal}</strong><span>Published suppliers</span></div>
                    <div><strong>Published</strong><span>Supplier catalogues</span></div>
                    <div><strong>One workspace</strong><span>From fabric to brief</span></div>
                  </div>
                </div>
                <div className="bh-hero-gallery" aria-label="Textile and apparel sourcing preview">
                  <div className="bh-gallery-note"><span className="bh-gallery-dot" /> YOUR NETWORK IN MOTION <span>01 / 05</span></div>
                  <div className="bh-gallery-track">
                    {[...textileSlides, ...textileSlides].map(([src, title, type], index) => (
                      <article className={`bh-gallery-card bh-gallery-card-${index % textileSlides.length + 1}`} key={`${src}-${index}`}>
                        <img src={`${PHOTO}${src}?auto=format&fit=crop&w=700&q=80`} alt={title} onError={applyImageFallback} />
                        <div><span>{type}</span><strong>{title}</strong></div>
                      </article>
                    ))}
                  </div>
                  <div className="bh-gallery-footer"><span>FIBRE / FABRIC / FINISHED GOODS</span><span>PUBLISHED SUPPLIERS <ArrowRight size={13} /></span></div>
                </div>
                <div className="bh-hero-bottomline">A stronger marketplace starts here. <span>Explore published suppliers and fabric catalogues.</span></div>
              </section>
            ) : (
            <section className="bh-hero">
              <div className="bh-hero-copy">
                <span className="bh-kicker"><span /> BANGLADESH SOURCING, WITH A HUMAN TOUCH</span>
                <h1>The right partner<br /><em>changes everything.</em></h1>
                <p>Meet the buying houses turning your product brief into a production-ready plan—with local insight, clear communication, and a network built around your standards.</p>
                <div className="bh-hero-actions">
                  <a className="bh-button bh-button-dark" href="#buying-houses">Find your sourcing partner <ArrowRight size={16} /></a>
                  <span className="bh-demo-note"><Sparkles size={14} /> Five fictional demo profiles</span>
                </div>
                <div className="bh-hero-stats">
                  <div><strong>01—05</strong><span>Curated demo partners</span></div>
                  <div><strong>One brief</strong><span>From concept to shipment</span></div>
                  <div><strong>Built around you</strong><span>Shortlist, compare, connect</span></div>
                </div>
              </div>
              <div className="bh-hero-gallery" aria-label="Textile and apparel sourcing preview">
                <div className="bh-gallery-note"><span className="bh-gallery-dot" /> MATERIALS IN MOTION <span>01 / 05</span></div>
                <div className="bh-gallery-track">
                  {[...textileSlides, ...textileSlides].map(([src, title, type], index) => (
                    <article className={`bh-gallery-card bh-gallery-card-${index % textileSlides.length + 1}`} key={`${src}-${index}`}>
                      <img src={`${PHOTO}${src}?auto=format&fit=crop&w=700&q=80`} alt={title} onError={applyImageFallback} />
                      <div><span>{type}</span><strong>{title}</strong></div>
                    </article>
                  ))}
                </div>
                <div className="bh-gallery-footer"><span>FIBRE → FABRIC → FINISHED GOODS</span><span>DRAG YOUR BRIEF FORWARD <ArrowRight size={13} /></span></div>
              </div>
              <div className="bh-hero-bottomline">Good sourcing is built on trust. <span>Start with the people behind the process.</span></div>
            </section>

            )}

            <section className="bh-house-section" id="buying-houses">
              <div className="bh-section-heading">
                <div><span className="bh-kicker">{isBuyingHouseAccount ? "THE TEXTECH NETWORK" : "A BETTER WAY TO SOURCE"}</span><h2>{isBuyingHouseAccount ? <>Meet the <em>other houses.</em></> : <>Find your <em>buying house.</em></>}</h2><p>{isBuyingHouseAccount ? "Explore other buying-house portfolios and the factories in their networks. These profiles are here to showcase the platform." : "Compare capabilities, meet the team, then save the partner you want to evaluate your brief."}</p></div>
                <label className="bh-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name or specialty" aria-label="Search buying houses" /><span>⌕</span></label>
              </div>

              {notice && <div className="bh-notice" role="status" aria-live="polite"><BadgeCheck size={19} /><span>{notice}</span><button type="button" onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}

              {directoryLoading && <div className="bh-empty" role="status">Loading buying houses from the TexTech backend…</div>}
              {directoryError && <div className="bh-empty bh-directory-error" role="alert">{directoryError}</div>}
              {!isBuyingHouseAccount && !directoryLoading && !directoryError && selectedHouse && <div className="bh-current-selection"><div className="bh-selection-icon"><Check size={17} /></div><div><span>YOUR CURRENT SHORTLIST</span><strong>{selectedHouse.name}</strong><small>Saved locally for this demo. Your buyer account can later share this selection with the admin and buying house.</small></div><button type="button" onClick={() => showProfile(selectedHouse)}>View selected partner <ArrowRight size={15} /></button></div>}

              {!directoryLoading && !directoryError && <div className="bh-house-grid">
                {shownHouses.map((house, index) => {
                  const selected = house.id === selectedHouseId;
                  return (
                    <article className={`bh-house-card${selected ? " is-selected" : ""}`} key={house.id}>
                      <button type="button" className="bh-card-art-wrap bh-card-art-button" onClick={() => showProfile(house)} aria-label={`Open ${house.name} portfolio`}><HouseArtwork house={house} compact /><span className="bh-card-number">0{index + 1}</span>{selected && <span className="bh-card-selected"><Check size={13} /> SELECTED</span>}</button>
                      <div className="bh-card-body">
                        <div className="bh-card-topline"><span>{house.specialty}</span><span className="bh-rank"><Star size={12} /> {house.rank}</span></div>
                        <h3><button type="button" className="bh-house-name" onClick={() => showProfile(house)}>{house.name}</button></h3>
                        <p className="bh-card-tagline">{house.tagline}</p>
                        <div className="bh-card-meta"><span><MapPin size={14} /> {house.location}</span><span><Users size={14} /> {house.buyers} buyer teams</span></div>
                        <div className="bh-card-bottom"><button type="button" className="bh-text-button" onClick={() => showProfile(house)}>{isBuyingHouseAccount ? "View showcase" : "Explore portfolio"} <ArrowUpRight size={15} /></button>{!isBuyingHouseAccount && <button type="button" className={`bh-select-button${selected ? " selected" : ""}`} onClick={() => selectHouse(house)}>{selected ? <><Check size={15} /> Selected</> : <>Select partner <ArrowRight size={15} /></>}</button>}</div>
                      </div>
                    </article>
                  );
                })}
              </div>}
              {!directoryLoading && !directoryError && shownHouses.length === 0 && <div className="bh-empty">No buying houses match “{query}”. Try a different search.</div>}
              <p className="bh-disclaimer">Demo content: company names, profiles, rankings, contacts, service records, and metrics on this page are fictional examples for layout and workflow review.</p>
            </section>
          </>
        )}

        {view === "house" && activeHouse && (
          <section className="bh-profile-page">
            <button type="button" className="bh-back-button" onClick={() => setPage("directory")}><ArrowLeft size={15} /> All buying houses</button>
            <div className="bh-profile-hero">
              <HouseArtwork house={activeHouse} />
              <div className="bh-profile-copy"><span className="bh-kicker">BUYING HOUSE · DEMO PORTFOLIO</span><p className="bh-profile-location"><MapPin size={15} /> {activeHouse.location} <span>·</span> Established {activeHouse.established}</p><h1>{activeHouse.name}</h1><p className="bh-profile-tagline">“{activeHouse.tagline}”</p><div className="bh-profile-cta">{!isBuyingHouseAccount ? <><button type="button" className={`bh-button ${activeHouse.id === selectedHouseId ? "bh-button-selected" : "bh-button-dark"}`} onClick={() => selectHouse(activeHouse)}>{activeHouse.id === selectedHouseId ? <><Check size={16} /> Selected for evaluation</> : <>Select this partner <ArrowRight size={16} /></>}</button><button type="button" className="bh-button bh-button-outline" onClick={() => startFactoryView(activeHouse)}>Browse published suppliers <ArrowUpRight size={16} /></button></> : isOwnHouseProfile ? <button type="button" className="bh-button bh-button-dark" onClick={openMarketplace}>Browse published suppliers <ArrowRight size={16} /></button> : <span className="bh-showcase-label">PLATFORM SHOWCASE - READ ONLY</span>}</div><span className="bh-profile-disclaimer">Fictional sample profile for product demonstration</span></div>
            </div>
            <div className="bh-profile-score-row"><div><span>COUNTRYWIDE NETWORK</span><strong>{activeHouse.rank}</strong><small>Sample positioning · demo only</small></div><div><span>BUYER TEAMS SERVED</span><strong>{activeHouse.buyers}<i>+</i></strong><small>Good partnerships travel far.</small></div><div><span>ANNUAL SOURCED VALUE</span><strong>{activeHouse.volume}</strong><small>Illustrative sourcing record</small></div><div><span>MERCHANDISING TEAM</span><strong>{activeHouse.people}</strong><small>People behind every milestone</small></div></div>

            <div className="bh-profile-layout">
              <div className="bh-profile-main">
                <section className="bh-paper-block"><span className="bh-kicker">THE STORY SO FAR</span><h2>Built around good work.</h2><p>{activeHouse.history}</p><div className="bh-story-tags">{activeHouse.services.map((service) => <span key={service}>{service}</span>)}</div></section>
                <section className="bh-paper-block bh-team-block"><div className="bh-block-title"><div><span className="bh-kicker">THE PEOPLE</span><h2>Your points of contact.</h2></div><Users size={21} /></div><div className="bh-team-grid"><div><span>COMPANY HEAD</span><strong>{activeHouse.head}</strong><small>Leadership · buyer partnership</small></div><div><span>GENERAL MANAGER</span><strong>{activeHouse.gm}</strong><small>Commercial & operations</small></div><div><span>ASSISTANT GENERAL MANAGER</span><strong>{activeHouse.agm}</strong><small>Merchandising coordination</small></div></div></section>
                <section className="bh-paper-block"><div className="bh-block-title"><div><span className="bh-kicker">WHERE WE WORK</span><h2>Close to the making.</h2></div><Globe2 size={21} /></div><div className="bh-branch-list">{activeHouse.branches.map((branch, index) => <div key={branch}><span className="bh-branch-pin">0{index + 1}</span><span>{branch}</span><ArrowUpRight size={14} /></div>)}</div></section>
              </div>
              <aside className="bh-contact-card"><span className="bh-kicker">LET’S GET TO KNOW YOUR BRIEF</span><h3>Start a conversation.</h3><p>Share your product direction and the team will map the next steps with you.</p><div className="bh-contact-line"><span>EMAIL</span><strong>{activeHouse.contact}</strong></div><div className="bh-contact-line"><span>OFFICE</span><strong>{activeHouse.phone}</strong></div><div className="bh-hotline"><span>BUYER HOTLINE</span><strong>{activeHouse.hotline}</strong><small>Weekdays · 9:00–18:00 BST</small></div>{!isBuyingHouseAccount ? <button type="button" className="bh-button bh-button-dark" onClick={() => { selectHouse(activeHouse); startFactoryView(activeHouse); }}>Shortlist & browse suppliers <ArrowRight size={15} /></button> : isOwnHouseProfile ? <button type="button" className="bh-button bh-button-dark" onClick={openMarketplace}>Browse published suppliers <ArrowRight size={15} /></button> : <div className="bh-showcase-label">THIS PROFILE IS FOR SHOWCASE ONLY</div>}<p className="bh-contact-demo">Demo contacts are fictional and do not send messages.</p></aside>
            </div>
            {isBuyingHouseAccount && !isOwnHouseProfile && <section className="bh-house-section bh-showcase-factories"><div className="bh-section-heading"><div><span className="bh-kicker">TEXTECH MARKETPLACE</span><h2>Published suppliers are browsed <em>separately.</em></h2><p>There is no factory-to-buying-house assignment in the public API yet. Open the marketplace to browse all published suppliers.</p><button type="button" className="bh-button bh-button-dark" onClick={openMarketplace}>Open TexTech marketplace <ArrowRight size={15} /></button></div></div></section>}
            <p className="bh-disclaimer">All business records, company details, and contact information above are fictional demonstration content.</p>
          </section>
        )}

        {view === "factory-profile" && factoryProfileResource.loading && <div className="bh-empty" role="status">Loading supplier profile...</div>}
        {view === "factory-profile" && factoryProfileResource.error && <div className="bh-empty bh-directory-error" role="alert">{factoryProfileResource.error}</div>}

        {view === "factory-profile" && factoryProfile && (
          <section className="bh-factory-profile-page">
            <button type="button" className="bh-back-button" onClick={() => setPage("factories")}><ArrowLeft size={15} /> TexTech marketplace</button>
            <div className="bh-factory-profile-hero">
              <div className="bh-factory-profile-image"><img src={factoryProfile.images?.[0] || FALLBACK_IMAGE} alt={`${factoryProfile.name} supplier`} onError={applyImageFallback} /><span>PUBLISHED SUPPLIER</span></div>
              <div className="bh-factory-profile-copy">
                {factoryProfile.short_description && <span className="bh-kicker">{factoryProfile.short_description}</span>}
                {(factoryProfile.city || factoryProfile.country) && <p className="bh-profile-location"><MapPin size={15} /> {[factoryProfile.city, factoryProfile.country].filter(Boolean).join(", ")}</p>}
                <h1>{factoryProfile.name}</h1>
                {factoryProfile.specialties?.length > 0 && <p className="bh-factory-focus">{factoryProfile.specialties.join(" · ")}</p>}
                {factoryProfile.product_categories?.length > 0 && <p className="bh-factory-focus">Products: {factoryProfile.product_categories.join(" · ")}</p>}
                {factoryProfile.introduction && <p className="bh-factory-profile-intro">{factoryProfile.introduction}</p>}
                <div className="bh-profile-cta"><button type="button" className="bh-button bh-button-dark" onClick={() => setPage("factories")}>Browse published fabrics <ArrowRight size={16} /></button></div>
              </div>
            </div>
            {(factoryProfile.capacity || factoryProfile.fabric_categories?.length > 0) && <div className="bh-profile-score-row bh-factory-stats">
              {factoryProfile.capacity && <div><span>CAPACITY</span><strong>{factoryProfile.capacity}</strong><small>Supplier-provided</small></div>}
              {factoryProfile.fabric_categories?.length > 0 && <div><span>FABRIC CATEGORIES</span><strong>{factoryProfile.fabric_categories.length}</strong><small>{factoryProfile.fabric_categories.join(", ")}</small></div>}
            </div>}
            <div className="bh-factory-profile-layout">
              <div className="bh-profile-main">
                {(factoryProfile.introduction || factoryProfile.short_description) && <section className="bh-paper-block"><span className="bh-kicker">SUPPLIER INTRODUCTION</span><h2>About this supplier.</h2><p>{factoryProfile.introduction || factoryProfile.short_description}</p></section>}
                {factoryProfile.capabilities && <section className="bh-paper-block"><div className="bh-block-title"><div><span className="bh-kicker">CAPABILITIES</span><h2>Production strengths.</h2></div><ShieldCheck size={21} /></div><p>{factoryProfile.capabilities}</p></section>}
                {factoryProfile.fabric_categories?.length > 0 && <section className="bh-paper-block"><span className="bh-kicker">FABRIC CATEGORIES</span><h2>Published materials.</h2><div className="bh-factory-material-tags">{factoryProfile.fabric_categories.map((item) => <span key={item}>{item}</span>)}</div></section>}
                {factoryProfile.certifications?.length > 0 && <section className="bh-paper-block"><div className="bh-block-title"><div><span className="bh-kicker">CERTIFICATIONS</span><h2>Supplier-provided records.</h2></div><ShieldCheck size={21} /></div><div className="bh-story-tags">{factoryProfile.certifications.map((item) => <span key={item}>{item}</span>)}</div></section>}
                {factoryProfile.address && <section className="bh-paper-block"><div className="bh-block-title"><div><span className="bh-kicker">ADDRESS</span><h2>Supplier location.</h2></div><Globe2 size={21} /></div><p>{factoryProfile.address}</p></section>}
              </div>
              <aside className="bh-contact-card"><span className="bh-kicker">SUPPLIER CONTACT</span><h3>Discuss your sourcing brief.</h3><p>Contact details are published by the supplier.</p>{factoryProfile.public_email && <div className="bh-contact-line"><span>EMAIL</span><strong>{factoryProfile.public_email}</strong></div>}{factoryProfile.public_phone && <div className="bh-contact-line"><span>PHONE</span><strong>{factoryProfile.public_phone}</strong></div>}{factoryProfile.contact_preferences && <div className="bh-contact-line"><span>PREFERENCES</span><strong>{factoryProfile.contact_preferences}</strong></div>}{factoryProfile.commercial_terms && <div className="bh-contact-line"><span>COMMERCIAL TERMS</span><strong>{factoryProfile.commercial_terms}</strong></div>}<p className="bh-contact-demo">Supplier details and certifications are supplier-provided.</p></aside>
            </div>
            <p className="bh-disclaimer">No buying-house partner assignment is available for published suppliers yet.</p>
          </section>
        )}

        {(view === "factories" || view === "factory") && (
          <section className="bh-catalog-page">
            <button type="button" className="bh-back-button" onClick={() => activeHouse ? setPage("house") : setPage("directory")}><ArrowLeft size={15} /> {activeHouse?.name || "Buying-house directory"}</button>
            <div className="bh-catalog-heading"><div><span className="bh-kicker">TEXTECH MARKETPLACE</span><h1>Published suppliers,<br /><em>real materials.</em></h1><p>Browse published factory profiles and their published fabrics. There is no factory-to-buying-house assignment in the public API yet.</p></div><div className="bh-catalog-note"><Sparkles size={17} /><span>Supplier data.<strong>Garment shapes are visual previews.</strong></span></div></div>

            <div className="bh-discovery-row"><label><span className="bh-filter-label">SEARCH PUBLISHED FABRICS</span><input type="search" value={fabricQuery} onChange={(event) => { setFabricQuery(event.target.value); setSelectedFabric(null); setSelectedGarment(""); }} placeholder="Name, reference, or composition" /></label><label><span className="bh-filter-label">CATEGORY</span><select value={fabricCategory} onChange={(event) => { setFabricCategory(event.target.value); setSelectedFabric(null); setSelectedGarment(""); }}><option value="">All categories</option>{fabricCategoryOptions.map((category) => <option key={category} value={category}>{category}</option>)}</select></label><label><span className="bh-filter-label">CONSTRUCTION</span><select value={fabricConstruction} onChange={(event) => { setFabricConstruction(event.target.value); setSelectedFabric(null); setSelectedGarment(""); }}><option value="">All constructions</option>{CONSTRUCTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label></div>

            <div className="bh-catalog-content">
              <div className="bh-factory-column"><div className="bh-column-heading"><div><span className="bh-kicker">PUBLISHED FACTORIES</span><h2>Supplier directory <span>{factoryTotal.toString().padStart(2, "0")}</span></h2></div><span className="bh-weather-summary">{factoryResource.loading ? "Loading" : `${factories.length} of ${factoryTotal}`}</span></div>
                {notice && <div className="bh-empty" role="status">{notice}</div>}
                {factoryResource.loading && <div className="bh-empty" role="status">Loading published factories...</div>}
                {factoryResource.error && <div className="bh-empty bh-directory-error" role="alert">{factoryResource.error}</div>}
                {!factoryResource.loading && !factoryResource.error && factories.length === 0 && <div className="bh-empty">No published factories yet.</div>}
                {shownFactories.map((factory) => <button type="button" className={`bh-factory-row${activeFactoryId === factory.id ? " active" : ""}`} key={factory.id} onClick={() => openFactory(factory)}><img src={factory.images?.[0] || FALLBACK_IMAGE} alt="" loading="lazy" onError={applyImageFallback} /><span className="bh-factory-row-copy"><strong>{factory.name}</strong>{(factory.city || factory.country || factory.short_description || factory.specialties?.length > 0) && <small>{(factory.city || factory.country) && <><MapPin size={12} /> {[factory.city, factory.country].filter(Boolean).join(", ")} </>}{factory.short_description ? `· ${factory.short_description}` : (factory.specialties || []).join(", ")}</small>}{factory.fabric_categories?.length > 0 && <span className="bh-factory-badges">{factory.fabric_categories.slice(0, 3).map((item) => <i key={item}>{item}</i>)}</span>}</span><ArrowUpRight size={15} /></button>)}
                {factories.length < factoryTotal && <button type="button" className="bh-view-all" onClick={loadMoreFactories} disabled={factoriesLoadingMore}>{factoriesLoadingMore ? "Loading suppliers..." : "Load more suppliers"}</button>}
                <div className="bh-factory-help"><ShieldCheck size={17} /><span>Public supplier profiles.<strong>Factory links to buying houses are not available yet.</strong></span></div>
              </div>

              <div className="bh-materials-column"><div className="bh-column-heading"><div><span className="bh-kicker">{activeFactory ? activeFactory.name.toUpperCase() : "SELECT A PUBLISHED FACTORY"}</span><h2>Published fabrics <span>{shownFabrics.length.toString().padStart(2, "0")}</span></h2></div><span className="bh-weather-summary">{fabricsResource.loading ? "Loading" : `${fabricTotal} published`}</span></div>
                {!activeFactory && <div className="bh-empty bh-empty-material">Choose a factory to view its published fabrics.</div>}
                {fabricsResource.error && <div className="bh-empty" role="alert">{fabricsResource.error}</div>}
                {fabricsResource.loading && <div className="bh-empty" role="status">Loading published fabrics...</div>}
                {!fabricsResource.loading && !fabricsResource.error && activeFactory && shownFabrics.length === 0 && <div className="bh-empty bh-empty-material">No published fabrics match these filters.</div>}
                {shownFabrics.length > 0 && <div className="bh-fabric-grid">{shownFabrics.map((fabric, index) => <button type="button" className={`bh-fabric-card${selectedFabric?.id === fabric.id ? " active" : ""}`} key={fabric.id} onClick={() => { setSelectedFabric({ ...fabric, image: fabric.images?.[0] || FALLBACK_IMAGE, garments: garmentOptions }); setSelectedGarment(""); }}><div className={`bh-fabric-image bh-fabric-tint-${index % 4}`}><img src={fabric.image} alt={`${fabric.name} material`} loading="lazy" onError={applyImageFallback} /><span>{fabric.reference || "PUBLISHED FABRIC"}</span></div><div className="bh-fabric-copy"><div><strong>{fabric.name}</strong><small>{[fabric.construction, fabric.category].filter(Boolean).join(" · ")}</small><small>{formatPrice(fabric.commercial?.price) || "Price not provided"}</small></div><ArrowUpRight size={15} /></div></button>)}</div>}
                {activeFactory && shownFabrics.length < fabricTotal && <button type="button" className="bh-view-all" onClick={loadMoreFabrics} disabled={fabricsLoadingMore}>{fabricsLoadingMore ? "Loading fabrics..." : "Load more fabrics"}</button>}
                {selectedFabric && <div className="bh-garment-picker">
                  <div className="bh-garment-title"><div><span className="bh-kicker">VISUAL PREVIEW · CHOOSE A GARMENT</span><h3>{fabricDetails?.name || selectedFabric.name}<span> as a...</span></h3></div><button type="button" onClick={() => { setSelectedFabric(null); setSelectedGarment(""); }} aria-label="Close garment selection"><X size={16} /></button></div>
                  {selectedFabricResource.loading && <small>Loading the latest fabric details...</small>}
                  {selectedFabricResource.error && <div className="bh-empty" role="alert">{selectedFabricResource.error}</div>}
                  <div className="bh-garment-options">{garmentOptions.map((garment) => <button type="button" key={garment} onClick={() => setSelectedGarment(garment)} className={selectedGarment === garment ? "active" : ""}><span className="bh-garment-thumb"><GarmentCutout garment={garment} fabric={{ ...selectedFabric, ...fabricDetails, image: fabricDetails?.images?.[0] || selectedFabric.image }} mini /></span><span>{garment}</span>{selectedGarment === garment && <Check size={13} />}</button>)}</div>
                  {selectedGarment && <div className="bh-selected-product">
                    <div className="bh-cutout-stage"><GarmentCutout garment={selectedGarment} fabric={{ ...selectedFabric, ...fabricDetails, image: fabricDetails?.images?.[0] || selectedFabric.image }} /></div>
                    <div className="bh-selected-product-copy"><span className="bh-cutout-label"><Check size={14} /> FABRIC-ON-GARMENT PREVIEW</span><strong>{fabricDetails?.name || selectedFabric.name} <i>as</i> {selectedGarment}</strong>{fabricDetails?.reference && <small>Reference: {fabricDetails.reference}</small>}{fabricDetails?.short_description && <small>{fabricDetails.short_description}</small>}{fabricDetails?.composition && <small>{fabricDetails.composition}</small>}{formatGsm(fabricDetails?.gsm) && <small>{formatGsm(fabricDetails.gsm)}</small>}{formatWidth(fabricDetails?.width_cm) && <small>{formatWidth(fabricDetails.width_cm)}</small>}{fabricDetails?.finish && <small>Finish: {fabricDetails.finish}</small>}{fabricDetails?.colors?.length > 0 && <small>Colors: {fabricDetails.colors.join(", ")}</small>}{fabricDetails?.specifications?.map((item) => <small key={item.label}>{item.label}: {item.value}</small>)}{formatPrice(fabricDetails?.commercial?.price) && <small>{formatPrice(fabricDetails.commercial.price)}</small>}{formatMinimumOrder(fabricDetails?.commercial?.minimum_order) && <small>Minimum order: {formatMinimumOrder(fabricDetails.commercial.minimum_order)}</small>}{fabricDetails?.commercial?.lead_time_days != null && <small>Lead time: {fabricDetails.commercial.lead_time_days} days</small>}{typeof fabricDetails?.commercial?.samples_available === "boolean" && <small>Samples available: {fabricDetails.commercial.samples_available ? "Yes" : "No"}</small>}<small>Garment choices are preview silhouettes only; they are not supplier specifications.</small><button type="button" className="bh-payment-link" onClick={openPayment}>View payment route options <ArrowRight size={14} /></button>{isBuyingHouseAccount && <button type="button" className="bh-button bh-button-dark bh-cart-add" onClick={addToCart}><ShoppingBag size={15} /> Add to sourcing cart</button>}</div>
                  </div>}
                </div>}
              </div>
            </div>
            <div className="bh-payments-strip"><div className="bh-pay-icon"><CircleDollarSign size={21} /></div><div><strong>Clear terms from first sample to factory order.</strong><span>Payment routes remain a local preview. No quotation, order, or payment is submitted here.</span></div><span className="bh-pay-tags"><i>USD</i><i>EUR</i><i>GBP</i><i>BDT</i></span></div>
            <p className="bh-disclaimer">No transaction is made or scheduled by this prototype.</p>
          </section>
        )}

        {view === "cart" && isBuyingHouseAccount && (
          <section className="bh-checkout-page bh-cart-page">
            <button type="button" className="bh-back-button" onClick={openMarketplace}><ArrowLeft size={15} /> TexTech marketplace</button>
            <div className="bh-checkout-heading"><span className="bh-kicker">YOUR SOURCING SHORTLIST</span><h1>Material directions,<br /><em>ready to review.</em></h1><p>Keep the fabric and garment silhouettes you want to discuss with published suppliers.</p></div>
            {cartItems.length ? <div className="bh-cart-list">{cartItems.map((item) => <article className="bh-cart-item" key={item.id}><div className="bh-cart-cutout"><GarmentCutout garment={item.garment} fabric={{ name: item.fabricName, image: item.fabricImage || FALLBACK_IMAGE }} mini /></div><div className="bh-cart-item-copy"><span className="bh-kicker">{item.factoryName}</span><h2>{item.fabricName} as {item.garment}</h2><p>{item.fabricReference || item.factorySlug}</p></div><button type="button" className="bh-button bh-button-outline" onClick={() => reviewCartItem(item)}>Review payment route <ArrowRight size={14} /></button><button type="button" className="bh-cart-remove" onClick={() => setCartItems((items) => items.filter((cartItem) => cartItem.id !== item.id))}>Remove</button></article>)}</div> : <div className="bh-empty bh-cart-empty"><ShoppingBag size={22} /><strong>Your sourcing cart is ready.</strong><span>Choose a fabric, select a garment silhouette, then add that direction here.</span><button type="button" className="bh-button bh-button-dark" onClick={openMarketplace}>Browse published fabrics <ArrowRight size={15} /></button></div>}
            <p className="bh-disclaimer">Demo cart only. Payment provider connection is not enabled; no orders or payments are submitted.</p>
          </section>
        )}

        {view === "checkout" && selectedFabric && selectedGarment && (
          <section className="bh-checkout-page"><button type="button" className="bh-back-button" onClick={() => openMarketplace()}><ArrowLeft size={15} /> Back to marketplace</button><div className="bh-checkout-heading"><span className="bh-kicker">PAYMENT ROUTE PREVIEW · DEMO ONLY</span><h1>Payment paths,<br /><em>made clear.</em></h1><p>Preview possible payment routes separately from the product silhouette. This page does not create an order or payment.</p></div><div className="bh-checkout-grid"><div className="bh-order-summary"><span className="bh-kicker">SELECTED PRODUCT DIRECTION</span><h2>{selectedGarment}</h2><p>{fabricDetails?.name || selectedFabric.name} · {activeFactory?.name || fabricDetails?.factory?.name || selectedFabric.factory?.name || "Published supplier"}</p>{selectedFabricResource.loading && <small>Checking the latest fabric details...</small>}{selectedFabricResource.error && <div className="bh-empty" role="alert">{selectedFabricResource.error}</div>}<div className="bh-order-sketch"><GarmentCutout garment={selectedGarment} fabric={{ ...selectedFabric, ...fabricDetails, image: fabricDetails?.images?.[0] || selectedFabric.image || FALLBACK_IMAGE }} /><small>VISUAL PRODUCT DIRECTION</small></div><div className="bh-order-line"><span>Selected buying house</span><strong>{activeHouse?.name || "TexTech marketplace"}</strong></div><div className="bh-order-line"><span>Published list price</span><strong>{formatPrice(fabricDetails?.commercial?.price) || "Not provided"}</strong></div><div className="bh-order-line"><span>Minimum order</span><strong>{formatMinimumOrder(fabricDetails?.commercial?.minimum_order) || "Not provided"}</strong></div><div className="bh-demo-price"><span>Payment preview currency</span><strong>{currency} <i>—</i></strong><small>Final pricing and payment terms require supplier quotation.</small></div></div><div className="bh-payment-panel"><span className="bh-kicker">PREFERRED PAYMENT ROUTE</span><h2>Choose a hand-off.</h2><label className="bh-checkout-select"><span>Display currency</span><select value={currency} onChange={(event) => setCurrency(event.target.value)}>{["USD", "EUR", "GBP", "BDT"].map((item) => <option key={item}>{item}</option>)}</select></label><div className="bh-payment-options"><button type="button" className={paymentMethod === "International card" ? "active" : ""} onClick={() => setPaymentMethod("International card")}><CircleDollarSign size={19} /><span><strong>International card</strong><small>Visa · Mastercard · provider hand-off</small></span>{paymentMethod === "International card" && <Check size={15} />}</button><button type="button" className={paymentMethod === "Bank transfer" ? "active" : ""} onClick={() => setPaymentMethod("Bank transfer")}><Banknote size={19} /><span><strong>Bank transfer</strong><small>Invoice and bank instructions</small></span>{paymentMethod === "Bank transfer" && <Check size={15} />}</button></div><div className="bh-payment-pending"><ShieldCheck size={17} /><span>Payment integration is not connected. No card or bank details are collected here.</span></div><button type="button" className="bh-button bh-button-dark bh-payment-disabled" disabled>Gateway provider connection pending <ArrowRight size={16} /></button><button type="button" className="bh-button bh-button-outline" onClick={openMarketplace}>Continue browsing</button><p className="bh-demo-disclaimer">Payment route is a local preview only. No order is created or submitted.</p></div></div><p className="bh-disclaimer">No transaction is made or scheduled by this prototype.</p></section>
        )}
      </main>

      <footer className="bh-footer"><BrandMark /><span>People, materials, and better connections.</span><span>DEMO DIRECTORY · SAMPLE COMPANY RECORDS</span><button type="button" onClick={onExit}>{user ? "Log out" : "Return to sign in"} <ArrowRight size={14} /></button></footer>
    </div>
  );
}

export default BuyingHouseExperience;