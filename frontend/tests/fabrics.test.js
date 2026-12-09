import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { api } from "../src/api.js";
import {
  emptyFabricForm, FABRIC_ERRORS, formatMinimumOrder, formatPrice, formatWidth, formFromFabric,
  hasCommercialTerms, isFabricId, missingForPublish, toFabricPayload, validateFabricForm
} from "../src/fabrics.js";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const form = (changes = {}) => ({ ...emptyFabricForm(), name: "Organic Poplin", reference: "PL-120", ...changes });

test("a name and reference are enough for a valid draft", () => {
  assert.deepEqual(validateFabricForm(form()), {});
  const errors = validateFabricForm(emptyFabricForm());
  assert.ok(errors.name && errors.reference);
});

test("invalid entries are reported per field", () => {
  const errors = validateFabricForm(form({
    reference: "bad code!", gsm: "-3", width_cm: "abc", images: "http://insecure.example/a.jpg",
    specifications: [{ label: "Shrinkage", value: "" }], lead_time_days: "400"
  }));
  for (const field of ["reference", "gsm", "width_cm", "images", "specifications", "lead_time_days"]) {
    assert.ok(errors[field], `expected an error for ${field}`);
  }
  assert.ok(validateFabricForm(form({ images: Array(9).fill("https://e.com/a.jpg").join("\n") })).images);
  assert.ok(validateFabricForm(form({ images: "https://user:pw@e.com/a.jpg" })).images);
});

test("price, currency and unit must be complete together", () => {
  assert.ok(validateFabricForm(form({ price_amount: "4.25" })).price_currency);
  assert.ok(validateFabricForm(form({ price_amount: "4.25", price_currency: "USD" })).price_unit);
  assert.ok(validateFabricForm(form({ price_currency: "USD" })).price_amount);
  assert.ok(validateFabricForm(form({ price_amount: "4.255", price_currency: "USD", price_unit: "meter" })).price_amount);
  assert.deepEqual(validateFabricForm(form({ price_amount: "4.25", price_currency: "USD", price_unit: "meter" })), {});
  assert.ok(validateFabricForm(form({ moq_quantity: "500" })).moq_unit);
  assert.ok(validateFabricForm(form({ moq_quantity: "2.5", moq_unit: "meter" })).moq_quantity);
});

test("blank optional values become null instead of invented data", () => {
  const payload = toFabricPayload(form({ colors: " White, , Navy ", images: "https://e.com/a.jpg\n\n",
    specifications: [{ label: " Shrinkage ", value: "3%" }, { label: "", value: "" }] }));
  assert.equal(payload.gsm, null);
  assert.equal(payload.width_cm, null);
  assert.deepEqual(payload.colors, ["White", "Navy"]);
  assert.deepEqual(payload.images, ["https://e.com/a.jpg"]);
  assert.deepEqual(payload.specifications, [{ label: "Shrinkage", value: "3%" }]);
  assert.deepEqual(payload.commercial, { price: null, minimum_order: null, lead_time_days: null, samples_available: null });
  const priced = toFabricPayload(form({ gsm: "120", price_amount: "4.25", price_currency: "USD", price_unit: "meter",
    moq_quantity: "500", moq_unit: "meter", lead_time_days: "30", samples_available: "no" }));
  assert.equal(priced.gsm, 120);
  assert.deepEqual(priced.commercial, { price: { amount: "4.25", currency: "USD", unit: "meter" },
    minimum_order: { quantity: 500, unit: "meter" }, lead_time_days: 30, samples_available: false });
});

test("a saved fabric round-trips through the form", () => {
  const fabric = { name: "Denim", reference: "DN-1", short_description: "", category: "Denim", construction: "woven",
    composition: "100% cotton", colors: ["Indigo"], gsm: 380, width_cm: 150, finish: "", images: [],
    specifications: [{ label: "Stretch", value: "None" }],
    commercial: { price: { amount: "6.5", currency: "EUR", unit: "yard" }, minimum_order: null, lead_time_days: null, samples_available: true } };
  const payload = toFabricPayload(formFromFabric(fabric));
  assert.deepEqual(payload.commercial.price, fabric.commercial.price);
  assert.equal(payload.commercial.samples_available, true);
  assert.equal(payload.gsm, 380);
  assert.deepEqual(missingForPublish(formFromFabric(fabric)), []);
  assert.deepEqual(missingForPublish(form()), ["Category", "Construction", "Composition"]);
});

test("display helpers show only provided commercial information", () => {
  assert.equal(formatPrice({ amount: "4.5", currency: "USD", unit: "meter" }), "USD 4.50 / metre");
  assert.equal(formatPrice(null), "");
  assert.equal(formatMinimumOrder({ quantity: 500, unit: "meter" }), "500 metres");
  assert.equal(formatMinimumOrder({ quantity: 200, unit: "kg" }), "200 kg");
  assert.equal(formatWidth(147), "147 cm (58″)");
  assert.equal(hasCommercialTerms({ price: null, minimum_order: null, lead_time_days: null, samples_available: null }), false);
  assert.equal(hasCommercialTerms({ samples_available: false }), true);
  assert.equal(isFabricId("0123456789abcdef01234567"), true);
  assert.equal(isFabricId("not-an-id"), false);
});

test("API error codes select caller wording without exposing server text", async () => {
  globalThis.fetch = async () => ({ ok: false, status: 409,
    json: async () => ({ detail: { code: "duplicate_reference", message: "private server wording" } }) });
  await assert.rejects(api("/api/supplier/fabrics", { method: "POST", body: {}, errors: FABRIC_ERRORS }),
    error => error.code === "duplicate_reference" && error.message === FABRIC_ERRORS.duplicate_reference);
  globalThis.fetch = async () => ({ ok: false, status: 409, json: async () => ({ detail: { code: "<script>" } }) });
  await assert.rejects(api("/api/supplier/fabrics", { errors: FABRIC_ERRORS }),
    error => error.code === undefined && error.message === FABRIC_ERRORS[409]);
  globalThis.fetch = async () => ({ ok: false, status: 404, json: async () => { throw new SyntaxError(); } });
  await assert.rejects(api("/api/supplier/fabrics/x", { errors: FABRIC_ERRORS }), error => error.message === FABRIC_ERRORS[404]);
});
