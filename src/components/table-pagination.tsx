"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/utils";

export function TablePagination({
  page,
  pages,
  total,
  onPageChange,
}: {
  page: number;
  pages: number;
  total: number;
  onPageChange: (next: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
      <span>
        Halaman {page + 1} dari {pages} ({formatNumber(total)} data)
      </span>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="h-4 w-4" />Sebelumnya
        </Button>
        <Button variant="outline" size="sm" disabled={page >= pages - 1} onClick={() => onPageChange(page + 1)}>
          Berikutnya<ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
