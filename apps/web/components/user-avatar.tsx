import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

type Props = { name: string; image: string | null; className?: string };

function initials(name: string) {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export function UserAvatar({ name, image, className }: Props) {
  return (
    <Avatar className={className}>
      {/* Google avatar URLs reject requests that send a referrer. */}
      {image && <AvatarImage src={image} alt="" referrerPolicy="no-referrer" />}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}
