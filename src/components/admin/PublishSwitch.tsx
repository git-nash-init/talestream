"use client";

import { useState, useTransition } from "react";
import Switch from "./Switch";
import { useToast } from "./AdminProviders";
import { setShowStatusAction, updateEpisodeAction } from "@/app/admin/actions";
import type { PublishStatus } from "./types";

/** Immediate publish / unpublish for a show or an episode. Saves on click, reverts if the save fails. */
export default function PublishSwitch({
  kind,
  id,
  status,
  className,
  onText = "Live",
  offText = "Draft",
}: {
  kind: "show" | "episode";
  id: number;
  status: PublishStatus;
  className?: string;
  onText?: string;
  offText?: string;
}) {
  const toast = useToast();
  const [value, setValue] = useState<PublishStatus>(status);
  const [seen, setSeen] = useState<PublishStatus>(status);
  const [pending, start] = useTransition();

  // follow the server value after a refresh
  if (seen !== status) {
    setSeen(status);
    setValue(status);
  }

  const change = (on: boolean) => {
    const next: PublishStatus = on ? "published" : "draft";
    const before = value;
    setValue(next);
    start(async () => {
      const res = kind === "show" ? await setShowStatusAction(id, next) : await updateEpisodeAction(id, { status: next });
      if (res.ok) {
        toast.success(res.message ?? (on ? "Published." : "Moved to drafts."));
      } else {
        setValue(before);
        toast.error(res.error);
      }
    });
  };

  return (
    <Switch
      checked={value === "published"}
      onChange={change}
      busy={pending}
      label={kind === "show" ? "Published on the site" : "Episode live"}
      onText={onText}
      offText={offText}
      className={className}
    />
  );
}
