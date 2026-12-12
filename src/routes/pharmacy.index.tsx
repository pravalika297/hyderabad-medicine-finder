import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/pharmacy/")({
  head: () => ({
    meta: [
      { title: "My pharmacy — MediFind AI" },
      { name: "description", content: "My pharmacy on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="My pharmacy" />,
});
