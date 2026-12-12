import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Login / Register — MediFind AI" },
      { name: "description", content: "Login / Register on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Login / Register" />,
});
