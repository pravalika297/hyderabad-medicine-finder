import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/pharmacies")({
  head: () => ({
    meta: [
      { title: "Nearby Pharmacies — MediFind AI" },
      { name: "description", content: "Nearby Pharmacies on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Nearby Pharmacies" />,
});
