import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "nodes-connector/react/styles.css";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
