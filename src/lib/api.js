import axios from "axios";
import { invoke } from "@tauri-apps/api/core";

export const api = axios.create({
  headers: {
    "Content-Type": "application/json",
  },
});

let baseUrlPromise = null;

api.interceptors.request.use(async (config) => {
  if (!config.baseURL) {
    if (!baseUrlPromise) {
      baseUrlPromise = invoke("get_api_port").then(
        (port) => `http://127.0.0.1:${port}/api`,
      );
    }
    config.baseURL = await baseUrlPromise;
  }

  return config;
});
