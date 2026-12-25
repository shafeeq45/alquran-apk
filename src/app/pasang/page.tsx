import type { Metadata } from "next";
import InstallPageClient from "@/components/InstallPageClient";

export const metadata: Metadata = {
  title: "Pasang BilalQur'an di HP",
  description:
    "Pasang BilalQur'an ke layar utama HP untuk akses cepat & baca Al-Qur'an offline, atau buka langsung di web.",
};

export default function PasangPage() {
  return <InstallPageClient />;
}
