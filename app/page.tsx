import { Phone, ReelVideo } from "@/components/ReelVideo";
import { Simulator } from "@/components/Simulator";
import { REELS } from "@/lib/reels";
import { SKUS } from "@/lib/skus";

const FLOW = [
  {
    t: "Someone comments",
    d: "Any Hinglish or English comment about foot pain, or just the keyword. Unrelated comments get no DM.",
    q: "“mere chapte pair hain, kaunsa insole?”",
  },
  {
    t: "Masterji replies in DM",
    d: "One private reply, as Instagram allows, plus a short public reply so others know to check their inbox.",
    q: "“Namaste ji 🙏 Dard sabse zyada kahan hota hai?”",
  },
  {
    t: "Two quick questions",
    d: "Tap-to-answer buttons: where it hurts, which shoes, UK size. Typed answers work too, in any spelling.",
    q: "Flat feet · Sneakers · UK 8",
  },
  {
    t: "The exact insole",
    d: "One Frido insole, the right size band, the price and the link, with a fitting tip and a care note.",
    q: "Arch Support Rigid · Medium (6-8 UK) · ₹1,299",
  },
];

const PROD = [
  { t: "Within Instagram's rules", d: "One private reply per comment within 7 days, follow-ups only inside the 24-hour window, signed and de-duplicated webhooks." },
  { t: "A person when it matters", d: "Typing “team” hands the chat to Frido's team and the bot steps back. “stop” opts out; “start” resumes." },
  { t: "Claim-safe by design", d: "Comfort, support and fit language only. No cure claims, and a gentle nudge to see a doctor if pain persists." },
];

export default function Home() {
  const skuCount = Object.keys(SKUS).length;
  return (
    <>
      <nav className="nav">
        <div className="container nav-inner">
          <a className="brandmark" href="#top">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/masterji-avatar.jpg" alt="" />
            <span>
              <b>Joota Masterji</b>
              <span>AI creator · for Frido</span>
            </span>
          </a>
          <div className="nav-links">
            <a href="#reels">Reels</a>
            <a href="#demo">Live demo</a>
            <a href="#how">How it works</a>
          </div>
          <span className="spacer" />
          <a className="btn btn-dark btn-sm" href="#demo">
            Try the DM flow
          </a>
        </div>
      </nav>

      <main id="top">
        <section className="hero">
          <div className="container hero-grid">
            <div>
              <span className="eyebrow">Insoles &amp; foot pain · Hinglish Reels</span>
              <h1>
                The cobbler who answers <em>every</em> foot-pain comment.
              </h1>
              <p className="lede">
                Joota Masterji is an AI creator with 40 years of shop-floor wisdom. His Reels explain why feet hurt; his DMs
                ask two questions and send the exact Frido insole, size and link.
              </p>
              <div className="hero-cta">
                <a className="btn btn-primary" href="#demo">
                  Try it as a customer
                </a>
                <a className="btn btn-ghost" href="#reels">
                  Watch the Reels
                </a>
              </div>
              <div className="proof">
                <div>
                  <b>3</b>
                  <span>Reels, one persona</span>
                </div>
                <div>
                  <b>2</b>
                  <span>questions to a match</span>
                </div>
                <div>
                  <b>{skuCount}</b>
                  <span>Frido insoles mapped</span>
                </div>
                <div>
                  <b>&lt;10s</b>
                  <span>comment to DM</span>
                </div>
              </div>
            </div>

            <div className="hero-visual">
              <Phone>
                <ReelVideo src={REELS[0].video} poster={REELS[0].poster} title={REELS[0].title} ambient />
              </Phone>
              <div className="float f1">
                <span className="av">RK</span>
                <span>
                  <b>riya.k</b>
                  Mere chapte pair hain. <span className="kw">ARCH</span>
                </span>
              </div>
              <div className="float f2">
                <span className="av">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/masterji-avatar.jpg" alt="" />
                </span>
                <span>
                  <b>joota.masterji · DM</b>
                  Namaste ji 🙏 Dard sabse zyada kahan hota hai?
                </span>
              </div>
              <div className="float f3">
                <span className="av" style={{ background: "#ffd100" }}>
                  ✓
                </span>
                <span>
                  <b>Matched</b>
                  Arch Support Rigid · Medium · ₹1,299
                </span>
              </div>
            </div>
          </div>
        </section>

        <section className="section" id="reels">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">The content</span>
              <h2 className="serif">Three Reels. One voice people trust.</h2>
              <p>
                Each Reel opens with a test you can try at home, explains it like a cobbler would, and ends on one word to
                comment. Frido stays on the shelf, not in the pitch.
              </p>
            </div>
            <div className="reel-grid">
              {REELS.map((r, i) => (
                <article key={r.id} className="reel-card">
                  <Phone small>
                    <ReelVideo src={r.video} poster={r.poster} title={r.title} />
                  </Phone>
                  <div className="reel-meta">
                    <span className="num">Reel {String(i + 1).padStart(2, "0")}</span>
                    <h3>{r.title}</h3>
                    <p className="hook">&ldquo;{r.hook}&rdquo;</p>
                    <p className="match">
                      Comment <span className="kw">{r.keyword}</span> → {r.targetLabel}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="section dark" id="demo">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">Live demo</span>
              <h2 className="serif">Try it the way a customer would.</h2>
              <p>
                Comment on a Reel, then answer Masterji in the DM with the buttons or in your own words. This runs the same
                matching engine as the live Instagram bot.
              </p>
            </div>
            <Simulator reels={REELS} />
          </div>
        </section>

        <section className="section" id="how">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">How it works</span>
              <h2 className="serif">From a comment to the right insole, in under a minute.</h2>
            </div>
            <div className="flow">
              {FLOW.map((s, i) => (
                <div key={s.t} className="flow-step">
                  <span className="n">Step {i + 1}</span>
                  <h3>{s.t}</h3>
                  <p>{s.d}</p>
                  <span className="quote">{s.q}</span>
                </div>
              ))}
            </div>
            <div className="prod">
              {PROD.map((p) => (
                <div key={p.t}>
                  <b>{p.t}</b>
                  <p>{p.d}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-grid">
          <div>
            <b>Joota Masterji</b> is an AI persona built as a demo for Frido. The Reels are AI-generated.
          </div>
          <div>
            Masterji talks about comfort, cushioning, support and fit. Nothing here claims to cure or treat a medical
            condition; for persistent pain, see a doctor. Product names, prices and sizes are from myfrido.com, checked{" "}
            {SKUS.arch_rigid.checkedAt}. <a href="/privacy">Privacy</a>
          </div>
        </div>
      </footer>
    </>
  );
}
