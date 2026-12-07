"use client";
import { useState } from "react";

export default function AdminFormSection({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return <details className="admin-form-section" open={open} onToggle={event => setOpen(event.currentTarget.open)} onInvalidCapture={event => { event.currentTarget.open = true; setOpen(true); }}><summary>{title}</summary>{children}</details>;
}
