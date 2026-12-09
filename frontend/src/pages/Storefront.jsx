import { Link, useParams } from "react-router-dom";
import { MapPin, Mail, Phone } from "lucide-react";
import { useResource } from "../useResource";
import { Empty, FactoryImage, Notice, Tags } from "../components/Marketplace";

export default function Storefront() {
  const { slug } = useParams();
  const { data: factory, error } = useResource(`/api/factories/${encodeURIComponent(slug)}`);
  if (error) return <main className="page-width"><Notice error>{error}</Notice><Link to="/factories">Back to factories</Link></main>;
  if (!factory) return <main className="page-width"><Notice>Loading factory profile…</Notice></main>;
  return <main className="storefront page-width"><Link className="text-link" to="/factories">All factories</Link>
    <section className="storefront-heading"><div><p className="eyebrow">FACTORY PROFILE</p><h1>{factory.name}</h1><p className="location"><MapPin size={18} />{[factory.city, factory.country].filter(Boolean).join(", ")}</p><p className="lead">{factory.short_description}</p><Tags values={factory.specialties} /></div><FactoryImage src={factory.images?.[0]} name={factory.name} /></section>
    <div className="storefront-grid"><div className="storefront-main">
      <section className="panel"><p className="eyebrow">MEET YOUR SOURCING PARTNER</p><h2>About the factory</h2><p className="preserve-lines">{factory.introduction || factory.short_description}</p>{factory.address && <p className="muted">{factory.address}</p>}</section>
      {(factory.capabilities || factory.capacity) && <section className="panel"><h2>Production capabilities</h2>{factory.capabilities && <p className="preserve-lines">{factory.capabilities}</p>}{factory.capacity && <><h3>Production capacity</h3><p>{factory.capacity}</p></>}</section>}
      {(factory.fabric_categories.length > 0 || factory.product_categories.length > 0) && <section className="panel"><h2>Areas of expertise</h2>{factory.fabric_categories.length > 0 && <><h3>Fabric categories</h3><Tags values={factory.fabric_categories} /></>}{factory.product_categories.length > 0 && <><h3>Product categories</h3><Tags values={factory.product_categories} /></>}</section>}
      {factory.certifications.length > 0 && <section className="panel"><h2>Certifications</h2><Tags values={factory.certifications} /><p className="muted">Provided by the supplier. TexTech has not independently verified these certifications.</p></section>}
      {factory.images.length > 1 && <section className="panel"><h2>Inside the factory</h2><div className="gallery">{factory.images.slice(1).map(src => <FactoryImage key={src} src={src} name={factory.name} />)}</div></section>}
      <section className="panel"><h2>Fabric catalogue</h2><Empty title="A closer look, coming soon"><p>Fabric listings and product details will be available in a later phase.</p></Empty></section>
    </div><aside className="storefront-aside"><section className="panel contact-panel"><p className="eyebrow">START A CONNECTION</p><h2>Contact this factory</h2>{factory.public_email && <a className="contact-line" href={`mailto:${factory.public_email}`}><Mail size={18} />{factory.public_email}</a>}{factory.public_phone && <p className="contact-line"><Phone size={18} />{factory.public_phone}</p>}{factory.contact_preferences && <p className="preserve-lines">{factory.contact_preferences}</p>}{!factory.public_email && !factory.public_phone && <p>This factory has not shared public contact details.</p>}<div className="future-note">Quotation requests and in-platform messaging are coming in a later phase.</div></section>{factory.commercial_terms && <section className="panel"><h2>Commercial information</h2><p className="preserve-lines">{factory.commercial_terms}</p></section>}</aside></div>
  </main>;
}
