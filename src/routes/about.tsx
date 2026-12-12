import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — MediFind AI" },
      { name: "description", content: "About on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="About" />,
});
