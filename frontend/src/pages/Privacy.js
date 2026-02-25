import SimplePage from "./SimplePage";

const Privacy = () => (
  <SimplePage
    title="Privacy Policy"
    subtitle="Practical, short, India-friendly draft for PrintQuick (not legal advice)."
  >
    <div className="prose max-w-none prose-gray">
      <h2>Privacy Policy</h2>
      <p>
        <strong>Effective date:</strong> [26 Feb 2026]
      </p>
      <p>
        PrintQuick (“we”, “us”, “our”) provides a QR-based file upload service for print shops (“Operators”) and their
        customers (“Customers”). This Privacy Policy explains what data we collect and how we use it.
      </p>

      <h3>1) Information we collect</h3>

      <h4>1.1 Operator account information</h4>
      <p>When an Operator registers, we collect:</p>
      <ul>
        <li>Email address</li>
        <li>Phone number</li>
        <li>Shop name (optional)</li>
        <li>Encrypted password (we do not store your plain password)</li>
      </ul>

      <h4>1.2 Customer upload information</h4>
      <p>Customers do not need to create an account. When a Customer uploads files, we may collect:</p>
      <ul>
        <li>Uploaded files and file metadata (filename, size, type)</li>
        <li>A temporary order identifier (Order ID)</li>
        <li>Technical information (IP address, browser/device info) for security and troubleshooting</li>
      </ul>

      <h4>1.3 Usage and diagnostic data</h4>
      <p>We may collect logs and diagnostics to maintain and secure the service, such as:</p>
      <ul>
        <li>API request logs (timestamps, endpoints, response codes)</li>
        <li>Error logs</li>
      </ul>

      <h3>2) How we use information</h3>
      <p>We use the collected information to:</p>
      <ul>
        <li>Provide the service (create Operator accounts, generate QR codes, accept uploads)</li>
        <li>Show Operators their recent orders and file previews</li>
        <li>Convert files for preview/printing where applicable (e.g., Office documents)</li>
        <li>Improve reliability, prevent abuse, and troubleshoot issues</li>
        <li>Manage subscriptions and free trials (if applicable)</li>
      </ul>

      <h3>3) File retention and deletion</h3>
      <ul>
        <li>Uploaded files are designed to be <strong>temporary</strong>.</li>
        <li>
          By default, orders/files expire after approximately <strong>15 minutes</strong> (the “Retention Window”).
        </li>
        <li>
          After expiry, files may be deleted automatically. In some cases, deletion may not be immediate due to
          processing, retries, backups, or system delays.
        </li>
        <li>Operators and Customers should not assume uploads are permanent storage.</li>
      </ul>

      <h3>4) Sharing of information</h3>
      <p>We share data only as needed to operate the service:</p>
      <ul>
        <li>
          <strong>With the Operator:</strong> Customers’ uploaded files and order details are visible to the Operator
          associated with the scanned QR code.
        </li>
        <li>
          <strong>With service providers:</strong> We may use third-party infrastructure providers (hosting, storage,
          monitoring). They are permitted to process data only to provide services to us.
        </li>
        <li>
          <strong>Legal requirements:</strong> We may disclose information if required by law or to protect rights, safety,
          and security.
        </li>
      </ul>
      <p>We do <strong>not</strong> sell personal data.</p>

      <h3>5) Security</h3>
      <p>
        We use reasonable administrative, technical, and organizational measures to protect data (e.g., encryption in
        transit where available, password hashing, access controls). No method of transmission or storage is 100% secure.
      </p>

      <h3>6) Your choices and rights</h3>
      <p>Operators may request:</p>
      <ul>
        <li>Access, correction, or deletion of their account information (subject to legal/operational requirements)</li>
      </ul>
      <p>
        Customers should contact the Operator (print shop) for help regarding an upload, since Customers do not create
        accounts.
      </p>

      <h3>7) Children’s privacy</h3>
      <p>PrintQuick is not intended for children under 13. Do not use the service if you are under 13.</p>

      <h3>8) Changes to this policy</h3>
      <p>We may update this policy from time to time. We will post the updated version with a new effective date.</p>

      <h3>9) Contact</h3>
      <p>
        For privacy-related requests, contact:<br />
        <strong>Email:</strong> [support@printquick.co.in]
        <br />
        <strong>Address:</strong> [Your business address, optional]
      </p>
    </div>
  </SimplePage>
);

export default Privacy;
