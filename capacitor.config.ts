import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.carbattle.ua",
  appName: "Car Battle UA",
  webDir: "dist",
  backgroundColor: "#0B0F17",
  plugins: {
    CapacitorHttp: { enabled: true },
  },
};

export default config;
