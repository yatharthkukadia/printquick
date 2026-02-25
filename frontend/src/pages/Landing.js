import { useNavigate } from "react-router-dom";
import { QrCode, Upload, Timer, Shield, Printer } from "lucide-react";
import { Button } from "../components/ui/button";
import { Card, CardContent } from "../components/ui/card";

const Landing = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-white to-white">
      <header className="sticky top-0 z-50 border-b border-gray-100 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600">
              <Printer className="h-6 w-6 text-white" />
            </div>
            <div>
              <div className="text-lg font-bold text-gray-900">PrintQuick</div>
              <div className="text-xs text-gray-500">Scan. Upload. Print.</div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => navigate("/login")}>
              Operator Login
            </Button>
            <Button onClick={() => navigate("/register")} className="rounded-full bg-indigo-600 hover:bg-indigo-700">
              Start free trial
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-indigo-100 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700">
                <Timer className="h-4 w-4" />
                Every Second Matters!
              </p>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">
                The fastest way for customers to send print files to your shop.
              </h1>

              <p className="mt-5 text-lg text-gray-600">
                No app required. Customers scan your QR, upload documents, and you receive orders instantly — with 15‑minute
                auto cleanup.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button
                  onClick={() => navigate("/register")}
                  className="h-12 rounded-full bg-indigo-600 px-8 text-base hover:bg-indigo-700"
                >
                  Create operator account
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate("/login")}
                  className="h-12 rounded-full border-gray-200 px-8 text-base"
                >
                  Sign in
                </Button>
              </div>

              <p className="mt-4 text-sm text-gray-500">Includes a 30‑day free trial. Cancel anytime.</p>
            </div>

            <div className="relative">
              <div className="absolute -inset-4 -z-10 rounded-3xl bg-indigo-100/50 blur-2xl" />
              <Card className="border-0 shadow-xl">
                <CardContent className="p-8">
                  <div className="grid grid-cols-1 gap-4">
                    <div className="flex items-start gap-4 rounded-2xl border border-gray-100 bg-white p-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50">
                        <QrCode className="h-6 w-6 text-indigo-600" />
                      </div>
                      <div>
                        <div className="font-semibold text-gray-900">Generate your shop QR</div>
                        <div className="mt-1 text-sm text-gray-600">Put it on your counter, posters, or WhatsApp.</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-4 rounded-2xl border border-gray-100 bg-white p-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50">
                        <Upload className="h-6 w-6 text-indigo-600" />
                      </div>
                      <div>
                        <div className="font-semibold text-gray-900">Customers upload instantly</div>
                        <div className="mt-1 text-sm text-gray-600">PDF, images, Word, Excel, PowerPoint and more.</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-4 rounded-2xl border border-gray-100 bg-white p-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50">
                        <Shield className="h-6 w-6 text-indigo-600" />
                      </div>
                      <div>
                        <div className="font-semibold text-gray-900">Privacy + auto cleanup</div>
                        <div className="mt-1 text-sm text-gray-600">Orders expire after 15 minutes by default.</div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <Card className="border border-gray-100 shadow-sm">
              <CardContent className="p-6">
                <div className="text-sm font-semibold text-gray-900">For print shops</div>
                <p className="mt-2 text-sm text-gray-600">
                  Operator dashboard to view recent orders, preview files, and manage prints.
                </p>
              </CardContent>
            </Card>

            <Card className="border border-gray-100 shadow-sm">
              <CardContent className="p-6">
                <div className="text-sm font-semibold text-gray-900">For customers</div>
                <p className="mt-2 text-sm text-gray-600">
                  Upload from any phone — no app, no account required.
                </p>
              </CardContent>
            </Card>

            <Card className="border border-gray-100 shadow-sm">
              <CardContent className="p-6">
                <div className="text-sm font-semibold text-gray-900">Built for speed</div>
                <p className="mt-2 text-sm text-gray-600">
                  Simple flow designed to reduce counter time and printing delays.
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="mt-10 flex items-center justify-center">
            <Button
              onClick={() => navigate("/register")}
              className="h-12 rounded-full bg-indigo-600 px-10 text-base hover:bg-indigo-700"
            >
              Get started
            </Button>
          </div>
        </section>

        <footer className="border-t border-gray-100 bg-white">
          {/* Reference-style footer section */}
          <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
              <div>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600">
                    <Printer className="h-6 w-6 text-white" />
                  </div>
                  <div className="text-lg font-bold text-gray-900">PrintQuick</div>
                </div>
                <p className="mt-3 text-sm text-gray-600">Every second matters. Built for modern print shops.</p>
              </div>

              <div>
                <div className="text-sm font-semibold text-gray-900">Product</div>
                <ul className="mt-3 space-y-2 text-sm text-gray-600">
                  <li>
                    <a href="/features" className="hover:text-gray-900">
                      Features
                    </a>
                  </li>
                  <li>
                    <a href="/pricing" className="hover:text-gray-900">
                      Pricing
                    </a>
                  </li>
                  <li>
                    <a href="/how-it-works" className="hover:text-gray-900">
                      How it works
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <div className="text-sm font-semibold text-gray-900">Company</div>
                <ul className="mt-3 space-y-2 text-sm text-gray-600">
                  <li>
                    <a href="/about" className="hover:text-gray-900">
                      About us
                    </a>
                  </li>
                  <li>
                    <a href="/contact" className="hover:text-gray-900">
                      Contact
                    </a>
                  </li>
                  <li>
                    <a href="/support" className="hover:text-gray-900">
                      Support
                    </a>
                  </li>
                </ul>
              </div>

              <div>
                <div className="text-sm font-semibold text-gray-900">Legal</div>
                <ul className="mt-3 space-y-2 text-sm text-gray-600">
                  <li>
                    <a href="/privacy" className="hover:text-gray-900">
                      Privacy policy
                    </a>
                  </li>
                  <li>
                    <a href="/terms" className="hover:text-gray-900">
                      Terms of service
                    </a>
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div className="border-t border-gray-100">
            <div className="mx-auto max-w-7xl px-4 py-8 text-center text-sm text-gray-500 sm:px-6 lg:px-8">
              © {new Date().getFullYear()} PrintQuick. All rights reserved.
            </div>
          </div>
        </footer>
      </main>
    </div>
  );
};

export default Landing;
