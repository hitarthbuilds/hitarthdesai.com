import type { Metadata } from "next";
import "@/styles/admin.css";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

// Runs before the first paint, so a panel set to its light look never flashes dark.
const THEME = `try{var t=localStorage.getItem("adm-theme");if(t==="light"||t==="dark")document.getElementById("adm").dataset.theme=t}catch(e){}`;

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm" id="adm" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: THEME }} />
      {children}
    </div>
  );
}
