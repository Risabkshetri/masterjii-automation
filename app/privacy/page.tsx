export const metadata = { title: "Privacy: Joota Masterji demo" };

// Meta asks for a privacy policy URL before an app can switch to Live mode.
export default function PrivacyPage() {
  return (
    <main className="container section" style={{ maxWidth: 720, display: "grid", gap: 16 }}>
      <h1 className="section-title">Privacy policy</h1>
      <p>
        Joota Masterji is a demo that replies to Instagram comments and messages sent to its account, to suggest a
        suitable insole.
      </p>
      <p>
        <strong>What we store:</strong> your Instagram-scoped user ID, the comment or message text you send to this
        account, and your quiz answers (pain area, shoe type, shoe size), so the conversation can continue.
      </p>
      <p>
        <strong>What we do not do:</strong> we do not sell or share this data, use it for advertising, or read
        anything you did not send to this account.
      </p>
      <p>
        <strong>Deletion:</strong> message the account asking for your data to be deleted, and the account owner
        removes your conversation within 7 days.
      </p>
    </main>
  );
}
