import { useState, useEffect, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  FileText,
  Image as ImageIcon,
  FileVideo,
  FileAudio,
  File,
  Download,
  Clock,
  AlertCircle,
} from "lucide-react";
import { toast } from "sonner";
import api from "../utils/api";
import { Button } from "../components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "../components/ui/card";
import { Badge } from "../components/ui/badge";
import { Alert, AlertDescription } from "../components/ui/alert";

const OrderDetail = () => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [selectedFileId, setSelectedFileId] = useState(null);
  const selectedFileIdRef = useRef(null);
  const orderRef = useRef(null);
  const [previewError, setPreviewError] = useState({});

  useEffect(() => {
    fetchOrder();

    const t = setInterval(() => {
      const o = orderRef.current;
      if (!o) return;
      const hasPending = (o.files || []).some((f) => f.preview_status === "pending");
      if (hasPending) fetchOrder(true);
    }, 1500);

    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const fetchOrder = async (silent = false) => {
    try {
      const response = await api.get(`/orders/${orderId}`);
      setOrder(response.data);
      orderRef.current = response.data;

      // Initialize selection once (safe against stale closures)
      if (response.data.files.length > 0) {
        const firstId = response.data.files[0].file_id;
        setSelectedFileId((prev) => prev || selectedFileIdRef.current || firstId);
        selectedFileIdRef.current = selectedFileIdRef.current || firstId;
      }
    } catch {
      if (!silent) {
        toast.error("Failed to load order");
        navigate("/dashboard");
      }
    } finally {
      setLoading(false);
    }
  };

  const selectedFile = useMemo(() => {
    if (!order || !selectedFileId) return null;
    return (order.files || []).find((f) => f.file_id === selectedFileId) || null;
  }, [order, selectedFileId]);

  const getFileIcon = (mimeType) => {
    if (mimeType.startsWith("image/")) return ImageIcon;
    if (mimeType.startsWith("video/")) return FileVideo;
    if (mimeType.startsWith("audio/")) return FileAudio;
    if (mimeType.includes("pdf")) return FileText;
    return File;
  };

  const canPreview = (mimeType) =>
    mimeType.startsWith("image/") || mimeType === "application/pdf";

  // NOTE: In the original Emergent code, preview URLs used ?token=...
  // but the backend expects Authorization headers. We'll keep parity here for now.
  const getFileUrl = (fileId, preview = true) => {
    const token = localStorage.getItem("token");
    const previewParam = preview ? "true" : "false";
    return `${api.defaults.baseURL}/orders/${orderId}/files/${fileId}?preview=${previewParam}&token=${token}`;
  };

  const handlePrint = (file) => {
    const mime = file.preview_mime_type || file.mime_type;
    const url = getFileUrl(file.file_id, true);

    if (mime.startsWith("image/")) {
      const w = window.open("", "_blank");
      if (!w) {
        toast.error("Popup blocked. Allow popups to print.");
        return;
      }
      w.document.write(`<html><head><title>Print</title></head><body style="margin:0;display:flex;justify-content:center;align-items:center;">`);
      w.document.write(`<img src="${url}" style="max-width:100%;max-height:100vh;" />`);
      w.document.write(`</body></html>`);
      w.document.close();
      w.focus();
      setTimeout(() => w.print(), 500);
      return;
    }

    if (mime === "application/pdf") {
      const w = window.open(url, "_blank");
      if (!w) {
        toast.error("Popup blocked. Allow popups to print.");
        return;
      }
      // Give the browser time to load the PDF viewer
      setTimeout(() => {
        try {
          w.focus();
          w.print();
        } catch {
          // ignore
        }
      }, 1500);
      return;
    }

    toast.error("Print not available for this file type");
  };

  const handleDownload = (file) => {
    const token = localStorage.getItem("token");
    const url = `${api.defaults.baseURL}/orders/${orderId}/files/${file.file_id}?preview=false`;
    fetch(url, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const link = document.createElement("a");
        link.href = window.URL.createObjectURL(blob);
        link.download = file.filename;
        link.click();
        toast.success("Download started");
      })
      .catch(() => toast.error("Download failed"));
  };

  const handlePreviewError = (fileId) => {
    setPreviewError({ ...previewError, [fileId]: true });
  };

  const formatFileSize = (bytes) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / (1024 * 1024)).toFixed(1) + " MB";
  };

  const formatDate = (timestamp) => new Date(timestamp).toLocaleString();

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
          <p className="text-gray-600">Loading order...</p>
        </div>
      </div>
    );
  }

  if (!order) return null;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                onClick={() => navigate("/dashboard")}
                variant="ghost"
                className="text-gray-600 hover:text-gray-900"
                data-testid="back-to-dashboard-button"
              >
                <ArrowLeft className="w-5 h-5 mr-2" /> Back
              </Button>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Order Details</h1>
                <p className="text-sm text-gray-600">
                  {order.files.length} file{order.files.length > 1 ? "s" : ""}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-orange-600">
              <Clock className="w-5 h-5" />
              <span className="font-semibold">{getTimeRemaining(order.expires_at)}</span>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1">
            <Card className="shadow-sm border-gray-200">
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900">Files</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {order.files.map((file) => {
                  const Icon = getFileIcon(file.mime_type);
                  const isSelected = selectedFileId === file.file_id;
                  return (
                    <div
                      key={file.file_id}
                      onClick={async () => {
                        setSelectedFileId(file.file_id);
                        selectedFileIdRef.current = file.file_id;
                        if (file.preview_status === "pending") {
                          try {
                            await api.post(`/orders/${orderId}/files/${file.file_id}/prepare-preview`);
                          } catch {
                            // ignore; polling / download still works
                          }
                        }
                      }}
                      className={`p-3 rounded-lg cursor-pointer border transition-colors ${
                        isSelected ? "bg-indigo-50 border-indigo-500" : "bg-white border-gray-200"
                      }`}
                      data-testid={`file-list-item-${file.file_id}`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-lg flex items-center justify-center ${
                            isSelected ? "bg-indigo-600" : "bg-gray-100"
                          }`}
                        >
                          <Icon className={`w-5 h-5 ${isSelected ? "text-white" : "text-gray-600"}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 truncate">{file.filename}</p>
                          <p className="text-xs text-gray-500">{formatFileSize(file.size)}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card className="shadow-sm border-gray-200 mt-6">
              <CardHeader>
                <CardTitle className="text-lg font-semibold text-gray-900">Order Info</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-xs text-gray-500 mb-1">Order ID</p>
                  <p className="text-sm font-mono text-gray-900 break-all">{order.order_id}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Uploaded</p>
                  <p className="text-sm text-gray-900">{formatDate(order.created_at)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Expires</p>
                  <p className="text-sm text-gray-900">{formatDate(order.expires_at)}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500 mb-1">Status</p>
                  <Badge variant="success">Active</Badge>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2">
            <Card className="shadow-sm border-gray-200">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg font-semibold text-gray-900">
                    {selectedFile?.filename || "No file selected"}
                  </CardTitle>

                  {/* Parity with Emergent: shows Download even when preview works (this violates spec but matches emergent output) */}
                  {selectedFile && (
                    <div className="flex items-center gap-2">
                      {(() => {
                        const mime = selectedFile.preview_mime_type || selectedFile.mime_type;
                        const printable = mime.startsWith("image/") || mime === "application/pdf";
                        if (!printable) return null;
                        return (
                          <Button
                            onClick={() => handlePrint(selectedFile)}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-full"
                            data-testid="print-file-button"
                          >
                            Print
                          </Button>
                        );
                      })()}

                      <Button
                        onClick={() => handleDownload(selectedFile)}
                        variant="outline"
                        className="border-gray-200 rounded-full"
                        data-testid="download-file-button"
                      >
                        <Download className="w-4 h-4 mr-2" /> Download
                      </Button>
                    </div>
                  )}
                </div>
              </CardHeader>

              <CardContent>
                {!selectedFile ? (
                  <div className="text-center py-16">
                    <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-600">Select a file to preview</p>
                  </div>
                ) : previewError[selectedFile.file_id] ? (
                  <div className="space-y-4" data-testid="preview-error-state">
                    <Alert variant="warning">
                      <AlertDescription className="text-orange-800 flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 text-orange-600" />
                        Preview not available for this file type. Use the download button to view the file.
                      </AlertDescription>
                    </Alert>

                    <div className="text-center py-12">
                      <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                      <p className="text-gray-600 mb-4">{selectedFile.filename}</p>
                      <Button
                        onClick={() => handleDownload(selectedFile)}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-full"
                        data-testid="download-fallback-button"
                      >
                        <Download className="w-4 h-4 mr-2" /> Download File
                      </Button>
                    </div>
                  </div>
                ) : selectedFile.preview_status === "pending" ? (
                  <div className="text-center py-16" data-testid="preview-pending-state">
                    <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                    <p className="text-gray-700 font-medium">Generating preview…</p>
                    <p className="text-sm text-gray-500">This usually takes a few seconds for Office files.</p>
                  </div>
                ) : selectedFile.preview_status === "failed" ? (
                  <div className="space-y-4" data-testid="preview-failed-state">
                    <Alert variant="warning">
                      <AlertDescription className="text-orange-800 flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 text-orange-600" />
                        Preview generation failed. Use download to view the file.
                      </AlertDescription>
                    </Alert>
                  </div>
                ) : canPreview(selectedFile.preview_mime_type || selectedFile.mime_type) ? (
                  <div className="bg-gray-100 rounded-lg overflow-hidden" data-testid="file-preview">
                    {(selectedFile.preview_mime_type || selectedFile.mime_type).startsWith("image/") ? (
                      <img
                        src={getFileUrl(selectedFile.file_id, true)}
                        alt={selectedFile.filename}
                        className="w-full h-auto max-h-[600px] object-contain"
                        onError={() => handlePreviewError(selectedFile.file_id)}
                        data-testid="image-preview"
                      />
                    ) : (selectedFile.preview_mime_type || selectedFile.mime_type) === "application/pdf" ? (
                      <iframe
                        src={getFileUrl(selectedFile.file_id, true)}
                        className="w-full h-[600px] border-0"
                        title={selectedFile.filename}
                        data-testid="pdf-preview"
                      />
                    ) : null}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <Alert variant="warning">
                      <AlertDescription className="text-orange-800 flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 text-orange-600" />
                        Preview not available for this file type. Use the download button to view the file.
                      </AlertDescription>
                    </Alert>
                    <div className="text-center py-12">
                      <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                      <p className="text-gray-600 mb-4">{selectedFile.filename}</p>
                      <Button
                        onClick={() => handleDownload(selectedFile)}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white rounded-full"
                        data-testid="download-only-button"
                      >
                        <Download className="w-4 h-4 mr-2" /> Download File
                      </Button>
                    </div>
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

export default OrderDetail;
