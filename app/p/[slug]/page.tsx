import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPrototype, getShareAssets } from "@/lib/prototypes";
import { absoluteUrl } from "@/lib/site";
import { publicPrototypeLoaders } from "./registry.generated";

// Only prototypes with `"public": true` are built here. Any other slug,
// including private ones, is a plain 404 so private names never leak.
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(publicPrototypeLoaders).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/p/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const prototype = getPrototype(slug);
  if (!prototype?.public) return {};
  const { image, video } = getShareAssets(slug);
  return {
    title: prototype.title,
    description: prototype.description,
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      title: prototype.title,
      description: prototype.description,
      url: `/p/${slug}`,
      images: image ? [{ url: image, width: 1200, height: 630, alt: prototype.title }] : undefined,
      videos: video
        ? [{ url: absoluteUrl(video.url), type: video.type, width: 1200, height: 630 }]
        : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: prototype.title,
      description: prototype.description,
      images: image ? [image] : undefined,
    },
  };
}

export default async function PublicPrototypePage({ params }: PageProps<"/p/[slug]">) {
  const { slug } = await params;
  const load = publicPrototypeLoaders[slug];
  if (!load) notFound();
  const { default: Prototype } = await load();
  return <Prototype />;
}
