import { useNavigate } from "react-router-dom";
import SimplePage from "./SimplePage";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";

const Pricing = () => {
  const navigate = useNavigate();

  return (
    <SimplePage title="Pricing" subtitle="Simple pricing for print shops. Start with a free trial.">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card className="border border-gray-100 shadow-sm">
          <CardHeader>
            <CardTitle>Free Trial</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-extrabold text-gray-900">₹0</div>
            <div className="mt-1 text-sm text-gray-600">for 30 days</div>

            <ul className="mt-5 list-disc space-y-2 pl-5 text-sm text-gray-700">
              <li>Operator dashboard</li>
              <li>QR code + upload link</li>
              <li>Customer uploads (no app)</li>
              <li>15-minute automatic expiry</li>
            </ul>

            <Button
              onClick={() => navigate("/register")}
              className="mt-6 h-11 w-full rounded-full bg-indigo-600 hover:bg-indigo-700"
            >
              Start free trial
            </Button>
          </CardContent>
        </Card>

        <Card className="border border-indigo-100 shadow-sm">
          <CardHeader>
            <CardTitle>Monthly Plan</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-4xl font-extrabold text-gray-900">₹299</div>
            <div className="mt-1 text-sm text-gray-600">per month</div>

            <ul className="mt-5 list-disc space-y-2 pl-5 text-sm text-gray-700">
              <li>All trial features</li>
              <li>Continue receiving uploads after trial</li>
              <li>Ongoing updates and improvements</li>
              <li>Standard support</li>
            </ul>

            <Button
              onClick={() => navigate("/login")}
              variant="outline"
              className="mt-6 h-11 w-full rounded-full border-gray-200"
            >
              Sign in to subscribe
            </Button>

            <p className="mt-3 text-xs text-gray-500">
              After the trial ends, uploads are blocked until you subscribe.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-8 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
        <h3 className="text-base font-semibold text-gray-900">Need multi-shop pricing?</h3>
        <p className="mt-2 text-sm text-gray-700">
          If you need multiple operators/counters or a custom plan, contact us and we’ll help.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Button onClick={() => navigate("/contact")} className="rounded-full bg-indigo-600 hover:bg-indigo-700">
            Contact
          </Button>
          <Button variant="outline" onClick={() => navigate("/features")} className="rounded-full border-gray-200">
            See features
          </Button>
        </div>
      </div>
    </SimplePage>
  );
};

export default Pricing;
