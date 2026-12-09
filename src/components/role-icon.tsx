import {
  Braces,
  PanelsTopLeft,
  Server,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

export function RoleIcon({
  name,
  size = 21,
}: {
  name: string;
  size?: number;
}) {
  const props = { size, strokeWidth: 1.8 };
  if (name === "server") return <Server {...props} />;
  if (name === "browser") return <PanelsTopLeft {...props} />;
  if (name === "braces") return <Braces {...props} />;
  if (name === "shield") return <ShieldCheck {...props} />;
  return <Sparkles {...props} />;
}
