// Fabric form conversion, validation and display helpers. Plain JavaScript (no
// JSX) so it can be tested with Node's built-in test runner.

export const CONSTRUCTIONS = [["woven", "Woven"], ["knit", "Knit"], ["other", "Other"]];
export const CURRENCIES = ["USD", "EUR", "GBP", "BDT", "CNY", "INR", "PKR", "TRY", "VND"];
export const PRICE_UNITS = [["meter", "metre"], ["yard", "yard"], ["kg", "kg"]];
export const ORDER_UNITS = [...PRICE_UNITS, ["roll", "roll"]];
export const PUBLISH_REQUIREMENTS = [["category", "Category"], ["construction", "Construction"], ["composition", "Composition"]];
export const FABRIC_STATUSES = [["", "All"], ["draft", "Draft"], ["published", "Published"], ["archived", "Archived"]];
export const MAX_IMAGES = 8;
export const MAX_SPECIFICATIONS = 12;

// Wording for the stable error codes returned by the fabric API.
export const FABRIC_ERRORS = {
  404: "This fabric could not be found. It may belong to another account or no longer exist.",
  409: "This fabric could not be saved. Reload and try again.",
  422: "Some entries are not valid. Check the highlighted fields and try again.",
  duplicate_reference: "Another fabric in your factory already uses this reference code.",
  stale_revision: "This fabric was changed in another tab or session. Reload to see the latest version before saving again.",
  factory_required: "Create your factory profile before adding fabrics.",
  not_publishable: "Add a category, construction and composition before publishing.",
  archived: "Restore this fabric to draft before publishing it."
};
export const PUBLIC_FABRIC_ERRORS = {
  404: "This fabric is not available. It may have been unpublished or removed by the factory."
};

const REFERENCE = /^[A-Za-z0-9][A-Za-z0-9._/-]*$/;
const AMOUNT = /^\d{1,7}(\.\d{1,2})?$/;
const WHOLE = /^\d+$/;
const OBJECT_ID = /^[0-9a-f]{24}$/i;

export function isFabricId(value) { return OBJECT_ID.test(value || ""); }

const text = value => (value ?? "").toString();

export function emptyFabricForm() {
  return {
    name: "", reference: "", short_description: "", category: "", construction: "", composition: "",
    gsm: "", width_cm: "", finish: "", colors: "", images: "", specifications: [],
    price_amount: "", price_currency: "", price_unit: "", moq_quantity: "", moq_unit: "",
    lead_time_days: "", samples_available: ""
  };
}

export function formFromFabric(fabric) {
  if (!fabric) return emptyFabricForm();
  const commercial = fabric.commercial || {};
  return {
    name: text(fabric.name), reference: text(fabric.reference), short_description: text(fabric.short_description),
    category: text(fabric.category), construction: text(fabric.construction), composition: text(fabric.composition),
    gsm: text(fabric.gsm), width_cm: text(fabric.width_cm), finish: text(fabric.finish),
    colors: (fabric.colors || []).join(", "), images: (fabric.images || []).join("\n"),
    specifications: (fabric.specifications || []).map(item => ({ label: item.label, value: item.value })),
    price_amount: text(commercial.price?.amount), price_currency: text(commercial.price?.currency),
    price_unit: text(commercial.price?.unit), moq_quantity: text(commercial.minimum_order?.quantity),
    moq_unit: text(commercial.minimum_order?.unit), lead_time_days: text(commercial.lead_time_days),
    samples_available: commercial.samples_available === true ? "yes" : commercial.samples_available === false ? "no" : ""
  };
}

export function splitList(value, separator) {
  return value.split(separator).map(item => item.trim()).filter(Boolean);
}

function decimal(value, { max, label }) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) return `${label} must be a number greater than 0.`;
  if (number > max) return `${label} must be ${max} or less.`;
  return "";
}

function isHttpsUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}

// Returns { field: message } for every invalid field; empty when valid.
export function validateFabricForm(form) {
  const errors = {};
  const name = form.name.trim();
  const reference = form.reference.trim();
  if (name.length < 2) errors.name = "Enter a fabric name of at least 2 characters.";
  else if (name.length > 150) errors.name = "Use 150 characters or fewer.";
  if (!reference) errors.reference = "Enter a reference or SKU code.";
  else if (reference.length > 60 || !REFERENCE.test(reference)) {
    errors.reference = "Use up to 60 letters, numbers, dots, dashes, slashes or underscores, starting with a letter or number.";
  }
  if (form.gsm.trim()) errors.gsm = decimal(form.gsm.trim(), { max: 2000, label: "GSM" }) || undefined;
  if (form.width_cm.trim()) errors.width_cm = decimal(form.width_cm.trim(), { max: 1000, label: "Width" }) || undefined;

  const colors = splitList(form.colors, ",");
  if (colors.length > 30) errors.colors = "List up to 30 colours.";
  else if (colors.some(color => color.length > 60)) errors.colors = "Keep each colour name to 60 characters or fewer.";

  const images = splitList(form.images, "\n");
  if (images.length > MAX_IMAGES) errors.images = `Add up to ${MAX_IMAGES} image links.`;
  else if (images.some(image => !isHttpsUrl(image))) errors.images = "Each image link must be a full https:// address.";

  const specs = form.specifications.filter(item => item.label.trim() || item.value.trim());
  if (specs.length > MAX_SPECIFICATIONS) errors.specifications = `Add up to ${MAX_SPECIFICATIONS} specifications.`;
  else if (specs.some(item => !item.label.trim() || !item.value.trim())) errors.specifications = "Each specification needs both a name and a value.";
  else if (specs.some(item => item.label.trim().length > 60 || item.value.trim().length > 200)) errors.specifications = "Keep names to 60 and values to 200 characters.";

  const amount = form.price_amount.trim();
  if (amount) {
    if (!AMOUNT.test(amount) || Number(amount) <= 0 || Number(amount) > 1000000) errors.price_amount = "Enter a price above 0 with at most 2 decimal places.";
    if (!form.price_currency) errors.price_currency = "Choose a currency for this price.";
    if (!form.price_unit) errors.price_unit = "Choose the unit this price is for.";
  } else if (form.price_currency || form.price_unit) {
    errors.price_amount = "Enter a price, or clear the currency and unit.";
  }
  const quantity = form.moq_quantity.trim();
  if (quantity) {
    if (!WHOLE.test(quantity) || Number(quantity) < 1 || Number(quantity) > 10000000) errors.moq_quantity = "Enter a whole number of at least 1.";
    if (!form.moq_unit) errors.moq_unit = "Choose the unit for the minimum order.";
  } else if (form.moq_unit) {
    errors.moq_quantity = "Enter a quantity, or clear the unit.";
  }
  const lead = form.lead_time_days.trim();
  if (lead && (!WHOLE.test(lead) || Number(lead) < 1 || Number(lead) > 365)) errors.lead_time_days = "Enter a whole number of days from 1 to 365.";
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message));
}

// Converts form strings to the API shape. Blank optional values become null,
// so nothing is invented for information the supplier did not provide.
export function toFabricPayload(form) {
  const number = value => value.trim() ? Number(value.trim()) : null;
  const amount = form.price_amount.trim();
  const quantity = form.moq_quantity.trim();
  return {
    name: form.name.trim(), reference: form.reference.trim(), short_description: form.short_description.trim(),
    category: form.category.trim(), construction: form.construction, composition: form.composition.trim(),
    gsm: number(form.gsm), width_cm: number(form.width_cm), finish: form.finish.trim(),
    colors: splitList(form.colors, ","), images: splitList(form.images, "\n"),
    specifications: form.specifications.filter(item => item.label.trim() || item.value.trim())
      .map(item => ({ label: item.label.trim(), value: item.value.trim() })),
    commercial: {
      price: amount ? { amount, currency: form.price_currency, unit: form.price_unit } : null,
      minimum_order: quantity ? { quantity: Number(quantity), unit: form.moq_unit } : null,
      lead_time_days: number(form.lead_time_days),
      samples_available: form.samples_available === "yes" ? true : form.samples_available === "no" ? false : null
    }
  };
}

export function missingForPublish(values) {
  return PUBLISH_REQUIREMENTS.filter(([key]) => !text(values?.[key]).trim()).map(([, label]) => label);
}

// ---- Display -------------------------------------------------------------

const unitLabel = (units, value) => units.find(([key]) => key === value)?.[1] || value;

export function constructionLabel(value) { return unitLabel(CONSTRUCTIONS, value) || ""; }

export function formatPrice(price) {
  if (!price?.amount || !price.currency) return "";
  const amount = Number(price.amount);
  const shown = Number.isFinite(amount) ? amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : price.amount;
  return `${price.currency} ${shown} / ${unitLabel(PRICE_UNITS, price.unit)}`;
}

export function formatMinimumOrder(order) {
  if (!order?.quantity) return "";
  const unit = unitLabel(ORDER_UNITS, order.unit);
  return `${Number(order.quantity).toLocaleString("en-US")} ${unit}${order.quantity === 1 || unit === "kg" ? "" : "s"}`;
}

export function formatGsm(gsm) { return gsm ? `${Number(gsm).toLocaleString("en-US")} GSM` : ""; }

export function formatWidth(cm) {
  if (!cm) return "";
  return `${Number(cm).toLocaleString("en-US")} cm (${Math.round(Number(cm) / 2.54)}″)`;
}

export function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function hasCommercialTerms(commercial) {
  return Boolean(commercial && (commercial.price || commercial.minimum_order || commercial.lead_time_days
    || typeof commercial.samples_available === "boolean"));
}
