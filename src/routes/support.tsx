import { createFileRoute } from "@tanstack/react-router";
import { ContactLink, LegalPage, LegalSection } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/support")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Support · StudyLamb" }, { property: "og:description", content: "Get help with StudyLamb: contact us and read answers to common questions." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
      { name: "description", content: "Get help with StudyLamb: contact us and read answers to common questions." },
      { property: "og:title", content: "Support · StudyLamb" },
    ],
  }),
  component: SupportPage,
});

const FAQ: { q: string; a: string }[] = [
  { q: "How do I get help?", a: "Email us and tell us what happened and which screen you were on. We usually reply within 2 business days." },
  { q: "How do I delete my account?", a: "Open Settings and tap Delete my account. This removes your classes, notes, progress and BrainBucks. You can also email us from your account email and we will do it for you." },
  { q: "I forgot my password.", a: "On the sign-in screen, type your email and tap Forgot password. A reset message will be sent if that email has an account." },
  { q: "I bought BrainBucks and they did not show up.", a: "Close and reopen the app, then check your balance. If it is still missing, email us with the date and the email on your Apple or Google Play receipt and we will fix it." },
  { q: "How do I get a refund?", a: "Apple and Google handle refunds for in-app purchases. On iPhone visit reportaproblem.apple.com. On Android open Google Play, then Payments and subscriptions, then Budget and history. Or email us and we will help." },
  { q: "What are BrainBucks?", a: "An in-app credit for the smart tools, like building a study set from your notes or making audio. Replaying audio you already made is free." },
  { q: "Is my data private?", a: "Yes. We do not sell it. Read the Privacy Policy for details." },
];

function SupportPage() {
  return (
    <LegalPage id="support-title" title="StudyLamb Support" updated="December 1, 2026">
      <LegalSection heading="Contact us">
        <p>Email <ContactLink subject="StudyLamb support" />. Include the email you use for StudyLamb and what you were doing.</p>
      </LegalSection>
      <LegalSection heading="Common questions">
        <dl className="space-y-4">
          {FAQ.map((f) => (
            <div key={f.q}>
              <dt className="font-extrabold">{f.q}</dt>
              <dd className="mt-1">{f.a}</dd>
            </div>
          ))}
        </dl>
        <p>More: <a className="underline" href="/privacy">Privacy Policy</a>, <a className="underline" href="/terms">Terms of Use</a>, <a className="underline" href="/accessibility">Accessibility</a>.</p>
      </LegalSection>
    </LegalPage>
  );
}
