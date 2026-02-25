import SimplePage from "./SimplePage";

const Features = () => (
  <SimplePage
    title="Features"
    subtitle="Everything you need to run QR-based file uploads for your print shop."
  >
    <ul className="list-disc space-y-2 pl-5 text-gray-700">
      <li>Operator dashboard for recent orders</li>
      <li>Customer upload page (no app required)</li>
      <li>File previews for supported formats</li>
      <li>15-minute automatic expiry/cleanup</li>
      <li>Copy upload link & download QR</li>
      <li>30-day free trial + subscription gating</li>
    </ul>
  </SimplePage>
);

export default Features;
