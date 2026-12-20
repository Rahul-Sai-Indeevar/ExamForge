"use client";

import type { ReactNode } from "react";

export function ConfirmActionForm({
  action,
  message,
  hidden,
  children,
  className,
}: {
  action: (formData: FormData) => Promise<void>;
  message: string;
  hidden: Record<string, string>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <form
      action={action}
      className={className}
      onSubmit={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
    </form>
  );
}
