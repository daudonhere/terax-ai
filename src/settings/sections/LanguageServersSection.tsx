import { LspServersGroup } from "../components/LspServersGroup";
import { SectionHeader } from "../components/SectionHeader";

export function LanguageServersSection() {
  return (
    <div className="flex flex-col gap-6">
      <SectionHeader
        title="Language servers"
        description="Enable, detect, and install language servers for code intelligence and formatting."
      />
      <LspServersGroup />
    </div>
  );
}
