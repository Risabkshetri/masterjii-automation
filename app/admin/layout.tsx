import { Inter } from "next/font/google";
import { connection } from "next/server";
import { Suspense } from "react";
import { Sidebar } from "@/components/admin/Sidebar";
import { listDrafts, stats } from "@/lib/db";
import { igMode } from "@/lib/instagram/client";
import "./admin.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata = { title: { default: "Console · Joota Masterji", template: "%s · Joota Masterji" } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className={`console ${inter.variable}`}>
      <Suspense fallback={<Sidebar data={null} />}>
        <SidebarWithData />
      </Suspense>
      <div className="c-main">{children}</div>
    </div>
  );
}

async function SidebarWithData() {
  await connection();
  const st = stats();
  const drafts = listDrafts().filter((d) => d.status !== "published").length;
  return <Sidebar data={{ handoff: st.handoff, open: st.open, drafts, igMode: igMode(), tunnel: !!process.env.PUBLIC_BASE_URL }} />;
}
