import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./playground.css";
import "./mock-instagram.css";

createRoot(document.getElementById("app")!).render(<App />);
