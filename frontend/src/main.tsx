import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { MotionConfig } from "framer-motion";
import App from "./App";
import "./i18n/index";
import "./index.css";
import { AuthProvider } from "./store/AuthContext";
import { ThemeProvider } from "./store/ThemeContext";
import { ToastProvider } from "./components/ui/Toast";
import { applyTextScale, readTextScale } from "./design/textScale";
import { initErrorTracking } from "./lib/errorTracking";

// Before the first paint: a page that renders at 17px and then jumps to
// 22px reads as a loading glitch, and on a slow phone it is a visible reflow.
applyTextScale(readTextScale());

// Optional Sentry error tracking (no-op unless VITE_SENTRY_DSN is set).
initErrorTracking();

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ThemeProvider>
        <AuthProvider>
          <ToastProvider>
            <MotionConfig reducedMotion="user">
              <App />
            </MotionConfig>
          </ToastProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

// Register service worker for PWA offline support
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
