export const metadata = { title: "Login complete: Joota Masterji demo" };

// Registered as the Redirect URL of the Meta app's Unified login configuration. Meta sends people here after
// they log in; the token for this demo comes from "Generate token" in the dashboard, so nothing is read here.
export default function AuthCallback() {
  return (
    <main className="container section" style={{ maxWidth: 640 }}>
      <h1 className="section-title">Login complete</h1>
      <p>You can close this tab and go back to the Meta app dashboard.</p>
    </main>
  );
}
