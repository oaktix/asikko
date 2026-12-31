import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { TEMPLATES, type TemplateKey } from "@/lib/sites/content";

/** Screenshots of every template, each opening the full interactive preview. */
export default function TemplateGallery({ only }: { only?: TemplateKey }) {
  const shown = only ? TEMPLATES.filter((t) => t.key === only) : TEMPLATES;
  return (
    <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2">
      {shown.map((t, i) => (
        <li key={t.key} className={i === 0 || (i === shown.length - 1 && shown.length % 2 === 0) ? "sm:col-span-2" : ""}>
          <Link href={`/templates/${t.key}`} className="group block">
            <div className="relative overflow-hidden rounded-xl border border-black/10 bg-white dark:border-white/10">
              <Image src={`/templates/shots/${t.key}.webp`} alt={`${t.name} template on a computer`} width={1280} height={800} sizes="(min-width: 640px) 50vw, 100vw" className="h-auto w-full" />
              <Image src={`/templates/shots/${t.key}-phone.webp`} alt={`${t.name} template on a phone`} width={390} height={780} sizes="160px" className="absolute bottom-0 right-[5%] h-auto w-[19%] rounded-t-lg border-x-4 border-t-4 border-zinc-900 shadow-2xl" />
            </div>
            <h4 className="mt-4 flex items-center gap-2 font-heading text-lg font-extrabold group-hover:text-[#E02C10]">
              {t.name} <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden />
            </h4>
            <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{t.blurb}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
