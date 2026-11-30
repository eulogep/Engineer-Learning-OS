import type { Metadata } from "next";
import { MasteryLegend } from "@/components/learning-os/LearningVisuals";
import { ProgressWorkspace } from "@/components/learning-records/LearningRecordPanels";
import { PedagogicalProgressCard } from "@/components/scientific-pedagogy/PedagogicalPolicyCards";
import { SemesterContextBanner } from "@/components/current-semester/CurrentSemesterViews";
import { KnowledgeMap } from "@/components/learning-os/KnowledgeMap";

export const metadata: Metadata = { title: "Progrès" };

export default function ProgressPage() {
  return (
    <div className="space-y-10">
      <KnowledgeMap />
      <div className="space-y-6">
        <ProgressWorkspace />
        <SemesterContextBanner area="PROGRESS" />
        <PedagogicalProgressCard />
        <MasteryLegend />
      </div>
    </div>
  );
}
