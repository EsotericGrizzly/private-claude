import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // The site serves every project from its own folder (/plnost-zivota/), so asset links are relative.
  base: "./",
  plugins: [react()],
});
