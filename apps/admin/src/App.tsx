import { BrowserRouter, Routes } from "react-router-dom";
import { adminRoutes } from "./AdminRoutes.js";
import { AuthProvider } from "./auth/AuthProvider.js";
import "./styles/admin.css";

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>{adminRoutes}</Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
