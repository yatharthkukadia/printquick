import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { LogOut, QrCode, Package, Clock, Download, Copy, Check } from "lucide-react";
import { toast } from "sonner";
import api from "../utils/api";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";

const Dashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchOrders, 10000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchData = async () => {
    try {
      const [userRes, ordersRes] = await Promise.all([
        api.get("/auth/me"),
        api.get("/orders"),
      ]);
      setUser(userRes.data);
      setOrders(ordersRes.data);
    } catch {
      toast.error("Failed to load data");
    } finally {
      setLoading(false);
    }
  };

  const fetchOrders = async () => {
    try {
      const response = await api.get("/orders");
      setOrders(response.data);
    } catch {
      // silent
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
    toast.success("Logged out successfully");
  };

  const isEntitled = (u) => u?.subscription_status === "active" || u?.subscription_status === "trial";

  const handleCopyLink = () => {
    if (!isEntitled(user)) {
      toast.error("Subscription inactive. Subscribe to enable QR uploads.");
      return;
    }
    if (user?.upload_url) {
      navigator.clipboard.writeText(user.upload_url);
      setCopied(true);
      toast.success("Upload link copied!");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadQR = async () => {
    if (!isEntitled(user)) {
      toast.error("Subscription inactive. Subscribe to enable QR downloads.");
      return;
    }
    if (!user?.qr_code_url) return;
    try {
      const urlToFetch = user.qr_code_url.includes("?")
        ? `${user.qr_code_url}&download=true`
        : `${user.qr_code_url}?download=true`;
      const res = await fetch(urlToFetch);
      if (!res.ok) throw new Error("Failed to fetch QR");
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);

      const a = document.createElement("a");
      a.href = url;
      const safeId = (user.operator_id || "qr").toString().replace(/[^a-zA-Z0-9_-]/g, "");
      a.download = `printquick-qr-${safeId}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      window.URL.revokeObjectURL(url);
      toast.success("QR downloaded");
    } catch {
      toast.error("Failed to download QR");
    }
  };

  const formatTimeAgo = (timestamp) => {
    const now = new Date();
    const time = new Date(timestamp);
    const diff = Math.floor((now - time) / 1000);
    if (diff < 60) return "Just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    return `${Math.floor(diff / 3600)}h ago`;
  };

  const getTimeRemaining = (expiresAt) => {
    const now = new Date();
    const expires = new Date(expiresAt);
    const diff = Math.floor((expires - now) / 1000);
    if (diff <= 0) return "Expired";
    const minutes = Math.floor(diff / 60);
    const seconds = diff % 60;
    return `${minutes}m ${seconds}s`;
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-600 rounded-full flex items-center justify-center">
                <QrCode className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">PrintQuick</h1>
                <p className="text-sm font-semibold text-gray-800">
                  {user?.operator_name || user?.shop_name || "Operator"}
                </p>
                <p className="text-xs text-gray-600">{user?.email}</p>
              </div>
            </div>
            <Button
              onClick={handleLogout}
              variant="ghost"
              className="text-gray-600 hover:text-gray-900"
              data-testid="logout-button"
            >
              <LogOut className="w-5 h-5 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {!isEntitled(user) && (
          <div
            className="mb-6 bg-orange-50 border border-orange-200 text-orange-900 rounded-xl p-4"
            data-testid="subscription-inactive-banner"
          >
            <p className="font-semibold">Subscription inactive</p>
            <p className="text-sm mt-1">
              New QR uploads are blocked until you subscribe. Existing orders (last 15 minutes) will still be available.
            </p>
          </div>
        )}

        {user?.subscription_status === "trial" && user?.trial_ends_at && (
          <div
            className="mb-6 bg-indigo-50 border border-indigo-200 text-indigo-900 rounded-xl p-4"
            data-testid="trial-banner"
          >
            <p className="font-semibold">Free trial active</p>
            <p className="text-sm mt-1">
              Your 30-day trial ends on <span className="font-medium">{new Date(user.trial_ends_at).toLocaleString()}</span>. Subscribe to keep QR uploads enabled.
            </p>
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-1">
            <Card className="qr-card shadow-sm border-0" data-testid="qr-code-card">
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-indigo-600" />
                  Your QR Code
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-white p-4 rounded-xl border border-gray-200">
                  {user?.qr_code_url && (
                    <img
                      src={user.qr_code_url}
                      alt="QR Code"
                      className="w-full h-auto"
                      data-testid="qr-code-image"
                    />
                  )}
                </div>

                <div className="space-y-2">
                  <Button
                    onClick={handleDownloadQR}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white rounded-full"
                    data-testid="download-qr-button"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Download QR
                  </Button>
                  <Button
                    onClick={handleCopyLink}
                    variant="outline"
                    className="w-full border-gray-200 rounded-full"
                    data-testid="copy-link-button"
                  >
                    {copied ? (
                      <>
                        <Check className="w-4 h-4 mr-2 text-green-600" /> Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 mr-2" /> Copy Link
                      </>
                    )}
                  </Button>
                </div>

                <p className="text-xs text-gray-500 text-center">
                  Customers scan this to upload files
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-3">
            <Card className="shadow-sm border-gray-200" data-testid="orders-section">
              <CardHeader>
                <CardTitle className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                  <Package className="w-6 h-6 text-indigo-600" />
                  Recent Orders
                  {orders.length > 0 && (
                    <Badge className="ml-2">{orders.length}</Badge>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {orders.length === 0 ? (
                  <div
                    className="text-center py-16 flex flex-col items-center justify-center min-h-[260px]"
                    data-testid="empty-orders-state"
                  >
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">
                      No orders yet
                    </h3>
                    <p className="text-gray-600">
                      Share your QR code to start receiving print orders
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((order) => (
                      <div
                        key={order.order_id}
                        onClick={() => navigate(`/orders/${order.order_id}`)}
                        className="bg-white border border-gray-100 rounded-xl p-4 cursor-pointer hover:shadow-md transition-shadow"
                        data-testid={`order-item-${order.order_id}`}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-4 flex-1">
                            <div className="w-12 h-12 bg-indigo-100 rounded-lg flex items-center justify-center">
                              <Package className="w-6 h-6 text-indigo-600" />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <div className="flex items-center gap-2 min-w-0">
                                  <h4 className="font-semibold text-gray-900">
                                    Order #{order.order_id}
                                  </h4>
                                  <Badge variant="success">Active</Badge>
                                </div>
                                <p className="text-sm text-gray-600 flex-shrink-0">
                                  {order.files.length} file{order.files.length > 1 ? "s" : ""}
                                </p>
                              </div>
                              <p className="text-sm text-gray-600">
                                Uploaded {formatTimeAgo(order.created_at)}
                              </p>
                            </div>
                          </div>

                          <div className="text-right">
                            <div className="flex items-center gap-1 text-sm text-orange-600">
                              <Clock className="w-4 h-4" />
                              <span className="font-medium">
                                {getTimeRemaining(order.expires_at)}
                              </span>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">remaining</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
