import { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownUp, Bell, Bot, Building2, CheckCircle2, FileText, Heart, LogOut, Search, ShoppingBag, Sparkles, UserRound, X } from "lucide-react";

const LOCAL_API_HOSTS = new Set(["localhost", "127.0.0.1"]);
const DEFAULT_API_BASE = LOCAL_API_HOSTS.has(window.location.hostname)
  ? `http://${window.location.hostname}:8000`
  : window.location.origin;
const API_BASE = (() => {
  const base = import.meta.env.VITE_API_URL || DEFAULT_API_BASE;
  if (!LOCAL_API_HOSTS.has(window.location.hostname)) return base.replace(/\/$/, "");
  const url = new URL(base, window.location.origin);
  if (LOCAL_API_HOSTS.has(url.hostname)) url.hostname = window.location.hostname;
  return url.toString().replace(/\/$/, "");
})();

const EMPTY_FILTERS = {
  keyword: "",
  fabric_type: "",
  composition: "",
  min_gsm: "",
  max_gsm: "",
  colour: "",
  min_price: "",
  max_price: "",
  min_moq: "",
  max_moq: "",
  availability: "",
  season: "",
  supplier_id: ""
};
const TODAY = new Date().toISOString().slice(0, 10);
const HOUSE_NEXT_STATUSES = {
  submitted: ["confirmed", "cancelled"],
  confirmed: ["sample_requested", "in_production", "cancelled"],
  sample_requested: ["sample_in_development", "cancelled"],
  sample_in_development: ["sample_submitted", "cancelled"],
  sample_submitted: ["sample_approved", "sample_in_development", "cancelled"],
  sample_approved: ["in_production", "cancelled"],
  in_production: ["quality_check", "cancelled"],
  quality_check: ["in_production", "shipped", "cancelled"],
  shipped: ["completed"],
  completed: [],
  cancelled: []
};
const SECTION_ENDPOINTS = {
  cart: "/api/buyer/cart",
  quotations: "/api/buyer/quotations",
  orders: "/api/buyer/orders",
  shipments: "/api/buyer/shipments",
  messages: "/api/buyer/messages",
  profile: "/api/profile",
  "buying-house-orders": "/api/buyer/buying-house-orders",
  saved: "/api/buyer/saved",
  notifications: "/api/buyer/notifications"
};

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...options.headers
    }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your TexTech sign-in session is missing or expired. Sign in again, then retry. For local development, open the frontend and backend with the same host name (both localhost or both 127.0.0.1).");
    }
    throw new Error(typeof data.detail === "string" ? data.detail : "Request could not be completed.");
  }
  return data;
}

function queryString(filters) {
  const parameters = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "") parameters.set(key, value);
  });
  return parameters.toString();
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "\"": "&quot;",
    "'": "&#39;"
  })[character]);
}

export default function BuyerDashboard({ account, onLogout }) {
  const initialPaymentResult = new URLSearchParams(window.location.search).get("payment");
  const isBuyingHouse = account.account_type === "buying_house";
  const [section, setSection] = useState(isBuyingHouse ? "house-workspace" : initialPaymentResult ? "orders" : "overview");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [currency, setCurrency] = useState("USD");
  const [listings, setListings] = useState([]);
  const [selectedFabricIds, setSelectedFabricIds] = useState([]);
  const [sortBy, setSortBy] = useState("recommended");
  const [quantities, setQuantities] = useState({});
  const [cart, setCart] = useState([]);
  const [quotations, setQuotations] = useState([]);
  const [orders, setOrders] = useState([]);
  const [shipments, setShipments] = useState([]);
  const [messages, setMessages] = useState([]);
  const [buyingHouses, setBuyingHouses] = useState([]);
  const [buyingHouseOrders, setBuyingHouseOrders] = useState([]);
  const [managedHouseOrders, setManagedHouseOrders] = useState([]);
  const [savedItems, setSavedItems] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [houseIssues, setHouseIssues] = useState([]);
  const [orderFiles, setOrderFiles] = useState([]);
  const [orderIssues, setOrderIssues] = useState([]);
  const [orderPayments, setOrderPayments] = useState([]);
  const [selectedHouseMessages, setSelectedHouseMessages] = useState([]);
  const [houseReviews, setHouseReviews] = useState([]);
  const [selectedCompareIds, setSelectedCompareIds] = useState([]);
  const [selectedBuyingHouse, setSelectedBuyingHouse] = useState(null);
  const [selectedHouseOrder, setSelectedHouseOrder] = useState(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiMessages, setAiMessages] = useState([
    { role: "assistant", text: "I can help with specifications, payment, documentation, and choosing a buying house." }
  ]);
  const [profile, setProfile] = useState({
    full_name: "", organization: "", phone: "", address: "", country: "", website: "",
    contact_person: "", description: "", public_email: "", public_phone: "",
    services: [], specialties: [], success_stories: []
  });
  const [selectedFabric, setSelectedFabric] = useState(null);
  const [showCustomQuote, setShowCustomQuote] = useState(false);
  const [messageContext, setMessageContext] = useState(null);
  const [message, setMessage] = useState(initialPaymentResult === "success"
    ? "Payment return received. The order is marked paid only after SSLCOMMERZ server validation."
    : initialPaymentResult === "failed" || initialPaymentResult === "cancelled"
      ? `Payment ${initialPaymentResult}. Your order remains unpaid.`
      : "");
  const [messageType, setMessageType] = useState(initialPaymentResult === "success"
    ? "info"
    : initialPaymentResult === "failed" || initialPaymentResult === "cancelled" ? "error" : "");
  const [loading, setLoading] = useState(false);
  const [draftVersion, setDraftVersion] = useState(0);
  const orderDraftKey = selectedBuyingHouse ? `textech-order-draft:${account.user_id}:${selectedBuyingHouse.id}` : "";
  let orderDraft = {};
  try {
    orderDraft = orderDraftKey ? JSON.parse(window.localStorage.getItem(orderDraftKey) || "{}") : {};
  } catch {
    orderDraft = {};
  }

  const selectedFabrics = selectedFabricIds
    .map((id) => listings.find((fabric) => fabric.id === id))
    .filter(Boolean);
  const optionsFor = (key) => [...new Set(
    listings.map((fabric) => fabric[key]).filter((value) => value && value !== "Unavailable")
  )].sort((left, right) => String(left).localeCompare(String(right)));
  const suppliers = [...new Map(
    listings
      .filter((fabric) => fabric.supplier_id && fabric.supplier?.name && fabric.supplier.name !== "Unavailable")
      .map((fabric) => [fabric.supplier_id, { id: fabric.supplier_id, name: fabric.supplier.name }])
  ).values()].sort((left, right) => left.name.localeCompare(right.name));
  const sortedListings = [...listings].sort((left, right) => {
    if (sortBy === "name") return left.name.localeCompare(right.name);
    if (sortBy === "price") {
      const a = typeof left.price_usd === "number" ? left.price_usd : Number.POSITIVE_INFINITY;
      const b = typeof right.price_usd === "number" ? right.price_usd : Number.POSITIVE_INFINITY;
      return a - b;
    }
    if (sortBy === "moq") {
      const a = typeof left.moq === "number" ? left.moq : Number.POSITIVE_INFINITY;
      const b = typeof right.moq === "number" ? right.moq : Number.POSITIVE_INFINITY;
      return a - b;
    }
    return 0;
  });
  const savedKey = (type, id) => `${type}:${id}`;
  const isSaved = (type, id) => savedItems.some((item) => item.item_type === type && item.item_id === id);
  const comparedHouses = selectedCompareIds
    .map((id) => buyingHouses.find((house) => house.id === id))
    .filter(Boolean);
  const unreadNotifications = notifications.filter((item) => !item.read).length;

  async function loadListings(nextFilters = filters) {
    const query = queryString(nextFilters);
    const data = await apiRequest(`/api/fabrics${query ? `?${query}` : ""}`);
    setListings(data.items);
  }

  async function loadSection(name = section) {
    const endpoint = SECTION_ENDPOINTS[name];
    if (!endpoint) return;
    const data = await apiRequest(endpoint);
    if (name === "cart") setCart(data.items);
    if (name === "quotations") setQuotations(data.items);
    if (name === "orders") setOrders(data.items);
    if (name === "shipments") setShipments(data.items);
    if (name === "messages") setMessages(data.items);
    if (name === "buying-house-orders") setBuyingHouseOrders(data.items);
    if (name === "saved") setSavedItems(data.items);
    if (name === "notifications") setNotifications(data.items);
    if (name === "profile") setProfile(data);
  }

  async function loadBuyingHouseWorkspace() {
    const [orderData, issueData] = await Promise.all([
      apiRequest("/api/buying-house/orders"),
      apiRequest("/api/buying-house/issues")
    ]);
    setManagedHouseOrders(orderData.items);
    setHouseIssues(issueData.items);
  }

  useEffect(() => {
    apiRequest("/api/buyer/saved")
      .then((data) => setSavedItems(data.items))
      .catch((error) => { setMessage(error.message); setMessageType("error"); });
    apiRequest("/api/buying-houses")
      .then((data) => setBuyingHouses(data.items))
      .catch((error) => { setMessage(error.message); setMessageType("error"); });
    apiRequest("/api/fabrics")
      .then((data) => setListings(data.items))
      .catch((error) => {
      setMessage(error.message);
      setMessageType("error");
    });
  }, []);

  useEffect(() => {
    let active = true;
    const refresh = () => apiRequest("/api/buyer/notifications")
      .then((data) => { if (active) setNotifications(data.items); })
      .catch((error) => { if (active) { setMessage(error.message); setMessageType("error"); } });
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [isBuyingHouse]);

  useEffect(() => {
    if (section === "fabrics" || section === "buying-houses" || section === "buying-house-order-request" || section === "overview" || section === "compare-houses") return;
    if (section === "house-workspace") {
      Promise.resolve()
        .then(loadBuyingHouseWorkspace)
        .catch((error) => { setMessage(error.message); setMessageType("error"); });
      return;
    }
    apiRequest(SECTION_ENDPOINTS[section])
      .then((data) => {
        if (section === "cart") setCart(data.items);
        if (section === "quotations") setQuotations(data.items);
        if (section === "orders") setOrders(data.items);
        if (section === "shipments") setShipments(data.items);
        if (section === "messages") setMessages(data.items);
        if (section === "buying-house-orders") setBuyingHouseOrders(data.items);
        if (section === "saved") setSavedItems(data.items);
        if (section === "notifications") setNotifications(data.items);
        if (section === "profile") setProfile(data);
      })
      .catch((error) => {
        setMessage(error.message);
        setMessageType("error");
      });
  }, [section]);

  async function runAction(action, successMessage) {
    setLoading(true);
    setMessage("");
    try {
      await action();
      setMessage(successMessage);
      setMessageType("success");
      await loadSection();
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  async function addToCart(fabric) {
    const amount = Number(quantities[fabric.id] || (typeof fabric.moq === "number" ? fabric.moq : 1));
    await runAction(async () => {
      await apiRequest("/api/buyer/cart/items", {
        method: "PUT",
        body: JSON.stringify({ fabric_id: fabric.id, quantity: amount })
      });
    }, "Cart updated.");
  }

  async function placeOrder(fabric) {
    await runAction(async () => {
      await apiRequest("/api/buyer/orders", {
        method: "POST",
        body: JSON.stringify({
          fabric_id: fabric.id,
          quantity: Number(quantities[fabric.id] || (typeof fabric.moq === "number" ? fabric.moq : 1))
        })
      });
    }, "Order created. Payment is pending.");
  }

  function toggleCompare(fabric) {
    setSelectedFabricIds((current) => {
      if (current.includes(fabric.id)) return current.filter((id) => id !== fabric.id);
      if (current.length >= 3) {
        setMessage("Compare up to three fabrics at a time. Remove one to select another.");
        setMessageType("info");
        return current;
      }
      return [...current, fabric.id];
    });
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    loadListings(EMPTY_FILTERS).catch((error) => {
      setMessage(error.message);
      setMessageType("error");
    });
  }

  async function beginPayment(order, orderType = "fabric") {
    setLoading(true);
    setMessage("");
    try {
      const data = await apiRequest("/api/payments/sslcommerz/initiate", {
        method: "POST",
        body: JSON.stringify({ order_id: order.id, order_type: orderType })
      });
      window.location.assign(data.payment_url);
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
      setLoading(false);
    }
  }

  async function toggleSaved(itemType, itemId) {
    const alreadySaved = savedItems.some((item) => item.item_type === itemType && item.item_id === itemId);
    try {
      if (alreadySaved) {
        await apiRequest(`/api/buyer/saved/${itemType}/${encodeURIComponent(itemId)}`, { method: "DELETE" });
        setSavedItems((items) => items.filter((item) => !(item.item_type === itemType && item.item_id === itemId)));
      } else {
        await apiRequest("/api/buyer/saved", {
          method: "PUT",
          body: JSON.stringify({ item_type: itemType, item_id: itemId })
        });
        setSavedItems((items) => [...items, { item_type: itemType, item_id: itemId }]);
      }
      setMessage(alreadySaved ? "Removed from saved items." : "Added to saved items.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function openBuyingHouse(house) {
    setSelectedBuyingHouse(house);
    setHouseReviews([]);
    try {
      const [reviews, draft] = await Promise.all([
        apiRequest(`/api/buying-houses/${house.id}/reviews`),
        apiRequest(`/api/buyer/order-drafts/${house.id}`).catch(() => ({ fields: {} }))
      ]);
      setHouseReviews(reviews.items);
      if (Object.keys(draft.fields || {}).length) {
        window.localStorage.setItem(`textech-order-draft:${account.user_id}:${house.id}`, JSON.stringify(draft.fields));
        setDraftVersion((version) => version + 1);
      }
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function saveOrderDraft(houseId, formElement) {
    const fields = Object.fromEntries(new FormData(formElement).entries());
    try {
      await apiRequest(`/api/buyer/order-drafts/${houseId}`, {
        method: "PUT", body: JSON.stringify({ buying_house_id: houseId, fields })
      });
      window.localStorage.setItem(`textech-order-draft:${account.user_id}:${houseId}`, JSON.stringify(fields));
      setMessage("Order draft saved to your TexTech account."); setMessageType("success");
    } catch (error) { setMessage(error.message); setMessageType("error"); }
  }

  async function openHouseOrderDetails(order) {
    try {
      const orderPath = isBuyingHouse ? "/api/buying-house/orders" : "/api/buyer/buying-house-orders";
      const fullOrderRequest = isBuyingHouse
        ? Promise.resolve(order)
        : apiRequest(`${orderPath}/${order.id}`);
      const [fullOrder, files, issues, thread, paymentData] = await Promise.all([
        fullOrderRequest,
        apiRequest(`/api/buyer/buying-house-orders/${order.id}/files`),
        apiRequest(`/api/buyer/buying-house-orders/${order.id}/issues`),
        apiRequest(`${orderPath}/${order.id}/messages`),
        isBuyingHouse ? Promise.resolve({ items: [] }) : apiRequest(`/api/buyer/buying-house-orders/${order.id}/payments`)
      ]);
      setSelectedHouseOrder(fullOrder);
      setOrderFiles(files.items);
      setOrderIssues(issues.items);
      setSelectedHouseMessages(thread.items);
      setOrderPayments(paymentData.items);
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function sendHouseOrderMessage(event) {
    event.preventDefault();
    if (!selectedHouseOrder) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const orderPath = isBuyingHouse ? "/api/buying-house/orders" : "/api/buyer/buying-house-orders";
    try {
      await apiRequest(`${orderPath}/${selectedHouseOrder.id}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: form.get("body") })
      });
      const thread = await apiRequest(`${orderPath}/${selectedHouseOrder.id}/messages`);
      setSelectedHouseMessages(thread.items);
      formElement.reset();
      setMessage("Message sent to the other order participant.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function uploadOrderFile(event, orderId) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setMessage("Files must be 10 MB or smaller.");
      setMessageType("error");
      return;
    }
    try {
      await apiRequest(`/api/buyer/buying-house-orders/${orderId}/files`, {
        method: "POST",
        headers: { "Content-Type": file.type, "X-File-Name": file.name },
        body: file
      });
      setOrderFiles((await apiRequest(`/api/buyer/buying-house-orders/${orderId}/files`)).items);
      setMessage("Order file uploaded.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function downloadOrderFile(orderId, file) {
    try {
      const response = await fetch(`${API_BASE}/api/buyer/buying-house-orders/${orderId}/files/${file.id}`, { credentials: "include" });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || "File could not be downloaded.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.filename;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function submitOrderIssue(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}/issues`, {
        method: "POST",
        body: JSON.stringify({
          order_id: selectedHouseOrder.id,
          category: form.get("category"),
          title: form.get("title"),
          description: form.get("description")
        })
      });
      setOrderIssues((await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}/issues`)).items);
      formElement.reset();
      setMessage("Issue report sent to the buying house.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function submitOrderChange(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}/change-requests`, {
        method: "POST",
        body: JSON.stringify({ message: form.get("changeMessage"), fields: {} })
      });
      const latest = await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}`);
      setSelectedHouseOrder(latest);
      setMessage("Change request sent to the buying house.");
      setMessageType("success");
      event.currentTarget.reset();
    } catch (error) { setMessage(error.message); setMessageType("error"); }
  }

  async function decideSample(decision) {
    const note = window.prompt(decision === "approved" ? "Optional approval note:" : "What should be revised?") || "";
    try {
      await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}/sample-decision`, {
        method: "POST", body: JSON.stringify({ decision, note })
      });
      const latest = await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}`);
      setSelectedHouseOrder(latest);
      setMessage("Sample decision sent."); setMessageType("success");
    } catch (error) { setMessage(error.message); setMessageType("error"); }
  }

  async function confirmDelivery(received) {
    const note = window.prompt(received ? "Optional delivery note:" : "Describe the delivery problem:") || "";
    try {
      await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}/delivery-confirmation`, {
        method: "POST", body: JSON.stringify({ received, note })
      });
      const latest = await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}`);
      setSelectedHouseOrder(latest);
      setBuyingHouseOrders((items) => items.map((item) => item.id === latest.id ? latest : item));
      setMessage(received ? "Delivery confirmed. You can now review the buying house." : "Delivery problem recorded."); setMessageType("success");
    } catch (error) { setMessage(error.message); setMessageType("error"); }
  }

  function reorderHouseOrder(order) {
    const house = buyingHouses.find((item) => item.id === order.buying_house_id);
    if (!house) { setMessage("This buying house is no longer available in the directory."); setMessageType("error"); return; }
    window.localStorage.setItem(`textech-order-draft:${account.user_id}:${house.id}`, JSON.stringify({
      productType: order.product_type, category: order.category, quantity: order.quantity,
      sizes: order.sizes, materials: order.materials, colors: order.colors,
      qualityStandards: order.quality_standards, destination: order.destination,
      specifications: order.specifications, targetDate: order.target_date,
      packaging: order.packaging, certifications: order.certifications, tolerance: order.tolerance,
      measurementDetails: order.measurement_details, shippingAddress: order.shipping_address,
      paymentPlan: order.payment_plan
    }));
    setSelectedHouseOrder(null);
    openBuyingHouse(house);
    setSection("buying-house-order-request");
    setMessage("Start a new request with this buying house and copy the previous order specifications.");
    setMessageType("info");
  }

  async function submitHouseReview(event) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    try {
      await apiRequest(`/api/buyer/buying-house-orders/${selectedHouseOrder.id}/reviews`, {
        method: "POST",
        body: JSON.stringify({ rating: Number(form.get("rating")), comment: form.get("comment") })
      });
      formElement.reset();
      setMessage("Thank you. Your verified-order review is now public.");
      setMessageType("success");
      const data = await apiRequest(`/api/buying-houses/${selectedHouseOrder.buying_house_id}/reviews`);
      setHouseReviews(data.items);
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function updateManagedHouseOrder(event, order) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest(`/api/buying-house/orders/${order.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: form.get("status"), note: form.get("note"), expected_date: form.get("expectedDate") || null })
      });
      await loadBuyingHouseWorkspace();
      setMessage("Order milestone updated and buyer notified.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function updateManagedTracking(event, order) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest(`/api/buying-house/orders/${order.id}/tracking`, {
        method: "PUT", body: JSON.stringify({
          carrier: form.get("carrier"), tracking_reference: form.get("trackingReference"),
          tracking_url: form.get("trackingUrl") || null, dispatched_at: form.get("dispatchedAt") || null,
          estimated_arrival: form.get("estimatedArrival") || null
        })
      });
      await loadBuyingHouseWorkspace();
      setMessage("Shipment tracking details sent to the buyer."); setMessageType("success");
    } catch (error) { setMessage(error.message); setMessageType("error"); }
  }

  async function submitManagedQuote(event, order) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest(`/api/buying-house/orders/${order.id}/quote`, {
        method: "PUT",
        body: JSON.stringify({
          total_price: Number(form.get("totalPrice")),
          currency: form.get("currency"),
          minimum_order_quantity: Number(form.get("minimumOrderQuantity")),
          sample_cost: Number(form.get("sampleCost") || 0),
          production_days: Number(form.get("productionDays")),
          shipping_estimate: Number(form.get("shippingEstimate") || 0),
          payment_terms: form.get("paymentTerms"),
          valid_until: form.get("validUntil"),
          note: form.get("note")
        })
      });
      await loadBuyingHouseWorkspace();
      setMessage("Formal quote sent to the buyer.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function decideHouseQuote(order, decision) {
    try {
      await apiRequest(`/api/buyer/buying-house-orders/${order.id}/quote-decision`, {
        method: "POST",
        body: JSON.stringify({ decision })
      });
      const freshOrder = await apiRequest(`/api/buyer/buying-house-orders/${order.id}`);
      setBuyingHouseOrders((orders) => orders.map((item) => item.id === order.id ? freshOrder : item));
      setSelectedHouseOrder(freshOrder);
      setMessage(decision === "accept" ? "Quote accepted. The agreed advance is now ready for payment." : "Quote declined. You can discuss a revised quote in order messages.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function updateManagedIssue(event, issue) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest(`/api/buying-house/issues/${issue.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: form.get("status"), response: form.get("response") })
      });
      await loadBuyingHouseWorkspace();
      setMessage("Issue response sent to buyer.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function markNotificationsRead() {
    try {
      await apiRequest("/api/buyer/notifications/read", { method: "POST" });
      setNotifications((items) => items.map((item) => ({ ...item, read: true })));
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    }
  }

  async function submitBuyingHouseOrder(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    try {
      const order = await apiRequest("/api/buyer/buying-house-orders", {
        method: "POST",
        body: JSON.stringify({
          buying_house_id: selectedBuyingHouse.id,
          product_type: form.get("productType"),
          category: form.get("category"),
          quantity: Number(form.get("quantity")),
          sizes: form.get("sizes"),
          materials: form.get("materials"),
          colors: form.get("colors"),
          quality_standards: form.get("qualityStandards"),
          destination: form.get("destination"),
          packaging: form.get("packaging"),
          certifications: form.get("certifications"),
          tolerance: form.get("tolerance"),
          measurement_details: form.get("measurementDetails"),
          shipping_address: form.get("shippingAddress"),
          specifications: form.get("specifications"),
          target_date: form.get("targetDate") || null,
          estimated_amount: Number(form.get("estimatedAmount")),
          payment_plan: form.get("paymentPlan")
        })
      });
      setSelectedHouseOrder(order);
      setSection("buying-house-orders");
      setSelectedBuyingHouse(null);
      setBuyingHouseOrders((current) => [order, ...current]);
      window.localStorage.removeItem(orderDraftKey);
      setMessage("Requirement submitted as an RFQ. The buying house will send a formal quote for your review before payment is available.");
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  function downloadHouseOrderPdf(order) {
    const popup = window.open("", "_blank", "width=900,height=700");
    if (!popup) return;
    const history = (order.status_history || []).map((item) =>
      `<li><strong>${escapeHtml(item.status?.replaceAll("_", " "))}</strong> — ${escapeHtml(item.note)} <small>${escapeHtml(item.at ? new Date(item.at).toLocaleString() : "")}</small></li>`
    ).join("");
    const printableOrder = `<!doctype html>
      <html><head><meta charset="utf-8"><title>TexTech Order ${escapeHtml(order.id)}</title>
      <style>
        body{font:15px Arial,sans-serif;padding:42px;color:#17202a;max-width:900px;margin:auto}
        h1{color:#b91c1c}.box{border:1px solid #ddd;padding:18px;margin:12px 0;border-radius:8px}
        dt{font-weight:bold;margin-top:10px}dd{margin-left:0;white-space:pre-wrap}li{margin:10px 0}
        @media print{button{display:none}}
      </style></head><body>
      <button onclick="window.print()">Print / Save as PDF</button>
      <h1>TexTech ${order.confirmation_snapshot ? "Confirmed Buying House Order Form" : "Buying House Order Request"}</h1>
      <div class="box"><p><b>Order reference:</b> ${escapeHtml(order.id)}</p>
      <p><b>Submitted:</b> ${escapeHtml(order.created_at ? new Date(order.created_at).toLocaleString() : "")}</p>
      <p><b>Status:</b> ${escapeHtml(order.status?.replaceAll("_", " "))}</p></div>
      <h2>Buyer</h2><p>${escapeHtml(order.buyer_name || account.full_name)} · ${escapeHtml(order.buyer_organization || account.organization || "")}</p>
      <p>${escapeHtml(order.buyer_email || "")} · ${escapeHtml(order.buyer_phone || "")}</p>
      <h2>Buying house</h2><p>${escapeHtml(order.buying_house_name)}</p>
      <p>${escapeHtml(order.buying_house_contact_person)} · ${escapeHtml(order.buying_house_email)} · ${escapeHtml(order.buying_house_phone)}</p>
      <p>${escapeHtml(order.buying_house_website)}</p>
      <h2>Product and specifications</h2><dl><dt>Product</dt><dd>${escapeHtml(order.product_type)}</dd>
      <dt>Category</dt><dd>${escapeHtml(order.category || "Not specified")}</dd><dt>Quantity</dt><dd>${escapeHtml(order.quantity)}</dd>
      <dt>Sizes</dt><dd>${escapeHtml(order.sizes || "Not specified")}</dd><dt>Materials</dt><dd>${escapeHtml(order.materials || "Not specified")}</dd>
      <dt>Colors</dt><dd>${escapeHtml(order.colors || "Not specified")}</dd><dt>Quality standards</dt><dd>${escapeHtml(order.quality_standards || "Not specified")}</dd>
      <dt>Packaging / labeling</dt><dd>${escapeHtml(order.packaging || "Not specified")}</dd><dt>Certifications</dt><dd>${escapeHtml(order.certifications || "Not specified")}</dd><dt>Measurements</dt><dd>${escapeHtml(order.measurement_details || "Not specified")}</dd><dt>Tolerance</dt><dd>${escapeHtml(order.tolerance || "Not specified")}</dd>
      <dt>Delivery destination</dt><dd>${escapeHtml(order.destination || "Not specified")}</dd><dt>Delivery address</dt><dd>${escapeHtml(order.shipping_address || "Not specified")}</dd><dt>Specifications</dt><dd>${escapeHtml(order.specifications)}</dd>
      <dt>Target date</dt><dd>${escapeHtml(order.target_date || "Not specified")}</dd></dl>
      ${order.quote ? `<h2>Formal quote (${escapeHtml(order.quote_status)})</h2><dl><dt>Quoted total</dt><dd>${escapeHtml(order.quote.currency)} ${Number(order.quote.total_price).toFixed(2)}</dd><dt>Minimum quantity</dt><dd>${escapeHtml(order.quote.minimum_order_quantity)}</dd><dt>Sample cost</dt><dd>${escapeHtml(order.quote.currency)} ${Number(order.quote.sample_cost || 0).toFixed(2)}</dd><dt>Shipping estimate</dt><dd>${escapeHtml(order.quote.currency)} ${Number(order.quote.shipping_estimate || 0).toFixed(2)}</dd><dt>Production time</dt><dd>${escapeHtml(order.quote.production_days)} days</dd><dt>Payment terms</dt><dd>${escapeHtml(order.quote.payment_terms)}</dd><dt>Quote valid through</dt><dd>${escapeHtml(String(order.quote.valid_until).slice(0, 10))}</dd></dl>` : "<p>No formal quote has been issued yet.</p>"}
      <h2>Order value and payment</h2><dl><dt>${order.quote_status === "accepted" ? "Accepted total" : "Buyer budget estimate"}</dt><dd>${escapeHtml(order.currency || "USD")} ${Number(order.estimated_amount).toFixed(2)}</dd>
      <dt>Payment plan</dt><dd>${order.payment_plan === "full" ? "Full payment" : "50% advance"} — ${escapeHtml(order.currency || "USD")} ${Number(order.payment_due).toFixed(2)}</dd>
      <dt>Payment status</dt><dd>${escapeHtml(order.payment_status)}. Payments are confirmed only after server-side gateway validation.</dd></dl>
      <h2>Status history</h2><ul>${history || "<li>No updates yet.</li>"}</ul></body></html>`;
    popup.document.write(printableOrder);
    popup.document.close();
  }

  function downloadPaymentReceipt(order, payment) {
    const popup = window.open("", "_blank", "width=760,height=600");
    if (!popup) return;
    popup.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Payment receipt ${escapeHtml(payment.transaction_id)}</title><style>body{font:16px Arial,sans-serif;max-width:720px;margin:48px auto;color:#17202a}.card{border:1px solid #ddd;border-radius:10px;padding:28px}dt{font-weight:bold;margin-top:16px}dd{margin:5px 0}</style></head><body><button onclick="window.print()">Print / Save as PDF</button><main class="card"><h1>TexTech payment receipt</h1><p>Payment received for buying-house order.</p><dl><dt>Order reference</dt><dd>${escapeHtml(order.id)}</dd><dt>Product</dt><dd>${escapeHtml(order.product_type)}</dd><dt>Buying house</dt><dd>${escapeHtml(order.buying_house_name)}</dd><dt>Transaction reference</dt><dd>${escapeHtml(payment.transaction_id)}</dd><dt>Amount paid</dt><dd>${escapeHtml(payment.currency)} ${Number(payment.amount).toFixed(2)}</dd><dt>Payment status</dt><dd>${escapeHtml(payment.status)}</dd><dt>Validated at</dt><dd>${escapeHtml(payment.paid_at ? new Date(payment.paid_at).toLocaleString() : "")}</dd></dl></main></body></html>`);
    popup.document.close();
  }

  async function askEmergencyAi(event) {
    event.preventDefault();
    const question = aiQuestion.trim();
    if (!question) return;
    setAiQuestion("");
    setAiMessages((current) => [...current, { role: "user", text: question }]);
    try {
      const result = await apiRequest("/api/buyer/emergency-support", {
        method: "POST",
        body: JSON.stringify({ question })
      });
      setAiMessages((current) => [...current, { role: "assistant", text: result.answer }]);
    } catch (error) {
      setAiMessages((current) => [...current, { role: "assistant", text: `${error.message} For urgent order help, open the order details and contact the buying house or submit an issue report.` }]);
    }
  }

  async function requestQuote(event) {
    event.preventDefault();
    if (!selectedFabric) return;
    const form = new FormData(event.currentTarget);
    await runAction(async () => {
      await apiRequest("/api/buyer/quotations", {
        method: "POST",
        body: JSON.stringify({
          supplier_id: selectedFabric.supplier_id,
          fabric_id: selectedFabric.id,
          quantity: Number(form.get("quoteQuantity")),
          expected_delivery_date: form.get("deliveryDate")
        })
      });
      setSelectedFabric(null);
    }, "Quotation request submitted.");
  }

  async function requestCustomQuote(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(form.entries());
    await runAction(async () => {
      await apiRequest("/api/buyer/quotations", {
        method: "POST",
        body: JSON.stringify({
          supplier_id: values.supplierId,
          specifications: {
            fabric_type: values.fabricType,
            composition: values.composition,
            gsm: values.gsm,
            colour: values.colour
          },
          quantity: Number(values.quantity),
          expected_delivery_date: values.deliveryDate
        })
      });
      setShowCustomQuote(false);
    }, "Custom quotation request submitted.");
  }

  async function updateProfile(event) {
    event.preventDefault();
    await runAction(async () => {
      await apiRequest("/api/profile", {
        method: "PUT",
        body: JSON.stringify({
          ...profile,
          public_email: profile.public_email.trim() || null
        })
      });
    }, "Profile saved.");
  }

  async function updateMessage(event) {
    event.preventDefault();
    const messageForm = event.currentTarget;
    const form = new FormData(messageForm);
    await runAction(async () => {
      await apiRequest("/api/buyer/messages", {
        method: "POST",
        body: JSON.stringify({
          recipient_id: form.get("recipientId"),
          context_type: form.get("contextType"),
          context_id: form.get("contextId"),
          body: form.get("body")
        })
      });
      messageForm.reset();
    }, "Message sent.");
  }

  async function quotationAction(id, action) {
    await runAction(async () => {
      await apiRequest(`/api/buyer/quotations/${id}/${action}`, { method: "POST" });
    }, `Quotation ${action}ed.`);
  }

  async function removeCartItem(id) {
    await runAction(async () => {
      await apiRequest(`/api/buyer/cart/items/${id}`, { method: "DELETE" });
    }, "Item removed from cart.");
  }

  async function checkoutCart() {
    setLoading(true);
    setMessage("");
    try {
      const result = await apiRequest("/api/buyer/cart/checkout", { method: "POST" });
      setCart([]);
      setSection("orders");
      setOrders(await apiRequest("/api/buyer/orders").then((data) => data.items));
      setMessage(`${result.orders.length} order${result.orders.length === 1 ? "" : "s"} created. Payment is pending.`);
      setMessageType("success");
    } catch (error) {
      setMessage(error.message);
      setMessageType("error");
    } finally {
      setLoading(false);
    }
  }

  function openMessage(contextType, contextId, recipientId) {
    setMessageContext({ contextType, contextId, recipientId });
    setSection("messages");
    setMessage("");
  }

  const sections = [
    ...(isBuyingHouse
      ? [["house-workspace", "Orders & issues"], ["notifications", `Notifications${unreadNotifications ? ` (${unreadNotifications})` : ""}`], ["profile", "Public profile"]]
      : [
          ["overview", "Overview"],
          ["buying-houses", "Buying houses"],
          ["compare-houses", "Compare houses"],
          ["saved", "Saved items"],
          ["notifications", `Notifications${unreadNotifications ? ` (${unreadNotifications})` : ""}`],
          ["buying-house-orders", "Buying house orders"],
          ["fabrics", "Find fabrics"],
          ["cart", "Cart"],
          ["quotations", "Quotations"],
          ["orders", "Orders"],
          ["shipments", "Delivery tracking"],
          ["messages", "Messages"],
          ["profile", "Profile"]
        ])
  ];

  return (
    <main className="buyer-shell">
      <header className="buyer-header">
        <div>
          <span className="eyebrow">TEXTECH BUYER PORTAL</span>
          <h1>Welcome, {account.full_name}</h1>
          {account.account_type === "foreign_buyer" && account.buyer_approval_status !== "approved" && (
            <p className="approval-banner">
              {account.buyer_approval_status === "rejected"
                ? "Your buyer account was not approved. Contact an administrator before requesting quotations or placing orders."
                : "Your buyer account is pending administrator approval. Quotations and orders are unavailable until approval."}
            </p>
          )}
        </div>
        <button className="buyer-logout" type="button" onClick={onLogout}>
          <LogOut size={17} /> Log out
        </button>
      </header>

      <nav className="buyer-nav" aria-label="Buyer dashboard">
        {sections.map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={section === id ? "active" : ""}
            onClick={() => { setMessage(""); setSection(id); }}
          >
            {label}
          </button>
        ))}
      </nav>

      {message && <div className={`buyer-message ${messageType}`} role={messageType === "error" ? "alert" : "status"}>{message}</div>}

      {section === "overview" && (
        <section className="buyer-section">
          <div className="buyer-section-heading"><div><span className="eyebrow">BUYER WORKSPACE</span><h2>Overview</h2></div><Bell size={22} /></div>
          <div className="buyer-overview-grid">
            <button type="button" onClick={() => setSection("quotations")}><strong>{quotations.filter((quote) => ["pending", "quoted"].includes(quote.status)).length}</strong><span>Open quotations</span></button>
            <button type="button" onClick={() => setSection("orders")}><strong>{orders.filter((order) => order.payment_status !== "paid").length + buyingHouseOrders.filter((order) => order.payment_status !== "paid").length}</strong><span>Orders needing payment</span></button>
            <button type="button" onClick={() => setSection("shipments")}><strong>{shipments.filter((item) => item.status !== "delivered").length}</strong><span>Active shipments</span></button>
            <button type="button" onClick={() => setSection("notifications")}><strong>{unreadNotifications}</strong><span>Unread updates</span></button>
          </div>
          <div className="overview-latest">
            <div className="overview-title"><h3>Recent updates</h3><button type="button" onClick={() => setSection("notifications")}>All notifications</button></div>
            {notifications.slice(0, 5).map((item) => <article className="notification-row" key={item.id}><span className={`notification-dot${item.read ? " read" : ""}`} /><div><strong>{item.title}</strong><p>{item.body}</p><time>{item.created_at ? new Date(item.created_at).toLocaleString() : ""}</time></div></article>)}
            {!notifications.length && <p className="buyer-empty">Order, payment and shipment updates will appear here.</p>}
          </div>
          <div className="overview-shortcuts">
            <button className="buyer-primary" type="button" onClick={() => setSection("buying-houses")}>Explore buying houses</button>
            <button className="buyer-secondary" type="button" onClick={() => setSection("fabrics")}>Browse fabric marketplace</button>
          </div>
        </section>
      )}

      {section === "notifications" && (
        <section className="buyer-section">
          <div className="buyer-section-heading"><div><span className="eyebrow">ORDER ACTIVITY</span><h2>Notifications</h2></div><Bell size={22} /></div>
          {unreadNotifications > 0 && <button className="buyer-secondary" type="button" onClick={markNotificationsRead}>Mark all as read</button>}
          {notifications.map((item) => <article className={`notification-row${item.read ? " notification-read" : ""}`} key={item.id}>
            <span className={`notification-dot${item.read ? " read" : ""}`} /><div><strong>{item.title}</strong><p>{item.body}</p><time>{item.created_at ? new Date(item.created_at).toLocaleString() : ""}</time></div>
            {item.order_id && <button type="button" onClick={() => setSection("buying-house-orders")}>View orders</button>}
          </article>)}
          {!notifications.length && <p className="buyer-empty">No notifications yet.</p>}
        </section>
      )}

      {section === "saved" && (
        <section className="buyer-section">
          <div className="buyer-section-heading"><div><span className="eyebrow">SHORTLIST</span><h2>Saved items</h2></div><Heart size={22} /></div>
          {savedItems.map((item) => {
            const target = item.item_type === "buying_house"
              ? buyingHouses.find((house) => house.id === item.item_id)
              : listings.find((fabric) => fabric.id === item.item_id);
            return <article className="buyer-row" key={savedKey(item.item_type, item.item_id)}>
              <div><strong>{target?.name || "Saved item"}</strong><p>{item.item_type === "buying_house" ? "Buying house" : target?.type || "Fabric listing"}{target?.country ? ` · ${target.country}` : ""}</p></div>
              <div className="buyer-row-actions">
                {item.item_type === "buying_house" && target && <button type="button" onClick={() => openBuyingHouse(target)}>View profile</button>}
                {item.item_type === "fabric" && <button type="button" onClick={() => setSection("fabrics")}>Browse listing</button>}
                <button type="button" onClick={() => toggleSaved(item.item_type, item.item_id)}>Remove</button>
              </div>
            </article>;
          })}
          {!savedItems.length && <p className="buyer-empty">Save buying houses or fabric listings to build your shortlist.</p>}
        </section>
      )}

      {section === "compare-houses" && (
        <section className="buyer-section">
          <div className="buyer-section-heading"><div><span className="eyebrow">SIDE-BY-SIDE</span><h2>Compare buying houses</h2></div><Building2 size={22} /></div>
          <p>Select up to three profiles. Compare their scale, services, product focus, factory network and contact details before sending a requirement.</p>
          <div className="house-tags">{buyingHouses.filter((house) => house.can_order).map((house) => <label className="compare-house-option" key={house.id}><input type="checkbox" checked={selectedCompareIds.includes(house.id)} onChange={() => setSelectedCompareIds((current) => current.includes(house.id) ? current.filter((id) => id !== house.id) : current.length < 3 ? [...current, house.id] : current)} />{house.name}</label>)}</div>
          {comparedHouses.length > 0 && <div className="compare-table-wrap"><table><thead><tr><th>Profile</th>{comparedHouses.map((house) => <th key={house.id}>{house.name}</th>)}</tr></thead><tbody>
            {[
              ["Location", (house) => house.country],
              ["Established", (house) => house.established],
              ["Industry profile", (house) => house.rank],
              ["Buyer programs", (house) => house.buyers],
              ["Team size", (house) => house.people],
              ["Annual volume", (house) => house.volume],
              ["Product specialties", (house) => house.specialties.join(", ")],
              ["Services", (house) => house.services.join(", ")],
              ["Branches", (house) => house.branches.join(", ")],
              ["Factory network", (house) => house.factories.join(", ")],
              ["Description", (house) => house.description],
              ["Contact", (house) => [house.contact_person, house.public_email, house.public_phone, house.website].filter(Boolean).join(" · ")],
            ].map(([label, value]) => <tr key={label}><th scope="row">{label}</th>{comparedHouses.map((house) => <td key={house.id}>{value(house) || "Not provided"}</td>)}</tr>)}
            <tr><th scope="row">Next step</th>{comparedHouses.map((house) => <td key={house.id}><button type="button" className="buyer-primary" onClick={() => { setSelectedBuyingHouse(house); setSection("buying-house-order-request"); }}>Send requirement</button></td>)}</tr>
          </tbody></table></div>}
          {!buyingHouses.length && <p className="buyer-empty">Buying-house profiles will appear here when available.</p>}
        </section>
      )}

      {section === "house-workspace" && isBuyingHouse && (
        <section className="buyer-section">
          <div className="buyer-section-heading"><div><span className="eyebrow">BUYING HOUSE WORKSPACE</span><h2>Orders & issue reports</h2></div><Building2 size={22} /></div>
          <h3>Buyer orders</h3>
          {managedHouseOrders.map((order) => (
            <article className="house-managed-order" key={order.id}>
              <div><strong>{order.product_type}</strong><p>Order {order.id} · {order.buyer_name} / {order.buyer_organization} · {order.quantity} units</p><p>{order.currency} {Number(order.estimated_amount).toFixed(2)} · payment {order.payment_status}</p><p className="order-specification-preview">{order.specifications}</p></div>
              <div className="buyer-row-actions"><button type="button" onClick={() => openHouseOrderDetails(order)}>Order details & messages</button></div>
              {order.quote_status !== "accepted" && order.status !== "cancelled" && <form className="house-order-status-form" onSubmit={(event) => submitManagedQuote(event, order)}>
                <h4>{order.quote_status === "quoted" ? "Send a revised quote" : "Prepare formal quote"}</h4>
                <label>Total quoted price<input name="totalPrice" type="number" min="0.01" step="0.01" required defaultValue={order.quote?.total_price} /></label>
                <label>Currency<select name="currency" defaultValue={order.quote?.currency || "USD"}><option>USD</option><option>BDT</option></select></label>
                <label>Minimum order quantity<input name="minimumOrderQuantity" type="number" min="1" required defaultValue={order.quote?.minimum_order_quantity || order.quantity} /></label>
                <label>Sample cost<input name="sampleCost" type="number" min="0" step="0.01" defaultValue={order.quote?.sample_cost || 0} /></label>
                <label>Production time (days)<input name="productionDays" type="number" min="1" required defaultValue={order.quote?.production_days || 45} /></label>
                <label>Shipping estimate<input name="shippingEstimate" type="number" min="0" step="0.01" defaultValue={order.quote?.shipping_estimate || 0} /></label>
                <label>Quote valid through<input name="validUntil" type="date" min={TODAY} required defaultValue={order.quote?.valid_until?.slice?.(0, 10)} /></label>
                <label>Payment terms<input name="paymentTerms" minLength="3" maxLength="1000" required defaultValue={order.quote?.payment_terms || "50% advance; remaining balance before shipment"} /></label>
                <label>Quote notes<input name="note" maxLength="2000" defaultValue={order.quote?.note || ""} /></label>
                <button className="buyer-primary" type="submit">Send quote to buyer</button>
              </form>}
              <form className="house-order-status-form" onSubmit={(event) => updateManagedHouseOrder(event, order)}>
                <label>Next milestone<select name="status" defaultValue={HOUSE_NEXT_STATUSES[order.status]?.[0] || order.status} disabled={!HOUSE_NEXT_STATUSES[order.status]?.length}>{(HOUSE_NEXT_STATUSES[order.status] || []).map((status) => <option key={status} value={status}>{status.replaceAll("_", " ")}</option>)}</select></label>
                <label>Buyer update<input name="note" maxLength="1000" placeholder="Optional progress detail" /></label>
                <label>Expected milestone date<input name="expectedDate" type="date" min={TODAY} /></label>
                <button className="buyer-primary" type="submit" disabled={!HOUSE_NEXT_STATUSES[order.status]?.length}>Update milestone</button>
              </form>
              {["quality_check", "shipped"].includes(order.status) && <form className="house-order-status-form" onSubmit={(event) => updateManagedTracking(event, order)}>
                <h4>Shipment tracking</h4>
                <label>Carrier<input name="carrier" required defaultValue={order.tracking?.carrier || ""} /></label>
                <label>Tracking number<input name="trackingReference" required defaultValue={order.tracking?.tracking_reference || ""} /></label>
                <label>Carrier tracking link<input name="trackingUrl" type="url" defaultValue={order.tracking?.tracking_url || ""} /></label>
                <label>Dispatch date<input name="dispatchedAt" type="date" defaultValue={order.tracking?.dispatched_at || ""} /></label>
                <label>Estimated arrival<input name="estimatedArrival" type="date" defaultValue={order.tracking?.estimated_arrival || ""} /></label>
                <button className="buyer-primary" type="submit">Save tracking details</button>
              </form>}
            </article>
          ))}
          {!managedHouseOrders.length && <p className="buyer-empty">Buyer orders will appear here when submitted.</p>}
          <h3>Open buyer issues</h3>
          {houseIssues.map((issue) => <article className="house-managed-order" key={issue.id}>
            <strong>{issue.title} · {issue.category}</strong><p>Order {issue.order_id} · {issue.description}</p><p>Status: {issue.status}</p>
            <form className="house-order-status-form" onSubmit={(event) => updateManagedIssue(event, issue)}>
              <label>Status<select name="status" defaultValue={issue.status === "open" ? "in_review" : issue.status}><option value="in_review">In review</option><option value="resolved">Resolved</option><option value="closed">Closed</option></select></label>
              <label>Response to buyer<input name="response" maxLength="2000" defaultValue={issue.response} required /></label>
              <button className="buyer-primary" type="submit">Send update</button>
            </form>
          </article>)}
          {!houseIssues.length && <p className="buyer-empty">No buyer issues reported.</p>}
        </section>
      )}

      {section === "buying-houses" && (
        <section className="buyer-section">
          <div className="buyer-section-heading"><div><span className="eyebrow">VERIFIED SOURCING PARTNERS</span><h2>Buying houses</h2></div><Building2 size={24} /></div>
          <p className="section-intro">Explore each partner, review its services, and place a specification-based product order.</p>
          <div className="house-grid">
            {buyingHouses.map((house) => (
              <article className="house-card" key={house.id}>
                {house.image && <img className="house-card-image" src={house.image} alt={`${house.name} office or production`} loading="lazy" />}
                <div className="house-card-top">
                  <span className={house.is_sample || !house.verified ? "sample-badge" : "verified-badge"}>
                    {house.is_sample ? "Demo sample" : house.verified ? "Verified account" : "Directory profile"}
                  </span>
                  {house.country && <span>{house.country}</span>}
                </div>
                <h3>{house.name}</h3><p className="house-country">{house.country}</p>
                <p>{house.description}</p>
                <div className="house-tags">{house.specialties.slice(0, 3).map((item) => <span key={item}>{item}</span>)}</div>
                <div className="fabric-actions">
                  <button className="buyer-primary" type="button" onClick={() => openBuyingHouse(house)}>View buying house</button>
                  {house.can_order && <button type="button" aria-pressed={isSaved("buying_house", house.id)} onClick={() => toggleSaved("buying_house", house.id)}><Heart size={16} fill={isSaved("buying_house", house.id) ? "currentColor" : "none"} />{isSaved("buying_house", house.id) ? "Saved" : "Save"}</button>}
                  {house.can_order && <button type="button" onClick={() => setSelectedCompareIds((current) => current.includes(house.id) ? current.filter((id) => id !== house.id) : current.length < 3 ? [...current, house.id] : current)}>{selectedCompareIds.includes(house.id) ? "Remove comparison" : "Compare"}</button>}
                </div>
              </article>
            ))}
          </div>
          {!buyingHouses.length && <p className="buyer-empty">No verified buying houses are available yet.</p>}
        </section>
      )}

      {section === "buying-house-order-request" && (
        <section className="buyer-section house-request-page">
          <button className="buyer-secondary" type="button" onClick={() => setSection("buying-houses")}>Back to buying houses</button>
          {selectedBuyingHouse ? <>
            <div className="buyer-section-heading"><div><span className="eyebrow">PRODUCT REQUEST</span><h2>Order from {selectedBuyingHouse.name}</h2></div><Building2 size={24} /></div>
            <p className="section-intro">Describe your product requirements. The buying house will receive the order and can update its progress in TexTech.</p>
            <div className="house-request-profile"><strong>{selectedBuyingHouse.name}</strong><span>{selectedBuyingHouse.country}</span>{selectedBuyingHouse.public_email && <a href={`mailto:${selectedBuyingHouse.public_email}`}>{selectedBuyingHouse.public_email}</a>}</div>
            <form key={`${selectedBuyingHouse.id}-${draftVersion}`} className="house-order-form house-order-page-form" onChange={(event) => {
              const values = Object.fromEntries(new FormData(event.currentTarget).entries());
              window.localStorage.setItem(orderDraftKey, JSON.stringify(values));
            }} onSubmit={submitBuyingHouseOrder}>
              <h3>Buyer requirements</h3>
              <label>Product name / type<input name="productType" required maxLength="150" defaultValue={orderDraft.productType || ""} /></label>
              <label>Product category<input name="category" maxLength="100" placeholder="Knitwear, denim, outerwear..." defaultValue={orderDraft.category || ""} /></label>
              <label>Quantity<input name="quantity" type="number" min="1" max="1000000" required defaultValue={orderDraft.quantity || ""} /></label>
              <label>Sizes / size range<input name="sizes" maxLength="500" placeholder="Size breakdown or size chart reference" defaultValue={orderDraft.sizes || ""} /></label>
              <label>Materials<input name="materials" maxLength="1000" placeholder="Fiber, composition, fabric or trims" defaultValue={orderDraft.materials || ""} /></label>
              <label>Colors<input name="colors" maxLength="500" placeholder="Color names or Pantone codes" defaultValue={orderDraft.colors || ""} /></label>
              <label>Quality standards<input name="qualityStandards" maxLength="1000" placeholder="Inspection level, certifications, testing needs" defaultValue={orderDraft.qualityStandards || ""} /></label>
              <label>Packaging and labeling<input name="packaging" maxLength="1000" placeholder="Individual packing, carton marks, labels" defaultValue={orderDraft.packaging || ""} /></label>
              <label>Required certifications<input name="certifications" maxLength="1000" placeholder="GOTS, OEKO-TEX, BSCI, or other requirements" defaultValue={orderDraft.certifications || ""} /></label>
              <label>Measurement details<input name="measurementDetails" maxLength="2000" placeholder="Measurement chart or grading requirements" defaultValue={orderDraft.measurementDetails || ""} /></label>
              <label>Quantity / quality tolerance<input name="tolerance" maxLength="500" placeholder="For example, quantity ±3%, AQL 2.5" defaultValue={orderDraft.tolerance || ""} /></label>
              <label>Delivery destination<input name="destination" maxLength="300" placeholder="City, country, or port" defaultValue={orderDraft.destination || ""} /></label>
              <label>Delivery address<input name="shippingAddress" maxLength="1000" placeholder="Full address or freight forwarder details" defaultValue={orderDraft.shippingAddress || ""} /></label>
              <label className="house-requirements-field">Full specification<textarea name="specifications" minLength="1" maxLength="5000" required placeholder="Material, composition, size, colour, packaging, quality standard, quantity tolerance..." defaultValue={orderDraft.specifications || ""} /></label>
              <label>Target delivery date<input name="targetDate" type="date" min={TODAY} defaultValue={orderDraft.targetDate || ""} /></label>
              <label>Budget estimate (USD)<input name="estimatedAmount" type="number" min="0.01" step="0.01" max="100000000" required defaultValue={orderDraft.estimatedAmount || ""} /></label>
              <label>Payment plan<select name="paymentPlan" defaultValue={orderDraft.paymentPlan || "50_percent"}><option value="50_percent">50% advance by card</option><option value="full">Full payment by card</option></select></label>
              <p className="payment-note">Submit the requirements first. Then choose Pay securely to pay the advance or full amount through SSLCOMMERZ. Card details are entered on the provider’s secure page.</p>
              <div className="house-request-actions"><button type="button" onClick={() => setSection("buying-houses")}>Cancel</button><button type="button" onClick={(event) => saveOrderDraft(selectedBuyingHouse.id, event.currentTarget.form)}>Save draft</button><button className="buyer-primary" type="submit" disabled={loading}>{loading ? "Submitting…" : "Submit requirements"}</button></div>
            </form>
          </> : <p className="buyer-empty">Choose an orderable buying house from the directory first.</p>}
        </section>
      )}

      {section === "buying-house-orders" && (
        <section className="buyer-section">
          <div className="buyer-section-heading"><div><span className="eyebrow">YOUR PRODUCT REQUESTS</span><h2>Buying house orders</h2></div><ShoppingBag size={24} /></div>
          {buyingHouseOrders.map((order) => (
            <article className="buyer-row house-order-row" key={order.id}>
              <div><strong>{order.product_type}</strong><p>{order.buying_house_name} · {order.quantity} units · {order.payment_plan === "full" ? "Full payment" : "50% advance"}</p><span className={`status-pill status-${order.status}`}>{order.status.replaceAll("_", " ")}</span><p>Quote: {order.quote_status || "requested"} · Payment: {order.payment_status} · paid {order.currency} {Number(order.amount_paid || 0).toFixed(2)}</p>{order.budget_estimate > 0 && <p>Buyer budget estimate: USD {Number(order.budget_estimate).toFixed(2)}</p>}
                <ol className="mini-milestones">{(order.status_history || []).slice(-4).map((item, index) => <li key={`${index}-${item.status}`}><strong>{item.status.replaceAll("_", " ")}</strong><span>{item.note}{item.expected_date ? ` · Expected ${String(item.expected_date).slice(0, 10)}` : ""}</span></li>)}</ol>
              </div>
              {order.quote && <div className="quote-panel"><h3>Formal quote · {order.quote_status}</h3><p>{order.quote.currency} {Number(order.quote.total_price).toFixed(2)} total · MOQ {order.quote.minimum_order_quantity} · {order.quote.production_days} production days</p><p>Sample {order.quote.currency} {Number(order.quote.sample_cost || 0).toFixed(2)} · shipping estimate {order.quote.currency} {Number(order.quote.shipping_estimate || 0).toFixed(2)}</p><p>Payment terms: {order.quote.payment_terms}</p><p>Valid through {String(order.quote.valid_until).slice(0, 10)}{order.quote.note ? " · " + order.quote.note : ""}</p>{order.quote_status === "quoted" && <div className="buyer-row-actions"><button className="buyer-primary" type="button" onClick={() => decideHouseQuote(order, "accept")}>Accept quote</button><button type="button" onClick={() => decideHouseQuote(order, "reject")}>Decline / request revision</button></div>}</div>}
              <div className="buyer-row-actions"><span>{order.quote_status !== "accepted" ? "No payment due yet" : order.payment_status !== "paid" ? `${order.currency} ${Number(order.payment_due).toFixed(2)} due` : "Paid in full"}</span>{order.quote_status === "accepted" && order.payment_status !== "paid" && <button className="buyer-primary" type="button" onClick={() => beginPayment(order, "buying_house")} disabled={loading}>Pay securely</button>}{order.quote_status !== "accepted" && <span>Awaiting accepted quote</span>}<button type="button" onClick={() => openHouseOrderDetails(order)}>View full order</button><button type="button" onClick={() => downloadHouseOrderPdf(order)}>Download PDF</button></div>
            </article>
          ))}
          {!buyingHouseOrders.length && <p className="buyer-empty">No buying-house orders have been submitted.</p>}
        </section>
      )}

      {section === "fabrics" && (
        <section className="buyer-section">
          <div className="buyer-section-heading">
            <div><span className="eyebrow">APPROVED LISTINGS</span><h2>Fabric marketplace</h2></div>
            <ShoppingBag size={23} />
          </div>
          <label className="currency-select">Display currency
            <select value={currency} onChange={(event) => setCurrency(event.target.value)}>
              <option value="USD">USD</option>
              <option value="BDT">BDT</option>
            </select>
          </label>
          <button className="buyer-secondary" type="button" onClick={() => { setSelectedFabric(null); setShowCustomQuote((visible) => !visible); }}>
            {showCustomQuote ? "Close custom request" : "Request custom fabric"}
          </button>
          <div className="catalog-controls">
            <label>
              <ArrowDownUp size={16} />
              Sort by
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                <option value="recommended">Recommended</option>
                <option value="name">Fabric name</option>
                <option value="price">Lowest price</option>
                <option value="moq">Lowest MOQ</option>
              </select>
            </label>
            <span>{listings.length} listing{listings.length === 1 ? "" : "s"}</span>
          </div>
          <form className="fabric-filters" onSubmit={(event) => {
            event.preventDefault();
            loadListings().catch((error) => { setMessage(error.message); setMessageType("error"); });
          }}>
            {[
              ["keyword", "Keyword"],
              ["min_gsm", "GSM from"],
              ["max_gsm", "GSM to"],
              ["colour", "Colour"],
              ["min_price", "Price from (USD)"],
              ["max_price", "Price to (USD)"],
              ["min_moq", "MOQ from"],
              ["max_moq", "MOQ to"],
            ].map(([key, label]) => (
              <label key={key}>{label}
                <input
                  type={["min_gsm", "max_gsm", "min_price", "max_price", "min_moq", "max_moq"].includes(key) ? "number" : "search"}
                  min="0"
                  value={filters[key]}
                  onChange={(event) => setFilters((current) => ({ ...current, [key]: event.target.value }))}
                />
              </label>
            ))}
            <label>Type
              <select value={filters.fabric_type} onChange={(event) => setFilters((current) => ({ ...current, fabric_type: event.target.value }))}>
                <option value="">All types</option>
                {optionsFor("type").map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>Composition
              <select value={filters.composition} onChange={(event) => setFilters((current) => ({ ...current, composition: event.target.value }))}>
                <option value="">All compositions</option>
                {optionsFor("composition").map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>Season
              <select value={filters.season} onChange={(event) => setFilters((current) => ({ ...current, season: event.target.value }))}>
                <option value="">Any season</option>
                {optionsFor("season_suitability").flatMap((value) => (Array.isArray(value) ? value : [value]))
                  .filter((value, index, all) => all.indexOf(value) === index)
                  .map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label>Supplier / company
              <select value={filters.supplier_id} onChange={(event) => setFilters((current) => ({ ...current, supplier_id: event.target.value }))}>
                <option value="">All suppliers</option>
                {suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
              </select>
            </label>
            <label>Availability
              <select value={filters.availability} onChange={(event) => setFilters((current) => ({ ...current, availability: event.target.value }))}>
                <option value="">Any</option>
                <option value="available">Available</option>
                <option value="limited">Limited</option>
                <option value="pre_order">Pre-order</option>
              </select>
            </label>
            <button className="buyer-primary" type="submit"><Search size={16} /> Search</button>
            <button className="buyer-filter-reset" type="button" onClick={clearFilters}>Clear filters</button>
          </form>

          {selectedFabric && (
            <form className="quote-panel" onSubmit={requestQuote}>
              <button className="quote-close" type="button" onClick={() => setSelectedFabric(null)}>Close</button>
              <h3>Request a quotation: {selectedFabric.name}</h3>
              <label>Quantity <input name="quoteQuantity" type="number" min={selectedFabric.moq === "Unavailable" ? 1 : selectedFabric.moq} defaultValue={selectedFabric.moq === "Unavailable" ? 1 : selectedFabric.moq} required /></label>
              <label>Expected delivery date <input name="deliveryDate" type="date" min={TODAY} required /></label>
              <button className="buyer-primary" type="submit" disabled={loading}>Submit request</button>
            </form>
          )}

          {showCustomQuote && (
            <form className="quote-panel custom-quote-panel" onSubmit={requestCustomQuote}>
              <h3>Request a custom quotation</h3>
              <label>Supplier account ID <input name="supplierId" minLength="24" maxLength="24" required /></label>
              <label>Fabric type <input name="fabricType" required /></label>
              <label>Composition <input name="composition" required /></label>
              <label>GSM <input name="gsm" inputMode="numeric" required /></label>
              <label>Colour <input name="colour" required /></label>
              <label>Quantity <input name="quantity" type="number" min="1" required /></label>
              <label>Expected delivery date <input name="deliveryDate" type="date" min={TODAY} required /></label>
              <button className="buyer-primary" type="submit" disabled={loading}>Submit custom request</button>
            </form>
          )}

          {selectedFabrics.length > 0 && (
            <section className="fabric-compare" aria-label="Fabric comparison">
              <div className="compare-heading">
                <div><span className="eyebrow">SIDE-BY-SIDE</span><h3>Compare fabrics <span>{selectedFabrics.length}/3</span></h3></div>
                <button type="button" onClick={() => setSelectedFabricIds([])}><X size={14} /> Clear selection</button>
              </div>
              <div className="compare-table-wrap">
                <table>
                  <thead><tr><th>Specification</th>{selectedFabrics.map((fabric) => <th key={fabric.id}>{fabric.name}</th>)}</tr></thead>
                  <tbody>
                    {[
                      ["Type", (fabric) => fabric.type],
                      ["Composition", (fabric) => fabric.composition],
                      ["GSM", (fabric) => fabric.gsm],
                      ["Colour", (fabric) => fabric.colour],
                      ["Price", (fabric) => currency === "USD"
                        ? fabric.price_usd === "Unavailable" ? "Unavailable" : `USD ${fabric.price_usd} / ${fabric.price_basis}`
                        : fabric.price_bdt === "Unavailable" ? "Unavailable" : `BDT ${fabric.price_bdt} / ${fabric.price_basis}`],
                      ["MOQ", (fabric) => fabric.moq],
                      ["Availability", (fabric) => fabric.availability],
                      ["Supplier", (fabric) => fabric.supplier.name]
                    ].map(([label, value]) => (
                      <tr key={label}><th scope="row">{label}</th>{selectedFabrics.map((fabric) => <td key={fabric.id}>{value(fabric)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <div className="fabric-grid">
            {sortedListings.map((fabric) => (
              <article className={`fabric-card${selectedFabricIds.includes(fabric.id) ? " is-selected" : ""}`} key={fabric.id}>
                <label className="compare-select">
                  <input
                    type="checkbox"
                    checked={selectedFabricIds.includes(fabric.id)}
                    onChange={() => toggleCompare(fabric)}
                    aria-label={`Select ${fabric.name} to compare`}
                  />
                  Compare
                </label>
                <span className="fabric-type">{fabric.type}</span>
                <h3>{fabric.name}</h3>
                <p>{fabric.composition} · {fabric.gsm} GSM · {fabric.colour}</p>
                <dl>
                  <div><dt>Price</dt><dd>{currency === "USD"
                    ? fabric.price_usd === "Unavailable" ? "Unavailable" : `USD ${fabric.price_usd}`
                    : fabric.price_bdt === "Unavailable" ? "Unavailable" : `BDT ${fabric.price_bdt}`} / {fabric.price_basis}</dd></div>
                  <div><dt>MOQ</dt><dd>{fabric.moq}</dd></div>
                  <div><dt>Availability</dt><dd>{fabric.availability}</dd></div>
                  <div><dt>Lead time</dt><dd>{fabric.lead_time_days === "Unavailable" ? fabric.lead_time_days : `${fabric.lead_time_days} days`}</dd></div>
                  <div><dt>Supplier</dt><dd>{fabric.supplier.name}</dd></div>
                  <div><dt>Certificates</dt><dd>{Array.isArray(fabric.supplier.approved_certificates) ? fabric.supplier.approved_certificates.join(", ") : fabric.supplier.approved_certificates}</dd></div>
                </dl>
                <label className="quantity-field">Quantity
                  <input
                    type="number"
                    min={typeof fabric.moq === "number" ? fabric.moq : 1}
                    value={quantities[fabric.id] ?? (typeof fabric.moq === "number" ? fabric.moq : 1)}
                    onChange={(event) => setQuantities((current) => ({ ...current, [fabric.id]: event.target.value }))}
                  />
                </label>
                <div className="fabric-actions">
                  <button type="button" onClick={() => addToCart(fabric)} disabled={loading}>Add to cart</button>
                  <button type="button" onClick={() => placeOrder(fabric)} disabled={loading}>Order</button>
                  <button type="button" onClick={() => { setShowCustomQuote(false); setSelectedFabric(fabric); }}>Request quote</button>
                  <button type="button" aria-pressed={isSaved("fabric", fabric.id)} onClick={() => toggleSaved("fabric", fabric.id)}><Heart size={16} fill={isSaved("fabric", fabric.id) ? "currentColor" : "none"} />{isSaved("fabric", fabric.id) ? "Saved" : "Save"}</button>
                </div>
              </article>
            ))}
            {!listings.length && <p className="buyer-empty">No approved listings match all selected filters.</p>}
          </div>
        </section>
      )}

      {section === "cart" && (
        <section className="buyer-section"><h2>Your server-saved cart</h2>
          {cart.map((item) => <article className="buyer-row" key={item.id}>
            <div><strong>{item.name}</strong><p>{item.quantity} units · {item.price === "Unavailable" ? item.price : `$${item.price}`}</p></div>
            <button type="button" onClick={() => removeCartItem(item.id)} disabled={loading}>Remove</button>
          </article>)}
          {!cart.length && <p className="buyer-empty">Your cart is empty.</p>}
          {cart.length > 0 && <button className="buyer-primary" type="button" onClick={checkoutCart} disabled={loading}>Checkout cart</button>}
        </section>
      )}

      {section === "quotations" && (
        <section className="buyer-section"><h2>Quotation requests</h2>
          {[...quotations].sort((left, right) => {
            if (left.currency !== right.currency) return left.currency.localeCompare(right.currency);
            const leftPrice = typeof left.quoted_price === "number" ? left.quoted_price : Number.POSITIVE_INFINITY;
            const rightPrice = typeof right.quoted_price === "number" ? right.quoted_price : Number.POSITIVE_INFINITY;
            return leftPrice - rightPrice;
          }).map((quote) => <article className="buyer-row" key={quote.id}>
            <div><strong>{quote.fabric_name}</strong><p>{quote.quantity} units · {quote.status} · {quote.currency} {quote.quoted_price} {quote.price_basis}</p></div>
            <div className="buyer-row-actions">
              {quote.status === "quoted" && <>
                <button type="button" onClick={() => quotationAction(quote.id, "accept")} disabled={loading}>Accept & order</button>
                <button type="button" onClick={() => quotationAction(quote.id, "reject")} disabled={loading}>Reject</button>
              </>}
              <button type="button" onClick={() => openMessage("quotation", quote.id, quote.supplier_id)}>Message supplier</button>
            </div>
          </article>)}
          {!quotations.length && <p className="buyer-empty">No quotation requests yet.</p>}
        </section>
      )}

      {section === "orders" && (
        <section className="buyer-section"><h2>Your orders</h2>
          {orders.map((order) => <article className="buyer-row" key={order.id}>
            <div><strong>{order.fabric_name}</strong><p>{order.quantity} units · {order.currency} {order.unit_price} · {order.status}{order.pre_order ? " · Pre-order" : ""}</p></div>
            <div className="buyer-row-actions">
              <span>{order.payment_status}</span>
              {order.payment_status !== "paid" && <button type="button" onClick={() => beginPayment(order)} disabled={loading}>Pay securely</button>}
              <button type="button" onClick={() => openMessage("order", order.id, order.supplier_id)}>Message supplier</button>
            </div>
          </article>)}
          {!orders.length && <p className="buyer-empty">No orders yet.</p>}
        </section>
      )}

      {section === "shipments" && (
        <section className="buyer-section"><h2>Delivery tracking</h2>
          {shipments.map((shipment) => <article className="buyer-row" key={`${shipment.order_id}-${shipment.tracking_reference}`}>
            <div><strong>Order {shipment.order_id}</strong><p>{shipment.carrier} · {shipment.tracking_reference}</p></div><span>{shipment.status}</span>
          </article>)}
          {!shipments.length && <p className="buyer-empty">Shipment tracking will appear here when a supplier dispatches an order.</p>}
        </section>
      )}

      {section === "messages" && (
        <section className="buyer-section"><h2>Messages</h2>
          <form
            className="buyer-form"
            onSubmit={updateMessage}
            key={messageContext ? `${messageContext.contextType}-${messageContext.contextId}` : "new-message"}
          >
            <label>Supplier account ID <input name="recipientId" minLength="24" maxLength="24" defaultValue={messageContext?.recipientId || ""} required /></label>
            <label>Related to
              <select name="contextType" defaultValue={messageContext?.contextType || "quotation"}><option value="quotation">Quotation</option><option value="order">Order</option></select>
            </label>
            <label>Quotation or order ID <input name="contextId" minLength="24" maxLength="24" defaultValue={messageContext?.contextId || ""} required /></label>
            <label>Message <textarea name="body" maxLength="5000" required /></label>
            <button className="buyer-primary" type="submit" disabled={loading}>Send message</button>
          </form>
          {messages.map((item) => <article className="buyer-row" key={item.id}>
            <div><strong>{item.context_type === "buying_house_order" ? "Buying-house order conversation" : `${item.context_type} conversation`}</strong><p>{item.body}</p></div>
            <div className="buyer-row-actions">
              <time>{new Date(item.created_at).toLocaleString()}</time>
              {item.context_type === "buying_house_order"
                ? <button type="button" onClick={() => openHouseOrderDetails({ id: item.context_id })}>Open order conversation</button>
                : <button type="button" onClick={() => openMessage(item.context_type, item.context_id, item.sender_id === account.user_id ? item.recipient_id : item.sender_id)}>Reply</button>}
            </div>
          </article>)}
        </section>
      )}

      {section === "profile" && (
        <section className="buyer-section"><div className="buyer-section-heading"><h2>Profile</h2><UserRound size={22} /></div>
          <form className="buyer-form" onSubmit={updateProfile}>
            {[
              ["full_name", "Name"],
              ["organization", "Organization"],
              ["phone", "Phone number"],
              ["address", "Address"]
            ].map(([key, label]) => <label key={key}>{label}
              <input value={profile[key]} onChange={(event) => setProfile((current) => ({ ...current, [key]: event.target.value }))} required={key !== "address"} />
            </label>)}
            {account.account_type === "buying_house" && (
              <div className="public-house-profile-fields">
                <h3>Public buying-house profile</h3>
                <p className="field-hint">These details are visible to foreign buyers in the buying-house directory.</p>
                {[
                  ["country", "Operating country"],
                  ["website", "Company website"],
                  ["contact_person", "Public contact person"],
                  ["public_email", "Public contact email"],
                  ["public_phone", "Public contact phone"]
                ].map(([key, label]) => <label key={key}>{label}
                  <input type={key === "public_email" ? "email" : "text"} value={profile[key] || ""} onChange={(event) => setProfile((current) => ({ ...current, [key]: event.target.value }))} />
                </label>)}
                <label>Company profile
                  <textarea maxLength="1500" value={profile.description || ""} onChange={(event) => setProfile((current) => ({ ...current, description: event.target.value }))} />
                </label>
                {[
                  ["services", "Services"],
                  ["specialties", "Product specialties"],
                  ["success_stories", "Success stories / case studies"]
                ].map(([key, label]) => <label key={key}>{label} (one per line)
                  <textarea value={(profile[key] || []).join("\n")} onChange={(event) => setProfile((current) => ({ ...current, [key]: event.target.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean) }))} />
                </label>)}
              </div>
            )}
            <button className="buyer-primary" type="submit" disabled={loading}>Save profile</button>
          </form>
        </section>
      )}

      {selectedBuyingHouse && section !== "buying-house-order-request" && (
        <div className="house-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedBuyingHouse(null); }}>
          <section className="house-detail" role="dialog" aria-modal="true" aria-label={`${selectedBuyingHouse.name} details`}>
            <button className="house-detail-close" type="button" onClick={() => setSelectedBuyingHouse(null)} aria-label="Close"><X size={20} /></button>
            <span className={selectedBuyingHouse.is_sample || !selectedBuyingHouse.verified ? "sample-badge" : "verified-badge"}>{selectedBuyingHouse.is_sample ? "Demo sample — not a real company" : selectedBuyingHouse.verified ? "Verified buying-house account" : "Directory profile"}</span>
            {selectedBuyingHouse.image && <img className="house-detail-image" src={selectedBuyingHouse.image} alt={`${selectedBuyingHouse.name} office or production`} />}
            <h2>{selectedBuyingHouse.name}</h2><p className="house-country">{selectedBuyingHouse.country}</p>
            <p>{selectedBuyingHouse.description || "This buying house has not added a company description yet."}</p>
            {selectedBuyingHouse.tagline && <p className="house-tagline">{selectedBuyingHouse.tagline}</p>}
            <dl className="house-profile-facts">
              {selectedBuyingHouse.established && <div><dt>Established</dt><dd>{selectedBuyingHouse.established}</dd></div>}
              {selectedBuyingHouse.rank && <div><dt>Industry profile</dt><dd>{selectedBuyingHouse.rank}</dd></div>}
              {selectedBuyingHouse.buyers != null && <div><dt>Buyer programs</dt><dd>{selectedBuyingHouse.buyers}</dd></div>}
              {selectedBuyingHouse.people != null && <div><dt>Team size</dt><dd>{selectedBuyingHouse.people}</dd></div>}
              {selectedBuyingHouse.volume && <div><dt>Annual volume</dt><dd>{selectedBuyingHouse.volume}</dd></div>}
            </dl>
            <div className="house-detail-columns">
              <div><h3>Services</h3>{selectedBuyingHouse.services.length ? <ul>{selectedBuyingHouse.services.map((service) => <li key={service}>{service}</li>)}</ul> : <p>Services not provided.</p>}</div>
              <div><h3>Product specialties</h3>{selectedBuyingHouse.specialties.length ? <div className="house-tags">{selectedBuyingHouse.specialties.map((item) => <span key={item}>{item}</span>)}</div> : <p>Specialties not provided.</p>}</div>
            </div>
            <section className="house-success-stories"><h3>Experience and success stories</h3>
              {selectedBuyingHouse.success_stories.length ? <ul>{selectedBuyingHouse.success_stories.map((story, index) => <li key={`${index}-${story}`}>{story}</li>)}</ul> : <p>No case studies published yet.</p>}
            </section>
            {(selectedBuyingHouse.branches.length > 0 || selectedBuyingHouse.factories.length > 0) && <div className="house-detail-columns">
              {selectedBuyingHouse.branches.length > 0 && <div><h3>Branches</h3><ul>{selectedBuyingHouse.branches.map((branch) => <li key={branch}>{branch}</li>)}</ul></div>}
              {selectedBuyingHouse.factories.length > 0 && <div><h3>Factory network</h3><ul>{selectedBuyingHouse.factories.map((factory) => <li key={factory}>{factory}</li>)}</ul></div>}
            </div>}
            <section className="house-public-contact"><h3>Public contact</h3>
              {selectedBuyingHouse.contact_person && <p>Contact person: {selectedBuyingHouse.contact_person}</p>}
              {selectedBuyingHouse.public_email && <a href={`mailto:${selectedBuyingHouse.public_email}`}>Email {selectedBuyingHouse.public_email}</a>}
              {selectedBuyingHouse.public_phone && <a href={`tel:${selectedBuyingHouse.public_phone}`}>Call {selectedBuyingHouse.public_phone}</a>}
              {selectedBuyingHouse.website && /^https?:\/\//i.test(selectedBuyingHouse.website) && <a href={selectedBuyingHouse.website} target="_blank" rel="noreferrer">Company website</a>}
              {!selectedBuyingHouse.public_email && !selectedBuyingHouse.public_phone && !selectedBuyingHouse.website && <p>No public contact details provided.</p>}
            </section>
            <section className="house-success-stories"><h3>Verified buyer reviews</h3>
              {houseReviews.map((review) => <article className="public-review" key={review.id}><strong>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)} · {review.buyer_name}</strong><p>{review.comment}</p><time>{review.created_at ? new Date(review.created_at).toLocaleDateString() : ""}</time></article>)}
              {!houseReviews.length && !selectedBuyingHouse.is_sample && <p>No verified completed-order reviews yet.</p>}
            </section>
            <div className="house-detail-actions">
              {selectedBuyingHouse.can_order && <button className="buyer-primary" type="button" onClick={() => setSection("buying-house-order-request")}>Order / Send specification</button>}
              {!selectedBuyingHouse.can_order && !selectedBuyingHouse.is_sample && <p className="field-hint">Orders are available after this profile is linked to a verified buying-house account.</p>}
              {selectedBuyingHouse.is_sample && <p className="field-hint">This is a sample directory profile. Requests can be submitted, but its listed contact may be example data.</p>}
            </div>
          </section>
        </div>
      )}

      {selectedHouseOrder && (
        <div className="house-detail-backdrop order-detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedHouseOrder(null); }}>
          <section className="house-detail order-detail" role="dialog" aria-modal="true" aria-label="Order details">
            <button className="house-detail-close" type="button" onClick={() => setSelectedHouseOrder(null)} aria-label="Close"><X size={20} /></button>
            <span className="eyebrow">ORDER CONFIRMATION</span>
            <h2>{selectedHouseOrder.product_type}</h2>
            <p>Order reference: <strong>{selectedHouseOrder.id}</strong></p>
            <p>Status: <span className="status-pill">{selectedHouseOrder.status.replaceAll("_", " ")}</span> · Payment: {selectedHouseOrder.payment_status}</p>
            <div className="house-detail-columns">
              <div><h3>Buying house</h3><p>{selectedHouseOrder.buying_house_name}</p><p>{selectedHouseOrder.buying_house_contact_person}</p><p>{selectedHouseOrder.buying_house_email}</p><p>{selectedHouseOrder.buying_house_phone}</p></div>
              <div><h3>Buyer</h3><p>{selectedHouseOrder.buyer_name || account.full_name}</p><p>{selectedHouseOrder.buyer_organization || account.organization}</p><p>{selectedHouseOrder.buyer_email}</p><p>{selectedHouseOrder.buyer_phone}</p></div>
            </div>
            <h3>Product specification</h3>
            <dl className="order-detail-facts"><div><dt>Product</dt><dd>{selectedHouseOrder.product_type}</dd></div><div><dt>Quantity</dt><dd>{selectedHouseOrder.quantity}</dd></div><div><dt>Target date</dt><dd>{selectedHouseOrder.target_date || "Not specified"}</dd></div><div><dt>Specification</dt><dd>{selectedHouseOrder.specifications}</dd></div></dl>
            <dl className="order-detail-facts"><div><dt>Sizes</dt><dd>{selectedHouseOrder.sizes || "Not specified"}</dd></div><div><dt>Materials</dt><dd>{selectedHouseOrder.materials || "Not specified"}</dd></div><div><dt>Colors</dt><dd>{selectedHouseOrder.colors || "Not specified"}</dd></div><div><dt>Packaging</dt><dd>{selectedHouseOrder.packaging || "Not specified"}</dd></div><div><dt>Certifications</dt><dd>{selectedHouseOrder.certifications || "Not specified"}</dd></div><div><dt>Tolerance</dt><dd>{selectedHouseOrder.tolerance || "Not specified"}</dd></div><div><dt>Measurement details</dt><dd>{selectedHouseOrder.measurement_details || "Not specified"}</dd></div><div><dt>Delivery address</dt><dd>{selectedHouseOrder.shipping_address || selectedHouseOrder.destination || "Not specified"}</dd></div></dl>
            {selectedHouseOrder.confirmation_snapshot && <p className="payment-note">Buying house confirmed this order on {new Date(selectedHouseOrder.confirmation_snapshot.confirmed_at).toLocaleString()}. The downloadable form contains the confirmed quote and specifications.</p>}
            {selectedHouseOrder.tracking?.tracking_reference && <section className="order-attachments"><h3>Shipment tracking</h3><p>{selectedHouseOrder.tracking.carrier} · {selectedHouseOrder.tracking.tracking_reference}</p><p>Dispatched {selectedHouseOrder.tracking.dispatched_at || "date not provided"} · Estimated arrival {selectedHouseOrder.tracking.estimated_arrival || "not provided"}</p>{selectedHouseOrder.tracking.tracking_url && <a href={selectedHouseOrder.tracking.tracking_url} target="_blank" rel="noreferrer">Open carrier tracking</a>}</section>}
            {!isBuyingHouse && selectedHouseOrder.status === "sample_submitted" && <section className="order-attachments"><h3>Review submitted sample</h3><p>Check the sample photos or documents in Order files, then approve or request a revision.</p><div className="buyer-row-actions"><button className="buyer-primary" type="button" onClick={() => decideSample("approved")}>Approve sample</button><button type="button" onClick={() => decideSample("revision_requested")}>Request revision</button></div></section>}
            {!isBuyingHouse && !["shipped", "completed", "cancelled"].includes(selectedHouseOrder.status) && <section className="order-attachments"><h3>Request an order change</h3><p>Changes are recorded in this order and sent to the buying house for review.</p><form className="order-action-form" onSubmit={submitOrderChange}><label>Describe the change<textarea name="changeMessage" minLength="5" maxLength="2000" required placeholder="What should change and why?" /></label><button className="buyer-primary" type="submit">Send change request</button></form>{(selectedHouseOrder.change_requests || []).map((item, index) => <p key={index}>Change request · {item.status}: {item.message}</p>)}</section>}
            {!isBuyingHouse && selectedHouseOrder.status === "shipped" && <section className="order-attachments"><h3>Confirm delivery</h3><p>Confirm receipt when the shipment arrives. If there is a problem, report it so the buying house can follow up.</p><div className="buyer-row-actions"><button className="buyer-primary" type="button" onClick={() => confirmDelivery(true)}>I received this order</button><button type="button" onClick={() => confirmDelivery(false)}>Report a delivery problem</button></div></section>}
            <h3>Estimated value and payment plan</h3>
              <p>{selectedHouseOrder.quote_status === "accepted" ? "Accepted quote: " : selectedHouseOrder.quote_status === "quoted" ? "Quote awaiting your decision: " : "Buyer budget estimate: "}{selectedHouseOrder.currency || "USD"} {Number(selectedHouseOrder.estimated_amount).toFixed(2)}{selectedHouseOrder.quote_status === "accepted" ? ` total · ${selectedHouseOrder.payment_plan === "full" ? "Full payment" : "50% advance"} (${selectedHouseOrder.currency || "USD"} ${Number(selectedHouseOrder.payment_due).toFixed(2)} currently due)` : ""}</p>
              {selectedHouseOrder.quote && <div className="quote-panel"><h4>Formal quote</h4><p>{selectedHouseOrder.quote.currency} {Number(selectedHouseOrder.quote.total_price).toFixed(2)} total · MOQ {selectedHouseOrder.quote.minimum_order_quantity} · {selectedHouseOrder.quote.production_days} production days</p><p>Sample {selectedHouseOrder.quote.currency} {Number(selectedHouseOrder.quote.sample_cost || 0).toFixed(2)} · Shipping estimate {selectedHouseOrder.quote.currency} {Number(selectedHouseOrder.quote.shipping_estimate || 0).toFixed(2)}</p><p>{selectedHouseOrder.quote.payment_terms}</p><p>Valid through {String(selectedHouseOrder.quote.valid_until).slice(0, 10)}. {selectedHouseOrder.quote.note}</p>{selectedHouseOrder.quote_status === "quoted" && !isBuyingHouse && <div className="buyer-row-actions"><button className="buyer-primary" type="button" onClick={() => decideHouseQuote(selectedHouseOrder, "accept")}>Accept quote</button><button type="button" onClick={() => decideHouseQuote(selectedHouseOrder, "reject")}>Decline / request revision</button></div>}</div>}
              {selectedHouseOrder.quote_history?.filter((entry) => entry.total_price).length > 1 && <section><h4>Quote revision history</h4><ol>{selectedHouseOrder.quote_history.filter((entry) => entry.total_price).map((entry, index) => <li key={`${index}-${entry.submitted_at}`}>{entry.currency} {Number(entry.total_price).toFixed(2)} · valid until {String(entry.valid_until).slice(0, 10)}</li>)}</ol></section>}
            <p className="payment-note">Payment status: {selectedHouseOrder.payment_status}. Payment is confirmed only after server-side gateway validation; TexTech does not store card details.</p>
            {!isBuyingHouse && <section className="order-attachments"><h3>Payment receipts</h3>{orderPayments.map((payment) => <article className="attachment-row" key={payment.transaction_id}><span>{payment.currency} {Number(payment.amount).toFixed(2)} · {payment.status}</span><time>{payment.paid_at ? new Date(payment.paid_at).toLocaleString() : "Awaiting gateway confirmation"}</time>{payment.status === "paid" && <button type="button" onClick={() => downloadPaymentReceipt(selectedHouseOrder, payment)}>Download receipt</button>}</article>)}{!orderPayments.length && <p className="buyer-empty">Payment receipts appear here after a payment attempt.</p>}</section>}
            <h3>Status history</h3>
            <ol className="order-status-history">{(selectedHouseOrder.status_history || []).map((entry, index) => <li key={`${index}-${entry.status}`}><strong>{entry.status.replaceAll("_", " ")}</strong><span>{entry.note}</span><time>{entry.at ? new Date(entry.at).toLocaleString() : ""}</time></li>)}</ol>
            <section className="order-attachments order-conversation">
              <h3>Messages with {isBuyingHouse ? "the buyer" : "the buying house"}</h3>
              <div className="order-message-list">
                {selectedHouseMessages.map((item) => <article className={item.sender_id === account.user_id ? "order-message own-message" : "order-message"} key={item.id}>
                  <strong>{item.sender_id === account.user_id ? "You" : isBuyingHouse ? selectedHouseOrder.buyer_name || "Buyer" : selectedHouseOrder.buying_house_name}</strong>
                  <p>{item.body}</p><time>{item.created_at ? new Date(item.created_at).toLocaleString() : ""}</time>
                </article>)}
                {!selectedHouseMessages.length && <p className="buyer-empty">No messages yet. Send a message to discuss this order.</p>}
              </div>
              <form className="order-action-form" onSubmit={sendHouseOrderMessage}>
                <label>Message<textarea name="body" minLength="1" maxLength="5000" required placeholder="Ask a question or share an update about this order…" /></label>
                <button className="buyer-primary" type="submit">Send message</button>
              </form>
            </section>
            <section className="order-attachments">
              <h3><FileText size={18} /> Order files</h3>
              <p>Share tech packs, artwork, size charts, inspection photos, and approved sample documents. Maximum 10 MB per file.</p>
              <label className="file-upload-control">Upload document
                <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.xlsx,application/pdf,image/png,image/jpeg,image/webp,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => uploadOrderFile(event, selectedHouseOrder.id)} />
              </label>
              {orderFiles.map((file) => <article className="attachment-row" key={file.id}><span>{file.filename}</span><time>{file.created_at ? new Date(file.created_at).toLocaleString() : ""}</time><button type="button" onClick={() => downloadOrderFile(selectedHouseOrder.id, file)}>Download</button></article>)}
              {!orderFiles.length && <p className="buyer-empty">No files attached to this order yet.</p>}
            </section>
            {isBuyingHouse ? (
              <section className="order-attachments"><h3><AlertTriangle size={18} /> Buyer issue reports</h3>
                {orderIssues.map((issue) => <article className="issue-row" key={issue.id}><strong>{issue.title} · {issue.category}</strong><p>{issue.description}</p><p>Status: {issue.status}{issue.response ? ` · ${issue.response}` : ""}</p></article>)}
                {!orderIssues.length && <p className="buyer-empty">No issue reports for this order.</p>}
              </section>
            ) : (
              <section className="order-attachments"><h3><AlertTriangle size={18} /> Report an issue</h3>
                <form className="order-action-form" onSubmit={submitOrderIssue}>
                  <label>Category<select name="category"><option value="quality">Quality</option><option value="delivery">Delivery</option><option value="payment">Payment</option><option value="specification">Specification</option><option value="other">Other</option></select></label>
                  <label>Title<input name="title" minLength="4" maxLength="150" required /></label>
                  <label>Details<textarea name="description" minLength="10" maxLength="4000" required /></label>
                  <button className="buyer-primary" type="submit">Submit issue report</button>
                </form>
                {orderIssues.map((issue) => <article className="issue-row" key={issue.id}><strong>{issue.title} · {issue.category} · {issue.status}</strong><p>{issue.description}</p>{issue.response && <p><b>Buying house response:</b> {issue.response}</p>}</article>)}
              </section>
            )}
            {!isBuyingHouse && selectedHouseOrder.status === "completed" && (
              <section className="order-attachments"><h3><CheckCircle2 size={18} /> Review the buying house</h3>
                <p>Reviews are allowed only after an order is marked completed, and each order can be reviewed once.</p>
                <form className="order-action-form" onSubmit={submitHouseReview}>
                  <label>Rating<select name="rating"><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Okay</option><option value="2">2 — Poor</option><option value="1">1 — Very poor</option></select></label>
                  <label>Your review<textarea name="comment" minLength="10" maxLength="2000" required /></label>
                  <button className="buyer-primary" type="submit">Submit verified review</button>
                </form>
              </section>
            )}
            <div className="house-detail-actions"><button className="buyer-primary" type="button" onClick={() => downloadHouseOrderPdf(selectedHouseOrder)}>{selectedHouseOrder.confirmation_snapshot ? "Download confirmed order form / PDF" : "Download / Print order PDF"}</button>{!isBuyingHouse && <button type="button" onClick={() => reorderHouseOrder(selectedHouseOrder)}>Reorder these specifications</button>}</div>
          </section>
        </div>
      )}

      <div className={`emergency-ai${aiOpen ? " is-open" : ""}`}>
        {aiOpen && <div className="ai-panel"><div className="ai-panel-heading"><span><Sparkles size={17} /> Emergency AI</span><button type="button" onClick={() => setAiOpen(false)}><X size={16} /></button></div><div className="ai-conversation">{aiMessages.map((item, index) => <p key={index} className={item.role}>{item.text}</p>)}</div><form onSubmit={askEmergencyAi}><input value={aiQuestion} onChange={(event) => setAiQuestion(event.target.value)} placeholder="Ask for urgent help..." required /><button type="submit">Send</button></form></div>}
        <button className="ai-launch" type="button" onClick={() => setAiOpen((open) => !open)} aria-label="Open emergency AI"><Bot size={22} /><span>Emergency AI</span></button>
      </div>
    </main>
  );
}
