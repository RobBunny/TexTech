import { useEffect, useId, useMemo, useState } from "react";
import {
  ArrowLeft, ArrowRight, ArrowUpRight, BadgeCheck, Banknote,
  Check, ChevronDown, CircleDollarSign, Globe2, MapPin, Search, ShoppingBag,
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



const fabrics = [
  { name: "Wool blend", tone: "#9a8064", type: "Warm layers", seasons: ["Winter"], popularity: "Best seller", garments: ["Sweater", "Coat", "Suit", "Hoodie"], image: "https://www.fabrichouse.com/media/91/f8/ff/1744042649/F000033588_IMG1.JPG.JPG" },
  { name: "Denim", tone: "#547590", type: "Twill & denim", seasons: ["Winter", "All season"], popularity: "Popular", garments: ["Pants", "Jacket", "Shirt", "Skirt"], image: "https://images.unsplash.com/photo-1631112230741-446762ee05ac?auto=format&fit=crop&w=900&q=85" },
  { name: "Gabardine", tone: "#b7a47e", type: "Woven", seasons: ["Winter", "Rainy", "All season"], popularity: "Best seller", garments: ["Trench coat", "Pants", "Suit", "Skirt"], image: "https://www.albertoferre.com/wp-content/uploads/2025/03/Sarga-Gabardina.png" },
  { name: "Faux leather", tone: "#393a36", type: "Outerwear", seasons: ["Winter", "Rainy"], popularity: "Popular", garments: ["Jacket", "Pants", "Skirt", "Vest"] , image: "https://fabricworld.com/cdn/shop/files/V166.jpg?v=1739925513" },
  { name: "Cotton jersey", tone: "#d2cbbb", type: "Knit", seasons: ["Summer", "All season"], popularity: "Best seller", garments: ["T-shirt", "Polo", "Dress", "Hoodie"], image: "https://prinfab.com/media/material_images/main_image/cotton_plain_unprinted.1571323132.jpg" },
  { name: "Linen blend", tone: "#c8b896", type: "Woven", seasons: ["Summer"], popularity: "Popular", garments: ["Shirt", "Pants", "Dress", "Blazer"], image: "https://www.sewingchanelstyle.com/uploads/6/1/3/4/61347429/sewing-chanel-linnen-fabric_orig.jpg" },
  { name: "French terry", tone: "#8c9690", type: "Knit", seasons: ["Winter", "All season"], popularity: "Popular", garments: ["Sweatshirt", "Jogger", "Hoodie", "Shorts"], image: "https://denfabrics.com.ua/cdn/shop/files/milkloop390_9c4c75b8-d2af-4a0d-a91f-bac11c00b989.jpg?v=1726247323&width=533" },
  { name: "Recycled nylon", tone: "#687968", type: "Outerwear", seasons: ["Rainy", "All season"], popularity: "Best seller", garments: ["Windbreaker", "Jacket", "Vest", "Pants"], image: "https://basik.fr/cdn/shop/files/PARAPACK_BLANC_4.png?v=1746876666&width=1445" }
];

const weathers = ["All seasons", "Winter", "Summer", "Rainy"];
const fabricTypes = ["All types", "Knit", "Woven", "Outerwear", "Twill & denim", "Warm layers"];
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
  const [factories, setFactories] = useState([]);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [directoryError, setDirectoryError] = useState("");
  const [selectedHouseId, setSelectedHouseId] = useState(() => localStorage.getItem(selectionStorageKey) || "");
  const [activeHouseId, setActiveHouseId] = useState("");
  const [activeFactoryId, setActiveFactoryId] = useState("");
  const [query, setQuery] = useState("");
  const [weather, setWeather] = useState("All seasons");
  const [fabricType, setFabricType] = useState("All types");
  const [discovery, setDiscovery] = useState("All fabrics");
  const [selectedFabric, setSelectedFabric] = useState(null);
  const [selectedGarment, setSelectedGarment] = useState("");
  const [cartItems, setCartItems] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState("International card");
  const [currency, setCurrency] = useState("USD");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      fetch(`${apiBase}/api/buying-houses`, { signal: controller.signal }),
      // Fictional sample factories only; real ones come from /api/factories later.
      fetch(`${apiBase}/api/demo/factories`, { signal: controller.signal }),
    ])
      .then(async ([houseResponse, factoryResponse]) => {
        if (!houseResponse.ok || !factoryResponse.ok) throw new Error("Company directories unavailable");
        const [houses, factoryProfiles] = await Promise.all([houseResponse.json(), factoryResponse.json()]);
        if (!Array.isArray(houses) || !Array.isArray(factoryProfiles)) throw new Error("Invalid company directory response");
        setBuyingHouses(houses);
        setFactories(factoryProfiles);
      })
      .catch((error) => {
        if (error.name !== "AbortError") setDirectoryError("Company profiles could not be loaded. Check that the backend is running, then refresh.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setDirectoryLoading(false);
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
    ? (matchedHouse || { ...buyingHouses[0], id: `account-${user.user_id}`, name: user.organization, short: user.organization, factories: factories.map((factory) => factory.id), is_sample_network: true })
    : null;
  const selectedHouse = buyingHouses.find((house) => house.id === selectedHouseId);
  const activeHouse = activeHouseId === accountHouse?.id ? accountHouse : buyingHouses.find((house) => house.id === activeHouseId);
  const isOwnHouseProfile = !isBuyingHouseAccount || activeHouse?.id === accountHouse?.id;
  const activeFactory = factories.find((factory) => factory.id === activeFactoryId);

  const shownHouses = useMemo(() => buyingHouses.filter((house) =>
    (!isBuyingHouseAccount || house.id !== accountHouse?.id) &&
    `${house.name} ${house.specialty} ${house.location}`.toLowerCase().includes(query.toLowerCase())
  ), [buyingHouses, query, isBuyingHouseAccount, accountHouse?.id]);
  const shownFactories = useMemo(() => {
    const partnerIds = activeHouse?.factories || factories.map((factory) => factory.id);
    return factories.filter((factory) => partnerIds.includes(factory.id));
  }, [activeHouse, factories]);
  const shownFabrics = useMemo(() => fabrics.filter((fabric) => {
    const matchesWeather = weather === "All seasons" || fabric.seasons.includes(weather);
    const matchesType = fabricType === "All types" || fabric.type === fabricType;
    const matchesDiscovery = discovery === "All fabrics" || fabric.popularity === discovery;
    const matchesFactory = !activeFactory || activeFactory.fabrics.includes(fabric.name);
    return matchesWeather && matchesType && matchesDiscovery && matchesFactory;
  }), [weather, fabricType, discovery, activeFactory]);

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
      id: `${activeFactoryId || "network"}-${selectedFabric.name}-${selectedGarment}`,
      fabric: selectedFabric,
      garment: selectedGarment,
      factoryId: activeFactoryId,
      factoryName: activeFactory?.name || "Partner factory network",
    };
    setCartItems((items) => items.some((existing) => existing.id === item.id) ? items : [...items, item]);
    setNotice(`${selectedFabric.name} as ${selectedGarment} added to your sourcing cart.`);
  }

  function reviewCartItem(item) {
    setSelectedFabric(item.fabric);
    setSelectedGarment(item.garment);
    setActiveFactoryId(item.factoryId);
    openPayment();
  }

  function setPage(next) {
    setNotice("");
    setView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="bh-app">
      <header className="bh-topbar">
        <div className="bh-topbar-inner">
          <button type="button" className="bh-brand-button" onClick={() => setPage("directory")} aria-label="TexTech buying house directory"><BrandMark /></button>
          <nav className="bh-nav" aria-label="Buying house demo navigation">
            <button type="button" className={view === "directory" || view === "house" ? "active" : ""} onClick={() => setPage("directory")}>{isBuyingHouseAccount ? "Platform showcase" : "Buying houses"}</button>
            <button type="button" className={view === "factories" || view === "factory" ? "active" : ""} onClick={() => isBuyingHouseAccount ? startFactoryView(accountHouse) : selectedHouse ? startFactoryView(selectedHouse) : setPage("directory")}>{isBuyingHouseAccount ? "Your factory network" : "Fabric & factories"}</button>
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
                  <h1>{user.organization}<br /><em>your network, your next move.</em></h1>
                  <p>Discover fabrics from your partner factories, build garment directions, and prepare a sourcing brief for your team.</p>
                  <div className="bh-hero-actions">
                    <button type="button" className="bh-button bh-button-dark" onClick={() => startFactoryView(accountHouse)}>Open your factory network <ArrowRight size={16} /></button>
                    <span className="bh-demo-note"><Sparkles size={14} /> {accountHouse?.is_sample_network ? "Demo network until your company profile is linked" : "Your registered partner network"}</span>
                  </div>
                  <div className="bh-hero-stats">
                    <div><strong>{accountHouse?.factories?.length || 0}</strong><span>{accountHouse?.is_sample_network ? "Demo factories" : "Partner factories"}</span></div>
                    <div><strong>Seasonal</strong><span>Fabric discovery</span></div>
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
                  <div className="bh-gallery-footer"><span>FIBRE / FABRIC / FINISHED GOODS</span><span>YOUR PARTNER FACTORIES <ArrowRight size={13} /></span></div>
                </div>
                <div className="bh-hero-bottomline">A stronger network starts here. <span>Explore your partner factories and material capabilities.</span></div>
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
              <div className="bh-profile-copy"><span className="bh-kicker">BUYING HOUSE · DEMO PORTFOLIO</span><p className="bh-profile-location"><MapPin size={15} /> {activeHouse.location} <span>·</span> Established {activeHouse.established}</p><h1>{activeHouse.name}</h1><p className="bh-profile-tagline">“{activeHouse.tagline}”</p><div className="bh-profile-cta">{!isBuyingHouseAccount ? <><button type="button" className={`bh-button ${activeHouse.id === selectedHouseId ? "bh-button-selected" : "bh-button-dark"}`} onClick={() => selectHouse(activeHouse)}>{activeHouse.id === selectedHouseId ? <><Check size={16} /> Selected for evaluation</> : <>Select this partner <ArrowRight size={16} /></>}</button><button type="button" className="bh-button bh-button-outline" onClick={() => startFactoryView(activeHouse)}>Explore partner factories <ArrowUpRight size={16} /></button></> : isOwnHouseProfile ? <button type="button" className="bh-button bh-button-dark" onClick={() => startFactoryView(accountHouse)}>Open your factory network <ArrowRight size={16} /></button> : <span className="bh-showcase-label">PLATFORM SHOWCASE - READ ONLY</span>}</div><span className="bh-profile-disclaimer">Fictional sample profile for product demonstration</span></div>
            </div>
            <div className="bh-profile-score-row"><div><span>COUNTRYWIDE NETWORK</span><strong>{activeHouse.rank}</strong><small>Sample positioning · demo only</small></div><div><span>BUYER TEAMS SERVED</span><strong>{activeHouse.buyers}<i>+</i></strong><small>Good partnerships travel far.</small></div><div><span>ANNUAL SOURCED VALUE</span><strong>{activeHouse.volume}</strong><small>Illustrative sourcing record</small></div><div><span>MERCHANDISING TEAM</span><strong>{activeHouse.people}</strong><small>People behind every milestone</small></div></div>

            <div className="bh-profile-layout">
              <div className="bh-profile-main">
                <section className="bh-paper-block"><span className="bh-kicker">THE STORY SO FAR</span><h2>Built around good work.</h2><p>{activeHouse.history}</p><div className="bh-story-tags">{activeHouse.services.map((service) => <span key={service}>{service}</span>)}</div></section>
                <section className="bh-paper-block bh-team-block"><div className="bh-block-title"><div><span className="bh-kicker">THE PEOPLE</span><h2>Your points of contact.</h2></div><Users size={21} /></div><div className="bh-team-grid"><div><span>COMPANY HEAD</span><strong>{activeHouse.head}</strong><small>Leadership · buyer partnership</small></div><div><span>GENERAL MANAGER</span><strong>{activeHouse.gm}</strong><small>Commercial & operations</small></div><div><span>ASSISTANT GENERAL MANAGER</span><strong>{activeHouse.agm}</strong><small>Merchandising coordination</small></div></div></section>
                <section className="bh-paper-block"><div className="bh-block-title"><div><span className="bh-kicker">WHERE WE WORK</span><h2>Close to the making.</h2></div><Globe2 size={21} /></div><div className="bh-branch-list">{activeHouse.branches.map((branch, index) => <div key={branch}><span className="bh-branch-pin">0{index + 1}</span><span>{branch}</span><ArrowUpRight size={14} /></div>)}</div></section>
              </div>
              <aside className="bh-contact-card"><span className="bh-kicker">LET’S GET TO KNOW YOUR BRIEF</span><h3>Start a conversation.</h3><p>Share your product direction and the team will map the next steps with you.</p><div className="bh-contact-line"><span>EMAIL</span><strong>{activeHouse.contact}</strong></div><div className="bh-contact-line"><span>OFFICE</span><strong>{activeHouse.phone}</strong></div><div className="bh-hotline"><span>BUYER HOTLINE</span><strong>{activeHouse.hotline}</strong><small>Weekdays · 9:00–18:00 BST</small></div>{!isBuyingHouseAccount ? <button type="button" className="bh-button bh-button-dark" onClick={() => { selectHouse(activeHouse); startFactoryView(activeHouse); }}>Shortlist & see factories <ArrowRight size={15} /></button> : isOwnHouseProfile ? <button type="button" className="bh-button bh-button-dark" onClick={() => startFactoryView(accountHouse)}>Open your factory network <ArrowRight size={15} /></button> : <div className="bh-showcase-label">THIS PROFILE IS FOR SHOWCASE ONLY</div>}<p className="bh-contact-demo">Demo contacts are fictional and do not send messages.</p></aside>
            </div>
            {isBuyingHouseAccount && !isOwnHouseProfile && <section className="bh-house-section bh-showcase-factories"><div className="bh-section-heading"><div><span className="bh-kicker">PARTNER NETWORK ? SHOWCASE</span><h2>Factories in <em>{activeHouse.short}?s network.</em></h2><p>Portfolio profiles are visible to help you explore the TexTech platform. Factory selection and material ordering are available only in your own workspace.</p></div></div><div className="bh-showcase-factory-grid">{factories.filter((factory) => activeHouse.factories.includes(factory.id)).map((factory) => <article className="bh-showcase-factory" key={factory.id}><img src={factory.image} alt={`${factory.name} sample profile`} loading="lazy" onError={applyImageFallback} /><div><span>{factory.city} - {factory.rank}</span><strong>{factory.name}</strong><small>{factory.focus}</small><small>{factory.fabrics.join(" / ")}</small></div></article>)}</div></section>}
            <p className="bh-disclaimer">All business records, company details, and contact information above are fictional demonstration content.</p>
          </section>
        )}

        {view === "factory-profile" && activeHouse && activeFactory && (
          <section className="bh-factory-profile-page">
            <button type="button" className="bh-back-button" onClick={() => setPage("factories")}><ArrowLeft size={15} /> Factory network · {activeHouse.short}</button>
            <div className="bh-factory-profile-hero">
              <div className="bh-factory-profile-image"><img src={activeFactory.image} alt={`${activeFactory.name} sample factory`} onError={applyImageFallback} /><span>PRODUCTION PARTNER · DEMO PROFILE</span></div>
              <div className="bh-factory-profile-copy">
                <span className="bh-kicker">{activeFactory.rank.toUpperCase()}</span>
                <p className="bh-profile-location"><MapPin size={15} /> {activeFactory.city}, Bangladesh <span>·</span> {activeFactory.years} years in operation</p>
                <h1>{activeFactory.name}</h1>
                <p className="bh-factory-focus">{activeFactory.focus}</p>
                <p className="bh-factory-profile-intro">A sample factory portfolio connected to <strong>{activeHouse.name}</strong>. Capability and production details are fictional placeholders.</p>
                <div className="bh-profile-cta">
                  <button type="button" className="bh-button bh-button-dark" onClick={() => { setView("factories"); setWeather("All seasons"); setFabricType("All types"); setDiscovery("All fabrics"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Browse this factory’s fabrics <ArrowRight size={16} /></button>
                  <button type="button" className="bh-button bh-button-outline" onClick={() => setPage("factories")}>Back to factory list</button>
                </div>
              </div>
            </div>
            <div className="bh-profile-score-row bh-factory-stats">
              <div><span>MONTHLY CAPACITY</span><strong>{activeFactory.capacity.split(" /")[0]}</strong><small>Indicative sample capacity</small></div>
              <div><span>MINIMUM ORDER</span><strong>{activeFactory.moq}</strong><small>Quote dependent · demo data</small></div>
              <div><span>BUYING HOUSE NETWORK</span><strong>{activeHouse.short}</strong><small>Illustrative partner listing</small></div>
              <div><span>FABRIC DIRECTIONS</span><strong>{activeFactory.fabrics.length}</strong><small>Available sample categories</small></div>
            </div>
            <div className="bh-factory-profile-layout">
              <div className="bh-profile-main">
                <section className="bh-paper-block"><span className="bh-kicker">FACILITY & STORY</span><h2>Make the material real.</h2><p>{activeFactory.history}</p><div className="bh-factory-material-tags">{activeFactory.fabrics.map((fabric) => <span key={fabric}>{fabric}</span>)}</div></section>
                <section className="bh-paper-block"><div className="bh-block-title"><div><span className="bh-kicker">THE PEOPLE ON THE FLOOR</span><h2>Meet your factory contacts.</h2></div><Users size={21} /></div><div className="bh-team-grid"><div><span>COMPANY HEAD</span><strong>{activeFactory.head}</strong><small>Leadership · production partnership</small></div><div><span>GENERAL MANAGER</span><strong>{activeFactory.gm}</strong><small>Production & delivery</small></div><div><span>ASSISTANT GENERAL MANAGER</span><strong>{activeFactory.agm}</strong><small>Merchandising & sample follow-up</small></div></div></section>
                <section className="bh-paper-block"><div className="bh-block-title"><div><span className="bh-kicker">QUALITY & RESPONSIBLE PRODUCTION</span><h2>Programs in place.</h2></div><ShieldCheck size={21} /></div><div className="bh-story-tags">{activeFactory.certifications.map((item) => <span key={item}>{item}</span>)}</div></section>
                <section className="bh-paper-block"><div className="bh-block-title"><div><span className="bh-kicker">FACILITY NETWORK</span><h2>Production locations.</h2></div><Globe2 size={21} /></div><div className="bh-branch-list">{activeFactory.branches.map((branch, index) => <div key={branch}><span className="bh-branch-pin">0{index + 1}</span><span>{branch}</span><ArrowUpRight size={14} /></div>)}</div></section>
              </div>
              <aside className="bh-contact-card"><span className="bh-kicker">FACTORY DESK</span><h3>Let’s discuss the make.</h3><p>Build a sample direction with your selected buying house and factory partner.</p><div className="bh-contact-line"><span>EMAIL</span><strong>{activeFactory.contact}</strong></div><div className="bh-contact-line"><span>OFFICE</span><strong>{activeFactory.phone}</strong></div><div className="bh-hotline"><span>FACTORY NETWORK</span><strong>{activeFactory.buyers} demo programs</strong><small>Illustrative annual buyer relationships</small></div><button type="button" className="bh-button bh-button-dark" onClick={() => { setView("factories"); setWeather("All seasons"); setFabricType("All types"); setDiscovery("All fabrics"); }}>Select & view materials <ArrowRight size={15} /></button><p className="bh-contact-demo">Factory contacts and operational records are fictional.</p></aside>
            </div>
            <p className="bh-disclaimer">Factory portfolio, people, capacity, locations, and quality programs are fictional samples for interface review.</p>
          </section>
        )}

        {(view === "factories" || view === "factory") && activeHouse && (
          <section className="bh-catalog-page">
            <button type="button" className="bh-back-button" onClick={() => setPage("house")}><ArrowLeft size={15} /> {activeHouse.name}</button>
            <div className="bh-catalog-heading"><div><span className="bh-kicker">THE MATERIALS ROOM · FOR {activeHouse.short}</span><h1>From forecast<br /><em>to fabric.</em></h1><p>Explore demo partner factories and narrow materials by season, popularity, or fabric type. Select a fabric to see garment directions.</p></div><div className="bh-catalog-note"><Sparkles size={17} /><span>Every brief starts with a material.<strong>Find the right one for your next collection.</strong></span></div></div>
            <div className="bh-weather-bar"><div className="bh-weather-label"><span>01</span><strong>What’s the season?</strong></div><div className="bh-weather-options">{weathers.map((item) => <button type="button" key={item} onClick={() => { setWeather(item); setSelectedFabric(null); setSelectedGarment(""); }} className={weather === item ? "active" : ""}>{item === "Winter" ? "❄" : item === "Summer" ? "☼" : item === "Rainy" ? "☂" : "✳"} {item}</button>)}</div><ChevronDown size={17} className="bh-chevron" /></div>

            <div className="bh-discovery-row"><div><span className="bh-filter-label">DISCOVER</span>{["All fabrics", "Popular", "Best seller"].map((item) => <button type="button" className={`bh-discovery-chip${discovery === item ? " active" : ""}`} key={item} onClick={() => setDiscovery(item)}>{item === "Best seller" && <Star size={13} />}{item}</button>)}</div><label><span className="bh-filter-label">FABRIC TYPE</span><select value={fabricType} onChange={(event) => { setFabricType(event.target.value); setSelectedFabric(null); setSelectedGarment(""); }}>{fabricTypes.map((type) => <option key={type}>{type}</option>)}</select></label></div>

            <div className="bh-catalog-content">
              <div className="bh-factory-column"><div className="bh-column-heading"><div><span className="bh-kicker">MADE BY OUR PARTNERS</span><h2>Factory network <span>{shownFactories.length.toString().padStart(2, "0")}</span></h2></div><button type="button" className="bh-view-all" onClick={() => setActiveFactoryId("")}>View all</button></div>
                {shownFactories.map((factory) => <button type="button" className={`bh-factory-row${activeFactoryId === factory.id ? " active" : ""}`} key={factory.id} onClick={() => { setActiveFactoryId(factory.id); setView("factory-profile"); setSelectedFabric(null); setSelectedGarment(""); window.scrollTo({ top: 0, behavior: "smooth" }); }}><img src={factory.image} alt="" loading="lazy" onError={applyImageFallback} /><span className="bh-factory-row-copy"><strong>{factory.name}</strong><small><MapPin size={12} /> {factory.city} · {factory.focus}</small><span className="bh-factory-badges">{factory.badges.slice(0, 2).map((badge) => <i key={badge}>{badge}</i>)}</span></span><ArrowUpRight size={15} /></button>)}
                <div className="bh-factory-help"><ShieldCheck size={17} /><span>Capability details shown here are sample data.<strong>Factory profiles will connect to the factory backend.</strong></span></div>
              </div>

              <div className="bh-materials-column"><div className="bh-column-heading"><div><span className="bh-kicker">{weather === "All seasons" ? "CURATED FOR YOUR BRIEF" : `DIRECTION FOR ${weather.toUpperCase()}`}</span><h2>Fabric edit <span>{shownFabrics.length.toString().padStart(2, "0")}</span></h2></div><span className="bh-weather-summary">{weather}</span></div>
                {shownFabrics.length ? <div className="bh-fabric-grid">{shownFabrics.map((fabric, index) => <button type="button" className={`bh-fabric-card${selectedFabric?.name === fabric.name ? " active" : ""}`} key={fabric.name} onClick={() => { setSelectedFabric(fabric); setSelectedGarment(""); }}><div className={`bh-fabric-image bh-fabric-tint-${index % 4}`}><img src={fabric.image} alt={`${fabric.name} material`} loading="lazy" onError={applyImageFallback} /><span>{fabric.popularity === "Best seller" ? <><Star size={12} /> BEST SELLER</> : <><Sparkles size={12} /> POPULAR</>}</span></div><div className="bh-fabric-copy"><div><strong>{fabric.name}</strong><small>{fabric.type} · {fabric.seasons.join(" / ")}</small></div><ArrowUpRight size={15} /></div></button>)}</div> : <div className="bh-empty bh-empty-material">No materials match this mix yet. Try “All seasons” or clear a filter.</div>}
                {selectedFabric && <div className="bh-garment-picker">
                  <div className="bh-garment-title"><div><span className="bh-kicker">NEXT · CHOOSE THE SILHOUETTE</span><h3>{selectedFabric.name}<span> as a…</span></h3></div><button type="button" onClick={() => { setSelectedFabric(null); setSelectedGarment(""); }} aria-label="Close garment selection"><X size={16} /></button></div>
                  <div className="bh-garment-options">{selectedFabric.garments.map((garment) => <button type="button" key={garment} onClick={() => setSelectedGarment(garment)} className={selectedGarment === garment ? "active" : ""}><span className="bh-garment-thumb"><GarmentCutout garment={garment} fabric={selectedFabric} mini /></span><span>{garment}</span>{selectedGarment === garment && <Check size={13} />}</button>)}</div>
                  {selectedGarment && <div className="bh-selected-product">
                    <div className="bh-cutout-stage"><GarmentCutout garment={selectedGarment} fabric={selectedFabric} /></div>
                    <div className="bh-selected-product-copy"><span className="bh-cutout-label"><Check size={14} /> FABRIC-ON-GARMENT PREVIEW</span><strong>{selectedFabric.name} <i>as</i> {selectedGarment}</strong><small>A visual cutout to help your buying house understand the material on this shape. Final appearance depends on fabric weight, finish, colour, and sample approval.</small><button type="button" className="bh-payment-link" onClick={openPayment}>View payment route options <ArrowRight size={14} /></button>{isBuyingHouseAccount && <button type="button" className="bh-button bh-button-dark bh-cart-add" onClick={addToCart}><ShoppingBag size={15} /> Add to sourcing cart</button>}</div>
                  </div>}
                </div>}
              </div>
            </div>
            <div className="bh-payments-strip"><div className="bh-pay-icon"><CircleDollarSign size={21} /></div><div><strong>Clear terms from first sample to factory order.</strong><span>Foreign buyer checkout and buying-house-to-factory settlement will connect through the approved payment provider.</span></div><span className="bh-pay-tags"><i>USD</i><i>EUR</i><i>GBP</i><i>BDT</i></span></div>
            <p className="bh-disclaimer">This is a prototype catalog. No orders, payments, or factory notifications are sent.</p>
          </section>
        )}

        {view === "cart" && isBuyingHouseAccount && (
          <section className="bh-checkout-page bh-cart-page">
            <button type="button" className="bh-back-button" onClick={() => startFactoryView(accountHouse)}><ArrowLeft size={15} /> Your factory network</button>
            <div className="bh-checkout-heading"><span className="bh-kicker">YOUR SOURCING SHORTLIST</span><h1>Material directions,<br /><em>ready to review.</em></h1><p>Keep the fabric and garment silhouettes you want to discuss with your partner factories.</p></div>
            {cartItems.length ? <div className="bh-cart-list">{cartItems.map((item) => <article className="bh-cart-item" key={item.id}><div className="bh-cart-cutout"><GarmentCutout garment={item.garment} fabric={item.fabric} mini /></div><div className="bh-cart-item-copy"><span className="bh-kicker">{item.factoryName}</span><h2>{item.fabric.name} as {item.garment}</h2><p>{item.fabric.type} · {item.fabric.seasons.join(" / ")}</p></div><button type="button" className="bh-button bh-button-outline" onClick={() => reviewCartItem(item)}>Review payment route <ArrowRight size={14} /></button><button type="button" className="bh-cart-remove" onClick={() => setCartItems((items) => items.filter((cartItem) => cartItem.id !== item.id))}>Remove</button></article>)}</div> : <div className="bh-empty bh-cart-empty"><ShoppingBag size={22} /><strong>Your sourcing cart is ready.</strong><span>Choose a fabric, select a garment silhouette, then add that direction here.</span><button type="button" className="bh-button bh-button-dark" onClick={() => startFactoryView(accountHouse)}>Browse partner fabrics <ArrowRight size={15} /></button></div>}
            <p className="bh-disclaimer">Demo cart only. Payment provider connection is not enabled; no orders or payments are submitted.</p>
          </section>
        )}

        {view === "checkout" && activeHouse && selectedFabric && selectedGarment && (
          <section className="bh-checkout-page"><button type="button" className="bh-back-button" onClick={() => setPage("factories")}><ArrowLeft size={15} /> Back to materials</button><div className="bh-checkout-heading"><span className="bh-kicker">PAYMENT ROUTE PREVIEW · DEMO ONLY</span><h1>Payment paths,<br /><em>made clear.</em></h1><p>Preview possible foreign-currency card or bank-transfer routes separately from the product silhouette selection. No order is created here.</p></div><div className="bh-checkout-grid"><div className="bh-order-summary"><span className="bh-kicker">SELECTED PRODUCT DIRECTION</span><h2>{selectedGarment}</h2><p>{selectedFabric.name} · {activeFactory?.name || "Partner factory network"}</p><div className="bh-order-sketch"><GarmentCutout garment={selectedGarment} fabric={selectedFabric} /><small>VISUAL PRODUCT DIRECTION</small></div><div className="bh-order-line"><span>Selected buying house</span><strong>{activeHouse.name}</strong></div><div className="bh-order-line"><span>Quote follows</span><strong>Sample & specification review</strong></div><div className="bh-order-line"><span>Payment path</span><strong>Buyer → buying house → factory</strong></div><div className="bh-demo-price"><span>Currency preview</span><strong>{currency} <i>—</i></strong><small>Final pricing is set after a quotation.</small></div></div><div className="bh-payment-panel"><span className="bh-kicker">PREFERRED PAYMENT ROUTE</span><h2>Choose a hand-off.</h2><label className="bh-checkout-select"><span>Display currency</span><select value={currency} onChange={(event) => setCurrency(event.target.value)}>{["USD", "EUR", "GBP", "BDT"].map((item) => <option key={item}>{item}</option>)}</select></label><div className="bh-payment-options"><button type="button" className={paymentMethod === "International card" ? "active" : ""} onClick={() => setPaymentMethod("International card")}><CircleDollarSign size={19} /><span><strong>International card</strong><small>Visa · Mastercard · provider hand-off</small></span>{paymentMethod === "International card" && <Check size={15} />}</button><button type="button" className={paymentMethod === "Bank transfer" ? "active" : ""} onClick={() => setPaymentMethod("Bank transfer")}><Banknote size={19} /><span><strong>Bank transfer</strong><small>Invoice and bank instructions</small></span>{paymentMethod === "Bank transfer" && <Check size={15} />}</button></div><div className="bh-payment-pending"><ShieldCheck size={17} /><span>Payment integration is not connected in this demo. No card or bank details are collected here.</span></div><button type="button" className="bh-button bh-button-dark bh-payment-disabled" disabled>Gateway provider connection pending <ArrowRight size={16} /></button><button type="button" className="bh-button bh-button-outline" onClick={() => setPage("factories")}>Continue browsing</button><p className="bh-demo-disclaimer">Once integrated, the buying house can coordinate factory settlement. Sample route only.</p></div></div><p className="bh-disclaimer">No transaction is made or scheduled by this prototype.</p></section>
        )}
      </main>

      <footer className="bh-footer"><BrandMark /><span>People, materials, and better connections.</span><span>DEMO DIRECTORY · SAMPLE COMPANY RECORDS</span><button type="button" onClick={onExit}>{user ? "Log out" : "Return to sign in"} <ArrowRight size={14} /></button></footer>
    </div>
  );
}

export default BuyingHouseExperience;
