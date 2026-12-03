import type { ReactNode } from "react";

export function liftTextParts(text: string) {
  return text.match(/\S+|\s+/gu) ?? [];
}

export function LiftWord({
  children,
  hidden = false,
}: {
  children: ReactNode;
  hidden?: boolean;
}) {
  return (
    <span className="ed-lift-word" data-lift-hidden={hidden || undefined}>
      <span className="ed-lift-face">{children}</span>
    </span>
  );
}

export function LiftText({ text }: { text: string }) {
  return liftTextParts(text).map((part, index) =>
    part.trim() ? <LiftWord key={index}>{part}</LiftWord> : part,
  );
}
