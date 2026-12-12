import { Link } from "@tanstack/react-router";
import { Construction } from "lucide-react";

import { Button } from "@/components/ui/button";

export function NotBuiltYet({ title }: { title: string }) {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent text-accent-foreground">
        <Construction className="h-7 w-7" />
      </span>
      <h1 className="mt-6 text-3xl font-bold">{title}</h1>
      <p className="mt-3 text-muted-foreground">This page has not been built yet. It is next on the list.</p>
      <Button asChild className="mt-8">
        <Link to="/">Back to home</Link>
      </Button>
    </div>
  );
}
