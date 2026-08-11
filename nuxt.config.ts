import AutoImport from "unplugin-auto-import/vite";
import Components from "unplugin-vue-components/vite";
import { NaiveUiResolver } from "unplugin-vue-components/resolvers";

const defaultApiBase = process.env.NODE_ENV === "development"
  ? "http://127.0.0.1:8080/api"
  : "https://api.project.doh.ink/api";

export default defineNuxtConfig({
  ssr: true,
  telemetry: false,
  compatibilityDate: "2025-07-15",
  nitro: {
    prerender: {
      autoSubfolderIndex: false
    }
  },
  runtimeConfig: {
    public: {
      apiBase: process.env.NUXT_PUBLIC_API_BASE || defaultApiBase,
    },
  },
  devtools: {
    enabled: true,
    timeline: {
      enabled: true,
    },
  },
  modules: [
    "@bg-dev/nuxt-naiveui",
    "@nuxtjs/tailwindcss",
  ],
  vite: {
    plugins: [
      AutoImport({
        imports: [
          {
            "naive-ui": [
              "useDialog",
              "useMessage",
              "useNotification",
              "useLoadingBar",
            ],
          },
        ],
      }),
      Components({
        resolvers: [NaiveUiResolver()],
      }),
    ],
  },
  devServer: {
    host: "0.0.0.0",
    port: 3000,
  },
});
