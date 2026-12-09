import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { AuthProvider } from "./auth";
import { useAuth } from "./auth-context";
import App from "./App";
import BuyingHouseExperience from "./BuyingHouseExperience";
import { API_BASE } from "./api";
import { BUYER_ROLES } from "./buyer-roles";
import { Marketplace, Notice } from "./components/Marketplace";
import Directory from "./pages/Directory";
import Storefront from "./pages/Storefront";
import Supplier from "./pages/Supplier";
import FabricDetail from "./pages/FabricDetail";
import "./marketplace.css";
import "./fabrics.css";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

function ProtectedSupplier() {
  const { user, loading, error, refresh } = useAuth();
  const location = useLocation();
  if (loading) return <main className="page-width"><Notice>Checking your session…</Notice></main>;
  if (error) return <main className="page-width"><Notice error>{error}<button onClick={refresh}>Try again</button></Notice></main>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (user.account_type !== "textile_supplier") return <main className="page-width"><Notice error>A supplier account is required to manage a factory.</Notice><Link to="/factories">Explore factories</Link></main>;
  return <Outlet key={user.user_id} />;
}
// Buying-house experience: buyer roles only, using the shared cookie session.
function BuyingHouse() {
  const { user, loading, error, refresh, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  if (loading) return <main className="page-width"><Notice>Checking your session…</Notice></main>;
  if (error) return <main className="page-width"><Notice error>{error}<button onClick={refresh}>Try again</button></Notice></main>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (!BUYER_ROLES.includes(user.account_type)) return <main className="page-width"><Notice error>A buyer or buying-house account is required for this workspace.</Notice><Link to="/factories">Explore factories</Link></main>;
  async function exit() {
    try { await logout(); } catch { /* The session may already be gone; leave either way. */ }
    navigate("/login", { replace: true });
  }
  return <BuyingHouseExperience key={user.user_id} apiBase={API_BASE} user={user} onExit={exit} />;
}
function Entry() {
  const location = useLocation();
  return location.hash.startsWith("#verify-email=") || location.hash.startsWith("#reset-password=") ? <App /> : <Navigate to="/factories" replace />;
}
export default function Router() {
  return <BrowserRouter><AuthProvider><ScrollToTop /><Routes>
    <Route path="/" element={<Entry />} /><Route path="/login" element={<App />} /><Route path="/buying-house" element={<BuyingHouse />} />
    <Route element={<Marketplace />}><Route path="/factories" element={<Directory />} /><Route path="/factories/:slug" element={<Storefront />} /><Route path="/factories/:slug/fabrics/:fabricId" element={<FabricDetail />} />
      <Route element={<ProtectedSupplier />}><Route path="/supplier" element={<Supplier />} /><Route path="/supplier/:section" element={<Supplier />} /><Route path="/supplier/fabrics/:fabricId" element={<Supplier section="fabrics" />} /></Route>
      <Route path="*" element={<main className="page-width"><h1>Page not found</h1><Link to="/factories">Explore factories</Link></main>} />
    </Route>
  </Routes></AuthProvider></BrowserRouter>;
}
