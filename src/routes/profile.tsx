import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile — MediFind AI" },
      { name: "description", content: "Profile on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Profile" />,
});
