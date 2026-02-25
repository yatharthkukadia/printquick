import { useNavigate } from "react-router-dom";
import { ArrowLeft, Printer } from "lucide-react";
import { Button } from "../components/ui/button";

const SimplePage = ({ title, subtitle, children }) => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b border-gray-100 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2"
            aria-label="Go to home"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600">
              <Printer className="h-6 w-6 text-white" />
            </div>
            <div className="text-lg font-bold text-gray-900">PrintQuick</div>
          </button>

          <Button variant="outline" onClick={() => navigate(-1)} className="rounded-full border-gray-200">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-extrabold text-gray-900">{title}</h1>
        {subtitle && <p className="mt-2 text-gray-600">{subtitle}</p>}

        <div className="mt-8 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          {children}
        </div>
      </main>

      <footer className="border-t border-gray-100 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-8 text-center text-sm text-gray-500 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} PrintQuick. All rights reserved.
        </div>
      </footer>
    </div>
  );
};

export default SimplePage;
