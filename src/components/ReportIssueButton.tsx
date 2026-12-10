import { useState } from "react";
import { Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { submitReport } from "@/lib/reports";
import { cn } from "@/lib/utils";

type Props = {
  stopCode?: string;
  lineCode?: string;
  /** Ce qui est signalé, affiché dans le titre (ex. nom de l'arrêt ou de la ligne). */
  subject: string;
  triggerLabel?: string;
  triggerVariant?: "ghost" | "outline" | "default";
};

/**
 * Bouton "Signaler un problème" : ouvre un petit formulaire et envoie le
 * message vers la table `reports` de Supabase (écriture seule côté public).
 */
export function ReportIssueButton({
  stopCode,
  lineCode,
  subject,
  triggerLabel = "Signaler un problème",
  triggerVariant = "ghost",
}: Props) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const reset = () => {
    setMessage("");
    setContact("");
    setStatus("idle");
  };

  const handleSubmit = async () => {
    if (!message.trim()) return;
    setStatus("sending");
    try {
      await submitReport({ message, stopCode, lineCode, contact });
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={triggerVariant}
          size="sm"
          className={cn("gap-1.5", triggerVariant === "ghost" && "text-muted-foreground")}
        >
          <Flag className="size-3.5" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent>
        {status === "sent" ? (
          <>
            <DialogHeader>
              <DialogTitle>Merci !</DialogTitle>
              <DialogDescription>
                Votre signalement a bien été envoyé et sera examiné par l'équipe SOTRAVIEW.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" onClick={() => setOpen(false)}>
                Fermer
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Signaler un problème</DialogTitle>
              <DialogDescription>{subject}</DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Décrivez le problème (arrêt mal placé, horaire faux, ligne inexacte…)"
                className="min-h-24"
              />
              <Input
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Votre contact (optionnel, pour vous répondre)"
              />
              {status === "error" && (
                <p className="text-sm text-destructive">
                  Échec de l'envoi. Vérifiez votre connexion et réessayez.
                </p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={!message.trim() || status === "sending"}
                className="gap-1.5"
              >
                {status === "sending" && <Loader2 className="size-4 animate-spin" />}
                Envoyer
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
