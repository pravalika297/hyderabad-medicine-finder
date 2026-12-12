import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Patient dashboard — MediFind AI" },
      { name: "description", content: "Patient dashboard on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Patient dashboard" />,
});
