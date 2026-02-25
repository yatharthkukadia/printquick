import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import { Upload, FileText, CheckCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import api from "../utils/api";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";
import { Progress } from "../components/ui/progress";

const CustomerUpload = () => {
  const { operatorId } = useParams();
  const [operatorInfo, setOperatorInfo] = useState(null);
  const [blocked, setBlocked] = useState(false);
  const [blockedMessage, setBlockedMessage] = useState("Subscription inactive");
  const [files, setFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadSuccess, setUploadSuccess] = useState(false);
  const [orderId, setOrderId] = useState(null);
  const [recentOrders, setRecentOrders] = useState([]);
  const [nowTick, setNowTick] = useState(Date.now());
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    fetchOperatorInfo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [operatorId]);

  // Load any previously shown order receipts for this operator from localStorage
  useEffect(() => {
    if (!operatorId) return;
    try {
      const key = `pq_recent_orders_${operatorId}`;
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : [];
      const filtered = Array.isArray(parsed)
        ? parsed.filter((o) => o?.expires_at && new Date(o.expires_at).getTime() > Date.now())
        : [];
      setRecentOrders(filtered);
      localStorage.setItem(key, JSON.stringify(filtered));
    } catch {
      // ignore
    }
  }, [operatorId]);

  // Tick every second so countdowns update + expired receipts disappear
  useEffect(() => {
    const t = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Persist receipts + drop expired
  useEffect(() => {
    if (!operatorId) return;
    const filtered = recentOrders.filter((o) => o?.expires_at && new Date(o.expires_at).getTime() > Date.now());
    if (filtered.length !== recentOrders.length) setRecentOrders(filtered);
    try {
      const key = `pq_recent_orders_${operatorId}`;
      localStorage.setItem(key, JSON.stringify(filtered));
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recentOrders, operatorId, nowTick]);

  const fetchOperatorInfo = async () => {
    try {
      const response = await api.get(`/upload/${operatorId}`);
      setOperatorInfo(response.data);
      setBlocked(false);
    } catch (err) {
      const status = err?.response?.status;
      const detail = err?.response?.data?.detail;
      if (status === 402) {
        setBlocked(true);
        setBlockedMessage(detail || "Subscription inactive");
        // Provide minimal operatorInfo so we can render a page shell
        setOperatorInfo({ operator_id: operatorId, shop_name: null });
        return;
      }
      toast.error("Invalid QR code or operator not found");
    }
  };

  const handleFileSelect = (e) => {
    const selectedFiles = Array.from(e.target.files);
    addFiles(selectedFiles);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const droppedFiles = Array.from(e.dataTransfer.files);
    addFiles(droppedFiles);
  };

  const addFiles = (newFiles) => {
    const allowed = new Set(["pdf","docx","pptx","xlsx","txt","png","jpg","jpeg"]);
    const filtered = newFiles.filter((f) => {
      const ext = f.name.split('.').pop()?.toLowerCase();
      return ext && allowed.has(ext);
    });
    if (filtered.length !== newFiles.length) {
      toast.error("Some files were rejected (allowed: pdf, docx, pptx, xlsx, txt, png, jpg, jpeg)");
    }

    const currentCount = files.length;
    const remainingSlots = 10 - currentCount;
    if (remainingSlots === 0) {
      toast.error("Maximum 10 files allowed");
      return;
    }
    const filesToAdd = filtered.slice(0, remainingSlots);
    const oversized = filesToAdd.filter((f) => f.size > 25 * 1024 * 1024);
    if (oversized.length > 0) {
      toast.error(`${oversized.length} file(s) exceed 25MB limit`);
      return;
    }
    setFiles([...files, ...filesToAdd]);
    if (filtered.length > remainingSlots) {
      toast.warning(`Only ${remainingSlots} more files allowed`);
    }
  };

  const removeFile = (index) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const handleUpload = async () => {
    if (files.length === 0) {
      toast.error("Please select at least one file");
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    const formData = new FormData();
    files.forEach((file) => formData.append("files", file));

    try {
      const progressInterval = setInterval(() => {
        setUploadProgress((prev) => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return 90;
          }
          return prev + 10;
        });
      }, 200);

      const response = await api.post(`/upload/${operatorId}`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      clearInterval(progressInterval);
      setUploadProgress(100);

      const receipt = {
        order_id: response.data.order_id,
        created_at: response.data.created_at,
        expires_at: response.data.expires_at,
      };
      setRecentOrders((prev) => [receipt, ...prev]);

      setOrderId(response.data.order_id);
      setUploadSuccess(true);
      toast.success("Files uploaded successfully!");
    } catch (error) {
      toast.error(error.response?.data?.detail || "Upload failed");
      setUploadProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  const formatTimeRemaining = (expiresAt) => {
    const expires = new Date(expiresAt).getTime();
    const diff = Math.floor((expires - nowTick) / 1000);
    if (diff <= 0) return "Expired";
    const m = Math.floor(diff / 60);
    const s = diff % 60;
    return `${m}m ${s}s`;
  };

  const startNewUpload = () => {
    setFiles([]);
    setUploadProgress(0);
    setUploading(false);
    setUploadSuccess(false);
    setOrderId(null);
  };

  if (!operatorInfo) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 text-indigo-600 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (blocked) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-white flex items-center justify-center p-4">
        <Card className="max-w-md w-full shadow-xl border-0">
          <CardContent className="p-8 text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Uploads are blocked</h2>
            <p className="text-gray-600 mb-2">{blockedMessage || "This print shop’s subscription is inactive."}</p>
            <p className="text-sm text-gray-500">Please contact the operator to renew.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (uploadSuccess) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-white flex items-center justify-center p-4">
        <Card className="max-w-md w-full shadow-xl border-0">
          <CardContent className="p-8 text-center">
            <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
              <CheckCircle className="w-12 h-12 text-green-600" />
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Upload successful!</h2>
            <p className="text-gray-600 mb-6">
              Your files have been sent to the print shop. They will be available for 15 minutes.
            </p>
            <div className="bg-gray-50 rounded-xl p-4 mb-4">
              <p className="text-sm text-gray-600 mb-1">Order ID</p>
              <p className="text-lg font-mono font-semibold text-gray-900">{orderId}</p>
              {recentOrders.find((o) => o.order_id === orderId)?.expires_at && (
                <p className="text-xs text-gray-500 mt-2">
                  Expires in {formatTimeRemaining(recentOrders.find((o) => o.order_id === orderId)?.expires_at)}
                </p>
              )}
            </div>

            {recentOrders.length > 0 && (
              <div className="text-left bg-white border border-gray-100 rounded-xl p-4 mb-6">
                <p className="text-sm font-semibold text-gray-900 mb-2">Your recent uploads</p>
                <div className="space-y-2">
                  {recentOrders.map((o) => (
                    <div key={o.order_id} className="flex items-center justify-between text-sm">
                      <span className="font-mono text-gray-900">#{o.order_id}</span>
                      <span className="text-gray-600">{formatTimeRemaining(o.expires_at)}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-gray-500 mt-3">
                  Keep this page open to track expiry. Orders disappear automatically after expiry.
                </p>
              </div>
            )}

            <Button
              onClick={startNewUpload}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white rounded-full h-12"
              data-testid="upload-another-button"
            >
              Upload more files
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 to-white">
      <div className="max-w-2xl mx-auto px-4 py-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-indigo-600 rounded-full mb-4">
            <Upload className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            {operatorInfo.shop_name || "PrintQuick"}
          </h1>
          <p className="text-gray-600">Upload your documents for printing</p>
        </div>

        <Card className="shadow-lg border-0 mb-6">
          <CardContent className="p-6">
            <div
              className={`upload-zone rounded-xl p-8 text-center ${dragOver ? "dragover" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              data-testid="upload-zone"
            >
              <Upload className="w-12 h-12 text-indigo-600 mx-auto mb-4" />
              <h3 className="text-lg font-semibold text-gray-900 mb-2">Drag & drop files here</h3>
              <p className="text-sm text-gray-600 mb-4">or click to browse</p>

              <input
                type="file"
                multiple
                onChange={handleFileSelect}
                className="hidden"
                id="file-input"
                accept=".pdf,.docx,.pptx,.xlsx,.txt,.png,.jpg,.jpeg"
                data-testid="file-input"
              />
              <label htmlFor="file-input">
                <Button
                  type="button"
                  onClick={() => document.getElementById("file-input").click()}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-full px-8"
                  data-testid="select-files-button"
                >
                  Select Files
                </Button>
              </label>
              <p className="text-xs text-gray-500 mt-4">Max 10 files, 25MB each</p>
            </div>

            {files.length > 0 && (
              <div className="mt-6 space-y-2">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm font-semibold text-gray-900">
                    Selected Files ({files.length}/10)
                  </p>
                  <Button
                    onClick={() => setFiles([])}
                    variant="ghost"
                    className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    data-testid="clear-files-button"
                  >
                    Clear all
                  </Button>
                </div>

                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {files.map((file, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between bg-gray-50 rounded-lg p-3"
                      data-testid={`file-item-${index}`}
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <FileText className="w-5 h-5 text-indigo-600 flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{file.name}</p>
                          <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                        </div>
                      </div>
                      <Button
                        onClick={() => removeFile(index)}
                        variant="ghost"
                        className="text-gray-400 hover:text-red-600 flex-shrink-0"
                        data-testid={`remove-file-${index}`}
                      >
                        ×
                      </Button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {uploading && (
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700">Uploading...</span>
                  <span className="text-sm font-semibold text-indigo-600">{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} className="h-2" />
              </div>
            )}

            {files.length > 0 && !uploading && (
              <Button
                onClick={handleUpload}
                className="w-full mt-6 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full h-12 text-base font-semibold transition-transform hover:scale-105 active:scale-95 shadow-lg shadow-indigo-600/30"
                data-testid="upload-files-button"
              >
                <Upload className="w-5 h-5 mr-2" />
                Upload {files.length} file{files.length > 1 ? "s" : ""}
              </Button>
            )}
          </CardContent>
        </Card>

        <div className="text-center text-sm text-gray-500">
          <p>Files will be automatically deleted after 15 minutes</p>
        </div>
      </div>
    </div>
  );
};

export default CustomerUpload;
