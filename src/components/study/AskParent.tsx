import { useState } from "react";
import { requestParentConsent } from "@/lib/consent.functions";

/** What an under-13 sees instead of the sign-up form: one field, the parent's email. */
export function useAskParent(age: string) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"ask" | "sending" | "sent" | "failed">("ask");
  const valid = /^\S+@\S+\.\S+$/.test(email.trim());
  const send = async () => {
    setState("sending");
    // An older age typed after the first answer doesn't count, so send a valid under-13 age.
    const n = Number(age) >= 1 && Number(age) < 13 ? Number(age) : 12;
    const r = await requestParentConsent({ data: { parentEmail: email.trim(), age: n } }).catch(() => null);
    setState(r?.ok ? "sent" : "failed");
  };
  return { email, setEmail, state, valid, send };
}
