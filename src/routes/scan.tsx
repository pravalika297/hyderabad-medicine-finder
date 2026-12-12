import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/scan")({
  head: () => ({
    meta: [
      { title: "Scan a prescription — MediFind AI" },
      { name: "description", content: "Scan a prescription on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Scan a prescription" />,
});
