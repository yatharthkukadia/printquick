import SimplePage from "./SimplePage";

const Terms = () => (
  <SimplePage
    title="Terms of Service"
    subtitle="Practical, short, India-friendly draft for PrintQuick (not legal advice)."
  >
    <div className="prose max-w-none prose-gray">
      <h2>Terms of Service</h2>
      <p>
        <strong>Effective date:</strong> [26 Feb 2026]
      </p>
      <p>
        These Terms of Service (“Terms”) govern use of PrintQuick by Operators and Customers. By using PrintQuick, you
        agree to these Terms.
      </p>

      <h3>1) Roles</h3>
      <ul>
        <li>
          <strong>Operator:</strong> a print shop using PrintQuick to receive files.
        </li>
        <li>
          <strong>Customer:</strong> a person uploading files to an Operator via QR/upload link.
        </li>
      </ul>

      <h3>2) The service</h3>
      <p>PrintQuick provides:</p>
      <ul>
        <li>Operator accounts and dashboard</li>
        <li>QR codes/upload links</li>
        <li>Temporary file upload and order tracking</li>
        <li>Preview/conversion features where available</li>
      </ul>

      <h3>3) Accounts (Operators)</h3>
      <p>Operators must:</p>
      <ul>
        <li>Provide accurate registration information</li>
        <li>Keep login credentials secure</li>
        <li>Be responsible for activity under their account</li>
      </ul>
      <p>We may suspend accounts for abuse, fraud, or violations of these Terms.</p>

      <h3>4) Customer uploads</h3>
      <p>Customers can upload files without creating an account. Customers must:</p>
      <ul>
        <li>Upload only content they have the right to share and print</li>
        <li>Not upload illegal, harmful, or infringing content</li>
        <li>Not upload malware or attempt to disrupt the service</li>
      </ul>

      <h3>5) Content and printing responsibility</h3>
      <p>Operators are responsible for:</p>
      <ul>
        <li>How they handle, print, and store customer files</li>
        <li>Complying with local laws and any customer instructions</li>
      </ul>
      <p>Customers are responsible for:</p>
      <ul>
        <li>The content they upload</li>
        <li>Ensuring files are correct and print-ready</li>
      </ul>
      <p>
        PrintQuick is a delivery/transfer tool; we are not a print shop and do not guarantee print quality.
      </p>

      <h3>6) Retention and deletion (important)</h3>
      <p>
        Uploads are <strong>temporary</strong>. Orders/files expire after a retention window (currently ~15 minutes by
        default). You acknowledge that:
      </p>
      <ul>
        <li>Files may be deleted automatically</li>
        <li>You should not use PrintQuick as permanent storage</li>
        <li>We are not liable for losses due to expiry/deletion outside the service’s retention window</li>
      </ul>

      <h3>7) Availability and changes</h3>
      <p>
        We aim for high availability, but the service may be unavailable due to maintenance, outages, or network issues.
        Features may change over time.
      </p>

      <h3>8) Subscriptions and free trials (Operators)</h3>
      <p>If we offer a free trial (e.g., 30 days) and paid subscriptions:</p>
      <ul>
        <li>Trial access may end automatically after the trial period</li>
        <li>Paid features may be blocked until you subscribe</li>
        <li>Pricing and billing terms will be shown at purchase/checkout (when enabled)</li>
      </ul>

      <h3>9) Prohibited use</h3>
      <p>You must not:</p>
      <ul>
        <li>Reverse engineer or exploit the service</li>
        <li>Attempt unauthorized access</li>
        <li>Use the service for illegal activities</li>
        <li>Upload content that violates intellectual property rights</li>
      </ul>

      <h3>10) Limitation of liability</h3>
      <p>To the maximum extent permitted by law:</p>
      <ul>
        <li>PrintQuick is provided “as is”</li>
        <li>We are not liable for indirect, incidental, or consequential damages</li>
        <li>
          Our total liability is limited to the amount paid by the Operator to PrintQuick in the last [30] days (or INR 0
          if no payment)
        </li>
      </ul>

      <h3>11) Termination</h3>
      <p>
        We may terminate or suspend access if you violate these Terms. You may stop using the service at any time.
      </p>

      <h3>12) Governing law</h3>
      <p>
        These Terms are governed by the laws of India. Courts in [Your City/State] will have jurisdiction.
      </p>

      <h3>13) Contact</h3>
      <p>
        Support: <strong>support@printquick.co.in</strong> (replace with your real contact)
      </p>

    </div>
  </SimplePage>
);

export default Terms;
