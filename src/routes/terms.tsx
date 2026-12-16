import { createFileRoute } from "@tanstack/react-router";
import { ContactLink, LegalPage, LegalSection } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/terms")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Terms of Use · StudyLamb" }, { property: "og:description", content: "The terms for using StudyLamb, including BrainBucks and in-app purchases." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
      { name: "description", content: "The terms for using StudyLamb, including BrainBucks and in-app purchases." },
      { property: "og:title", content: "Terms of Use · StudyLamb" },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage id="terms-title" title="Terms of Use" updated="December 1, 2026">
      <p className="mt-4">By using StudyLamb you agree to these terms.</p>

      <LegalSection heading="Your account and your content">
        <p>Keep your sign-in private and give us accurate information. You own the notes and files you upload. You give StudyLamb permission to process them to build your study material. Only upload material you have the right to use.</p>
      </LegalSection>

      <LegalSection heading="Using StudyLamb">
        <p>StudyLamb is a study aid. AI-made flashcards, questions and audio can contain mistakes, so check important facts against your course materials. Do not misuse the service, try to break it, or use it to harm others.</p>
      </LegalSection>

      <LegalSection heading="BrainBucks and purchases">
        <p>BrainBucks are an in-app credit used for tools such as building study sets and creating audio. They have no cash value and cannot be transferred or exchanged for money. In the iPhone and Android apps, BrainBucks packs are one-time purchases through the App Store or Google Play, charged to your Apple or Google account and subject to their terms and refund process. Purchases are not subscriptions and do not renew.</p>
      </LegalSection>

      <LegalSection heading="Ending your account">
        <p>You can delete your account any time in Settings, then Delete my account. We may suspend accounts that break these terms.</p>
      </LegalSection>

      <LegalSection heading="Liability">
        <p>StudyLamb is provided as is. To the extent the law allows, we are not liable for indirect losses, and we do not promise any exam result.</p>
      </LegalSection>

      <LegalSection heading="Contact">
        <p>Questions: <ContactLink subject="StudyLamb terms question" />. See also our <a className="underline" href="/privacy">Privacy Policy</a>.</p>
      </LegalSection>
    </LegalPage>
  );
}
