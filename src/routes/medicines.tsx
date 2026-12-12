import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/medicines")({
  head: () => ({
    meta: [
      { title: "Find Medicines — MediFind AI" },
      { name: "description", content: "Find Medicines on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Find Medicines" />,
});
