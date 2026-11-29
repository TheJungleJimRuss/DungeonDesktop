import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import UpdatePrompt from "./offline/UpdatePrompt";
import { registerServiceWorker } from "./offline/updates";
import "./theme/fonts.css";
import "./styles.css";
import { applyTheme, currentTheme } from "./theme/theme";

// First paint already in the right Theme (App keeps it in step afterwards).
applyTheme(currentTheme());
registerServiceWorker();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    <UpdatePrompt />
  </StrictMode>,
);
