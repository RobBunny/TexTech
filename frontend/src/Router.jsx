import { BrowserRouter, Link, Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { useEffect } from "react";
import { AuthProvider } from "./auth";
import { useAuth } from "./auth-context";
import App from "./App";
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
function Entry() {
  const location = useLocation();
  return location.hash.startsWith("#verify-email=") || location.hash.startsWith("#reset-password=") ? <App /> : <Navigate to="/factories" replace />;
}
export default function Router() {
  return <BrowserRouter><AuthProvider><ScrollToTop /><Routes>
    <Route path="/" element={<Entry />} /><Route path="/login" element={<App />} />
    <Route element={<Marketplace />}><Route path="/factories" element={<Directory />} /><Route path="/factories/:slug" element={<Storefront />} /><Route path="/factories/:slug/fabrics/:fabricId" element={<FabricDetail />} />
      <Route element={<ProtectedSupplier />}><Route path="/supplier" element={<Supplier />} /><Route path="/supplier/:section" element={<Supplier />} /><Route path="/supplier/fabrics/:fabricId" element={<Supplier section="fabrics" />} /></Route>
      <Route path="*" element={<main className="page-width"><h1>Page not found</h1><Link to="/factories">Explore factories</Link></main>} />
    </Route>
  </Routes></AuthProvider></BrowserRouter>;
}
