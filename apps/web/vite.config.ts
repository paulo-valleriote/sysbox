import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative base: the built app runs from any static server or folder, fully offline.
export default defineConfig({
  base: "./",
  plugins: [react()],
  worker: { format: "es" },
  build: {
    rolldownOptions: {
      output: {
        // Vendor code changes rarely: its own chunks stay cached across app releases and keep each file under the size warning.
        codeSplitting: {
          groups: [
            { name: "react", test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: "xyflow", test: /node_modules[\\/](@xyflow|d3-[^\\/]+|zustand|classcat)[\\/]/ },
            { name: "zod", test: /node_modules[\\/]zod[\\/]/ },
          ],
        },
      },
    },
  },
});
