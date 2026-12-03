import { lazy, Suspense } from "react";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext.jsx";
import { I18nProvider } from "./context/I18nContext.jsx";

const App = lazy(() => import("./App"));
const OfflineApp = lazy(() => import("./OfflineApp"));

export default function AppRoot({ offline }) {
  const loading = <p role="status" className="p-5">DeepStep…</p>;
  if (offline) {
    return <I18nProvider><Suspense fallback={loading}><OfflineApp /></Suspense></I18nProvider>;
  }
  return <BrowserRouter>
    <AuthProvider>
      <I18nProvider><Suspense fallback={loading}><App /></Suspense></I18nProvider>
    </AuthProvider>
  </BrowserRouter>;
}
