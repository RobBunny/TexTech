import { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { useResource } from "../useResource";
import { constructionLabel, CONSTRUCTIONS, formatGsm, formatPrice } from "../fabrics";
import { Empty, Notice } from "./Marketplace";

export function FabricImage({ src, name, className = "" }) {
  const [failedSrc, setFailedSrc] = useState(null);
  return src && failedSrc !== src
    ? <img className={`fabric-image ${className}`} src={src} alt={`${name} fabric`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedSrc(src)} />
    : <div className={`fabric-swatch-placeholder ${className}`} role="img" aria-label="No fabric image provided"><span>No image yet</span></div>;
}

export function StatusPill({ status }) {
  const label = { draft: "Draft", published: "Published", archived: "Archived" }[status] || status;
  return <span className={`status-pill ${status}`}>{label}</span>;
}

export function FabricCard({ fabric, slug }) {
  const price = formatPrice(fabric.commercial?.price);
  const facts = [formatGsm(fabric.gsm), constructionLabel(fabric.construction)].filter(Boolean);
  return <Link className="fabric-card" to={`/factories/${slug}/fabrics/${fabric.id}`}>
    <div className="fabric-card-media"><FabricImage src={fabric.images?.[0]} name={fabric.name} /></div>
    <div className="fabric-card-body">
      {fabric.category && <p className="fabric-category">{fabric.category}</p>}
      <h3>{fabric.name}</h3>
      {fabric.composition && <p className="fabric-composition">{fabric.composition}</p>}
      {facts.length > 0 && <p className="fabric-facts">{facts.join(" · ")}</p>}
      {price && <p className="fabric-price">{price}</p>}
      <span className="fabric-card-link">View details</span>
    </div>
  </Link>;
}

const CATALOGUE_FILTERS = [["", "All fabrics"], ...CONSTRUCTIONS];

export function FabricCatalogue({ slug }) {
  const [filters, setFilters] = useState({ q: "", construction: "", page: 1 });
  const [draft, setDraft] = useState("");
  const params = new URLSearchParams({ page: filters.page, page_size: 12 });
  if (filters.q) params.set("q", filters.q);
  if (filters.construction) params.set("construction", filters.construction);
  const { data: result, error, reload } = useResource(`/api/factories/${encodeURIComponent(slug)}/fabrics?${params}`);
  const filtered = Boolean(filters.q || filters.construction);
  const pages = result ? Math.max(1, Math.ceil(result.total / result.page_size)) : 1;
  function search(event) { event.preventDefault(); setFilters(current => ({ ...current, q: draft.trim(), page: 1 })); }
  function reset() { setDraft(""); setFilters({ q: "", construction: "", page: 1 }); }

  return <section className="fabric-catalogue" aria-labelledby="fabric-catalogue-title">
    <div className="catalogue-heading">
      <div><p className="eyebrow">FABRIC CATALOGUE</p><h2 id="fabric-catalogue-title">Explore the collection</h2></div>
      {result && <span>{result.total} {result.total === 1 ? "fabric" : "fabrics"}</span>}
    </div>
    <div className="catalogue-toolbar">
      <div className="filter-chips" role="group" aria-label="Filter by construction">
        {CATALOGUE_FILTERS.map(([value, label]) => <button key={value || "all"} type="button" aria-pressed={filters.construction === value}
          className={filters.construction === value ? "chip is-active" : "chip"}
          onClick={() => setFilters(current => ({ ...current, construction: value, page: 1 }))}>{label}</button>)}
      </div>
      <form className="catalogue-search" onSubmit={search} role="search">
        <Search size={18} aria-hidden="true" />
        <label className="sr-only" htmlFor="catalogue-q">Search fabrics</label>
        <input id="catalogue-q" value={draft} onChange={event => setDraft(event.target.value)} maxLength={100} placeholder="Search name, reference or fibre" />
        <button className="text-link" type="submit">Search</button>
      </form>
    </div>
    {error ? <Notice error>{error} <button className="text-link" onClick={reload}>Try again</button></Notice>
      : !result ? <Notice>Loading fabrics…</Notice>
      : result.items.length ? <>
        <div className="fabric-grid">{result.items.map(fabric => <FabricCard key={fabric.id} fabric={fabric} slug={slug} />)}</div>
        {pages > 1 && <nav className="pagination" aria-label="Fabric pages">
          <button className="button secondary" disabled={result.page === 1} onClick={() => setFilters(current => ({ ...current, page: current.page - 1 }))}>Previous</button>
          <span>Page {result.page} of {pages}</span>
          <button className="button secondary" disabled={result.page >= pages} onClick={() => setFilters(current => ({ ...current, page: current.page + 1 }))}>Next</button>
        </nav>}
      </>
      : filtered ? <Empty title="No fabrics match"><p>Try another search term or show all fabrics.</p><button className="button secondary" onClick={reset}>Show all fabrics</button></Empty>
      : <Empty title="No fabrics published yet"><p>This factory has not published any fabric listings. Contact them directly to ask about their range.</p></Empty>}
  </section>;
}
