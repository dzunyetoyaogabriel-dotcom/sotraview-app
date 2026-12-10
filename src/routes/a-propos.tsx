import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bus, MapPin, Sparkles } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { networkQueryOptions, networkCachedAt } from "@/lib/network";

export const Route = createFileRoute("/a-propos")({
  head: () => ({
    meta: [
      { title: "À propos | SOTRAVIEW" },
      {
        name: "description",
        content: "Ce qu'est SOTRAVIEW, d'où viennent ses données et comment le projet a été fait.",
      },
    ],
  }),
  component: AProposPage,
});

function formatDate(ts: number | null) {
  if (!ts) return null;
  return new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(ts));
}

function AProposPage() {
  const { data: network } = useQuery(networkQueryOptions);
  const updatedAt = formatDate(networkCachedAt());

  return (
    <AppShell>
      <h1 className="font-display text-2xl font-semibold">À propos de SOTRAVIEW</h1>
      <p className="mt-2 max-w-xl text-sm text-muted-foreground">
        SOTRAVIEW aide à préparer un trajet en bus SOTRACO à Ouagadougou : itinéraires avec
        correspondances, arrêts à proximité et suivi des bus en direct sur la carte.
      </p>

      <div className="mt-5 flex flex-col gap-4">
        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold">
            <Sparkles className="size-4 text-primary" /> Un projet étudiant
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            SOTRAVIEW est un projet réalisé dans le cadre d'un hackathon (HackEPO 2026). Ce n'est
            pas une application officielle de la SOTRACO : les horaires et arrêts affichés
            peuvent contenir des erreurs ou des écarts avec le service réel.
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold">
            <Bus className="size-4 text-primary" /> Les données
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Le réseau couvre {network?.lines.length ?? "—"} lignes et {network?.stops.length ?? "—"}{" "}
            arrêts. Les bus équipés d'un boîtier GPS SOTRAVIEW sont suivis en temps réel (position
            GPS réelle). Pour les autres, la position affichée est une simulation à partir des
            horaires théoriques : elle est indiquée comme telle sur la carte.
          </p>
          {updatedAt && (
            <p className="mt-2 text-xs text-muted-foreground">
              Dernière synchronisation des données : {updatedAt}
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-border bg-card p-4">
          <h2 className="flex items-center gap-2 font-display text-base font-semibold">
            <MapPin className="size-4 text-primary" /> Une erreur à signaler ?
          </h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Un arrêt mal placé, une ligne inexacte ou un horaire faux ? Ces retours aident à
            améliorer le projet — contactez l'équipe SOTRAVIEW par les canaux du hackathon.
          </p>
        </section>

        <Link
          to="/"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-4"
        >
          <ArrowLeft className="size-3.5" /> Retour à l'accueil
        </Link>
      </div>
    </AppShell>
  );
}
