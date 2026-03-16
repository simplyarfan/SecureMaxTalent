"use client";

import { useRouter } from "next/navigation";
import { UserPlus, Briefcase } from "lucide-react";

interface QuickAction {
  id: string;
  label: string;
  icon: typeof UserPlus;
  href?: string;
  onClick?: () => void;
}

interface QuickActionsProps {
  onPostJob?: () => void;
}

export function QuickActions({
  onPostJob,
}: QuickActionsProps) {
  const router = useRouter();

  const actions: QuickAction[] = [
    {
      id: "add-candidate",
      label: "Add Candidate",
      icon: UserPlus,
      onClick: () => router.push("/dashboard/candidates?addCandidate=true"),
    },
    {
      id: "post-job",
      label: "Post Job",
      icon: Briefcase,
      onClick: onPostJob || (() => router.push("/dashboard/jobs/new")),
    },
  ];

  const handleClick = (action: QuickAction) => {
    if (action.onClick) {
      action.onClick();
    } else if (action.href) {
      router.push(action.href);
    }
  };

  return (
    <div className="mb-6">
      <h2 className="text-sm font-medium text-[#6B7280] mb-3">Quick Actions</h2>
      <div className="flex flex-wrap gap-2">
        {actions.map((action) => (
          <button
            key={action.id}
            onClick={() => handleClick(action)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg font-medium text-sm transition-colors bg-gray-100 hover:bg-gray-200 text-gray-700"
          >
            <action.icon className="w-4 h-4" />
            {action.label}
          </button>
        ))}
      </div>
    </div>
  );
}
