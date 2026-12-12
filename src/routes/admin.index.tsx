import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/admin/")({
  head: () => ({
    meta: [
      { title: "Admin panel — MediFind AI" },
      { name: "description", content: "Admin panel on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Admin panel" />,
});
