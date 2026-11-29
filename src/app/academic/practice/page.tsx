import type { Metadata } from "next";
import { PracticeLoader } from "@/components/chapter-practice/PracticeLoader";

export const metadata: Metadata = { title: "Entraînement par chapitre" };

export default function ChapterPracticePage() {
  return <PracticeLoader />;
}
