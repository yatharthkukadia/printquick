const path = require("path");

module.exports = {
  plugins: [
    {
      plugin: require("craco-alias"),
      options: {
        source: "jsconfig",
        baseUrl: "./src",
        jsConfigPath: "./jsconfig.json",
      },
    },
  ],
  webpack: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
};
