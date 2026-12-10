import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Gift, Share2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { shareInvite } from "@/lib/friends";
import { FRIEND_INVITE_PRIZE } from "@/lib/friends.functions";

/** Invite ad: friends earn the inviter BrainBucks. Used on the Store and in the low-BrainBucks popup. */
export function InviteBanner({ compact = false }: { compact?: boolean }) {
  const { data: uid } = useQuery({ queryKey: ["uid"], staleTime: Infinity, queryFn: async () => (await supabase.auth.getSession()).data.session?.user.id ?? null });
  if (!uid) return null;
  return (
    <button type="button" className="invite-banner" data-compact={compact} onClick={async () => {
      if ((await shareInvite(uid)) === "copied") toast.success("Invite copied. Paste it in a message.");
    }}>
      <span className="invite-banner-icon"><Gift size={compact ? 24 : 32} aria-hidden /></span>
      <span className="invite-banner-text"><strong>Invite a friend</strong><span>Get {FRIEND_INVITE_PRIZE} BrainBucks each</span></span>
      <Share2 size={20} aria-hidden />
    </button>
  );
}
