import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/* La app React vive en client/. En desarrollo, Vite corre en el puerto 5173 y
   hace de proxy de /api hacia el servidor Express (puerto 3001), de modo que
   para el navegador todo es el mismo origen (las cookies de sesión viajan bien).
   En producción NO se usa Vite: `npm run build` genera client/dist y el propio
   Express lo sirve como estático en un único servicio (Railway). */
export default defineConfig({
  root: "client",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:3001",
    },
  },
  build: {
    outDir: "dist", // -> client/dist
    emptyOutDir: true,
  },
});
