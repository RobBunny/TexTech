import { useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal } from "lucide-react";
import { useResource } from "../useResource";
import { Empty, FactoryCard, Notice } from "../components/Marketplace";

const filters = [["country", "Country"], ["city", "City"], ["specialty", "Specialty"], ["fabric_category", "Fabric category"], ["product_category", "Product category"]];
export default function Directory() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const { data: result, error, reload } = useResource(`/api/factories?${query}`);
  function search(event) {
    event.preventDefault();
    const values = Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value.trim()));
    setParams(values);
  }
  function page(value) { const next = new URLSearchParams(params); next.set("page", value); setParams(next); }
  return <main className="directory-page">
    <section className="directory-hero"><div><p className="eyebrow">THE TEXTECH FACTORY NETWORK</p><h1>Find the expertise<br />behind your next collection.</h1><p>Explore textile suppliers and factories. Discover their capabilities and find the right fit for your sourcing needs.</p></div><div className="hero-material" aria-hidden="true"><div /><div /><div /><span>CONNECTED BY CRAFT</span></div></section>
    <section className="directory-content"><form className="discovery-form" onSubmit={search} key={query}>
      <div className="search-row"><label className="search-input"><Search size={21} /><span className="sr-only">Search factory name</span><input name="q" defaultValue={params.get("q") || ""} placeholder="Search by factory name" maxLength={100} /></label><button className="button" type="submit">Search factories</button></div>
      <details className="filter-panel" open><summary><SlidersHorizontal size={17} />Refine your search</summary><div className="filter-grid">{filters.map(([name, label]) => <label key={name}>{label}<input name={name} defaultValue={params.get(name) || ""} placeholder={`Any ${label.toLowerCase()}`} maxLength={name.includes("category") || name === "specialty" ? 80 : 100} /></label>)}</div><div className="filter-footer"><span>Filters match complete category or location names.</span><button className="text-link" type="button" onClick={() => setParams({})}>Clear filters</button></div></details>
    </form><div className="section-heading"><div><p className="eyebrow">SOURCE WITH CONFIDENCE</p><h2>Explore factories</h2></div>{result && <span>{result.total} {result.total === 1 ? "factory" : "factories"} found</span>}</div>
      {error ? <Notice error>{error} <button className="text-link" onClick={reload}>Try again</button></Notice> : !result ? <Notice>Finding factories…</Notice> : result.items.length ? <><div className="factory-grid">{result.items.map(factory => <FactoryCard key={factory.id} factory={factory} />)}</div><nav className="pagination" aria-label="Directory pages"><button className="button secondary" disabled={result.page === 1} onClick={() => page(result.page - 1)}>Previous</button><span>Page {result.page} of {Math.max(1, Math.ceil(result.total / result.page_size))}</span><button className="button secondary" disabled={result.page * result.page_size >= result.total} onClick={() => page(result.page + 1)}>Next</button></nav></> : <Empty title={result.total ? "No factories on this page" : "No factories found"}><p>{query ? "Try another name or clear your filters to explore available factories." : "Published factory profiles will appear here as suppliers join the network."}</p><button className="button secondary" onClick={() => setParams({})}>Reset search</button></Empty>}
    </section>
  </main>;
}
