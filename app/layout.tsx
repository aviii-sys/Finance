import "./style.css";
export const metadata = {
  title: "AI-Assisted Equity Research, Financial Statement Analysis & Intrinsic Stock Valuation",
  description: "Compare public filings and test cash flow assumptions.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
