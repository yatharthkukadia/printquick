import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { toast } from "sonner";
import api from "../utils/api";
import { Button } from "../components/ui/button";

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [status, setStatus] = useState("verifying");

  useEffect(() => {
    const run = async () => {
      if (!token) {
        setStatus("missing");
        return;
      }
      try {
        await api.get(`/auth/email/verify?token=${encodeURIComponent(token)}`);
        setStatus("success");
        toast.success("Email verified");
      } catch (e) {
        setStatus("error");
        toast.error(e.response?.data?.detail || "Email verification failed");
      }
    };
    run();
  }, [token]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-8">
      <div className="w-full max-w-md bg-white rounded-2xl shadow p-8 text-center">
        {status === "verifying" && <p className="text-gray-700">Verifying your email…</p>}
        {status === "missing" && <p className="text-gray-700">Missing verification token.</p>}
        {status === "success" && <p className="text-gray-900 font-medium">Your email is verified.</p>}
        {status === "error" && (
          <p className="text-gray-700">This link may be invalid/expired. You can resend from the app.</p>
        )}

        <div className="mt-6">
          <Link to="/dashboard">
            <Button className="w-full rounded-full">Go to Dashboard</Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
