import type { Metadata } from "next";
import { notFound } from "next/navigation";
import TemplatePreview from "@/components/sites/TemplatePreview";
import { TEMPLATES } from "@/lib/sites/content";
import { sampleSite } from "@/lib/sites/samples";

export const dynamic = "force-dynamic";

const find = (key: string) => TEMPLATES.find((t) => t.key === key);

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }): Promise<Metadata> {
  const t = find((await params).key);
  return t ? { title: `${t.name} website template | ASIKKO`, description: t.blurb } : { title: "Template not found" };
}

export default async function TemplatePage({ params }: { params: Promise<{ key: string }> }) {
  const t = find((await params).key);
  if (!t) notFound();
  return (
    <main data-bare-page>
      <TemplatePreview current={t.key} {...sampleSite(t.key)} />
    </main>
  );
}
