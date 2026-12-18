import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "NutriTrack — Дневник питания",
        short_name: "NutriTrack",
        theme_color: "#0d0b14",
        background_color: "#0d0b14",
        display: "standalone",
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://10.180.244.102:8001",
    },
  },
});
