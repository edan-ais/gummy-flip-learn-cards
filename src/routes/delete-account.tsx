import { createFileRoute } from "@tanstack/react-router";
import { ContactLink, LegalPage, LegalSection } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/delete-account")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Delete your account · StudyLamb" }, { property: "og:description", content: "How to delete your StudyLamb account and data, in the app or by email." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
      { name: "description", content: "How to delete your StudyLamb account and data, in the app or by email." },
      { property: "og:title", content: "Delete your account · StudyLamb" },
    ],
  }),
  component: DeleteAccountPage,
});

function DeleteAccountPage() {
  return (
    <LegalPage id="delete-account-title" title="Delete your StudyLamb account" updated="December 3, 2026">
      <LegalSection heading="Delete it in the app">
        <ol className="list-decimal space-y-1 pl-6">
          <li>Open StudyLamb and sign in.</li>
          <li>Go to Settings.</li>
          <li>Tap Delete my account and confirm.</li>
        </ol>
      </LegalSection>
      <LegalSection heading="Or ask us by email">
        <p>If you cannot sign in, email <ContactLink subject="StudyLamb deletion request" /> from the email address on your account and ask us to delete it. We will delete it and reply once it is done.</p>
      </LegalSection>
      <LegalSection heading="What is deleted">
        <p>Deleting your account permanently removes your account, classes, notes, uploads, study progress and BrainBucks. We keep only records we must keep by law.</p>
        <p>Deleting your account does not cancel or refund Apple or Google Play purchases. Manage those in your Apple or Google Play account.</p>
      </LegalSection>
      <LegalSection heading="More">
        <p><a className="underline" href="/privacy">Privacy Policy</a>, <a className="underline" href="/support">Support</a>.</p>
      </LegalSection>
    </LegalPage>
  );
}
