import { lazy, Suspense, useEffect, useState, type ComponentProps } from "react";
import type NetworkMap from "./NetworkMap";

const LazyMap = lazy(() => import("./NetworkMap"));

type Props = ComponentProps<typeof NetworkMap>;

export function MapPanel(props: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const placeholder = (
    <div
      style={{ height: props.height ?? "70vh" }}
      className="grid w-full place-items-center rounded-2xl border border-border bg-sand text-sm text-muted-foreground"
    >
      Chargement de la carte…
    </div>
  );

  if (!mounted) return placeholder;

  return (
    <Suspense fallback={placeholder}>
      <LazyMap {...props} />
    </Suspense>
  );
}
