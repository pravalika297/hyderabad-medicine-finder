import { createFileRoute } from "@tanstack/react-router";

import { NotBuiltYet } from "@/components/not-built-yet";

export const Route = createFileRoute("/saved")({
  head: () => ({
    meta: [
      { title: "Saved pharmacies — MediFind AI" },
      { name: "description", content: "Saved pharmacies on MediFind AI. This page is still being built." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => <NotBuiltYet title="Saved pharmacies" />,
});
