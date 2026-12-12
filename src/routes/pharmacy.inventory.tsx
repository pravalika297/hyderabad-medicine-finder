import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/pharmacy/inventory")({
  head: () => ({
    meta: [
      { title: "Inventory — MediFind AI" },
      { name: "description", content: "Inventory on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Inventory" />,
});
