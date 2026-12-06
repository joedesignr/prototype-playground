import { notFound } from "next/navigation";

// Every real prototype is a static folder next to this one, and static folders
// win over [slug]. This route only catches unknown slugs and 404s them.
export const dynamicParams = false;

export function generateStaticParams(): { slug: string }[] {
  return [];
}

export default function UnknownPrototype() {
  notFound();
}
