import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export const CONTACT_EMAIL = "edan@waiwiser.com";

export function LegalPage({ id, title, updated, children }: { id: string; title: string; updated: string; children: ReactNode }) {
  return (
    <main className="page" aria-labelledby={id}>
      <h1 id={id} className="page-title">{title}</h1>
      <p className="mt-2 text-muted-foreground">Last updated {updated}</p>
      {children}
      <Link to="/" className="gummy-btn mt-8" data-variant="primary">Back to StudyLamb</Link>
    </main>
  );
}

export function LegalSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="text-lg font-extrabold">{heading}</h2>
      <div className="mt-2 space-y-2">{children}</div>
    </section>
  );
}

export function ContactLink({ subject }: { subject: string }) {
  return <a className="underline" href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`}>{CONTACT_EMAIL}</a>;
}
