import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./index.css";
import { LoyaltyProvider } from "./services/loyaltyStore.jsx";

createRoot(document.getElementById("root")).render(
  <LoyaltyProvider>
    <App />
  </LoyaltyProvider>
);
