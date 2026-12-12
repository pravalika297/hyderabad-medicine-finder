import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/admin/reports")({
  head: () => ({
    meta: [
      { title: "Reports — MediFind AI" },
      { name: "description", content: "Reports on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Reports" />,
});
