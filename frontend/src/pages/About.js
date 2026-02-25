import { useNavigate } from "react-router-dom";
import SimplePage from "./SimplePage";
import { Button } from "../components/ui/button";

const About = () => {
  const navigate = useNavigate();

  return (
    <SimplePage title="About Us" subtitle="A fast, QR-based upload workflow designed for modern print shops.">
      <div className="space-y-5 text-gray-700">
        <p>
          <strong>PrintQuick</strong> is a web platform built to help print shops receive customer files quickly and
          reliably. Our objective is to reduce counter delays and streamline the end-to-end flow from file submission to
          printing.
        </p>

        <div>
          <h3 className="text-base font-semibold text-gray-900">Why we built PrintQuick</h3>
          <p className="mt-2">
            In many shops, customers send documents through chat apps or email, which leads to delays, repeated requests,
            and avoidable errors. PrintQuick standardizes the process using a simple QR scan and a dedicated upload page.
          </p>
        </div>

        <div>
          <h3 className="text-base font-semibold text-gray-900">How it works</h3>
          <ol className="mt-2 list-decimal space-y-2 pl-5">
            <li>The operator registers and receives a unique QR code.</li>
            <li>The customer scans the QR and uploads files (no customer account required).</li>
            <li>The operator receives the order instantly on the dashboard for review and printing.</li>
          </ol>
        </div>

        <div>
          <h3 className="text-base font-semibold text-gray-900">Privacy and retention</h3>
          <p className="mt-2">
            PrintQuick is designed for temporary file handling. Orders are time-bound by default and are automatically
            removed after a retention window to reduce long-term storage and protect customer privacy.
          </p>
        </div>

        <div>
          <h3 className="text-base font-semibold text-gray-900">Location</h3>
          <p className="mt-2">Pune, Maharashtra, India</p>
        </div>

        <div className="pt-2">
          <Button onClick={() => navigate("/contact")} className="rounded-full bg-indigo-600 hover:bg-indigo-700">
            Contact
          </Button>
        </div>
      </div>
    </SimplePage>
  );
};

export default About;
