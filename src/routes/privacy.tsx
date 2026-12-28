import { createFileRoute } from "@tanstack/react-router";
import { ContactLink, LegalPage, LegalSection } from "@/components/legal/LegalPage";

export const Route = createFileRoute("/privacy")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Privacy Policy · StudyLamb" }, { property: "og:description", content: "How StudyLamb handles your email, study notes, BrainBucks and purchase records, and how to delete your account." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
      { name: "description", content: "How StudyLamb handles your email, study notes, BrainBucks and purchase records, and how to delete your account." },
      { property: "og:title", content: "Privacy Policy · StudyLamb" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage id="privacy-title" title="Privacy Policy" updated="December 27, 2026">
      <p className="mt-4">StudyLamb is a study app from wAIwiser. This page explains what we collect, why, and the choices you have. We do not sell your data.</p>

      <LegalSection heading="What we collect">
        <ul className="list-disc space-y-1 pl-5">
          <li><strong>Email and sign-in.</strong> Your email address and a password (stored hashed) so you can sign in.</li>
          <li><strong>Notes and uploads.</strong> The classes you create and the notes, PDFs, photos, documents and voice notes you add, plus the flashcards, practice questions and audio StudyLamb builds from them.</li>
          <li><strong>BrainBucks and purchase records.</strong> Your BrainBucks balance and history, and for purchases made in the iPhone or Android app, the store's transaction record (product, order or transaction ID, date). We never see or store your card or Apple or Google payment details.</li>
          <li><strong>Name and age.</strong> The first name and age you give when you create a profile, used to personalize StudyLamb and tailor tips. Never shown to other users.</li>
          <li><strong>Phone number (optional).</strong> If you add one, we store it with your account to help friends find you and for study reminders. We do not sell it or use it for marketing. StudyLamb does not upload or store your contacts. If you invite friends from your contacts, your phone's picker gives the app only the people you choose, so it can start a text message to them.</li>
          <li><strong>Creator codes (ages 13 and up, iPhone and Android apps).</strong> If you use a creator code, our affiliate partner GoMarketMe receives the code, an identifier for your app install, and records of purchases made in the app, so the creator can be credited.</li>
          <li><strong>Creator campaign measurement (ages 13 and up, iPhone app).</strong> Our campaign partner SideShift receives a random install ID, app open events, any creator code you enter, and Apple's record of purchases made in the app. We do not send it your name, email or phone number.</li>
          <li><strong>Study activity.</strong> Which cards you have seen and your due dates, so StudyLamb can pace your review.</li>
        </ul>
      </LegalSection>

      <LegalSection heading="How we use it">
        <p>To run StudyLamb for you: sign you in, build your study material, keep your progress, credit purchases, answer support requests and keep the service secure. We do not use your notes for advertising and we do not track you across other apps or sites.</p>
      </LegalSection>

      <LegalSection heading="AI processing of your notes">
        <p>To build study sets, read-aloud audio and podcast episodes, StudyLamb sends the text of your notes (and, for photos and scans, the image) to AI and speech service providers that process them on our behalf. They process the content only to return results to StudyLamb. Please do not upload material you are not allowed to share.</p>
      </LegalSection>

      <LegalSection heading="Who we share data with">
        <p>Only service providers that host the app, store data, process AI and audio requests, and handle purchases (Apple and Google for in-app purchases) or credit creators for purchases (GoMarketMe and SideShift). We do not sell or rent personal information. We may disclose information if the law requires it.</p>
      </LegalSection>

      <LegalSection heading="Deleting your account and data">
        <p>You can delete your account in the app any time: Settings, then Delete my account. This permanently removes your account, classes, notes, uploads, study progress and BrainBucks. You can also email <ContactLink subject="StudyLamb deletion request" /> from your account email and we will delete it for you. Deleting your account does not cancel or refund Apple or Google Play purchases; manage those with Apple or Google.</p>
      </LegalSection>

      <LegalSection heading="Students and children">
        <p>StudyLamb is meant for students. People under 13 should use it only with a parent or guardian, and we do not knowingly collect personal information from a child under 13 without a parent's permission. Parents and guardians can contact us at <ContactLink subject="StudyLamb parent request" /> to see, correct or delete their child's data, and we will respond to verified requests.</p>
      </LegalSection>

      <LegalSection heading="Security and retention">
        <p>Data is sent over HTTPS and stored with access controls. We keep your data while your account is open and delete it when you delete the account, except records we must keep by law.</p>
      </LegalSection>

      <LegalSection heading="Changes and contact">
        <p>If we change this policy we will update the date above. Questions: <ContactLink subject="StudyLamb privacy question" />.</p>
      </LegalSection>
    </LegalPage>
  );
}
