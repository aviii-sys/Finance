export default {
  devIndicators: false,
  async rewrites() {
    return process.env.VERCEL
      ? []
      : [
          {
            source: "/api/valuation",
            destination: "http://127.0.0.1:8765/api/valuation",
          },
        ];
  },
};
