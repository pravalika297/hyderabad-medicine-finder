import { createFileRoute, Link } from "@tanstack/react-router";
import { MapPin, ScanLine, Search, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "MediFind AI — Find medicines at nearby pharmacies" },
      {
        name: "description",
        content: "Search medicines, scan prescriptions and discover nearby pharmacies with verified stock information.",
      },
      { property: "og:title", content: "MediFind AI — Find medicines at nearby pharmacies" },
      {
        property: "og:description",
        content: "Search medicines, scan prescriptions and discover nearby pharmacies with verified stock information.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const FEATURES = [
  { icon: Search, title: "Search by Medicine Name", text: "Look up a medicine by brand, generic name or composition." },
  { icon: ScanLine, title: "Scan Prescription Using AI", text: "Upload a prescription and confirm the medicines it finds." },
  { icon: MapPin, title: "Discover Nearby Pharmacies", text: "See which pharmacies near you report the medicine in stock." },
  { icon: ShieldCheck, title: "Verified Pharmacies", text: "Only pharmacies approved by an administrator can list stock." },
];

function Index() {
  return (
    <div>
      <section className="bg-hero">
        <div className="mx-auto max-w-4xl px-4 py-20 text-center sm:px-6 sm:py-28">
          <h1 className="animate-rise text-4xl font-extrabold leading-tight sm:text-6xl">
            Find Your Medicines. Find Your Pharmacy. <span className="text-primary">Save Your Time.</span>
          </h1>
          <p className="animate-rise mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            Your intelligent medicine availability platform. Search medicines, scan prescriptions, and discover nearby
            pharmacies with verified stock information.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link to="/medicines"><Search /> Find Medicines</Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to="/scan"><ScanLine /> Upload Prescription</Link>
            </Button>
          </div>
        </div>
      </section>
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold">How MediFind AI Works</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <div key={f.title} className="card-surface p-6">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
                <f.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{f.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
