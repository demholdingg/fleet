"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "__all__";

export interface FilterOption {
  value: string;
  label: string;
}

/**
 * Wrapper shadcn Select untuk filter daftar agar nilai kosong ("") aman dipakai
 * tanpa melanggar aturan Radix SelectItem yang melarang value="".
 */
export function FilterSelect({
  value,
  onValueChange,
  allLabel,
  options,
  ariaLabel,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  allLabel: string;
  options: readonly (string | FilterOption)[];
  ariaLabel: string;
  className?: string;
}) {
  const normalized = options.map((opt) => (typeof opt === "string" ? { value: opt, label: opt } : opt));
  return (
    <Select value={value || ALL} onValueChange={(v) => onValueChange(v === ALL ? "" : v)}>
      <SelectTrigger className={className} aria-label={ariaLabel}>
        <SelectValue placeholder={allLabel} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{allLabel}</SelectItem>
        {normalized.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
