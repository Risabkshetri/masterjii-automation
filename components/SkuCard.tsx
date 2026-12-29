import type { Recommendation } from "@/lib/matcher/conversation";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** The product as Instagram shows a shared link: image, name, size and price, then a button. */
export function SkuCard({ rec }: { rec: Recommendation }) {
  return (
    <div className="ig-card">
      <div className="img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={rec.image} alt={rec.name} />
      </div>
      <div className="body">
        <b>{rec.name}</b>
        <span>
          {rec.sizeBand ?? "See size chart"} · {rupees(rec.price)}
        </span>
      </div>
      <a href={rec.url} target="_blank" rel="noreferrer">
        View on MyFrido
      </a>
    </div>
  );
}

/** Compact match summary for the "Why this match" panel and the admin. */
export function MatchCard({ rec }: { rec: Pick<Recommendation, "name" | "image" | "price" | "sizeBand" | "url"> }) {
  return (
    <a className="match-card" href={rec.url} target="_blank" rel="noreferrer">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={rec.image} alt="" />
      <span>
        <b>{rec.name}</b>
        {rec.sizeBand ?? "Size chart"} · <span className="price">{rupees(rec.price)}</span>
      </span>
    </a>
  );
}
