import { useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { Building2, MapPin, Ruler, Scissors, Weight } from "lucide-react";
import { useResource } from "../useResource";
import { Empty, Notice, Tags } from "../components/Marketplace";
import { FabricImage } from "../components/Fabric";
import {
  constructionLabel, formatGsm, formatMinimumOrder, formatPrice, formatWidth, hasCommercialTerms,
  isFabricId, PUBLIC_FABRIC_ERRORS
} from "../fabrics";

function Unavailable({ slug, children }) {
  return <main className="page-width"><Empty title="Fabric not available"><p>{children}</p>
    <Link className="button secondary" to={`/factories/${encodeURIComponent(slug)}`}>Back to the factory</Link></Empty></main>;
}

export default function FabricDetail() {
  const { slug, fabricId } = useParams();
  const valid = isFabricId(fabricId);
  const { data: fabric, error, reload } = useResource(valid ? `/api/fabrics/${fabricId}` : null, null, PUBLIC_FABRIC_ERRORS);
  if (!valid) return <Unavailable slug={slug}>This fabric link is not valid. Check the address or browse the factory catalogue.</Unavailable>;
  if (error) {
    return <main className="page-width"><Notice error>{error}{error !== PUBLIC_FABRIC_ERRORS[404] && <button className="text-link" onClick={reload}>Try again</button>}</Notice>
      <Link className="text-link" to={`/factories/${encodeURIComponent(slug)}`}>Back to the factory</Link></main>;
  }
  if (!fabric) return <main className="page-width"><Notice>Loading fabric…</Notice></main>;
  // A changed factory slug keeps old fabric links working.
  if (fabric.factory.slug !== slug) return <Navigate to={`/factories/${fabric.factory.slug}/fabrics/${fabric.id}`} replace />;
  return <FabricView fabric={fabric} />;
}

function FabricView({ fabric }) {
  const [active, setActive] = useState(0);
  const { factory, commercial = {} } = fabric;
  const images = fabric.images || [];
  const keyFacts = [
    [Weight, "Weight", formatGsm(fabric.gsm)], [Ruler, "Width", formatWidth(fabric.width_cm)],
    [Scissors, "Construction", constructionLabel(fabric.construction)]
  ].filter(([, , value]) => value);
  const specs = [
    ["Composition", fabric.composition], ["Construction", constructionLabel(fabric.construction)],
    ["Weight", formatGsm(fabric.gsm)], ["Width", formatWidth(fabric.width_cm)], ["Finish", fabric.finish],
    ["Category", fabric.category], ["Reference", fabric.reference],
    ...(fabric.specifications || []).map(item => [item.label, item.value])
  ].filter(([, value]) => value);
  const terms = [
    ["Minimum order", formatMinimumOrder(commercial.minimum_order)],
    ["Lead time", commercial.lead_time_days ? `${commercial.lead_time_days} days` : ""],
    ["Samples", commercial.samples_available === true ? "Available" : commercial.samples_available === false ? "Not available" : ""]
  ].filter(([, value]) => value);
  const price = formatPrice(commercial.price);
  const storefront = `/factories/${factory.slug}`;

  return <main className="fabric-detail page-width">
    <nav className="breadcrumbs" aria-label="Breadcrumb"><Link to="/factories">Factories</Link><span aria-hidden="true">/</span><Link to={storefront}>{factory.name}</Link><span aria-hidden="true">/</span><span aria-current="page">{fabric.name}</span></nav>
    <div className="fabric-detail-grid">
      <section className="fabric-gallery" aria-label="Fabric images">
        <div className="gallery-main"><FabricImage key={images[active]} src={images[active]} name={fabric.name} /></div>
        {images.length > 1 && <div className="gallery-thumbs">{images.map((src, index) => <button key={src + index} type="button" aria-label={`Show image ${index + 1}`} aria-pressed={active === index}
          className={active === index ? "is-active" : ""} onClick={() => setActive(index)}><FabricImage src={src} name={fabric.name} /></button>)}</div>}
      </section>
      <section className="fabric-summary">
        <p className="eyebrow">{[fabric.category, constructionLabel(fabric.construction)].filter(Boolean).join(" · ").toUpperCase() || "FABRIC"}</p>
        <h1>{fabric.name}</h1>
        <p className="fabric-reference">Ref. {fabric.reference}</p>
        {fabric.composition && <p className="lead">{fabric.composition}</p>}
        {keyFacts.length > 0 && <dl className="key-facts">{keyFacts.map(([Icon, label, value]) => <div key={label}><Icon size={18} aria-hidden="true" /><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
        {fabric.colors?.length > 0 && <div className="fabric-colors"><h2>Available colours</h2><Tags values={fabric.colors} /></div>}
        <div className="commercial-panel">
          <h2>Commercial information</h2>
          {hasCommercialTerms(commercial) ? <>
            {price ? <p className="detail-price">{price}</p> : <p className="muted">Price on request.</p>}
            {terms.length > 0 && <dl className="terms">{terms.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
            <p className="fine-print">Terms are provided by the factory and are not verified or processed by TexTech.</p>
          </> : <p className="muted">The factory has not listed pricing or order terms for this fabric. Use the contact details on their profile to ask.</p>}
          <button className="button" type="button" disabled aria-describedby="quote-note">Request a quote</button>
          <small id="quote-note" className="coming-later">Quotation requests are coming in a later phase.</small>
        </div>
        <Link className="factory-link-card" to={storefront}>
          <Building2 size={26} aria-hidden="true" />
          <span><small>Produced by</small><strong>{factory.name}</strong>{(factory.city || factory.country) && <span className="location"><MapPin size={14} />{[factory.city, factory.country].filter(Boolean).join(", ")}</span>}</span>
          <span className="text-link">View factory</span>
        </Link>
      </section>
    </div>
    <div className="fabric-detail-body">
      {fabric.short_description && <section className="panel"><h2>About this fabric</h2><p className="preserve-lines">{fabric.short_description}</p></section>}
      <section className="panel"><h2>Specifications</h2>
        <dl className="spec-table">{specs.map(([label, value], index) => <div key={label + index}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </section>
    </div>
  </main>;
}
