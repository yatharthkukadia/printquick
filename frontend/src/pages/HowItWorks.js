import SimplePage from "./SimplePage";

const HowItWorks = () => (
  <SimplePage title="How It Works" subtitle="A simple flow designed for speed at the counter.">
    <ol className="list-decimal space-y-2 pl-5 text-gray-700">
      <li>Operator registers and gets a unique QR code</li>
      <li>Customer scans the QR and opens the upload page</li>
      <li>Customer uploads files (PDF, images, Office docs, etc.)</li>
      <li>Operator sees the order instantly on the dashboard</li>
      <li>Orders expire automatically after 15 minutes</li>
    </ol>
  </SimplePage>
);

export default HowItWorks;
