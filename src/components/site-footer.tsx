import { Link } from "@tanstack/react-router";

import { Logo } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t bg-card">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div>
          <Logo />
          <p className="mt-3 max-w-xs text-sm text-muted-foreground">
            Find prescribed medicines at pharmacies near you. Always call the pharmacy to confirm before you travel.
          </p>
        </div>
        <div className="text-sm">
          <p className="font-semibold">Patients</p>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            <li><Link to="/medicines" className="hover:text-primary">Find Medicines</Link></li>
            <li><Link to="/scan" className="hover:text-primary">Scan a prescription</Link></li>
            <li><Link to="/pharmacies" className="hover:text-primary">Nearby Pharmacies</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="font-semibold">Pharmacies</p>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            <li><Link to="/pharmacy" className="hover:text-primary">Register your pharmacy</Link></li>
            <li><Link to="/how-it-works" className="hover:text-primary">How It Works</Link></li>
          </ul>
        </div>
        <div className="text-sm">
          <p className="font-semibold">MediFind AI</p>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            <li><Link to="/about" className="hover:text-primary">About</Link></li>
            <li><Link to="/about" hash="privacy" className="hover:text-primary">Privacy</Link></li>
            <li><Link to="/about" hash="contact" className="hover:text-primary">Contact</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t px-4 py-4 text-center text-xs text-muted-foreground">
        MediFind AI shows stock reported by pharmacies. It does not give medical advice or replace your doctor or pharmacist.
      </div>
    </footer>
  );
}
