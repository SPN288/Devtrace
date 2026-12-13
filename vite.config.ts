import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "path";

export default defineConfig({
  plugins: [react()],

  base: "./",

  build: {
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, "index.html"),
        devtools: resolve(import.meta.dirname, "devtools.html")
      }
    }
  }
});