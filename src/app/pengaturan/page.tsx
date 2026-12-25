import SettingsPageClient from "@/components/SettingsPageClient";

export const metadata = {
  title: "Pengaturan - BilalQur'an",
  description:
    "Atur tema tampilan, ukuran teks Arab, preferensi baca, tajwid warna, dan suasana langit BilalQur'an.",
};

export default function PengaturanPage() {
  return <SettingsPageClient />;
}
