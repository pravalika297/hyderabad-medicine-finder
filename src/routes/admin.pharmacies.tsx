import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/admin/pharmacies")({
  head: () => ({
    meta: [
      { title: "Pharmacy verification — MediFind AI" },
      { name: "description", content: "Pharmacy verification on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Pharmacy verification" />,
});
