import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/health": "http://localhost:8787",
      "/api/auth": "http://localhost:8787",
      "/v1": "http://localhost:8787"
    }
  }
});
