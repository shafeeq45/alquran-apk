import QiblaClient from "@/components/QiblaClient";

export const metadata = {
  title: "Arah Kiblat - BilalQur'an",
  description:
    "Penunjuk arah Kiblat akurat menuju Ka'bah berdasarkan koordinat GPS atau kota di Indonesia.",
};

export default function KiblatPage() {
  return <QiblaClient />;
}
