import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import { viteSingleFile } from "vite-plugin-singlefile";
export default defineConfig({
  root: "apps/web",
  plugins: [tailwindcss(), viteSingleFile()],
  build: {
    outDir: "../../dist/web",
    emptyOutDir: false,
    target: "es2023",
    modulePreload: false,
  },
});
