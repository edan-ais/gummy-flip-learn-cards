import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { hasNativeExtras, oldEnough, redeemCreatorCode } from "@/lib/growth";

/** Optional creator code, shown only in app versions that support it and only to people 13 and older. */
export function CreatorCode() {
  const [age, setAge] = useState<unknown>(null);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!hasNativeExtras()) return;
    void supabase.auth.getUser().then(({ data }) => setAge(data.user?.user_metadata?.age ?? null));
  }, []);
  if (!oldEnough(age)) return null;

  const apply = async () => {
    setBusy(true);
    try {
      const confirmed = await redeemCreatorCode(code, age);
      toast.success(confirmed ? "Creator code added." : "Creator code saved.");
      setOpen(false);
    } catch {
      toast.error("That code didn't work. Check it and try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!open) return <Button variant="ghost" onClick={() => setOpen(true)}>Have a creator code?</Button>;
  return <form className="flex items-center justify-center gap-2" onSubmit={(e) => { e.preventDefault(); void apply(); }}>
    <input className="h-10 w-40 rounded-md border px-3 text-base" aria-label="Creator code" placeholder="Creator code" autoCapitalize="characters" autoCorrect="off" value={code} onChange={(e) => setCode(e.target.value)} />
    <Button type="submit" disabled={busy || !code.trim()}>Apply</Button>
  </form>;
}
