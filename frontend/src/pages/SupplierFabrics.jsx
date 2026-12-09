import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Check, CircleAlert, Plus, Search, Trash2 } from "lucide-react";
import { api } from "../api";
import { useResource } from "../useResource";
import { Empty, Notice } from "../components/Marketplace";
import { FabricImage, StatusPill } from "../components/Fabric";
import {
  CONSTRUCTIONS, CURRENCIES, FABRIC_ERRORS, FABRIC_STATUSES, formatDate, formatGsm,
  formFromFabric, isFabricId, MAX_IMAGES, MAX_SPECIFICATIONS, missingForPublish, ORDER_UNITS, PRICE_UNITS,
  PUBLISH_REQUIREMENTS, splitList, toFabricPayload, validateFabricForm
} from "../fabrics";

export default function SupplierFabrics({ factory }) {
  const { fabricId } = useParams();
  if (!factory) {
    return <Empty title="Create your factory profile first"><p>Every fabric belongs to your factory. Add a name and public slug to your profile, then come back to build your catalogue.</p><Link className="button" to="/supplier/profile">Create factory profile</Link></Empty>;
  }
  if (fabricId === "new") return <FabricEditor factory={factory} />;
  if (fabricId) {
    if (!isFabricId(fabricId)) return <Empty title="Fabric not found"><Link className="button secondary" to="/supplier/fabrics">Back to fabrics</Link></Empty>;
    return <FabricEditor key={fabricId} factory={factory} fabricId={fabricId} />;
  }
  return <FabricList />;
}

// ---- List ----------------------------------------------------------------

function FabricList() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const { data: result, error, reload } = useResource(`/api/supplier/fabrics?${query}`, null, FABRIC_ERRORS);
  const status = params.get("status") || "";
  const q = params.get("q") || "";
  const pages = result ? Math.max(1, Math.ceil(result.total / result.page_size)) : 1;
  function update(changes) {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    if (!("page" in changes)) next.delete("page");
    setParams(next);
  }
  function search(event) {
    event.preventDefault();
    update({ q: new FormData(event.currentTarget).get("q").trim() });
  }
  return <section className="fabric-manager">
    <div className="manager-toolbar">
      <form className="catalogue-search" onSubmit={search} role="search" key={q}>
        <Search size={18} aria-hidden="true" /><label className="sr-only" htmlFor="supplier-fabric-q">Search your fabrics</label>
        <input id="supplier-fabric-q" name="q" defaultValue={q} maxLength={100} placeholder="Search by name or reference" />
        <button className="text-link" type="submit">Search</button>
      </form>
      <Link className="button" to="/supplier/fabrics/new"><Plus size={18} />Add fabric</Link>
    </div>
    <div className="filter-chips" role="group" aria-label="Filter by status">
      {FABRIC_STATUSES.map(([value, label]) => <button key={value || "all"} type="button" aria-pressed={status === value}
        className={status === value ? "chip is-active" : "chip"} onClick={() => update({ status: value })}>{label}</button>)}
    </div>
    {error ? <Notice error>{error} <button className="text-link" onClick={reload}>Try again</button></Notice>
      : !result ? <Notice>Loading your fabrics…</Notice>
      : result.items.length ? <>
        <div className="fabric-table" role="table" aria-label="Your fabrics">
          <div className="fabric-row fabric-row-head" role="row">
            {["", "Fabric", "Category", "Composition", "GSM", "Status", "Updated", ""].map((label, index) => <span role="columnheader" key={index}>{label}</span>)}
          </div>
          {result.items.map(fabric => <div className="fabric-row" role="row" key={fabric.id}>
            <span role="cell" className="fabric-thumb"><FabricImage src={fabric.images?.[0]} name={fabric.name} /></span>
            <span role="cell" className="fabric-title"><Link to={`/supplier/fabrics/${fabric.id}`}>{fabric.name}</Link><small>Ref. {fabric.reference}</small></span>
            <span role="cell" data-label="Category">{fabric.category || <i className="muted">Not set</i>}</span>
            <span role="cell" data-label="Composition">{fabric.composition || <i className="muted">Not set</i>}</span>
            <span role="cell" data-label="GSM">{formatGsm(fabric.gsm) || "—"}</span>
            <span role="cell"><StatusPill status={fabric.status} /></span>
            <span role="cell" data-label="Updated" className="muted">{formatDate(fabric.updated_at)}</span>
            <span role="cell"><Link className="text-link" to={`/supplier/fabrics/${fabric.id}`}>Edit</Link></span>
          </div>)}
        </div>
        {pages > 1 && <nav className="pagination" aria-label="Fabric pages">
          <button className="button secondary" disabled={result.page === 1} onClick={() => update({ page: String(result.page - 1) })}>Previous</button>
          <span>Page {result.page} of {pages}</span>
          <button className="button secondary" disabled={result.page >= pages} onClick={() => update({ page: String(result.page + 1) })}>Next</button>
        </nav>}
      </>
      : q || status ? <Empty title="No fabrics match"><p>Try another search or status.</p><button className="button secondary" onClick={() => setParams({})}>Show all fabrics</button></Empty>
      : <Empty title="Start your fabric catalogue"><p>Add your first fabric with a name and reference code. You can save it as a draft and complete the details later.</p><Link className="button" to="/supplier/fabrics/new"><Plus size={18} />Add your first fabric</Link></Empty>}
  </section>;
}

// ---- Editor --------------------------------------------------------------

function FabricEditor({ factory, fabricId = null }) {
  const { data, error, loading, reload } = useResource(fabricId ? `/api/supplier/fabrics/${fabricId}` : null, null, FABRIC_ERRORS);
  if (fabricId && error) return <><BackLink /><Notice error>{error} <button className="text-link" onClick={reload}>Try again</button></Notice></>;
  if (fabricId && (loading || !data)) return <><BackLink /><Notice>Loading fabric…</Notice></>;
  return <FabricForm factory={factory} initial={data} />;
}

function BackLink() { return <Link className="text-link back-link" to="/supplier/fabrics">← All fabrics</Link>; }

function Field({ label, name, error, hint, required, wide, children }) {
  const id = `fabric-${name}`;
  return <div className={`form-field${wide ? " wide" : ""}${error ? " has-error" : ""}`}>
    <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
    {children(id, error ? `${id}-error` : hint ? `${id}-hint` : undefined)}
    {error ? <small className="field-error" id={`${id}-error`}>{error}</small> : hint && <small id={`${id}-hint`}>{hint}</small>}
  </div>;
}

function FabricForm({ factory, initial }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [fabric, setFabric] = useState(initial);
  const [form, setForm] = useState(() => formFromFabric(initial));
  const [saved, setSaved] = useState(() => JSON.stringify(formFromFabric(initial)));
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState(location.state?.notice || "");
  const [busy, setBusy] = useState("");
  const dirty = JSON.stringify(form) !== saved;
  const missing = missingForPublish(form);
  const images = useMemo(() => splitList(form.images, "\n").filter(value => value.startsWith("https://")).slice(0, MAX_IMAGES), [form.images]);

  function set(name, value) { setForm(current => ({ ...current, [name]: value })); setNotice(""); }
  const input = (name, props = {}) => (id, describedBy) => <input id={id} value={form[name]} aria-invalid={Boolean(errors[name])} aria-describedby={describedBy}
    onChange={event => set(name, event.target.value)} {...props} />;
  const select = (name, options, placeholder) => (id, describedBy) => <select id={id} value={form[name]} aria-invalid={Boolean(errors[name])} aria-describedby={describedBy}
    onChange={event => set(name, event.target.value)}><option value="">{placeholder}</option>{options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>;

  function accept(next, message) {
    setFabric(next);
    const values = formFromFabric(next);
    setForm(values); setSaved(JSON.stringify(values)); setErrors({}); setNotice(message);
  }

  async function run(label, action) {
    setBusy(label); setFailure(""); setNotice("");
    try { return await action(); }
    catch (problem) { setFailure(problem.message); return null; }
    finally { setBusy(""); }
  }

  // Saves the form when needed and returns the latest server copy.
  async function persist() {
    const found = validateFabricForm(form);
    setErrors(found);
    if (Object.keys(found).length) {
      setFailure("Some entries need attention. Check the highlighted fields.");
      requestAnimationFrame(() => document.querySelector(".has-error input, .has-error select, .has-error textarea")?.focus());
      return null;
    }
    if (fabric && !dirty) return fabric;
    const body = toFabricPayload(form);
    const result = fabric
      ? await api(`/api/supplier/fabrics/${fabric.id}`, { method: "PUT", body: { ...body, revision: fabric.revision }, errors: FABRIC_ERRORS })
      : await api("/api/supplier/fabrics", { method: "POST", body, errors: FABRIC_ERRORS });
    return result;
  }

  async function save(event) {
    event?.preventDefault();
    const creating = !fabric;
    await run("save", async () => {
      const result = await persist();
      if (!result) return;
      if (creating) navigate(`/supplier/fabrics/${result.id}`, { replace: true, state: { notice: "Fabric saved as a draft." } });
      else accept(result, result.status === "draft" && fabric.status === "published"
        ? "Saved. The fabric is back in draft because a publishing requirement was removed." : "Changes saved.");
    });
  }

  async function changeStatus(target) {
    await run(target, async () => {
      if (target === "published" && missing.length) {
        setFailure(`Add ${missing.join(", ").toLowerCase()} before publishing.`);
        return;
      }
      const current = await persist();
      if (!current) return;
      // Keep a newly created draft locally, so a failed status change can be retried
      // without creating a duplicate.
      if (!fabric) accept(current, "");
      const path = `/api/supplier/fabrics/${current.id}`;
      const result = target === "archived"
        ? await api(`${path}/archive`, { method: "PATCH", body: { revision: current.revision }, errors: FABRIC_ERRORS })
        : await api(`${path}/publication`, { method: "PATCH", body: { status: target, revision: current.revision }, errors: FABRIC_ERRORS });
      if (!fabric) navigate(`/supplier/fabrics/${result.id}`, { replace: true, state: { notice: "Fabric saved and published." } });
      else accept(result, { published: "Published. Buyers can now see this fabric on your storefront.", draft: fabric.status === "archived" ? "Restored to draft." : "Unpublished. The fabric is now a private draft.", archived: "Archived. The fabric is hidden from buyers." }[target]);
    });
  }

  function setSpec(index, key, value) {
    set("specifications", form.specifications.map((item, position) => position === index ? { ...item, [key]: value } : item));
  }

  const status = fabric?.status || "draft";
  const publicLink = fabric && status === "published" && factory.status === "published" ? `/factories/${factory.slug}/fabrics/${fabric.id}` : null;

  return <form className="fabric-form" onSubmit={save} noValidate>
    <BackLink />
    <header className="fabric-form-header">
      <div><p className="eyebrow">{fabric ? `REF. ${fabric.reference}` : "NEW FABRIC"}</p><h2>{fabric ? fabric.name : "Add a fabric"}</h2></div>
      <StatusPill status={status} />
    </header>
    {notice && <Notice>{notice}</Notice>}
    <p className="muted form-intro">Only a name and reference code are needed to save a draft. Everything you enter is shown to buyers once the fabric is published.</p>

    <fieldset className="form-section"><legend><span>1</span>Basic information</legend><div className="form-grid">
      <Field label="Fabric name" name="name" required error={errors.name}>{input("name", { maxLength: 150, placeholder: "e.g. Organic cotton poplin" })}</Field>
      <Field label="Reference / SKU" name="reference" required error={errors.reference} hint="Unique within your factory, e.g. PL-120.">{input("reference", { maxLength: 60 })}</Field>
      <Field label="Category" name="category" error={errors.category} hint="e.g. Poplin, Denim, Jersey.">{input("category", { maxLength: 80 })}</Field>
      <Field label="Construction" name="construction" error={errors.construction}>{select("construction", CONSTRUCTIONS, "Choose construction")}</Field>
      <Field label="Composition" name="composition" wide error={errors.composition} hint="Fibre content, e.g. 98% cotton, 2% elastane.">{input("composition", { maxLength: 200 })}</Field>
      <Field label="Short description" name="short_description" wide error={errors.short_description}>{(id, d) => <textarea id={id} rows={3} maxLength={500} aria-describedby={d} value={form.short_description} onChange={event => set("short_description", event.target.value)} placeholder="Hand feel, typical uses and what makes this fabric distinctive." />}</Field>
    </div></fieldset>

    <fieldset className="form-section"><legend><span>2</span>Fabric specifications</legend><p className="muted">Optional. Leave blank anything that does not apply.</p><div className="form-grid three">
      <Field label="Weight (GSM)" name="gsm" error={errors.gsm}>{input("gsm", { inputMode: "decimal", placeholder: "e.g. 120" })}</Field>
      <Field label="Width (cm)" name="width_cm" error={errors.width_cm}>{input("width_cm", { inputMode: "decimal", placeholder: "e.g. 147" })}</Field>
      <Field label="Finish" name="finish" error={errors.finish}>{input("finish", { maxLength: 200, placeholder: "e.g. Peached, mercerised" })}</Field>
    </div>
      <div className={`spec-editor${errors.specifications ? " has-error" : ""}`}>
        <h3>Additional specifications</h3>
        {form.specifications.map((item, index) => <div className="spec-row" key={index}>
          <label className="sr-only" htmlFor={`spec-label-${index}`}>Specification name</label>
          <input id={`spec-label-${index}`} value={item.label} maxLength={60} placeholder="Name, e.g. Shrinkage" onChange={event => setSpec(index, "label", event.target.value)} />
          <label className="sr-only" htmlFor={`spec-value-${index}`}>Specification value</label>
          <input id={`spec-value-${index}`} value={item.value} maxLength={200} placeholder="Value, e.g. 3% max" onChange={event => setSpec(index, "value", event.target.value)} />
          <button type="button" className="icon-button" aria-label="Remove specification" onClick={() => set("specifications", form.specifications.filter((_, position) => position !== index))}><Trash2 size={17} /></button>
        </div>)}
        {errors.specifications && <small className="field-error">{errors.specifications}</small>}
        {form.specifications.length < MAX_SPECIFICATIONS && <button type="button" className="text-link" onClick={() => set("specifications", [...form.specifications, { label: "", value: "" }])}>+ Add specification</button>}
      </div>
    </fieldset>

    <fieldset className="form-section"><legend><span>3</span>Colours and images</legend><div className="form-grid">
      <Field label="Available colours" name="colors" wide error={errors.colors} hint="Separate colours with commas.">{input("colors", { maxLength: 2000, placeholder: "e.g. White, Sky blue, Navy" })}</Field>
      <Field label="Image links" name="images" wide error={errors.images} hint={`Up to ${MAX_IMAGES} public https:// image addresses, one per line. The first is the cover image. Uploads are not available yet.`}>{(id, d) => <textarea id={id} rows={3} aria-describedby={d} aria-invalid={Boolean(errors.images)} value={form.images} onChange={event => set("images", event.target.value)} placeholder="https://…" />}</Field>
    </div>
      {images.length > 0 && <div className="image-previews" aria-label="Image previews">{images.map((src, index) => <figure key={src + index}><FabricImage src={src} name={form.name || "Fabric"} />{index === 0 && <figcaption>Cover</figcaption>}</figure>)}</div>}
    </fieldset>

    <fieldset className="form-section"><legend><span>4</span>Commercial information</legend><p className="muted">Optional. Buyers only see what you enter here. Payment processing and quotations are not available yet.</p>
      <div className="form-grid three">
        <Field label="Price" name="price_amount" error={errors.price_amount}>{input("price_amount", { inputMode: "decimal", placeholder: "e.g. 4.25" })}</Field>
        <Field label="Currency" name="price_currency" error={errors.price_currency}>{select("price_currency", CURRENCIES.map(code => [code, code]), "Choose")}</Field>
        <Field label="Price per" name="price_unit" error={errors.price_unit}>{select("price_unit", PRICE_UNITS, "Choose unit")}</Field>
        <Field label="Minimum order" name="moq_quantity" error={errors.moq_quantity}>{input("moq_quantity", { inputMode: "numeric", placeholder: "e.g. 500" })}</Field>
        <Field label="Order unit" name="moq_unit" error={errors.moq_unit}>{select("moq_unit", ORDER_UNITS, "Choose unit")}</Field>
        <Field label="Lead time (days)" name="lead_time_days" error={errors.lead_time_days}>{input("lead_time_days", { inputMode: "numeric", placeholder: "e.g. 30" })}</Field>
        <Field label="Samples" name="samples_available" error={errors.samples_available}>{select("samples_available", [["yes", "Samples available"], ["no", "No samples"]], "Not stated")}</Field>
      </div>
    </fieldset>

    <fieldset className="form-section publication-section"><legend><span>5</span>Publication</legend>
      <ul className="requirements" aria-label="Publishing requirements">
        {PUBLISH_REQUIREMENTS.map(([key, label]) => { const done = !missing.includes(label); return <li key={key} className={done ? "done" : ""}>{done ? <Check size={16} /> : <CircleAlert size={16} />}{label}</li>; })}
      </ul>
      <p className="muted">{status === "published" ? "This fabric is live on your storefront." : status === "archived" ? "Archived fabrics are hidden from buyers. Restore to draft to edit and publish again." : "Drafts are private. Publish when the listing is ready for buyers."}
        {factory.status !== "published" && " Your factory profile is not published yet, so buyers cannot see any fabrics until it is."}</p>
      {publicLink && <Link className="text-link" to={publicLink}>View public fabric page</Link>}
    </fieldset>

    {failure && <Notice error>{failure}</Notice>}
    <div className="form-actions">
      <button className="button" type="submit" disabled={Boolean(busy) || (fabric && !dirty)}>{busy === "save" ? "Saving…" : fabric ? "Save changes" : "Save draft"}</button>
      {status !== "published" && status !== "archived" && <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => changeStatus("published")}>{busy === "published" ? "Publishing…" : dirty || !fabric ? "Save and publish" : "Publish"}</button>}
      {status === "published" && <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => changeStatus("draft")}>{busy === "draft" ? "Updating…" : "Unpublish"}</button>}
      {status === "archived" && <button className="button secondary" type="button" disabled={Boolean(busy)} onClick={() => changeStatus("draft")}>{busy === "draft" ? "Restoring…" : "Restore to draft"}</button>}
      {fabric && status !== "archived" && <button className="text-link archive-link" type="button" disabled={Boolean(busy)} onClick={() => changeStatus("archived")}>{busy === "archived" ? "Archiving…" : "Archive fabric"}</button>}
      {dirty && fabric && <span className="unsaved">Unsaved changes</span>}
    </div>
  </form>;
}

