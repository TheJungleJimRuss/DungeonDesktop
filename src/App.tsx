import { useState } from "react";
import CampaignPicker from "./ui/CampaignPicker";
import Dashboard from "./ui/Dashboard";
import OldMapsNotice from "./ui/OldMapsNotice";
import type { Campaign } from "./storage";
import { useAppliedTheme } from "./theme/theme";

export default function App() {
  const [open, setOpen] = useState<Campaign | null>(null);
  useAppliedTheme();
  return (
    <OldMapsNotice>
      {open ? <Dashboard campaign={open} onExit={() => setOpen(null)} /> : <CampaignPicker onOpen={setOpen} />}
    </OldMapsNotice>
  );
}
