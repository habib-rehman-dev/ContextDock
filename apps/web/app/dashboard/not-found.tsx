import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

import { Button } from "@workspace/ui/components/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";

export default function DashboardNotFound() {
  return (
    <Empty className="border bg-card py-16">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <SearchX />
        </EmptyMedia>
        <EmptyTitle>Record not found</EmptyTitle>
        <EmptyDescription>
          The requested doctor or page could not be found.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Button
          variant="outline"
          render={<Link href="/dashboard" />}
          nativeButton={false}
        >
          <ArrowLeft data-icon="inline-start" />
          Return to Overview
        </Button>
      </EmptyContent>
    </Empty>
  );
}
