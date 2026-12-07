import type { ReactNode } from "react";
import "./styles.css";

export const metadata = { title: "Teku Tutor", description: "Family learning workspace" };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
