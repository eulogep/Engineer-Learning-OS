import type { Metadata } from "next";
import { AcademicWorkspaceView } from "@/components/academic-management/AcademicWorkspaceView";

export const metadata: Metadata = { title: "Mon cursus" };

export default function AcademicPage() {
  return <AcademicWorkspaceView />;
}
