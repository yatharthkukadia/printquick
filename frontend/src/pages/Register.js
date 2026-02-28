import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Mail, Lock, Phone, Store, Printer, User, MapPin, KeyRound } from "lucide-react";
import { toast } from "sonner";
import api from "../utils/api";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";

const Register = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");

  const [formData, setFormData] = useState({
    email: "",
    phone: "",
    operator_name: "",
    location: "",
    password: "",
    shop_name: "",
  });

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/auth/register/request-otp", { phone: formData.phone });
      setOtpSent(true);
      toast.success("OTP sent to your phone");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyAndRegister = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const response = await api.post("/auth/register/verify", { ...formData, otp });
      localStorage.setItem("token", response.data.access_token);
      localStorage.setItem("user", JSON.stringify(response.data.user));
      toast.success("Phone verified! Account created. Please verify your email (check inbox). ");
      navigate("/dashboard");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      {/* Left Side - Image */}
      <div
        className="hidden lg:flex lg:w-1/2 bg-cover bg-center relative"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1768815210987-591340ed69fb?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjY2NzN8MHwxfHNlYXJjaHw0fHxhYnN0cmFjdCUyMDNkJTIwY29sb3JmdWwlMjBzb2Z0JTIwc2hhcGVzJTIwdmlicmFudHxlbnwwfHx8fDE3NzE4MzYxMDF8MA&ixlib=rb-4.1.0&q=85')",
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-600/90 to-pink-500/80"></div>
        <div className="relative z-10 p-12 flex flex-col justify-center">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center">
              <Printer className="w-6 h-6 text-indigo-600" />
            </div>
            <h1 className="text-4xl font-bold text-white">PrintQuick</h1>
          </div>
          <p className="text-2xl font-semibold text-white mb-4">
            Start your print shop <br /> journey today
          </p>
          <p className="text-white/90 text-lg">Get your permanent QR code instantly and start accepting orders.</p>
        </div>
      </div>

      {/* Right Side - Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-gray-50">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-100 rounded-full mb-4">
              <Printer className="w-8 h-8 text-indigo-600" />
            </div>
            <h2 className="text-3xl font-bold text-gray-900 mb-2">Create account</h2>
            <p className="text-gray-600">Join PrintQuick as an operator</p>
          </div>

          <form onSubmit={otpSent ? handleVerifyAndRegister : handleSendOtp} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="operator_name" className="text-sm font-medium text-gray-700">
                Operator Name
              </Label>
              <div className="relative">
                <User className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  id="operator_name"
                  name="operator_name"
                  type="text"
                  placeholder="Your Name"
                  value={formData.operator_name}
                  onChange={handleChange}
                  required
                  disabled={otpSent}
                  className="pl-10 bg-white border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl h-12"
                  data-testid="register-operator-name-input"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-medium text-gray-700">
                Email
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="operator@printshop.com"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  disabled={otpSent}
                  className="pl-10 bg-white border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl h-12"
                  data-testid="register-email-input"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="phone" className="text-sm font-medium text-gray-700">
                Phone
              </Label>
              <div className="relative">
                <Phone className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  placeholder="10-digit number or countrycode+number"
                  value={formData.phone}
                  onChange={handleChange}
                  required
                  disabled={otpSent}
                  className="pl-10 bg-white border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl h-12"
                  data-testid="register-phone-input"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="location" className="text-sm font-medium text-gray-700">
                Location
              </Label>
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  id="location"
                  name="location"
                  type="text"
                  placeholder="City, State"
                  value={formData.location}
                  onChange={handleChange}
                  required
                  disabled={otpSent}
                  className="pl-10 bg-white border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl h-12"
                  data-testid="register-location-input"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="shop_name" className="text-sm font-medium text-gray-700">
                Shop Name <span className="text-gray-400">(Optional)</span>
              </Label>
              <div className="relative">
                <Store className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  id="shop_name"
                  name="shop_name"
                  type="text"
                  placeholder="My Print Shop"
                  value={formData.shop_name}
                  onChange={handleChange}
                  disabled={otpSent}
                  className="pl-10 bg-white border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl h-12"
                  data-testid="register-shop-name-input"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-medium text-gray-700">
                Password
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={handleChange}
                  required
                  disabled={otpSent}
                  className="pl-10 bg-white border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl h-12"
                  data-testid="register-password-input"
                />
              </div>
            </div>

            {otpSent && (
              <div className="space-y-2">
                <Label htmlFor="otp" className="text-sm font-medium text-gray-700">
                  OTP
                </Label>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <Input
                    id="otp"
                    name="otp"
                    type="text"
                    placeholder="Enter OTP"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    required
                    className="pl-10 bg-white border-gray-200 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 rounded-xl h-12"
                    data-testid="register-otp-input"
                  />
                </div>
                <p className="text-xs text-gray-500">
                  Didn’t get it? You can go back and resend after a few seconds.
                </p>
              </div>
            )}

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-12 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-full transition-transform hover:scale-105 active:scale-95 shadow-lg shadow-indigo-600/30"
              data-testid="register-submit-button"
            >
              {loading
                ? otpSent
                  ? "Verifying..."
                  : "Sending OTP..."
                : otpSent
                  ? "Verify & Create account"
                  : "Send OTP"}
            </Button>

            {otpSent && (
              <Button
                type="button"
                variant="outline"
                disabled={loading}
                onClick={() => {
                  setOtpSent(false);
                  setOtp("");
                }}
                className="w-full h-12 rounded-full"
              >
                Edit details
              </Button>
            )}
          </form>

          <div className="mt-6 text-center">
            <p className="text-gray-600">
              Already have an account?{" "}
              <Link to="/login" className="text-indigo-600 hover:text-indigo-700 font-medium" data-testid="login-link">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Register;
