import { Suspense } from "react";
import WorkspaceLoader from "@/components/workspace-loader";
import CallManagementPage from "../call-management";

type NewCallPageProps = {
  searchParams: Promise<{ customerId?: string | string[] }>;
};

export default function NewCallPage(props: NewCallPageProps) {
  return (
    <Suspense
      fallback={
        <WorkspaceLoader
          className="min-h-[50vh]"
          label="Loading call form"
        />
      }
    >
      <NewCallContent searchParams={props.searchParams} />
    </Suspense>
  );
}

async function NewCallContent({
  searchParams,
}: NewCallPageProps) {
  const { customerId } = await searchParams;
  return (
    <CallManagementPage
      initialCustomerId={
        typeof customerId === "string" ? customerId : ""
      }
      view="new"
    />
  );
}
