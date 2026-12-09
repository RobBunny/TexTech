import { useState } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import { Building2, LayoutDashboard, Layers3, Package, Users, FileText, ShoppingBag, CreditCard, Settings } from "lucide-react";
import { api } from "../api";
import { useAuth } from "../auth-context";
import { useResource } from "../useResource";
import { Empty, Notice } from "../components/Marketplace";
import SupplierFabrics from "./SupplierFabrics";

const sections = [["", "Overview", LayoutDashboard], ["profile", "Factory profile", Settings], ["fabrics", "Fabrics", Layers3], ["products", "Products", Package], ["connections", "Buyer Connections", Users], ["quotations", "Quotations", FileText], ["orders", "Orders", ShoppingBag], ["payments", "Payments", CreditCard]];
const tags = ["specialties", "fabric_categories", "product_categories", "certifications"];
const fields = [
  ["name", "Factory name", "text", 150], ["slug", "Public slug", "text", 90],
  ["short_description", "Short description", "textarea", 280], ["introduction", "Company introduction", "textarea", 5000],
  ["country", "Country", "text", 100], ["city", "City", "text", 100], ["address", "Public address", "text", 300],
  ["specialties", "Specialties", "text", 1700], ["fabric_categories", "Fabric categories", "text", 1700],
  ["product_categories", "Product categories", "text", 1700], ["capabilities", "Production capabilities", "textarea", 2000],
  ["capacity", "Production capacity", "text", 300], ["certifications", "Certifications", "text", 1700],
  ["images", "Factory image URLs", "textarea", 16000], ["public_email", "Public contact email", "email", 254],
  ["public_phone", "Public contact phone", "text", 40], ["contact_preferences", "Contact preferences", "textarea", 500],
  ["commercial_terms", "Commercial information / payment terms", "textarea", 1000]
];
function formValues(factory) {
  return Object.fromEntries(fields.map(([key]) => [key, Array.isArray(factory?.[key]) ? factory[key].join(key === "images" ? "\n" : ", ") : factory?.[key] || ""]));
}
function ProfileEditor({ factory, onSaved }) {
  const [form, setForm] = useState(() => formValues(factory));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  async function save(event) {
    event.preventDefault(); setBusy(true); setError(""); setSaved(false);
    const body = Object.fromEntries(Object.entries(form).map(([key, value]) => [key,
      tags.includes(key) ? value.split(",").map(item => item.trim()).filter(Boolean)
        : key === "images" ? value.split("\n").map(item => item.trim()).filter(Boolean) : value.trim()]));
    try { const result = await api("/api/supplier/factory", { method: factory ? "PUT" : "POST", body }); onSaved(result); setSaved(true); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  }
  return <section className="panel"><h2>{factory ? "Edit factory profile" : "Introduce your factory"}</h2><p className="muted">Only a name and unique public slug are needed for a draft. All information entered here is public when you publish. Removing required publication information returns the profile to draft.</p>
    <form className="profile-form" onSubmit={save}>{fields.map(([key, label, type, max]) => <label className={type === "textarea" ? "wide" : ""} key={key}>{label}{["name", "slug"].includes(key) && " *"}{type === "textarea" ? <textarea rows={key === "introduction" ? 5 : 3} maxLength={max} value={form[key]} onChange={event => { setForm({ ...form, [key]: event.target.value }); setSaved(false); }} /> : <input type={type} maxLength={max} value={form[key]} required={key === "name" || key === "slug"} minLength={key === "name" ? 2 : key === "slug" ? 3 : undefined} pattern={key === "slug" ? "[a-z0-9]+(-[a-z0-9]+)*" : undefined} onChange={event => { const value = event.target.value; setForm(current => ({ ...current, [key]: value })); setSaved(false); }} />}
      {key === "slug" && <small>Lowercase letters, numbers and hyphens; for example your-factory-name. Changing this changes your storefront link.</small>}
      {tags.includes(key) && <small>Separate entries with commas. Up to 20 entries, 80 characters each.</small>}
      {key === "images" && <small>Up to 8 public HTTPS image URLs, one per line. Uploads are not available yet. Only use images you may publish; visitors load these from the image host.</small>}
      {key === "commercial_terms" && <small>Optional terms supplied by you. Payment processing is not available in this phase.</small>}
    </label>)}<div className="wide">{error && <Notice error>{error}</Notice>}{saved && <Notice>Profile saved.</Notice>}<button className="button" disabled={busy}>{busy ? "Saving…" : factory ? "Save profile" : "Create draft profile"}</button></div></form>
  </section>;
}
// Fabric sub-pages pass a fixed section because their URL has extra segments.
export default function Supplier({ section: fixedSection }) {
  const params = useParams();
  const section = fixedSection ?? params.section ?? "";
  const { user } = useAuth();
  const { data: factory, setData: setFactory, loading, error, reload } = useResource("/api/supplier/factory", 404);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);
  async function publication() {
    setBusy(true); setActionError("");
    try { setFactory(await api("/api/supplier/factory/publication", { method: "PATCH", body: { status: factory.status === "published" ? "draft" : "published" } })); }
    catch (failure) { setActionError(failure.message); }
    finally { setBusy(false); }
  }
  const title = sections.find(([key]) => key === section)?.[1];
  const completed = factory ? [factory.name, factory.short_description, factory.introduction, factory.country, factory.city, factory.specialties.length, factory.capabilities, factory.images.length, factory.public_email || factory.public_phone || factory.contact_preferences].filter(Boolean).length : 0;
  return <main className="supplier-layout"><aside className="supplier-nav"><div className="supplier-identity"><Building2 size={30} /><strong>{factory?.name || user.organization}</strong><span>Supplier workspace</span></div><nav aria-label="Supplier navigation">{sections.map(([key, label, Icon]) => <NavLink end={!key || key === "profile"} key={key} to={`/supplier${key ? `/${key}` : ""}`}><Icon size={18} />{label}{key && !["profile", "fabrics"].includes(key) && <small>Later</small>}</NavLink>)}</nav></aside>
    <div className="supplier-content"><div className="section-heading"><div><p className="eyebrow">YOUR FACTORY WORKSPACE</p><h1>{title || "Page not found"}</h1></div>{factory && section !== "fabrics" && <span className={`status-pill ${factory.status}`}>{factory.status === "published" ? "Published" : "Draft"}</span>}</div>
      {loading ? <Notice>Loading your factory…</Notice> : error ? <Notice error>{error} <button className="text-link" onClick={reload}>Try again</button></Notice> : !title ? <Empty title="Page not found"><Link to="/supplier">Return to overview</Link></Empty> : section === "profile" ? <ProfileEditor factory={factory} onSaved={setFactory} /> : section === "fabrics" ? <SupplierFabrics factory={factory} /> : section ? <Empty title={`${title} are coming in a later phase`}><p>This space will support your factory as the marketplace grows. There is no activity to display yet.</p><Link className="button secondary" to="/supplier">Back to overview</Link></Empty> : <>
        <section className="workspace-welcome"><div><p className="eyebrow">BUILD YOUR PRESENCE</p><h2>{factory ? `Welcome to ${factory.name}` : "Your factory’s next chapter starts here."}</h2><p>{factory ? "Keep your profile current so buyers can understand your expertise." : "Introduce your company, share your capabilities and get discovered by buyers on TexTech."}</p><Link className="button" to="/supplier/profile">{factory ? "Edit factory profile" : "Create factory profile"}</Link></div><Building2 size={100} strokeWidth={1} /></section>
        {factory && <div className="overview-grid"><section className="panel"><h2>Profile readiness</h2><p>{completed} of 9 recommended profile details added</p><progress value={completed} max={9} aria-label="Recommended profile details completed" /><p className="muted">Name, summary, introduction, country, city, specialties, capabilities, an image and contact preferences. This is profile completeness, not business verification.</p></section><section className="panel"><h2>Directory visibility</h2><p>{factory.status === "published" ? "Your factory is visible in the public directory." : "Your draft is private. Publish when you are ready to be discovered."}</p><p className="muted">Publishing requires a short description, country and city.</p>{actionError && <Notice error>{actionError}</Notice>}<div className="button-row"><button className="button" disabled={busy} onClick={publication}>{busy ? "Updating…" : factory.status === "published" ? "Unpublish profile" : "Publish profile"}</button>{factory.status === "published" && <Link className="button secondary" to={`/factories/${factory.slug}`}>View storefront</Link>}</div></section></div>}
        <section className="panel"><h2>Your fabric catalogue</h2><p>{factory ? "Add fabric listings with specifications, colours, images and optional commercial terms. Published fabrics appear on your storefront while your factory profile is published." : "Create your factory profile first, then add the fabrics you offer."}</p>{factory && <Link className="button secondary" to="/supplier/fabrics">Manage fabrics</Link>}<p className="muted">Products, buyer connections, quotations, orders and payments will be added in later phases.</p></section>
      </>}
    </div>
  </main>;
}
